// E-10: the tickets in EUDAIMONIA -- every space PRAXIS holds, as a list, a board and a roadmap, a ticket's page with its
// whole history, and editing (companion docs/PROJECTS.md 10; the user, 2026-11-22: "a priority to build and integrate").
// Redmine is still the source of the mirrored spaces (T-, C-, E-, B-) until the cut-over (E-11), so those read here and
// change in Redmine; a space made here is the site's own, and changes here: each change an event in PRAXIS, written as
// the account that made it (an agent by its key), then given to the always-on replica on roverbyteseer (replica.ts).
import { px, type Item, type Praxis, type Space } from "./praxis.ts";
import { Refused } from "./accounts.ts";
import { MIRROR } from "./mirror.ts";
import { MIRRORED, QUEUE } from "./redmine.ts";
import { STAGE_PREFIX } from "./theoria.ts";
import { closedStates, FORM_NAME, INITIATIVE, INITIATIVE_CLOSED, INITIATIVE_FIELDS, initiativePrefix, kindName, stateName, withInitiatives,
         workForm } from "./work.ts";

/** the prefixes the mirror keeps for Redmine's four projects: a space of the site's own takes another */
export const MIRRORED_PREFIXES = new Set(MIRRORED);
/** what a space of the site's own is made from: the WORK form, with Redmine's trackers and statuses, so the cut-over
 *  (E-11) reads both kinds of space alike */
export function ownForm(prefix?: string) {
  const f = workForm({
    trackers: ["Job", "Bug"],
    statuses: [{ name: "Ready", closed: false }, { name: "In progress", closed: false }, { name: "Blocked", closed: false },
               { name: "Needs decision", closed: false }, { name: "Deferred", closed: false }, { name: "Closed", closed: true },
               { name: "Superseded", closed: true }],
    fields: ["Order", "Blocked on", "See", "From", "Branch", "Commits"],
  });
  return prefix ? withInitiatives(f, prefix) : f;   // INITIATIVES (2026-12-13): every space made here has them
}
/** the fields a person or an agent may set on a ticket of the site's own (the rest are the mirror's bookkeeping) */
export const EDITABLE = ["title", "description", "lane", "priority", "order", "blocked_on", "see", "from", "branch", "commits"] as const;
export const PRIORITIES = ["Low", "Normal", "High", "Urgent"];
const TITLE_MOST = 200, TEXT_MOST = 20_000;

/** E-50: how near a state is to being picked up (T-650), or null when it is not waiting for that */
const NEAR = new Map(QUEUE.map((name, i) => [stateName(name), i]));

export type Row = { id: string; title: string; kind: string; state: string; status: string; phase: string; closed: boolean;
                    lane: string | null; priority: string | null; order: number | null; queue: number | null; updated: string; closedAt: string | null; by: string };
export type SpaceView = { id: string; prefix: string; title: string; mirrored: boolean; reach: string; made: string; by: string;
                          kinds: { name: string; title: string }[];
                          states: { name: string; title: string; phase: string; closed: boolean }[];
                          open: number; closed: number; working: number;
                          /** INITIATIVES: how many it has, and whether it can have them (none in a mirrored space before the cut-over) */
                          initiatives: number; hasInitiatives: boolean };
/** INITIATIVES: one as its list shows it, with how far its tickets have come */
export type InitiativeRow = { id: string; title: string; state: string; status: string; phase: string; closed: boolean;
                              owner: string | null; target: string | null; outcome: string; tickets: number; done: number; updated: string; by: string };

/** an actor as a page shows it: an account by its name, a lane by its own, the mirror as Redmine */
export function actorName(a: string): string {
  if (a.startsWith("person:") || a.startsWith("agent:")) return a.slice(a.indexOf(":") + 1);
  if (a.startsWith("lane:")) return a.slice(5);
  if (a === MIRROR) return "Redmine";
  if (a === "sessions") return "a session";
  if (a === "keeper") return "the keeper";
  return a.startsWith("redmine:") ? "a person" : a;
}
/** an item's notes in the order they were written: a note brought in or reworded (T-906) keeps its own time, so its place */
const noted = (p: Praxis, item: string) => p.notes(item).map((n) => ({ at: n.at ?? px.hlcIso(n.hlc), by: actorName(n.actor), text: n.text }))
  .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
/** who an account writes as */
export const actorOf = (account: { kind: string; name: string }) => `${account.kind === "person" ? "person" : "agent"}:${account.name}`;

const text = (v: unknown) => (v == null ? "" : String(v));

