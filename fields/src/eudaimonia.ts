// What Fields knows of the company, read from EUDAIMONIA as the person asking: their own sign-in cookie is passed on, so
// EUDAIMONIA decides what they may see (a lane's working memory, the Fields). Fields keeps no accounts and no copy.
export type Account = { id: string; name: string; kind: string; admin: boolean;
                        /** E-78: admin, contributor, observer or host */ level?: string | null };
export type Ticket = { id: string; title: string; status: string };
export type Engineer = { lane: string; species: number; name: string; field: string; presence: { state: string; seen: string | null } | null;
                         /** from THE COMPANY's log; only an admin may read it */ role?: string; navigator?: string;
                         working: Ticket[]; open: number };
export type Records = { working: Ticket[]; next: Ticket[]; waiting: Ticket[]; done: Ticket[];
                        history: { ticket: string; title: string; text: string }[]; mind: string[] };

export class Unreachable extends Error {}

/** C-767: what the project lead's texts come by, in a cookie's place. EUDAIMONIA says whose it is, and what it may read. */
const TEXT = "text:";
export const byText = (key: string) => TEXT + key;
export const isText = (who: string | null) => !!who?.startsWith(TEXT);

export class Eudaimonia {
  private readonly url: string;
  private readonly fetch: typeof fetch;
  constructor(url: string, f: typeof fetch = fetch) { this.url = url.replace(/\/+$/, ""); this.fetch = f; }

  raw(path: string, cookie?: string): Promise<Response> {
    return this.fetch(this.url + path, { headers: !cookie ? {} : isText(cookie) ? { "X-Text-Key": cookie.slice(TEXT.length) } : { cookie: `eudaimonia=${encodeURIComponent(cookie)}` }, signal: AbortSignal.timeout(15_000) })
      .catch(() => { throw new Unreachable("EUDAIMONIA isn't answering, and Fields reads the daemons' work from it."); });
  }
  private async get(path: string, cookie: string): Promise<any> {
    const r = await this.raw(path, cookie);
    if (!r.ok) throw new Unreachable(`EUDAIMONIA answered ${r.status}.`);
    return r.json();
  }

  /** whose cookie this is, or null: a person, with a password already changed from the first. A HOST or a guest (E-127) is a visitor here. */
  async who(cookie: string | null): Promise<Account | null> {
    if (!cookie) return null;
    const r = await this.raw("/api/me", cookie);
    if (isText(cookie) && r.status === 401) return null;
    if (!r.ok) throw new Unreachable(`EUDAIMONIA answered ${r.status}.`);
    const j = (await r.json()) as any;
    return j.account && !j.limited && j.account.kind === "person" && j.account.level !== "host" && j.account.level !== "guest" && !j.account.host ? j.account : null;
  }

  /** every lane with a daemon, in its Field. Only an admin may read the Fields; anyone else sees one group. */
  async roster(cookie: string): Promise<Engineer[]> {
    const fieldOf = new Map<string, string>();
    const ours = (path: string): Promise<any> => this.raw(path, cookie).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    const [{ board, why }, company, log] = await Promise.all([this.get("/api/board", cookie), ours("/api/company"), ours("/api/company/log")]);
    if (!board) throw new Unreachable(why ?? "EUDAIMONIA has no tickets to read.");
    for (const f of company?.fields ?? []) for (const l of f.lanes) fieldOf.set(l, f.name);
    return board.lanes.filter((l: any) => l.daemon != null).map((l: any): Engineer => ({ lane: l.lane, species: l.daemon,
      name: l.daemonName ?? l.lane, field: fieldOf.get(l.lane) ?? "Engineering", presence: l.presence ?? null,
      role: log?.daemons?.find((d: any) => d.lane === l.lane)?.role, navigator: company?.navigator?.holder?.name, working: l.working ?? [], open: l.open ?? 0 }));
  }

  async records(lane: string, cookie: string): Promise<Records> {
    const { lane: l } = await this.get(`/api/lane/${encodeURIComponent(lane)}`, cookie);
    const mind = (l.mind ?? []).map((m: any) => (typeof m === "string" ? m : m.text ?? m.words ?? "")).filter(Boolean);
    return { working: l.working ?? [], next: l.next ?? [], waiting: l.waiting ?? [], done: l.done ?? [], history: l.history ?? [], mind };
  }
}
