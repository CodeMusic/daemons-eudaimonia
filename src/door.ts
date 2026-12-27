// E-11: THE DOOR. It answers as Redmine's API answers, and reads and writes PRAXIS, so every tool that speaks to Redmine
// goes on working when the tickets are PRAXIS's (the user, 2026-12-08: keep the tools, rewrite them later). It is inside the
// always-on replica, because only a space's keeper gives its tickets their numbers.
//
// A change is made as Redmine would make it: the ticket as Redmine would now show it is worked out, and given to the mirror,
// whose own code brings it into PRAXIS (Mirror.take). So nothing is written here that the mirror has not written before.
// What it does not know how to answer, it refuses: a filter passed over would answer with the wrong tickets.
import { createHash } from "node:crypto";
import { type Item, type Praxis } from "./praxis.ts";
import { actorOf, OURS, PAST, SHELF, shelvesOf, type Issue, type Mirror } from "./mirror.ts";
import { PROJECTS } from "./redmine.ts";
import { ESTIMATES, isDone, TESTING } from "./redmine.ts";
import { fieldName, kindName, stateName } from "./work.ts";
import { names, WHOLE } from "./waysteps.ts";

type Any = Record<string, any>;
type Named = { id: number; name: string };
export type Person = { id: number; login: string; firstname: string; lastname: string; custom_fields: { id: number; name: string; value: unknown }[] };
/** what the door must know that is no ticket (door_book.ts) */
export type Book = {
  projects: Record<string, Any>; members: Record<string, Any[]>; statuses: (Named & { is_closed: boolean })[]; priorities: (Named & Any)[];
  trackers: (Named & Any)[]; users: Person[]; /** a key's hash -> whose it is */ keys: Record<string, number>;
  /** the highest id of each Redmine gave: none is given again */ floor: { issue: number; journal: number; version: number; relation: number };
};
export type Answer = { code: number; json?: unknown; to?: string };
export class No extends Error { readonly code: number; constructor(code: number, why: string) { super(why); this.code = code; } }

const TICKET = /^([A-Z]+)-(\d+)$/;
const SITE = "https://eudaimonia.daemons.codemusic.ca/dashboard";
const clean = (d: Date) => d.toISOString().slice(0, 19) + "Z";
const blank = (v: unknown) => v === null || v === undefined || v === "";
const text = (v: unknown) => (blank(v) ? "" : String(v));
/** E-119: the fields that say where a ticket is in the org, and T-880 the goal it serves, by ids of our own: Redmine's were under 100 */
export const PLACES: Named[] = [{ id: 101, name: "Band" }, { id: 102, name: "Field" }, /** T-880: the goal it serves */ { id: 103, name: "Goal" },
  /** E-134: the smaller Quest it is in, and the Revolution whose backlog it waits in */ { id: 104, name: "Quest" }, { id: 105, name: "Revolution" },
  /** T-893: how a Done ticket's testing stands */ { id: 106, name: "Testing" },
  /** T-894: its estimate, voted at GAMEPLAN */ { id: 107, name: "Estimate" },
  /** T-896: its pull requests, a link a line; and why only the user merges it, a reason a line */ { id: 108, name: "Pull request" }, { id: 109, name: "Needs approval" },
  /** T-897: the Challenge it is a Waystep of, the ticket it is a Duplicate of, and the ones a QA ticket tests together */ { id: 110, name: "Waystep of" }, { id: 111, name: "Duplicate of" }, { id: 112, name: "Tests" }];
/** E-135, T-893: statuses of our own, by ids Redmine never gave */
export const OWN_STATUSES: (Named & { is_closed: boolean; description: null })[] = [["Latent Backlog", false], ["Re-Open", false], ["Done", true], ["Duplicate", true], ["Cancelled", true]]
  .map(([name, is_closed], i) => ({ id: 101 + i, name: name as string, is_closed: is_closed as boolean, description: null }));
/** the book with PLACES and OWN_STATUSES in it; true when it had to be told */
export function knowsPlaces(book: Book): boolean {
  let told = false;
  for (const p of Object.values(book.projects)) for (const f of PLACES)
    if (!p.issue_custom_fields.some((x: Named) => x.name === f.name)) { p.issue_custom_fields.push({ ...f }); told = true; }
  for (const s of OWN_STATUSES) if (!book.statuses.some((x) => x.name === s.name)) { book.statuses.push({ ...s }); told = true; }
  return told;
}
/** whose key this is */
export const holderOf = (book: Book, key: unknown) =>
  typeof key === "string" && key ? book.users.find((u) => u.id === book.keys[createHash("sha256").update(key).digest("hex")]) ?? null : null;

type Held = { item: Item | null; project: (typeof PROJECTS)[number]; json: Any };
type Options = {
  /** Redmine's still: only reads are answered */ writes?: boolean;
  now?: () => Date; /** the same while PRAXIS has not changed */ stamp?: () => unknown;
  log?: (line: string) => void; /** the book changed: a lane's daemon */ save?: (b: Book) => void;
};

export class Door {
  private readonly px: Praxis;
  private readonly past: Praxis;
  private readonly mirror: Mirror;
  private readonly book: Book;
  private readonly o: Options;
  private cache: { stamp: unknown; held: Map<number, Held>; past: Map<number, Any[]>; journal: number; issue: number } | null = null;
  constructor(px: Praxis, past: Praxis, mirror: Mirror, book: Book, o: Options = {}) {
    this.px = px; this.past = past; this.mirror = mirror; this.book = book; this.o = o;
  }

