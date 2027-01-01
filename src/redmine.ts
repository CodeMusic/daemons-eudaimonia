// E-1: THE DASHBOARD's tickets, read from Redmine -- read-only, and for now (the user, 2026-11-21, by multiple choice:
// "sure we can do this now... but very soon I want all our stack"). The bible has the dashboard draw from PRAXIS, with
// Redmine reaching it through the bridge's read-only mirror (companion C-434, E-4); when that is built, this one file is
// what it replaces. Everything else on the page reads the Board below, never Redmine.
//
// It only ever GETs, with the playground lane's key (~/.redmine.env, read by main.ts and never sent to a page or a log).
// What a page is shown is what the TODO mirrors already publish: each ticket's id, title, status, lane, its fields and
// its notes. A minute's cache stands between the page and Redmine, and callers at the same moment share one request.
import { Refused } from "./accounts.ts";
import list from "./statuses.json" with { type: "json" };

export const PROJECTS = [
  { ident: "daemons", name: "DAEMONS", prefix: "T" },
  { ident: "companion", name: "THE COMPANION", prefix: "C" },
  { ident: "eudaimonia", name: "EUDAIMONIA", prefix: "E" },
  { ident: "embodied", name: "DAEMONS EMBODIED", prefix: "B" },   // E-25: BODIES, since 2026-11-25
] as const;
/** the prefixes Redmine's projects give their tickets: T- C- E- B- */
export const MIRRORED = PROJECTS.map((p) => p.prefix) as readonly string[];
export const LANES = ["game", "story", "audio", "art", "app", "hub", "esp32", "pi-zero", "playground", "body", "docs", "ops", "writer", "checker", "plates", "reader", "outward", "inward"] as const;
/** THE EDITORIAL BAND's, named before anybody works them: each is in no Field until an admin seats it (company.ts unseated()) */
export const LATER: readonly string[] = ["checker", "plates", "reader", "outward", "inward"];
/** The fields a ticket's modal shows, in this order (tools/tickets.py's FIELD_NAMES, less its bookkeeping). */
export const SHOWN = ["State", "Blocked on", "Why not yet", "See", "Where", "From", "Commits", "Pull request", "Needs approval", "Branch", "Closed by", "Estimate", "Testing"];
export const TICKET_ID = /^[TCEB]-\d{1,5}$/;
/** E-6, DRAFT: ARETE a lane earns for a ticket it finished, by the ticket's kind (Redmine's tracker), paid once per
 *  close and never taken back for a quiet day -- PRAXIS's rule (companion docs/PROJECTS.md 6) on Redmine's tickets until
 *  the bridge (C-434) brings PRAXIS's own ledger, and these numbers with it. */
export const ARETE_DRAFT: Record<string, number> = { Job: 5, Bug: 3 };
export const ARETE_OTHER = 2;
/** how much each view shows -- the PRAXIS reader (tickets.ts) shows the same */
export const LEDGER_MOST = 25, HISTORY_TICKETS = 10, HISTORY_MOST = 20, DONE_PAGE = 10, WEEK_MS = 7 * 86400 * 1000;
export const NEXT_MOST = 5, DONE_MOST = 3;
const TTL_MS = 60 * 1000, TIMEOUT_MS = 15 * 1000, CLOSED_RECENT = 100;

type Field = { id: number; name: string; value: string | null };
type Issue = {
  id: number; subject: string; description?: string | null; project: { id: number; name: string };
  status: { id: number; name: string }; tracker?: { id: number; name: string }; assigned_to?: { id: number; name: string };
  custom_fields?: Field[]; updated_on: string; closed_on?: string | null; created_on: string;
  journals?: { user: { name: string }; notes?: string | null; created_on: string }[];
};

