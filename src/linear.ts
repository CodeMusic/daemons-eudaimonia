// E-66, T-785: a host's LINEAR, for /play. Linear's own permission screen (OAuth 2 with PKCE), acting as that person. The
// keys are kept here, encrypted, and never reach a browser; guests never touch any of it.
//
// Linear sends the browser back to /play/linear, a page, which then posts what it was given with the host's own sign-in:
// so a connection begun by one account can only be finished by it, in a browser signed in as it.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { Refused } from "./accounts.ts";

const SITE = "https://linear.app", API = "https://api.linear.app", WAIT_MS = 15_000, STATE_MS = 10 * 60_000;
type Keys = { access: string; refresh: string | null; until: number };
/** what a host chose last time, offered again */
export type Remembered = { team?: string; project?: string; tracking?: string; revolution?: number; cycle?: number };
type Kept = Record<string, { box: string; who: string; remembered?: Remembered }>;
export type Ticket = { id: string; key: string; title: string; url: string; team: string };
export type Team = { id: string; key: string; name: string; /** the estimates it takes; null: it uses none */ sizes: number[] | null;
                     cycles: { id: string; name: string }[]; /** the next one, offered */ next: string | null };
export type LinearOptions = { file: string; client: string; secret?: string | null; back: string; scope?: string; now?: () => number; fetch?: typeof fetch };

/** The estimates a team's scale takes. */
export function sizes(type: string, extended: boolean, zero: boolean): number[] | null {
  const scale: Record<string, [number[], number[]]> = { exponential: [[1, 2, 4, 8, 16], [32, 64]], fibonacci: [[1, 2, 3, 5, 8], [13, 21]],
                                                       linear: [[1, 2, 3, 4, 5], [6, 7]], tShirt: [[1, 2, 3, 5, 8], [13, 21]] };
  if (!Object.hasOwn(scale, type)) return null;
  return [...(zero ? [0] : []), ...scale[type][0], ...(extended ? scale[type][1] : [])];
}