  /** One request, answered. `who` is whose key it carries. */
  answer(method: string, url: string, who: Person | null, body: unknown): Answer {
    try { return this.route(method, url, who, body); }
    catch (e) { if (e instanceof No) return { code: e.code, json: { errors: [e.message] } }; throw e; }
  }

  private route(method: string, url: string, who: Person | null, body: unknown): Answer {
    const u = new URL(url, "http://door"), q = u.searchParams, path = u.pathname;
    const page = /^\/issues\/(\d+)$/.exec(path);
    if (method === "GET" && (path === "/" || page)) {   // a person's link, in a browser: the ticket's own page
      const t = page && this.held().get(Number(page[1]))?.json.custom_fields.find((f: Any) => f.id === 1)?.value;
      if (page && !t) throw new No(404, "Not found");
      return { code: 302, to: t ? `${SITE}#ticket=${encodeURIComponent(t)}` : SITE };
    }
    if (!who) throw new No(401, "A key is needed");
    const m = (re: RegExp) => re.exec(path);
    let g: RegExpExecArray | null;
    if (method === "GET") {
      if (path === "/issues.json") return { code: 200, json: this.list(q, who) };
      if ((g = m(/^\/issues\/(\d+)\.json$/))) return { code: 200, json: { issue: this.whole(this.find(g[1]), q) } };
      if (path === "/issue_statuses.json") return { code: 200, json: { issue_statuses: this.book.statuses } };
      if (path === "/enumerations/issue_priorities.json") return { code: 200, json: { issue_priorities: this.book.priorities } };
      if (path === "/trackers.json") return { code: 200, json: { trackers: this.book.trackers } };
      if (path === "/users/current.json") return { code: 200, json: { user: who } };
      if ((g = m(/^\/projects\/([\w-]+)\.json$/))) return { code: 200, json: { project: this.book.projects[this.ident(g[1])] } };
      if ((g = m(/^\/projects\/([\w-]+)\/versions\.json$/))) { const versions = this.versions(this.ident(g[1])); return { code: 200, json: { versions, total_count: versions.length } }; }
      if ((g = m(/^\/projects\/([\w-]+)\/memberships\.json$/))) { const memberships = this.book.members[this.ident(g[1])]; return { code: 200, json: { memberships, total_count: memberships.length, offset: 0, limit: 100 } }; }
      throw new No(404, "Not found");
    }
    const b = (body && typeof body === "object" ? body : {}) as Any;
    let write: (() => Answer) | null = null;
    if (method === "POST" && path === "/issues.json") write = () => this.open(b.issue, who);
    else if (method === "PUT" && (g = m(/^\/issues\/(\d+)\.json$/))) { const id = g[1]; write = () => this.change(this.find(id), b.issue, who); }
    else if (method === "POST" && (g = m(/^\/issues\/(\d+)\/relations\.json$/))) { const id = g[1]; write = () => this.relate(this.find(id), b.relation, who); }
    else if (method === "POST" && (g = m(/^\/projects\/([\w-]+)\/versions\.json$/))) { const id = g[1]; write = () => this.version(this.ident(id), b.version); }
    else if (method === "POST" && (g = m(/^\/issues\/(\d+)\/unsay\.json$/))) { const id = g[1]; write = () => this.unsay(this.find(id), b, who); }
    else if (method === "POST" && (g = m(/^\/issues\/(\d+)\/resay\.json$/))) { const id = g[1]; write = () => this.resay(this.find(id), b, who); }
    else if (method === "PUT" && path === "/my/account.json") write = () => this.account(b.user, who);
    else if (method === "POST" && (g = m(/^\/issues\/(\d+)\/unrelate\.json$/))) { const id = g[1]; write = () => this.unrelate(this.find(id), b.relation, who); }
    if (!write) throw new No(404, "Not found");
    if (!this.o.writes) throw new No(403, "Redmine keeps the tickets still: this only reads");
    return write();
  }

  // ---- reading --------------------------------------------------------------------------------------------------------

  private ident(x: unknown): string {
    const p = PROJECTS.find((y) => y.ident === String(x) || String(this.book.projects[y.ident]?.id) === String(x));
    if (!p) throw new No(404, "No such project");
    return p.ident;
  }
  private find(id: string | number): Held {
    const h = this.held().get(Number(id));
    if (!h) throw new No(404, "No such ticket");
    return h;
  }
  private person(actor: unknown): Named {
    const u = this.book.users.find((x) => actorOf({ id: x.id, name: `${x.firstname} ${x.lastname}` }) === actor);
    if (!u) throw new Error(`${String(actor)}, whom the book does not know`);   // never guessed: a change would write the guess back
    return { id: u.id, name: `${u.firstname} ${u.lastname}` };
  }
  /** who said a note: one the book does not know is nobody in particular, and is never written back */
  private by(actor: unknown): Named { try { return this.person(actor); } catch { return { id: 0, name: "Anonymous" }; } }
  private kept(p: Praxis, name: string, kind: string): Item[] {
    return shelvesOf(p, name).flatMap((s) => p.items(s.id, { archived: false, kind }));
  }
  private versions(ident: string): Any[] {
    return this.kept(this.px, SHELF, "cycle").filter((x) => x.fields.project === ident).map((x) => JSON.parse(String(x.fields.whole)));
  }