export type Ticket = { id: string; project: string; title: string; status: string; lane: string | null; order: number | null;
                       updated: string; closed: string | null; /** E-119: where it waits with no lane, by the org's ids (routing.ts) */ band?: string | null; field?: string | null;
                       /** T-880: the goal it serves, by id */ goal?: string | null;
                       /** E-134: the Quest it names, the FRM cycle it is in, and the Revolution whose backlog it waits in */ quest?: string | null; cycle?: string | null; revolution?: string | null;
                       /** T-897: the Challenge it is a Waystep of, the ticket it repeats, the ones it tests together */ stepOf?: string | null; duplicateOf?: string | null; tests?: string | null;
                       estimate?: string | null; testing?: string | null; /** false: its work is counted in its Waysteps, or in its Challenge */ counts?: boolean };
export type Detail = Ticket & { description: string; fields: { name: string; value: string }[];
                                notes: { at: string; by: string; text: string }[] };
export type LaneView = { lane: string; working: Ticket[]; next: Ticket[]; done: Ticket[]; open: number; last: string | null };
/** E-6: what a lane's own page shows -- a daemon employee's profile, work, ARETE and history. */
export type LaneDetail = {
  lane: string; at: string; stale: boolean; since: string | null;
  projects: { ident: string; name: string; open: number; working: number; closed: number }[];
  working: Ticket[]; next: Ticket[]; waiting: Ticket[]; done: Ticket[];
  arete: { total: number; week: number; tickets: number; ledger: (Ticket & { kind: string; points: number })[] };
  history: { at: string; ticket: string; title: string; text: string }[];
};
export type Board = {
  at: string; stale: boolean;
  projects: { ident: string; name: string; open: number; closed: number; working: number }[];
  lanes: LaneView[]; waiting: Ticket[];
};

const field = (i: Issue, name: string) => i.custom_fields?.find((f) => f.name === name)?.value ?? null;
/** "Lane hub" -> hub; anyone else (a session, a person) -> null. */
const laneOf = (name: string | undefined) => (name && /^Lane /.test(name) ? name.slice(5) : null);
/** A journal's author as a page may show it: a lane by its name, the sessions as such, anyone else unnamed. */
const author = (name: string) => laneOf(name) ?? (name === "Claude sessions" ? "a session" : "a person");
const newest = (a: string | null, b: string | null) => (!a ? b : !b ? a : a > b ? a : b);

/** T-650 (DAEMONS FRM/README.md, "A ticket's way"): Redmine's statuses as a lane's page groups them, from the one list
 *  DAEMONS keeps (T-757): src/statuses.json is a copy of its FRM/statuses.json. */
export const STATUSES: { name: string; group: string; phase: string; retired?: boolean }[] = list.statuses;
const grouped = (group: string) => STATUSES.filter((s) => s.group === group).map((s) => s.name);
export const WORKING = grouped("working");
/** waiting to be picked up, nearest first: a lane's NEXT lists them in this order, then by Order */
export const QUEUE = grouped("queued");
const WAITING = grouped("waiting");
/** T-893: a ticket's final states. Finished (Done, once Closed), or set aside for good (Duplicate, Cancelled, once Superseded) */
const FINAL = STATUSES.filter((s) => s.group === "closed");
export const isFinal = (status: string) => FINAL.some((s) => s.name === status);
export const isDone = (status: string) => FINAL.some((s) => s.name === status && s.phase === "done");
export const isSetAside = (status: string) => isFinal(status) && !isDone(status);
/** T-893: what a Done ticket's Testing may say; none of them: not said yet */
export const TESTING = ["Does not require testing", "Testing in progress", "Tested"];
/** T-894: what a ticket's Estimate may be: GAMEPLAN's cards */
export const ESTIMATES: readonly string[] = ["1", "2", "3", "5", "8", "13", "21"];
export const isWorking = (status: string) => WORKING.includes(status);
export const isQueued = (status: string) => QUEUE.includes(status);
export const byQueue = (a: { status: string }, b: { status: string }) => QUEUE.indexOf(a.status) - QUEUE.indexOf(b.status);