/** a space of tickets: never a tenancy, whatever its form is called */
const isWork = (s: Space) => s.form?.name === FORM_NAME && !s.form.tenancy;
/** E-80: the state in which a ticket waits on whoever made it */
const WAITS = "needs-decision";

export class Spaces {
  readonly px: Praxis;
  /** called after every change made here: the change goes to the always-on replica */
  private readonly changed: () => void;
  constructor(p: Praxis, o: { changed?: () => void } = {}) { this.px = p; this.changed = o.changed ?? (() => {}); }

  mirrored(s: Space) { return s.maker === MIRROR && MIRRORED_PREFIXES.has(s.prefix); }

  /** every WORK space, the mirrored ones first; one of the site's own is shown to anyone only when it is public */
  list(signedIn: boolean): SpaceView[] {
    return this.px.spaces().filter((s) => !s.archived && isWork(s) && s.home === s.id)
      .filter((s) => this.mirrored(s) || signedIn || s.reach === "public")
      .sort((a, b) => Number(this.mirrored(b)) - Number(this.mirrored(a)) || a.made.localeCompare(b.made))
      .map((s) => this.view(s));
  }

  /** a space by its prefix, if this reader may see it */
  space(prefix: string, signedIn: boolean): Space {
    const s = this.px.spaces().find((x) => x.prefix === prefix && isWork(x) && !x.archived);
    if (!s || !(this.mirrored(s) || signedIn || s.reach === "public")) throw new Refused(`No space ${prefix} here.`, 404);
    return s;
  }

  view(s: Space): SpaceView {
    const rows = this.rows(s), closed = closedStates(s.form);
    const states = new Map<string, { name: string; title: string; phase: string; closed: boolean }>();
    for (const [name, k] of Object.entries(s.form?.kinds ?? {})) for (const st of k.states)
      if (name !== INITIATIVE && !states.has(st.name)) states.set(st.name, { name: st.name, title: st.title ?? st.name, phase: st.phase, closed: closed.has(st.name) });
    return {
      id: s.id, prefix: s.prefix, title: s.title, mirrored: this.mirrored(s), reach: s.reach, made: s.made, by: actorName(s.maker),
      kinds: Object.entries(s.form?.kinds ?? {}).filter(([name]) => name !== INITIATIVE).map(([name, k]) => ({ name, title: k.title })),
      states: [...states.values()],
      open: rows.filter((r) => !r.closed).length, closed: rows.filter((r) => r.closed).length,
      working: rows.filter((r) => !r.closed && r.state === "in-progress").length,
      initiatives: this.px.items(s.id, { kind: INITIATIVE, archived: false }).length, hasInitiatives: !this.mirrored(s),
    };
  }

  /** a space's tickets as rows: what the list, the board and the roadmap are drawn from */
  rows(s: Space): Row[] {
    const closed = closedStates(s.form);
    // the last time each ticket moved, and each one's last move of state, from the log (the mirror's carry Redmine's own)
    const last = new Map<string, string>(), moved = new Map<string, string>();
    for (const r of this.px.db.prepare("SELECT item, MAX(hlc) AS h FROM px_events WHERE space = ? GROUP BY item").all(s.id) as { item: string; h: string }[])
      last.set(r.item, r.h);
    for (const r of this.px.db.prepare("SELECT item, MAX(hlc) AS h FROM px_events WHERE space = ? AND op = 'state' GROUP BY item").all(s.id) as { item: string; h: string }[])
      moved.set(r.item, r.h);
    return this.px.items(s.id, { archived: false }).filter((it) => it.kind !== INITIATIVE)   // the tickets alone
      .map((it) => this.row(s, it, closed, last.get(it.id), moved.get(it.id)));
  }