  private readonly odd = new Set<string>();
  /** What the book does not know of what PRAXIS holds, if anything: the door is not opened on it. */
  check(): string[] { this.cache = null; this.odd.clear(); this.held(); return [...this.odd]; }

  /** every ticket, as a list of Redmine's shows it, by Redmine's id */
  private held(): Map<number, Held> {
    const stamp = this.o.stamp ? this.o.stamp() : {};
    const cache = this.cache;
    if (cache && cache.stamp === stamp) return cache.held;
    const held = new Map<number, Held>(), spaces = this.mirror.spaces();
    let issue = Math.max(OURS, this.book.floor.issue);
    for (const p of PROJECTS) {
      const s = spaces.get(p.ident);
      if (!s) continue;
      const versions = this.versions(p.ident);
      for (const it of this.px.items(s.id, { archived: false })) if (!it.archived && typeof it.fields.redmine === "number") {
        issue = Math.max(issue, it.fields.redmine);
        try { held.set(it.fields.redmine, { item: it, project: p, json: this.shown(it, p, versions) }); }
        catch (e) { this.odd.add((e as Error).message); this.o.log?.(`the door leaves out ${(e as Error).message}`); }   // that one, not all of them
      }
    }
    for (const x of this.kept(this.px, SHELF, "ticket")) {
      const { journals: _, relations: _r, attachments: _a, watchers: _w, changesets: _c, children: _k, spent_hours: _s, total_spent_hours: _t, ...json } = JSON.parse(String(x.fields.whole)) as Any;
      const project = PROJECTS.find((p) => p.ident === x.fields.project);
      issue = Math.max(issue, json.id);
      if (project && !held.has(json.id)) held.set(json.id, { item: null, project, json });
    }
    const past = new Map<number, Any[]>();
    let journal = Math.max(OURS, this.book.floor.journal);
    for (const x of this.kept(this.past, PAST, "history")) {
      const j = JSON.parse(String(x.fields.whole)) as Any;
      past.set(j.issue, [...(past.get(j.issue) ?? []), j]);
      journal = Math.max(journal, j.id);
    }
    for (const list of past.values()) list.sort((a, b) => a.id - b.id);
    this.cache = { stamp, held, past, journal, issue };
    return held;
  }

  private shown(it: Item, p: (typeof PROJECTS)[number], versions: Any[]): Any {
    const f = it.fields as Any, book = this.book.projects[p.ident];
    const status = this.book.statuses.find((s) => stateName(s.name) === it.state), tracker = this.book.trackers.find((t) => kindName(t.name) === it.kind);
    const priority = this.book.priorities.find((x) => x.name === f.priority), version = versions.find((v) => v.name === f.cycle);
    if (!status || !tracker || (f.cycle && !version)) throw new Error(`${it.handle}, in a state, of a kind or in a cycle the book does not know`);
    return {
      id: f.redmine, project: { id: book.id, name: book.name }, tracker: { id: tracker.id, name: tracker.name },
      status: { id: status.id, name: status.name, is_closed: status.is_closed },
      ...(priority ? { priority: { id: priority.id, name: priority.name } } : {}), author: this.person(f.author),
      ...(f.lane ? { assigned_to: this.person(`lane:${f.lane}`) } : {}), ...(version ? { fixed_version: { id: version.id, name: version.name } } : {}),
      subject: `${it.handle} ${it.title}`, description: f.description ?? "", start_date: f.start ?? null, due_date: null, done_ratio: 0,
      is_private: false, estimated_hours: null, total_estimated_hours: null,
      custom_fields: book.issue_custom_fields.map((c: Named) => { const v = f[fieldName(c.name)]; return { id: c.id, name: c.name, value: blank(v) ? null : String(v) }; }),
      created_on: f.opened, updated_on: f.updated, closed_on: f.closed ?? null,
    };
  }

  /** a ticket with what `include` asks for */
  private whole(h: Held, q: URLSearchParams): Any {
    const want = new Set((q.get("include") ?? "").split(",").filter(Boolean)), out: Any = { ...h.json };
    for (const w of want) {
      if (w === "journals") out.journals = this.journals(h);
      else if (w === "relations") { const r = this.relations(h); if (r.length) out.relations = r; }
      else if (["attachments", "watchers", "changesets"].includes(w)) out[w] = [];
      else if (w !== "children") throw new No(422, `include=${w} is not known here`);
    }
    return out;
  }