const ISSUE = "id identifier title url team { id }";
const ticket = (i: any): Ticket => ({ id: i.id, key: i.identifier, title: String(i.title).slice(0, 300), url: /^https:\/\/linear\.app\//.test(i.url) ? i.url : "", team: i.team.id });

/** Linear has no such thing: said two ways, "Entity not found: Issue" and, to people, "Could not find referenced Issue." */
class Missing extends Refused {}

export class Linear {
  private readonly o: LinearOptions;
  private readonly key: Buffer;
  private kept: Kept = {};
  private readonly states = new Map<string, { account: string; verifier: string; at: number }>();
  private readonly renewing = new Map<string, Promise<Keys>>();

  constructor(o: LinearOptions) {
    this.o = o;
    mkdirSync(dirname(o.file), { recursive: true });
    let key: Buffer;
    try { key = readFileSync(o.file + ".key"); }
    catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
      key = randomBytes(32);
      writeFileSync(o.file + ".key", key, { mode: 0o600, flag: "wx" });
    }
    this.key = key;
    try { this.kept = JSON.parse(readFileSync(o.file, "utf8")); } catch { /* nobody has connected */ }
  }
  private now() { return (this.o.now ?? Date.now)(); }
  private save() {
    writeFileSync(this.o.file + ".tmp", JSON.stringify(this.kept), { mode: 0o600 });
    renameSync(this.o.file + ".tmp", this.o.file);
  }
  private seal(account: string, keys: Keys): string {
    const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", this.key, iv).setAAD(Buffer.from(account));
    return Buffer.concat([iv, c.update(JSON.stringify(keys), "utf8"), c.final(), c.getAuthTag()]).toString("base64url");
  }
  private unseal(account: string): Keys {
    const k = this.kept[account];
    if (!k) throw new Refused("Connect Linear first.", 409);
    try {
      const b = Buffer.from(k.box, "base64url"), d = createDecipheriv("aes-256-gcm", this.key, b.subarray(0, 12)).setAAD(Buffer.from(account));
      d.setAuthTag(b.subarray(-16));
      return JSON.parse(Buffer.concat([d.update(b.subarray(12, -16)), d.final()]).toString("utf8"));
    } catch { throw new Refused("Connect Linear again.", 409); }
  }

  who(account: string) { return this.kept[account]?.who ?? null; }
  remembered(account: string): Remembered { return this.kept[account]?.remembered ?? {}; }
  remember(account: string, r: Remembered) { if (this.kept[account]) { this.kept[account].remembered = { ...this.remembered(account), ...r }; this.save(); } }

  // ---- connecting --------------------------------------------------------------------------------------------------------
  begin(account: string): string {
    const t = this.now(), state = randomBytes(24).toString("base64url"), verifier = randomBytes(48).toString("base64url");
    for (const [k, s] of this.states) if (t - s.at > STATE_MS || s.account === account) this.states.delete(k);
    this.states.set(state, { account, verifier, at: t });
    return `${SITE}/oauth/authorize?` + new URLSearchParams({ client_id: this.o.client, redirect_uri: this.o.back, response_type: "code",
      scope: this.o.scope ?? "read,issues:create", state, prompt: "consent", code_challenge_method: "S256",
      code_challenge: createHash("sha256").update(verifier).digest("base64url") });
  }
  async finish(account: string, code: unknown, state: unknown) {
    const s = this.states.get(String(state ?? ""));
    if (!s || s.account !== account || this.now() - s.at > STATE_MS) throw new Refused("That took too long, or was begun somewhere else. Connect again.", 409);
    this.states.delete(String(state));
    const keys = await this.token({ grant_type: "authorization_code", code: String(code ?? ""), redirect_uri: this.o.back, code_verifier: s.verifier });
    const v = await this.ask(keys.access, "query { viewer { name organization { name } } }", {});
    this.kept[account] = { ...this.kept[account], box: this.seal(account, keys), who: `${v.viewer.name}, ${v.viewer.organization.name}` };
    this.save();
  }
  async forget(account: string) {
    const had = this.kept[account];
    if (!had) return;
    let keys: Keys | null = null;
    try { keys = this.unseal(account); } catch { /* unreadable: nothing to take back */ }
    delete this.kept[account];
    this.save();
    if (keys) await this.post("/oauth/revoke", { token: keys.refresh ?? keys.access }).catch(() => {});
  }
  private post(path: string, form: Record<string, string>) {
    return (this.o.fetch ?? fetch)(API + path, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(form), signal: AbortSignal.timeout(WAIT_MS), redirect: "error" });
  }
  private async token(form: Record<string, string>): Promise<Keys> {
    let r: Response;
    try { r = await this.post("/oauth/token", { ...form, client_id: this.o.client, ...(this.o.secret ? { client_secret: this.o.secret } : {}) }); }
    catch { throw new Refused("Linear could not be reached. Try again.", 502); }
    if (r.status >= 500 || r.status === 429) throw new Refused("Linear is busy. Try again.", 502);
    const v: any = await r.json().catch(() => null);
    if (!r.ok || !v?.access_token) throw new Refused("Linear did not accept that. Connect again.", 409);
    return { access: v.access_token, refresh: v.refresh_token ?? null, until: this.now() + (Number(v.expires_in) || 86_400) * 1000 };
  }
  private async keys(account: string): Promise<Keys> {
    const k = this.unseal(account);
    if (k.until - this.now() > 60_000) return k;
    if (!k.refresh) throw new Refused("Connect Linear again.", 409);
    let p = this.renewing.get(account);   // once, however many ask: a refresh key is good for one use
    if (!p) {
      p = this.token({ grant_type: "refresh_token", refresh_token: k.refresh }).then((n) => {
        const next = { ...n, refresh: n.refresh ?? k.refresh };
        if (this.kept[account]) { this.kept[account].box = this.seal(account, next); this.save(); }
        else void this.post("/oauth/revoke", { token: next.refresh! }).catch(() => {});   // disconnected meanwhile
        return next;
      }).finally(() => this.renewing.delete(account));
      this.renewing.set(account, p);
    }
    return p;
  }

  // ---- asking ------------------------------------------------------------------------------------------------------------
  private async ask(access: string, query: string, variables: Record<string, unknown>): Promise<any> {
    let r: Response, v: any;
    try {
      r = await (this.o.fetch ?? fetch)(API + "/graphql", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${access}` },
        body: JSON.stringify({ query, variables }), signal: AbortSignal.timeout(WAIT_MS), redirect: "error" });
      v = await r.json();
    } catch { throw new Refused("Linear could not be reached. Try again.", 502); }
    if (r.status === 401) throw new Refused("Linear no longer knows this site. Connect again.", 409);
    if (v?.errors?.length || !v?.data) {
      const e = v?.errors?.[0], words = String(e?.extensions?.userPresentableMessage ?? e?.message ?? "Something went wrong.").slice(0, 200);
      if (/^(entity not found|could not find referenced)/i.test(String(e?.message ?? "")) || /^could not find referenced/i.test(words)) throw new Missing("Linear has no such thing.", 404);
      throw new Refused(`Linear said: ${words}`, r.status === 429 ? 502 : 422);
    }
    return v.data;
  }
  private async as(account: string, query: string, variables: Record<string, unknown> = {}) { return this.ask((await this.keys(account)).access, query, variables); }

  async teams(account: string): Promise<{ id: string; key: string; name: string }[]> {
    return (await this.as(account, "query { teams(first: 100) { nodes { id key name } } }")).teams.nodes;
  }
  async team(account: string, id: string): Promise<Team> {
    const t = (await this.as(account, `query($id: String!) { team(id: $id) { id key name issueEstimationType issueEstimationExtended issueEstimationAllowZero
      cycles(first: 50) { nodes { id number name startsAt endsAt } } } }`, { id })).team, now = this.now();
    const left = t.cycles.nodes.filter((c: any) => Date.parse(c.endsAt) > now).sort((a: any, b: any) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
    return { id: t.id, key: t.key, name: t.name, sizes: sizes(t.issueEstimationType, t.issueEstimationExtended, t.issueEstimationAllowZero),
             cycles: left.map((c: any) => ({ id: c.id, name: c.name || `Cycle ${c.number}` })), next: left.find((c: any) => Date.parse(c.startsAt) > now)?.id ?? null };
  }
  async projects(account: string, team: string): Promise<{ id: string; name: string }[]> {
    return (await this.as(account, "query($id: String!) { team(id: $id) { projects(first: 100) { nodes { id name } } } }", { id: team })).team.projects.nodes;
  }
  /** A ticket by its number, or null. */
  async ticket(account: string, id: string): Promise<Ticket | null> {
    try { const i = (await this.as(account, `query($id: String!) { issue(id: $id) { ${ISSUE} } }`, { id })).issue; return i ? ticket(i) : null; }
    catch (e) { if (e instanceof Missing) return null; throw e; }
  }
  /** By number (ABC-123, or 123 with a team), or by words. */
  async find(account: string, words: string, team: { id: string; key: string } | null): Promise<Ticket[]> {
    const q = words.trim().slice(0, 200), key = /^[a-z][a-z0-9_]*-\d+$/i.test(q) ? q.toUpperCase() : /^\d+$/.test(q) && team ? `${team.key}-${q}` : null;
    if (key) { const t = await this.ticket(account, key); return t ? [t] : []; }
    if (!q) return [];
    return (await this.as(account, `query($q: String!, $team: String) { searchIssues(term: $q, teamId: $team, first: 20) { nodes { ${ISSUE} } } }`,
                          { q, team: team?.id ?? null })).searchIssues.nodes.map(ticket);
  }
  async update(account: string, id: string, input: { estimate?: number; cycleId?: string }) {
    const r = await this.as(account, "mutation($id: String!, $input: IssueUpdateInput!) { issueUpdate(id: $id, input: $input) { success } }", { id, input });
    if (!r.issueUpdate.success) throw new Refused("Linear did not save it.", 502);
  }
  /** `id` is ours, so asking twice makes one. */
  async create(account: string, input: { id: string; teamId: string; title: string; description?: string; projectId?: string; parentId?: string }): Promise<Ticket> {
    const was = await this.ticket(account, input.id);
    if (was) return was;
    const r = await this.as(account, `mutation($input: IssueCreateInput!) { issueCreate(input: $input) { success issue { ${ISSUE} } } }`, { input });
    if (!r.issueCreate.success) throw new Refused("Linear did not make it.", 502);
    return ticket(r.issueCreate.issue);
  }
  async attach(account: string, issueId: string, filename: string, text: string) {
    const body = Buffer.from(text, "utf8"), contentType = "text/markdown";
    const up = (await this.as(account, `mutation($f: String!, $c: String!, $n: Int!) { fileUpload(filename: $f, contentType: $c, size: $n) {
      success uploadFile { uploadUrl assetUrl headers { key value } } } }`, { f: filename, c: contentType, n: body.length })).fileUpload.uploadFile;
    if (new URL(up.uploadUrl).protocol !== "https:") throw new Refused("Linear's file store could not be reached.", 502);
    const headers: Record<string, string> = { "Content-Type": contentType, "Cache-Control": "public, max-age=31536000" };
    for (const h of up.headers) headers[h.key] = h.value;
    const r = await (this.o.fetch ?? fetch)(up.uploadUrl, { method: "PUT", headers, body, signal: AbortSignal.timeout(WAIT_MS), redirect: "error" }).catch(() => null);
    if (!r?.ok) throw new Refused("The file could not be given to Linear. Try again.", 502);
    await this.as(account, "mutation($input: AttachmentCreateInput!) { attachmentCreate(input: $input) { success } }", { input: { issueId, title: filename, url: up.assetUrl } });
  }
}