  /** INITIATIVES: a space's, the active first, then proposed, paused, done and dropped; each with its tickets counted */
  initiatives(s: Space): InitiativeRow[] {
    const closed = closedStates(s.form), order = ["active", "proposed", "paused", "done", "dropped"];
    const all = this.px.items(s.id, { archived: false });
    return all.filter((it) => it.kind === INITIATIVE).map((it) => {
      const under = all.filter((t) => t.parent === it.id && t.kind !== INITIATIVE);
      const st = s.form?.kinds[INITIATIVE]?.states.find((x) => x.name === it.state);
      const last = (this.px.db.prepare("SELECT MAX(hlc) AS h FROM px_events WHERE item = ?").get(it.id) as { h: string | null }).h;
      return { id: it.handle, title: it.title, state: it.state ?? "", status: st?.title ?? it.state ?? "", phase: it.phase ?? "open",
               closed: INITIATIVE_CLOSED.includes(it.state ?? ""), owner: text(it.fields.owner) || null, target: text(it.fields.target) || null,
               outcome: text(it.fields.outcome), tickets: under.length, done: under.filter((t) => closed.has(t.state ?? "")).length,
               updated: last ? px.hlcIso(last) : it.made, by: actorName(text(it.fields.author) || it.maker) };
    }).sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state) || b.updated.localeCompare(a.updated));
  }

  /** a handle's space and item: T-581 a ticket, HOMEI-2 an initiative of HOME (numbered on their own) */
  private locate(handle: string, signedIn: boolean): { s: Space; it: Item } {
    const m = /^([A-Z][A-Z0-9]{0,9})-(\d{1,6})$/.exec(handle);
    if (!m) throw new Refused(`No ticket ${handle} here.`, 404);
    const n = Number(m[2]), work = (prefix: string) => this.px.spaces().find((x) => x.prefix === prefix && isWork(x) && !x.archived);
    let it: Item | null = null, s: Space;
    if (work(m[1])) { s = this.space(m[1], signedIn); it = this.px.numbered(s.id, n); }
    else {
      const base = m[1].endsWith("I") ? work(m[1].slice(0, -1)) : undefined;
      if (!base?.form?.kinds[INITIATIVE]) throw new Refused(`No ticket ${handle} here.`, 404);
      s = this.space(base.prefix, signedIn); it = this.px.numbered(s.id, n, INITIATIVE);
    }
    if (!it || it.archived) throw new Refused(`No ticket ${handle} here.`, 404);
    return { s, it };
  }

  private row(s: Space, it: Item, closed: Set<string>, last?: string, moved?: string): Row {
    const st = s.form?.kinds[it.kind]?.states.find((x) => x.name === it.state);
    const isClosed = closed.has(it.state ?? "");
    const order = it.fields.order;
    return {
      id: it.handle, title: it.title, kind: it.kind, state: it.state ?? "", status: st?.title ?? it.state ?? "", phase: it.phase ?? "open",
      closed: isClosed, lane: typeof it.fields.lane === "string" && it.fields.lane ? it.fields.lane : null,
      priority: typeof it.fields.priority === "string" ? it.fields.priority : null,
      order: typeof order === "number" && Number.isFinite(order) ? order : null,
      queue: NEAR.get(it.state ?? "") ?? null,
      updated: typeof it.fields.updated === "string" ? it.fields.updated : last ? px.hlcIso(last) : it.made,
      closedAt: !isClosed ? null : typeof it.fields.closed === "string" ? it.fields.closed : moved ? px.hlcIso(moved) : null,
      by: actorName(text(it.fields.author) || it.maker),
    };
  }

  /** one ticket by its handle (T-581, W-3): every field, every note, its links and its history */
  item(handle: string, signedIn: boolean) {
    const { s, it } = this.locate(handle, signedIn);
    const kind = s.form?.kinds[it.kind];
    if (it.kind === INITIATIVE) throw new Refused(`${handle} is an initiative.`, 404);
    const row = this.rows(s).find((r) => r.id === it.handle)!;
    const parent = it.parent ? this.px.item(it.parent) : null;
    const handleOf = (id: string) => this.px.item(id)?.handle ?? null;
    const fields = Object.entries(kind?.fields ?? {})
      // what the head shows already, and the TODO mirror's bookkeeping, are not shown again
      .filter(([k]) => !["description", "redmine", "opened", "updated", "closed", "author", "tracker", "lane", "band", "field", "priority", "order",
                         "ticket", "run", "start", "shown_as", "extra_cells", "row_tail", "cf_state", "waystep_of", "duplicate_of", "tests"].includes(k))
      .map(([k, f]) => ({ key: k, name: f.title ?? k, value: text(it.fields[k]) }));
    return {
      ...row, space: s.prefix, spaceTitle: s.title, mirrored: this.mirrored(s), description: text(it.fields.description),
      initiative: parent && parent.kind === INITIATIVE && !parent.archived ? { id: parent.handle, title: parent.title } : null,
      initiatives: this.mirrored(s) ? [] : this.initiatives(s).filter((x) => !x.closed || x.id === parent?.handle).map((x) => ({ id: x.id, title: x.title })),
      redmine: typeof it.fields.redmine === "number" ? it.fields.redmine : null,
      opened: text(it.fields.opened) || it.made,
      fields, states: kind?.states.map((x) => ({ name: x.name, title: x.title ?? x.name })) ?? [],
      notes: noted(this.px, it.id),
      links: [...this.px.links(it.id).filter((l) => l.type !== "check" && l.type !== "tag")
                .map((l) => ({ type: l.type, to: handleOf(l.to), toward: true })),
              ...this.px.linksTo(it.id).map((l) => ({ type: l.type, to: handleOf(l.item), toward: false }))]
        .filter((l) => l.to),
      history: this.px.log(it.id).filter((e) => e.op !== "note").map((e) => ({ at: px.hlcIso(e.hlc), by: actorName(e.actor), what: this.said(s, e) }))
        .filter((h) => h.what),
      arete: this.px.ledger(s.id).filter((e) => e.item === it.id && !e.back).reduce((a, e) => a + (e.op === "award" ? e.points : -e.points), 0),
    };
  }

  /** what a handle's page shows: a ticket whole, or (INITIATIVES) an initiative whole */
  page(handle: string, signedIn: boolean) {
    const { s, it } = this.locate(handle, signedIn);
    return it.kind === INITIATIVE ? this.initiative(s, it) : this.item(handle, signedIn);
  }

  /** INITIATIVES: one whole -- its blocks, its tickets, its notes and its history */
  private initiative(s: Space, it: Item) {
    const row = this.initiatives(s).find((r) => r.id === it.handle)!;
    const tickets = this.rows(s).filter((r) => this.px.numbered(s.id, Number(r.id.split("-")[1]))?.parent === it.id);
    return {
      ...row, kind: INITIATIVE, space: s.prefix, spaceTitle: s.title, mirrored: this.mirrored(s),
      outcome: text(it.fields.outcome), why: text(it.fields.why), description: text(it.fields.description), measures: text(it.fields.measures),
      opened: it.made, states: s.form?.kinds[INITIATIVE]?.states.map((x) => ({ name: x.name, title: x.title ?? x.name })) ?? [],
      ticketRows: tickets,
      notes: noted(this.px, it.id),
      history: this.px.log(it.id).filter((e) => e.op !== "note").map((e) => ({ at: px.hlcIso(e.hlc), by: actorName(e.actor), what: this.said(s, e) }))
        .filter((h) => h.what),
    };
  }

  /** one event in words, for a ticket's history (DRAFT) */
  private said(s: Space, e: { op: string; field?: string; value?: unknown }): string {
    const v = e.value as Record<string, unknown> | string | number | null | undefined;
    const titleOf = (f: string) => Object.values(s.form?.kinds ?? {}).map((k) => k.fields?.[f]?.title).find(Boolean) ?? f;
    switch (e.op) {
      case "make": return "made it";
      case "state": return `moved it to ${Object.values(s.form?.kinds ?? {}).flatMap((k) => k.states).find((x) => x.name === v)?.title ?? v}`;
      case "set": {
        if (!e.field || e.field.startsWith("handle") || ["updated", "redmine", "opened", "start", "author", "tracker"].includes(e.field)) return "";
        const val = v && typeof v === "object" && "text" in v ? String(v.text) : v == null || v === "" ? "nothing" : String(v);
        return e.field === "description" ? "rewrote its description" : `set ${titleOf(e.field).toLowerCase()} to ${val.length > 80 ? val.slice(0, 80) + "…" : val}`;
      }
      case "link": return `linked it (${(v as { type?: string })?.type ?? "a link"})`;
      case "unlink": return "took a link away";
      case "award": return (v as { back?: boolean })?.back ? "its ARETE taken back" : `paid ${(v as { points?: number })?.points ?? 0} ARETE`;
      case "archive": return v ? "archived it" : "brought it back";
      default: return "";
    }
  }

  // ---- changes: only to a space of the site's own --------------------------------------------------------------------

  private own(prefix: string): Space {
    const s = this.space(prefix, true);
    if (this.mirrored(s)) throw new Refused(`${s.title} is the channels' own: its tickets are changed with DAEMONS' tools/tickets.py.`, 409);
    return s;
  }

  /** a space of the site's own: its title, its prefix (two to six capitals, none of Redmine's), whether it is public */
  makeSpace(by: string, o: Record<string, unknown>): SpaceView {
    const title = text(o.title).trim(), prefix = text(o.prefix).trim().toUpperCase();
    if (!title || title.length > 60) throw new Refused("A space needs a title, at most sixty letters.");
    if (!/^[A-Z][A-Z0-9]{1,5}$/.test(prefix)) throw new Refused("A prefix is two to six capitals or digits, starting with a capital (WORK, LIFE, H2).");
    const taken = (p: string) => MIRRORED_PREFIXES.has(p) || p === STAGE_PREFIX || this.px.spaces().some((s) => s.prefix === p);
    // INITIATIVES: HOME's are HOMEI-1, so neither HOMEI nor (beside HOMEI) HOME may be another space's prefix
    if (taken(prefix) || taken(initiativePrefix(prefix)) || (prefix.endsWith("I") && taken(prefix.slice(0, -1))))
      throw new Refused(`${prefix} is taken.`, 409);
    const reach = o.reach === "public" ? "public" : "home";
    const id = this.px.makeSpace({ title, prefix, form: ownForm(prefix), reach, actor: by });
    this.changed();
    return this.view(this.px.space(id)!);
  }

  /** E-4: may this account choose whether the space is public? Its maker or an admin, and never a mirrored space (those
   *  are THE DASHBOARD's, read by anyone who reaches the site: the user, 2026-11-21) */
  canReach(s: Space, by: string, admin: boolean) { return !this.mirrored(s) && (admin || s.maker === by); }

  /** E-4: a space of the site's own made public -- read by anyone who reaches the site -- or kept to the signed in
   *  (PRAXIS's HOME reach) again. Off unless chosen; its maker or an admin chooses. */
  setReach(by: string, prefix: string, isPublic: boolean, admin: boolean): SpaceView {
    const s = this.own(prefix);
    if (!this.canReach(s, by, admin)) throw new Refused("Only the space's maker or an admin chooses whether it is public.", 403);
    if (isPublic && !admin && this.shared(s)) throw new Refused("It holds tickets other people made, so only an admin makes it public.", 403);   // E-80
    const reach = isPublic ? "public" : "home";
    if (s.reach !== reach) { this.px.setSpace(s.id, "reach", reach, { actor: by }); this.changed(); }
    return this.view(this.px.space(s.id)!);
  }

  /** a new ticket in a space of the site's own, numbered at once (this replica keeps the space) */
  make(by: string, prefix: string, o: Record<string, unknown>): string {
    const s = this.own(prefix);
    const kind = kindName(text(o.kind) || "Job");
    if (!s.form || kind === INITIATIVE || !Object.hasOwn(s.form.kinds, kind)) throw new Refused("A ticket is a Job or a Bug.");
    const fields: Record<string, unknown> = { title: this.title(o.title) };
    for (const f of EDITABLE) if (f !== "title" && o[f] != null && o[f] !== "") fields[f] = this.value(f, o[f]);
    const parent = o.initiative ? this.initiativeIn(s, text(o.initiative)).id : null;
    const id = this.px.make(s.id, kind, fields as { title: string }, { actor: by, parent });
    this.changed();
    return this.px.item(id)!.handle;
  }

  /** E-80: may this account change the ticket? The one who made it, or with `any` -- an admin, the house's agents -- anyone's */
  canChange(handle: string, by: string, any: boolean) {
    try {
      const { s, it } = this.locate(handle, true);
      return !this.mirrored(s) && (any || it.maker === by);
    } catch { return false; }
  }

  /** E-80: the site's own tickets that need a decision, each with who made it */
  waiting(): (Row & { maker: string })[] {
    return this.list(true).filter((v) => !v.mirrored).flatMap((v) => {
      const s = this.px.space(v.id)!;
      return this.rows(s).filter((r) => r.state === WAITS).map((r) => ({ ...r, maker: this.px.numbered(s.id, Number(r.id.split("-")[1]))?.maker ?? "" }));
    });
  }

  /** E-80: a ticket of the site's own deleted: out of every list, its history kept */
  remove(by: string, handle: string, any: boolean) {
    const { it } = this.mine(by, handle, any);
    this.px.archive(it.id, true, { actor: by });
    this.changed();
  }

  /** E-80: does it hold anyone else's ticket? */
  private shared(s: Space) { return this.px.items(s.id, { archived: false }).some((it) => it.maker !== s.maker); }

  private mine(by: string, handle: string, any: boolean) {
    const { s, it } = this.locate(handle, true);
    this.own(s.prefix);
    if (!any && it.maker !== by) throw new Refused(`${handle} is ${it.maker.startsWith("person:") ? "someone else" : actorName(it.maker)}'s: only they or an admin change it.`, 403);
    return { s, it };
  }

  /** a change to a ticket of the site's own: a field set, a state moved into, a note written, or a decision made */
  change(by: string, handle: string, o: Record<string, unknown>, any = false) {
    this.apply(by, handle, o, any);
    return this.item(handle, true);
  }
  /** INITIATIVES: a change to a ticket or an initiative, answered with its page whichever it is */
  alter(by: string, handle: string, o: Record<string, unknown>, any = false) {
    this.apply(by, handle, o, any);
    return this.page(handle, true);
  }

  private apply(by: string, handle: string, o: Record<string, unknown>, any: boolean) {
    const { s, it } = this.mine(by, handle, any);
    const action = text(o.action);
    if (action === "set") {
      const f = text(o.field);
      if (!((it.kind === INITIATIVE ? INITIATIVE_FIELDS : EDITABLE) as readonly string[]).includes(f)) throw new Refused("That field can't be set here.");
      this.px.set(it.id, f, f === "title" ? this.title(o.value) : o.value == null || o.value === "" ? null : this.value(f, o.value), { actor: by });
    } else if (action === "initiative") {   // INITIATIVES: the one a ticket serves, or none
      if (it.kind === INITIATIVE) throw new Refused("An initiative serves no initiative.");
      const to = text(o.value) ? this.initiativeIn(s, text(o.value)).id : null;
      if (to !== it.parent) this.px.move(it.id, to, { actor: by });
    } else if (action === "state") {
      const st = text(o.state);
      if (!s.form?.kinds[it.kind]?.states.some((x) => x.name === st)) throw new Refused("No such state.");
      if (st !== it.state) this.px.state(it.id, st, { actor: by });
    } else if (action === "note") {
      const t = text(o.text).trim();
      if (!t) throw new Refused("A note needs words.");
      if (t.length > TEXT_MOST) throw new Refused("That note is too long.");
      this.px.note(it.id, t, { actor: by });
    } else if (action === "answer") {   // E-80: the decision, and back to work
      const t = text(o.text).trim();
      if (it.state !== WAITS) throw new Refused(`${handle} waits on nobody now.`, 409);
      if (!t) throw new Refused("Write your answer.");
      if (t.length > TEXT_MOST) throw new Refused("That answer is too long.");
      this.px.transaction(() => { this.px.note(it.id, t, { actor: by }); this.px.state(it.id, "in-progress", { actor: by }); });
    } else throw new Refused("No such change.");
    this.changed();
  }

  /** INITIATIVES: a new one in a space of the site's own (the kind given to a space made before them) */
  makeInitiative(by: string, prefix: string, o: Record<string, unknown>): string {
    let s = this.own(prefix);
    if (!s.form?.kinds[INITIATIVE]) { this.px.adopt(s.id, withInitiatives(s.form!, s.prefix), { actor: by }); s = this.px.space(s.id)!; }
    const fields: Record<string, unknown> = { title: this.title(o.title) };
    for (const f of INITIATIVE_FIELDS) if (f !== "title" && o[f] != null && o[f] !== "") fields[f] = this.value(f, o[f]);
    const st = text(o.state);
    if (st) { if (!s.form!.kinds[INITIATIVE].states.some((x) => x.name === st)) throw new Refused("No such state."); fields.state = st; }
    const id = this.px.make(s.id, INITIATIVE, fields as { title: string }, { actor: by });
    this.changed();
    return this.px.item(id)!.handle;
  }

  /** an initiative of this space, by its handle */
  private initiativeIn(s: Space, handle: string): Item {
    const { s: at, it } = this.locate(handle, true);
    if (at.id !== s.id || it.kind !== INITIATIVE) throw new Refused(`${handle} is no initiative of ${s.title}.`);
    return it;
  }

  private title(v: unknown) {
    const t = text(v).trim().replace(/\s+/g, " ");
    if (!t) throw new Refused("A ticket needs a title.");
    if (t.length > TITLE_MOST) throw new Refused("That title is too long.");
    return t;
  }
  private value(f: string, v: unknown): unknown {
    if (f === "order") { const n = Number(v); if (!Number.isFinite(n)) throw new Refused("An order is a number."); return n; }
    if (f === "priority") { const p = text(v); if (!PRIORITIES.includes(p)) throw new Refused(`A priority is ${PRIORITIES.join(", ")}.`); return p; }
    const t = text(v);
    if (t.length > TEXT_MOST) throw new Refused("That is too long.");
    return f === "lane" ? t.trim().toLowerCase() : t;
  }
}