  /** what was said and what was changed, as one: a note and a change of the same moment by the same person are one entry */
  private journals(h: Held): Any[] {
    this.held();
    const past = this.cache!.past.get(h.json.id) ?? [];
    const said: Any[] = h.item ? this.px.notes(h.item.id).map((n) => ({ user: this.by(n.actor), notes: n.text, created_on: n.at, actor: n.actor }))
      : (this.shelf(h.json.id).journals ?? []).map((j: Any) => ({ ...j, actor: actorOf(j.user) }));
    // (two in one second by one person may be told apart wrongly: every word and change is there, and that is all that is asked)
    const rows = past.map((j) => {
      const k = said.findIndex((n) => n.notes && n.created_on === j.created_on && n.actor === actorOf(j.user));
      return { id: j.id, user: j.user, notes: k < 0 ? "" : said.splice(k, 1)[0].notes, created_on: j.created_on, private_notes: false, details: j.details };
    });
    for (const n of said) if (n.notes) rows.push({ id: 0, user: n.user, notes: n.notes, created_on: n.created_on, private_notes: false, details: [] });
    return rows.sort((a, b) => (a.created_on < b.created_on ? -1 : a.created_on > b.created_on ? 1 : 0));
  }
  private shelf(id: number): Any {
    const x = this.kept(this.px, SHELF, "ticket").find((y) => y.fields.redmine === id);
    return x ? JSON.parse(String(x.fields.whole)) : {};
  }
  private relations(h: Held): Any[] {
    if (!h.item) return this.shelf(h.json.id).relations ?? [];
    const id = (item: string) => this.px.item(item)?.fields.redmine as number | undefined, out: Any[] = [];
    const add = (a: number | undefined, type: string, b: number | undefined) => {
      if (!a || !b) return;
      const [from, t, to] = type === "follows" ? [b, "precedes", a] : type === "made-from" ? [b, "copied_to", a] : [a, type, b];
      if (["relates", "blocks", "precedes", "copied_to"].includes(t)) out.push({ id: 0, issue_id: from, issue_to_id: to, relation_type: t, delay: t === "precedes" ? 0 : null });
    };
    for (const l of this.px.links(h.item.id)) add(h.json.id, l.type, id(l.to));
    for (const l of this.px.linksTo(h.item.id)) add(id(l.item), l.type, h.json.id);
    return out;
  }

  private list(q: URLSearchParams, who: Person) {
    let all = [...this.held().values()];
    let status = "open", sort = "id:desc", limit = 25, offset = 0;
    for (const [k, v] of q) {
      if (k === "project_id") { const id = this.ident(v); all = all.filter((h) => h.project.ident === id); }
      else if (k === "subproject_id" && v === "!*") continue;   // none of ours has one
      else if (k === "status_id") status = v;
      else if (k === "sort") sort = v;
      else if (k === "limit" && /^\d+$/.test(v)) limit = Math.min(Number(v), 100);
      else if (k === "offset" && /^\d+$/.test(v)) offset = Number(v);
      else if (k === "assigned_to_id" && /^(me|\d+)$/.test(v)) all = all.filter((h) => h.json.assigned_to?.id === (v === "me" ? who.id : Number(v)));
      else if (k === "fixed_version_id" && /^\d+$/.test(v)) all = all.filter((h) => h.json.fixed_version?.id === Number(v));
      else if (/^cf_\d+$/.test(k)) all = all.filter((h) => h.json.custom_fields.some((f: Any) => f.id === Number(k.slice(3)) && (v === "*" ? !blank(f.value) : f.value === v)));
      else if (/^(created|updated|closed)_on$/.test(k) && /^>=\d{4}-\d\d-\d\d(T\d\d:\d\d:\d\dZ)?$/.test(v)) all = all.filter((h) => h.json[k] && h.json[k] >= this.moment(v.slice(2)));
      else throw new No(422, `${k}=${v} is not known here`);
    }
    if (status === "open" || status === "closed") all = all.filter((h) => h.json.status.is_closed === (status === "closed"));
    else if (/^\d+$/.test(status)) all = all.filter((h) => h.json.status.id === Number(status));
    else if (status !== "*") throw new No(422, `status_id=${status} is not known here`);
    const keys = sort.split(",").map((s) => {
      const [k, way] = s.split(":");
      if (!["id", "updated_on", "created_on", "closed_on", "priority"].includes(k)) throw new No(422, `sort=${k} is not known here`);
      const of = (h: Held) => (k === "priority" ? this.book.priorities.findIndex((p) => p.id === h.json.priority?.id) : h.json[k] ?? "");
      return (a: Held, b: Held) => { const x = of(a), y = of(b); return (x < y ? -1 : x > y ? 1 : 0) * (way === "desc" ? -1 : 1); };
    });
    all.sort((a, b) => { for (const k of keys) { const c = k(a, b); if (c) return c; } return b.json.id - a.json.id; });
    return { issues: all.slice(offset, offset + limit).map((h) => h.json), total_count: all.length, offset, limit };
  }
  /** a day, as our Redmine reads one: from its start, in UTC */
  private moment(v: string) { return v.includes("T") ? v : `${v}T00:00:00Z`; }

  // ---- writing --------------------------------------------------------------------------------------------------------

  private now() { return clean(this.o.now?.() ?? new Date()); }
  private today() { return this.now().slice(0, 10); }
  private me(u: Person): Named { return { id: u.id, name: `${u.firstname} ${u.lastname}` }; }
  private nextJournal() { this.held(); return ++this.cache!.journal; }
  private pick<T extends Named>(list: T[], id: unknown, what: string): T {
    const x = list.find((y) => String(y.id) === String(id));
    if (!x) throw new No(422, `${what} is not one of ours`);
    return x;
  }