/** Waiting on the user: a question put to them (Awaiting Feedback, once Needs decision), or a ticket blocked on them. */
export const waitsOnUser = (status: string, blockedOn: string | null) =>
  WAITING.includes(status) ||
  (status === "Blocked" && /\bthe user\b|\buser's\b/i.test(blockedOn ?? ""));

export class RedmineReader {
  private readonly url: string;
  private readonly key: string;
  private readonly fetch: typeof fetch;
  private readonly now: () => number;
  private projectIds: Map<number, string> | null = null;
  private board_: { at: number; v: Board } | null = null;
  private pending: Promise<Board> | null = null;
  private details = new Map<string, { at: number; v: Detail | null }>();
  private laneUsers: Map<string, number> | null = null;
  private laneViews = new Map<string, { at: number; v: LaneDetail }>();

  constructor(url: string, key: string, o: { fetch?: typeof fetch; now?: () => number } = {}) {
    this.url = url.replace(/\/+$/, ""); this.key = key;
    this.fetch = o.fetch ?? fetch; this.now = o.now ?? (() => Date.now());
  }

  /** Everything the dashboard draws: a minute old at most; when Redmine is away, the last one marked stale. */
  async board(): Promise<Board> {
    if (this.board_ && this.now() - this.board_.at < TTL_MS) return this.board_.v;
    this.pending ??= this.read().then((v) => { this.board_ = { at: this.now(), v }; return v; })
      .catch((e) => {
        if (this.board_) return { ...this.board_.v, stale: true };
        throw e instanceof Refused ? e : new Refused("The tickets can't be read just now.", 503);
      })
      .finally(() => { this.pending = null; });
    return this.pending;
  }

  /** One ticket, by its id (T-465), with its fields and its last notes; null when no project of ours holds it. */
  async ticket(id: string): Promise<Detail | null> {
    if (!TICKET_ID.test(id)) return null;
    const hit = this.details.get(id);
    if (hit && this.now() - hit.at < TTL_MS) return hit.v;
    const ids = await this.projects();
    const found = (await this.get<{ issues: Issue[] }>(`/issues.json?status_id=*&cf_1=${encodeURIComponent(id)}&limit=5`))
      .issues.find((i) => ids.has(i.project.id) && field(i, "Ticket") === id);
    let v: Detail | null = null;
    if (found) {
      const i = (await this.get<{ issue: Issue }>(`/issues/${found.id}.json?include=journals`)).issue;
      v = {
        ...this.ticketOf(i, ids),
        description: i.description ?? "",
        fields: SHOWN.map((name) => ({ name, value: field(i, name) ?? "" })).filter((f) => f.value.trim() && f.value !== "(empty)"),
        notes: (i.journals ?? []).filter((j) => j.notes?.trim()).slice(-5).reverse()
          .map((j) => ({ at: j.created_on, by: author(j.user.name), text: j.notes ?? "" })),
      };
    }
    this.details.set(id, { at: this.now(), v });
    return v;
  }

  /** After an answer (answers.ts): forget what was read of that ticket, and the board, so the next look is fresh. */
  forget(id: string) {
    this.details.delete(id);
    this.board_ = null;
    this.laneViews.clear();
  }

  /** E-6: one lane's page -- everything assigned to its Redmine user, open and closed, its ARETE counted from what it
   *  closed, and its own notes on its latest tickets. A minute's cache, the last one marked stale when Redmine is away. */
  async lane(name: string): Promise<LaneDetail | null> {
    if (!(LANES as readonly string[]).includes(name)) return null;
    const hit = this.laneViews.get(name);
    if (hit && this.now() - hit.at < TTL_MS) return hit.v;
    try {
      const v = await this.readLane(name);
      if (v) this.laneViews.set(name, { at: this.now(), v });
      return v;
    } catch (e) {
      if (hit) return { ...hit.v, stale: true };
      throw e instanceof Refused ? e : new Refused("The tickets can't be read just now.", 503);
    }
  }

  // ---- inside ---------------------------------------------------------------------------------------------------------

  private async read(): Promise<Board> {
    const ids = await this.projects();
    const projects: Board["projects"] = [];
    const open: Ticket[] = [], closed: Ticket[] = [];
    const blockedOn = new Map<string, string | null>();
    for (const p of PROJECTS) {
      const mine: Ticket[] = [];
      for (let offset = 0; ; offset += 100) {
        const r = await this.get<{ issues: Issue[]; total_count: number }>(
          `/issues.json?project_id=${p.ident}&status_id=open&limit=100&offset=${offset}&sort=id`);
        for (const i of r.issues) { const t = this.ticketOf(i, ids); mine.push(t); blockedOn.set(t.id, field(i, "Blocked on")); }
        if (offset + 100 >= r.total_count || !r.issues.length) break;
      }
      const done = await this.get<{ issues: Issue[]; total_count: number }>(
        `/issues.json?project_id=${p.ident}&status_id=closed&sort=closed_on:desc&limit=${CLOSED_RECENT}`);
      closed.push(...done.issues.map((i) => this.ticketOf(i, ids)));
      open.push(...mine);
      projects.push({ ident: p.ident, name: p.name, open: mine.length, closed: done.total_count,
                      working: mine.filter((t) => isWorking(t.status)).length });
    }
    closed.sort((a, b) => (b.closed ?? "").localeCompare(a.closed ?? ""));
    const byOrder = (a: Ticket, b: Ticket) => (a.order ?? 1e9) - (b.order ?? 1e9) || a.id.localeCompare(b.id, "en", { numeric: true });
    const lanes = LANES.map((lane): LaneView => {
      const its = open.filter((t) => t.lane === lane), done = closed.filter((t) => t.lane === lane).slice(0, DONE_MOST);
      return {
        lane,
        working: its.filter((t) => isWorking(t.status)).sort((a, b) => b.updated.localeCompare(a.updated)),
        next: its.filter((t) => isQueued(t.status)).sort((a, b) => byQueue(a, b) || byOrder(a, b)).slice(0, NEXT_MOST),
        done, open: its.length,
        last: [...its.map((t) => t.updated), ...done.map((t) => t.closed)].reduce<string | null>((a, b) => newest(a, b ?? null), null),
      };
    });
    const waiting = open.filter((t) => waitsOnUser(t.status, blockedOn.get(t.id) ?? null))
      .sort((a, b) => b.updated.localeCompare(a.updated));
    return { at: new Date(this.now()).toISOString(), stale: false, projects, lanes, waiting };
  }

  private async readLane(name: string): Promise<LaneDetail | null> {
    const ids = await this.projects(), user = (await this.users()).get(name);
    if (user == null) return null;
    const all = async (status: string, sort: string) => {
      const out: Issue[] = [];
      for (let offset = 0; ; offset += 100) {
        const r = await this.get<{ issues: Issue[]; total_count: number }>(
          `/issues.json?assigned_to_id=${user}&status_id=${status}&sort=${sort}&limit=100&offset=${offset}`);
        out.push(...r.issues.filter((i) => ids.has(i.project.id)));
        if (offset + 100 >= r.total_count || !r.issues.length) break;
      }
      return out;
    };
    const openI = await all("open", "updated_on:desc"), closedI = (await all("closed", "closed_on:desc"))
      .sort((a, b) => (b.closed_on ?? "").localeCompare(a.closed_on ?? ""));
    const open = openI.map((i) => this.ticketOf(i, ids)), closed = closedI.map((i) => this.ticketOf(i, ids));
    const byOrder = (a: Ticket, b: Ticket) => (a.order ?? 1e9) - (b.order ?? 1e9) || a.id.localeCompare(b.id, "en", { numeric: true });
    const pay = (i: Issue) => ARETE_DRAFT[i.tracker?.name ?? ""] ?? ARETE_OTHER;
    const ledger = closedI.map((i) => ({ ...this.ticketOf(i, ids), kind: i.tracker?.name ?? "", points: pay(i) }));
    const weekAgo = new Date(this.now() - WEEK_MS).toISOString();
    // Its own words: the notes it wrote on its latest tickets, newest first.
    const latest = [...openI, ...closedI].sort((a, b) => b.updated_on.localeCompare(a.updated_on)).slice(0, HISTORY_TICKETS);
    const history: LaneDetail["history"] = [];
    for (const i of latest) {
      const full = (await this.get<{ issue: Issue }>(`/issues/${i.id}.json?include=journals`)).issue, t = this.ticketOf(full, ids);
      for (const j of full.journals ?? [])
        if (j.notes?.trim() && laneOf(j.user.name) === name) history.push({ at: j.created_on, ticket: t.id, title: t.title, text: j.notes });
    }
    history.sort((a, b) => b.at.localeCompare(a.at));
    return {
      lane: name, at: new Date(this.now()).toISOString(), stale: false,
      since: [...openI, ...closedI].map((i) => i.created_on).sort()[0] ?? null,
      projects: PROJECTS.map((p) => {
        const mine = (t: Ticket) => t.project === p.ident;
        return { ident: p.ident, name: p.name, open: open.filter(mine).length, closed: closed.filter(mine).length,
                 working: open.filter((t) => mine(t) && isWorking(t.status)).length };
      }).filter((p) => p.open + p.closed),
      working: open.filter((t) => isWorking(t.status)),
      next: open.filter((t) => isQueued(t.status)).sort((a, b) => byQueue(a, b) || byOrder(a, b)),
      waiting: open.filter((t) => !isWorking(t.status) && !isQueued(t.status)),
      done: closed.slice(0, DONE_PAGE),
      arete: { total: ledger.reduce((a, l) => a + l.points, 0), tickets: ledger.length,
               week: ledger.filter((l) => (l.closed ?? "") >= weekAgo).reduce((a, l) => a + l.points, 0),
               ledger: ledger.slice(0, LEDGER_MOST) },
      history: history.slice(0, HISTORY_MOST),
    };
  }

  /** Each lane's Redmine user, from the DAEMONS project's members (a lane's key can read those, not /users). */
  private async users() {
    if (!this.laneUsers) {
      const m = new Map<string, number>();
      const r = await this.get<{ memberships: { user?: { id: number; name: string } }[] }>(`/projects/${PROJECTS[0].ident}/memberships.json?limit=100`);
      for (const x of r.memberships) { const l = laneOf(x.user?.name); if (l && x.user) m.set(l, x.user.id); }
      this.laneUsers = m;
    }
    return this.laneUsers;
  }

  private ticketOf(i: Issue, ids: Map<number, string>): Ticket {
    const id = field(i, "Ticket") ?? `#${i.id}`, order = Number(field(i, "Order"));
    return {
      id, project: ids.get(i.project.id) ?? "", title: i.subject.startsWith(id + " ") ? i.subject.slice(id.length + 1) : i.subject,
      status: i.status.name, lane: laneOf(i.assigned_to?.name), order: Number.isFinite(order) && field(i, "Order") ? order : null,
      updated: i.updated_on, closed: isFinal(i.status.name) ? i.closed_on ?? null : null,   // reopened, it keeps the day it was closed
    };
  }

  /** Redmine's own ids for our four projects, read once. */
  private async projects() {
    if (!this.projectIds) {
      const m = new Map<number, string>();
      for (const p of PROJECTS) m.set((await this.get<{ project: { id: number } }>(`/projects/${p.ident}.json`)).project.id, p.ident);
      this.projectIds = m;
    }
    return this.projectIds;
  }

  /** A GET, and only a GET: there is no other verb in this file. */
  private async get<T>(path: string): Promise<T> {
    let r: Response;
    try {
      r = await this.fetch(this.url + path, { method: "GET", headers: { "X-Redmine-API-Key": this.key, Accept: "application/json" },
                                               signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch {
      throw new Refused("The tickets can't be reached just now.", 503);
    }
    if (!r.ok) throw new Refused(`The tickets answered ${r.status}.`, 502);
    return (await r.json()) as T;
  }
}

/** The address and the playground lane's key, from ~/.redmine.env's lines (KEY=value); null when either is missing. */
export function redmineEnv(text: string, lane = "playground"): { url: string; key: string } | null {
  const env = new Map<string, string>();
  for (const line of text.split("\n")) {
    const m = /^\s*(?:export\s+)?([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && !line.trimStart().startsWith("#")) env.set(m[1], m[2].replace(/^(['"])(.*)\1$/, "$2"));
  }
  const url = env.get("REDMINE_URL"), key = env.get(`REDMINE_KEY_${lane.toUpperCase().replace(/-/g, "_")}`);
  return url && key ? { url, key } : null;
}