  /** `was` with what a request says, as Redmine would then show it; and what changed, as its history says it */
  private changed(was: Any, ident: string, said: Any): { json: Any; details: Any[] } {
    if (!said || typeof said !== "object") throw new No(422, "issue is needed");
    const json: Any = { ...was }, details: Any[] = [], book = this.book.projects[ident];
    const note = (property: string, name: string, a: unknown, b: unknown) => details.push({ property, name, old_value: blank(a) ? null : String(a), new_value: blank(b) ? null : String(b) });
    const named = (k: string, key: string, x: Named | null) => {
      if (was[k]?.id === x?.id) return;
      if (x) json[k] = { id: x.id, name: x.name }; else delete json[k];
      note("attr", key, was[k]?.id, x?.id);
    };
    for (const [k, v] of Object.entries(said)) switch (k) {
      case "notes": case "custom_fields": break;
      case "project_id": if (this.ident(v) !== ident) throw new No(422, "A ticket stays in its project"); break;
      case "subject": case "description": {
        if (typeof v !== "string" || (k === "subject" && (!v.trim() || v.length > 255))) throw new No(422, `${k} is not one`);
        if (v !== was[k]) { json[k] = v; note("attr", k, was[k], v); }
        break;
      }
      case "start_date":
        if (!blank(v) && !/^\d{4}-\d\d-\d\d$/.test(String(v))) throw new No(422, "start_date is not a day");
        if (text(v) !== text(was[k])) { json[k] = blank(v) ? null : v; note("attr", k, was[k], v); }
        break;
      case "tracker_id": if (String(v) !== String(was.tracker.id)) throw new No(422, "A ticket stays of its kind"); break;
      case "status_id": {
        const s = this.pick(this.book.statuses, v, "status_id");
        if (s.id === was.status?.id) break;
        json.status = { id: s.id, name: s.name, is_closed: s.is_closed };
        note("attr", k, was.status?.id, s.id);
        break;
      }
      case "priority_id": named("priority", k, this.pick(this.book.priorities, v, k)); break;
      case "assigned_to_id":
        named("assigned_to", k, blank(v) ? null : this.pick(this.book.members[ident].flatMap((x) => (x.user && /^Lane /.test(x.user.name) ? [x.user as Named] : [])), v, k));
        break;
      case "fixed_version_id": named("fixed_version", k, blank(v) ? null : this.pick(this.versions(ident) as Named[], v, k)); break;
      default: throw new No(422, `${k} is not known here`);
    }
    if (said.custom_fields !== undefined) {
      if (!Array.isArray(said.custom_fields)) throw new No(422, "custom_fields is a list");
      json.custom_fields = was.custom_fields.map((f: Any) => ({ ...f }));
      for (const c of said.custom_fields as Any[]) {
        const f = json.custom_fields.find((x: Any) => String(x.id) === String(c?.id));
        if (!f || (!blank(c.value) && !["string", "number"].includes(typeof c.value))) throw new No(422, "a custom field is not one of ours");
        if (["Run", "Order"].includes(f.name) && !blank(c.value) && !/^\d+$/.test(String(c.value))) throw new No(422, `${f.name} is not a number`);
        if (text(c.value) === text(f.value)) continue;
        note("cf", String(f.id), f.value, c.value);
        f.value = blank(c.value) ? null : String(c.value);
      }
    }
    const size = json.custom_fields.find((f: Any) => f.name === "Estimate");   // T-894
    if (size?.value && !ESTIMATES.includes(size.value) && details.some((d) => d.property === "cf" && d.name === String(size.id))) throw new No(422, `Estimate is one of ${ESTIMATES.join(", ")}`);
    // T-893: Testing is a Done ticket's; one that leaves Done loses it
    const testing = json.custom_fields.find((f: Any) => f.name === "Testing");
    if (testing?.value) {
      const asked = details.some((d) => d.property === "cf" && d.name === String(testing.id));
      if (asked && !TESTING.includes(testing.value)) throw new No(422, `Testing is one of ${TESTING.join(", ")}`);
      if (!isDone(json.status.name)) {
        if (asked) throw new No(422, "Testing is for a ticket that is Done");
        note("cf", String(testing.id), testing.value, null);
        if (json.custom_fields === was.custom_fields) json.custom_fields = was.custom_fields.map((f: Any) => ({ ...f }));
        json.custom_fields.find((f: Any) => f.name === "Testing").value = null;
      }
    }
    // T-897: what it repeats is a Duplicate's; one that is opened again loses it
    const twin = json.custom_fields.find((f: Any) => f.name === "Duplicate of");
    if (twin?.value && !["Duplicate", "Superseded"].includes(json.status.name)) {
      if (details.some((d) => d.property === "cf" && d.name === String(twin.id))) throw new No(422, "Duplicate of is for a ticket that is a Duplicate");
      note("cf", String(twin.id), twin.value, null);
      if (json.custom_fields === was.custom_fields) json.custom_fields = was.custom_fields.map((f: Any) => ({ ...f }));
      json.custom_fields.find((f: Any) => f.name === "Duplicate of").value = null;
    }
    if (said.notes !== undefined && !blank(said.notes) && typeof said.notes !== "string") throw new No(422, "notes is not words");
    if (book === undefined) throw new No(422, "No such project");
    return { json, details };
  }
  private ticketOf(json: Any): string { return this.cf(json, "Ticket"); }
  private cf(json: Any, name: string): string { return text(json.custom_fields.find((f: Any) => f.name === name)?.value); }

  /** T-897: the Waysteps of a Challenge */
  private stepsOf(ticket: string): Held[] { return ticket ? [...this.held().values()].filter((h) => this.cf(h.json, "Waystep of") === ticket) : []; }
  private named(ticket: string): Held {
    const h = TICKET.test(ticket) ? [...this.held().values()].find((x) => this.ticketOf(x.json) === ticket) : undefined;
    if (!h) throw new No(422, `There is no ticket ${ticket.slice(0, 20)}`);
    return h;
  }
  /** T-897: what a ticket may be tied to. A Waystep is one level deep, and a ticket ends only once its Waysteps have */
  private tied(was: Any | null, json: Any) {
    const me = this.ticketOf(json), steps = this.stepsOf(me), fresh = (name: string) => { const v = this.cf(json, name); return v && v !== (was ? this.cf(was, name) : "") ? v : ""; };
    const of = fresh("Waystep of"), twin = fresh("Duplicate of"), tests = fresh("Tests");
    if (of) {
      const p = this.named(of).json;
      if (of === me) throw new No(422, "A ticket is not its own Waystep");
      if (this.cf(p, "Waystep of")) throw new No(422, `${of} is a Waystep itself: a Waystep holds none`);
      if (steps.length) throw new No(422, `${me} has Waysteps of its own: a Waystep holds none`);
      if (p.status.is_closed && !json.status.is_closed) throw new No(422, `${of} is ${p.status.name}: open it again first`);
    }
    if (twin) { this.named(twin); if (twin === me) throw new No(422, "A ticket is not its own duplicate"); }
    if (tests) {
      const set = [...new Set(names(tests))];
      for (const t of set) { this.named(t); if (t === me) throw new No(422, "A ticket does not test itself"); }
      json.custom_fields.find((f: Any) => f.name === "Tests").value = set.join(" ");
    }
    const left = json.status.is_closed && !was?.status.is_closed ? steps.filter((h) => !h.json.status.is_closed).map((h) => this.ticketOf(h.json)) : [];
    if (left.length) throw new No(422, `${me} has ${left.length === 1 ? "a Waystep" : "Waysteps"} still open: ${left.join(", ")}`);
  }
  /** T-897: the last Waystep has ended: its Challenge says so, to whoever checks the whole */
  private finishedWhole(h: Held, json: Any, who: Person, now: string): [Any, Held["project"]][] {
    const of = this.cf(json, "Waystep of");
    if (!of || !json.status.is_closed || h.json.status.is_closed) return [];
    const p = [...this.held().values()].find((x) => this.ticketOf(x.json) === of), others = this.stepsOf(of).map((x) => x.json).filter((x) => x.id !== json.id);
    if (!p?.item || p.json.status.is_closed || others.some((x) => !x.status.is_closed) || ![json, ...others].some((x) => isDone(x.status.name))) return [];
    const at = [now, clean(new Date(Date.parse(p.json.updated_on) + 1000))].sort()[1], all = [json, ...others].filter((x) => isDone(x.status.name)).map((x) => this.ticketOf(x)).sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
    return [[{ ...p.json, updated_on: at, journals: [{ id: this.nextJournal(), user: this.me(who), notes: `${WHOLE} (${all.join(", ")}): check that they work together, then finish it.`, created_on: at, private_notes: false, details: [] }] }, p.project]];
  }

  private open(said: Any, who: Person): Answer {
    if (!said || typeof said !== "object") throw new No(422, "issue is needed");
    const ident = this.ident(said.project_id), p = PROJECTS.find((x) => x.ident === ident)!, book = this.book.projects[ident], now = this.now();
    const tracker = blank(said.tracker_id) ? this.book.trackers[0] : this.pick(this.book.trackers, said.tracker_id, "tracker_id");
    const first = this.book.statuses.find((s) => s.name === tracker.default_status?.name) ?? this.book.statuses[0];
    const normal = this.book.priorities.find((x) => x.is_default) ?? this.book.priorities[0];
    const held = this.held(), id = this.cache!.issue + 1;
    const was = {
      id, project: { id: book.id, name: book.name }, tracker: { id: tracker.id, name: tracker.name }, status: { id: first.id, name: first.name, is_closed: first.is_closed },
      priority: { id: normal.id, name: normal.name }, author: this.me(who), subject: "", description: "", start_date: this.today(), due_date: null, done_ratio: 0,
      is_private: false, estimated_hours: null, total_estimated_hours: null, custom_fields: book.issue_custom_fields.map((c: Named) => ({ id: c.id, name: c.name, value: null })),
      created_on: now, updated_on: now, closed_on: null as string | null,
    };
    const { json } = this.changed(was, ident, said);
    if (!json.subject) throw new No(422, "Subject cannot be blank");
    if (json.status.is_closed) json.closed_on = now;
    const m = TICKET.exec(this.ticketOf(json));
    if (!m || m[1] !== p.prefix) throw new No(422, `Ticket must be ${p.prefix}- and a number`);
    this.tied(null, json);
    // two sessions at once: the second is set aside on the shelf, beside the first, until its tool has seen it and moves on
    const taken = [...held.values()].some((h) => this.ticketOf(h.json) === this.ticketOf(json))
      || !!this.px.numbered(this.mirror.spaces().get(ident)!.id, Number(m[2]), kindName(tracker.name));
    if (taken) this.mirror.setAside(json as Issue, this.ticketOf(json), ident); else this.take([json, p]);
    this.cache = null;
    return { code: 201, json: { issue: this.find(id).json } };
  }

  private take(...all: [Any, (typeof PROJECTS)[number]][]) { this.mirror.take(...(all as [Issue, (typeof PROJECTS)[number]][])); }

  private change(h: Held, said: Any, who: Person): Answer {
    const { json, details } = this.changed(h.json, h.project.ident, said), notes = text(said.notes);
    // T-896: a lane adds a reason only the user merges it, and never takes one away
    const only = (j: Any) => text(j.custom_fields.find((f: Any) => f.name === "Needs approval")?.value);
    if (!only(json).startsWith(only(h.json)) && actorOf(this.me(who)).startsWith("lane:")) throw new No(403, "Only the user takes back that it needs them");
    if (!details.length && !notes.trim()) return { code: 204 };
    this.tied(h.json, json);
    // never in the second of the ticket's last change, so what was said first is always read first
    const now = [this.now(), clean(new Date(Date.parse(h.json.updated_on) + 1000))].sort()[1];
    json.updated_on = now;
    if (json.status.is_closed && !h.json.status.is_closed) json.closed_on = now;
    const journal = { id: this.nextJournal(), user: this.me(who), notes, created_on: now, private_notes: false, details };
    if (h.item) {
      if (this.ticketOf(json) !== this.ticketOf(h.json)) throw new No(422, "A ticket keeps its number");
      this.take([{ ...json, journals: [journal] }, h.project], ...this.finishedWhole(h, json, who, now));
    } else {
      const ticket = this.ticketOf(json), old = this.shelf(json.id);
      if (!ticket) throw new No(422, "A ticket keeps a number");
      this.mirror.setAside({ ...json, journals: [...(old.journals ?? []), journal], relations: old.relations ?? [] } as Issue, ticket, h.project.ident);
    }
    this.cache = null;
    return { code: 204 };
  }

  /** The note written at `at` that begins with `starts`, if `who` may change it: a lane its own, the sessions' key anyone's. */
  private written(h: Held, said: Any, who: Person) {
    if (!h.item || typeof said.at !== "string" || typeof said.starts !== "string" || said.starts.trim().length < 3) throw new No(422, "at and starts are needed: when the note was written, and how it begins");
    const found = this.px.notes(h.item.id).filter((n) => n.at === said.at && n.text.startsWith(said.starts));
    if (found.length !== 1) throw new No(422, `${found.length} notes were written then that begin so`);
    const me = actorOf(this.me(who));
    if (me !== "sessions" && found[0].actor !== me) throw new No(403, "That is another's note");
    return { item: h.item.id, note: found[0], me };
  }
  /** the ticket marked changed, so what copies it copies it again */
  private touched(h: Held) { this.take([{ ...h.json, updated_on: [this.now(), clean(new Date(Date.parse(h.json.updated_on) + 1000))].sort()[1] }, h.project]); }

  /** A note taken back for good (PRAXIS's removeNote), which Redmine's API has no words for: the one written at `at` that begins
   *  with `starts`. A lane takes back its own; the sessions' key, anyone's. The ticket is marked changed, so what copies it copies it again. */
  private unsay(h: Held, said: Any, who: Person): Answer {
    const { note, me } = this.written(h, said, who);
    this.px.transaction(() => { this.px.removeNote(note.id, { actor: me }); this.touched(h); });
    this.cache = null;
    return { code: 204 };
  }

  /** T-906: a note reworded, which Redmine's API has no words for either: the one written at `at` that begins with `starts` says
   *  `text` instead. It keeps its writer and its time, so it keeps its place; its old words go as a note taken back goes, from every
   *  replica that learns of it. Who may: as unsay. */
  private resay(h: Held, said: Any, who: Person): Answer {
    if (typeof said.text !== "string" || !said.text.trim()) throw new No(422, "text is needed: the note's new words");
    const { item, note, me } = this.written(h, said, who);
    if (note.text === said.text) return { code: 204 };
    this.px.transaction(() => {
      this.px.removeNote(note.id, { actor: me });
      this.px.note(item, said.text, { at: note.at!, actor: note.actor });
      this.touched(h);
    });
    this.cache = null;
    return { code: 204 };
  }

  private relate(a: Held, said: Any, who: Person): Answer {
    const b = said && this.held().get(Number(said.issue_to_id));
    if (!b || !a.item || !b.item || a === b) throw new No(422, "Related issue is invalid");
    const type = said.relation_type ?? "relates";
    if (!["relates", "blocks", "precedes"].includes(type)) throw new No(422, `relation_type ${type} is not known here`);
    const weaker = this.outsaid(a, type, b);
    const relation = { id: 0, issue_id: a.json.id, issue_to_id: b.json.id, relation_type: type, delay: type === "precedes" ? 0 : null };
    const back = (t: string) => t === "blocks" ? "blocked" : t === "precedes" ? "follows" : t;
    const entry = (gone: string[], name: string, to: number) => ({ id: this.nextJournal(), user: this.me(who), notes: "", created_on: this.now(), private_notes: false,
      details: [...gone.map((n) => ({ property: "relation", name: n, old_value: String(to), new_value: null })), { property: "relation", name, old_value: null, new_value: String(to) }] });
    const was = weaker.map((l) => l.type === "follows" ? "precedes" : l.type);
    const from = entry(was, type, b.json.id), to = entry(was.map(back), back(type), a.json.id);
    this.px.transaction(() => {
      for (const l of weaker) this.px.unlink(l.id, { actor: actorOf(this.me(who)) });
      this.take([{ ...a.json, journals: [from], relations: [relation] }, a.project], [{ ...b.json, journals: [to] }, b.project]);
    });
    this.cache = null;
    return { code: 201, json: { relation } };
  }

  /** the links between two tickets, whichever way round; without `made-from`, which says where one came from and stands beside any other */
  private between(a: Item, b: Item, made = false) {
    return [...this.px.links(a.id).filter((l) => l.to === b.id), ...this.px.links(b.id).filter((l) => l.to === a.id)].filter((l) => made || l.type !== "made-from");
  }

  /** E-186: a pair keeps the strongest of relates, precedes and blocks, as each says all the one before it does. The weaker links a new
   *  one takes the place of; refused when what is there says as much, or when tickets would wait on each other. */
  private outsaid(a: Held, type: string, b: Held) {
    const ladder = ["relates", "precedes", "blocks"], old = this.between(a.item!, b.item!), id = (item: string) => this.px.item(item)?.handle ?? "a ticket";
    for (const l of old) {
      const kind = l.type === "follows" ? "precedes" : l.type, first = l.type === "follows" ? l.to : l.item, second = l.type === "follows" ? l.item : l.to;
      const said = `${id(first)} ${kind === "relates" ? "is related to" : kind === "blocks" ? "blocks" : "comes before"} ${id(second)} already`;
      if (ladder.indexOf(type) <= ladder.indexOf(kind)) throw new No(422, said);
      if (kind !== "relates" && first !== a.item!.id) throw new No(422, `${said}: unlink them first`);
    }
    if (type === "blocks") {
      const seen = new Set<string>(), next = [b.item!.id];
      for (let at = next.pop(); at; at = next.pop()) {
        if (at === a.item!.id) throw new No(422, `${id(at)} waits for ${id(b.item!.id)} already: they would wait on each other`);
        if (!seen.has(at)) { seen.add(at); next.push(...this.px.links(at, "blocks").map((l) => l.to)); }
      }
    }
    return old;
  }

  /** T-897: the link between two tickets taken away, whichever way round, and `made-from` only when it is all there is; Redmine's API asks for an id, and ours have none */
  private unrelate(a: Held, said: Any, who: Person): Answer {
    const b = said && this.held().get(Number(said.issue_to_id));
    if (!b || !a.item || !b.item) throw new No(422, "Related issue is invalid");
    const plain = this.between(a.item, b.item), gone = plain.length ? plain : this.between(a.item, b.item, true);
    if (!gone.length) throw new No(404, "They are not related");
    const entry = (name: string, to: number) => ({ id: this.nextJournal(), user: this.me(who), notes: "", created_on: this.now(), private_notes: false, details: [{ property: "relation", name, old_value: String(to), new_value: null }] });
    this.px.transaction(() => {
      for (const l of gone) this.px.unlink(l.id, { actor: actorOf(this.me(who)) });
      this.take([{ ...a.json, journals: [entry(gone[0].type, b.json.id)] }, a.project], [{ ...b.json, journals: [entry(gone[0].type, a.json.id)] }, b.project]);
    });
    this.cache = null;
    return { code: 204 };
  }

  private version(ident: string, said: Any): Answer {
    const known = ["name", "status", "sharing", "due_date", "description"];
    if (!said || typeof said !== "object" || Object.keys(said).some((k) => !known.includes(k))) throw new No(422, "version is not one");
    const name = text(said.name).trim(), all = this.kept(this.px, SHELF, "cycle");
    if (!name || name.length > 60) throw new No(422, "Name cannot be blank");
    if (this.versions(ident).some((v) => v.name === name)) throw new No(422, "Name has already been taken");
    if (!blank(said.due_date) && !/^\d{4}-\d\d-\d\d$/.test(String(said.due_date))) throw new No(422, "due_date is not a day");
    const book = this.book.projects[ident], now = this.now();
    const version = { id: Math.max(OURS, this.book.floor.version, ...all.map((x) => Number(x.fields.redmine))) + 1, project: { id: book.id, name: book.name }, name,
      description: text(said.description), status: said.status ?? "open", due_date: said.due_date ?? null, sharing: said.sharing ?? "none", wiki_page_title: null, created_on: now, updated_on: now };
    this.mirror.cycle(version, ident);
    this.cache = null;
    return { code: 201, json: { version } };
  }

  private account(said: Any, who: Person): Answer {
    if (!said || Object.keys(said).some((k) => k !== "custom_fields") || !Array.isArray(said.custom_fields)) throw new No(422, "only a person's own fields change here");
    const fields = who.custom_fields.map((f) => ({ ...f }));
    for (const c of said.custom_fields as Any[]) {
      const f = fields.find((x) => String(x.id) === String(c?.id));
      if (!f || !["Daemon", "Daemon sprite"].includes(f.name) || typeof c.value !== "string" || c.value.length > 500) throw new No(422, "that field does not change here");
      f.value = c.value;
    }
    who.custom_fields = fields;
    this.o.save?.(this.book);
    return { code: 204 };
  }
}
