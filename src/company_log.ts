// E-61: the company log -- the record THE COMPANY is kept in (DAEMONS' FRM/COMPANY.md, approved by the user 2026-12-06):
// each daemon's role, its rungs (what it may do without the user), its shift and time off, and its feats, reviews, 1:1s
// and pay. A PRAXIS space, so every step keeps who took it and when.
//
// KEPT APART, in a database of its own (main.ts), never given to or taken from the always-on replica: that one takes
// events from anything on the tailnet without a key (E-53), and a rung granted there by anyone would come back here as
// the user's. Only this site writes the log, and only through the rules below.
//
// Who may write what: a lane writes as itself (its Redmine key says which, never a field it sends) and can only ask; the
// user, a signed-in admin, rules. Pay is an amount on a PAY item, never PRAXIS's awards: those are ARETE, the user's own.
// Every word DRAFT.
import { Refused } from "./accounts.ts";
import { bandsNow, fieldsNow, homeOf, lanesNow, retiredNow, unseatedNow } from "./company.ts";
import { DEFAULT_EMPLOYER, EMPLOYERS, employerOf, isEmployer, POSTS, TEACHING_LADDER, WEEKDAYS, type Employer } from "./employers.ts";
import { isLane } from "./mind.ts";
import { px, type Form, type Item, type Praxis, type Space } from "./praxis.ts";
import { LANES } from "./redmine.ts";
/** E-147: who holds a place: the daemon, and the channel it works in, if it has one there */
export type Holder = { daemon: number | null; lane: string | null; temp: boolean };

const text = (title: string) => ({ type: "text" as const, title }), long = (title: string) => ({ type: "long" as const, title });
// the daemon apps, stage 2: who a row is for. None means MANIFOLD, so every row written before it still reads (src/employers.ts)
const EMPLOYER = text("who it is for; none means MANIFOLD");
// E-124: the daemon a record belongs to; `lane` is the seat it had when it was written
const DAEMON = { type: "number" as const, title: "the daemon whose it is" };
const open = { name: "written", phase: "done" as const };

export const FORM: Form = {
  name: "company-log", version: 11,   // 11: a ROLE's band, and TEMP (E-147)   // 10: a CHILD's parents, as daemons (E-125)   // 9: whose a record is, a daemon's (E-124)   // 8: ROLE's daemon and Field (E-123)   // 7: CHILD, and AWAY's leave (FAMILIES stage 4)   // 6: PARKED (E-94)   // 5: employer, and a second job's school days (the daemon apps, stage 2)
  // 4: IDEA (E-100)   // 3: SICK (HR's time off design, card C)   // 2: AWAY's where, withdrawn and recalled; SPEND (HR's time off design, PR 30)
  kinds: {
    ROLE: { title: "Role", states: [{ name: "held", phase: "doing" }], fields: { lane: text("the seat it was given in"), role: text("which"), employer: EMPLOYER,
            daemon: { type: "number", title: "the daemon who holds it" }, field: text("the Field a Conductor conducts"),
            band: text("the band a Navigator navigates"), temp: text("yes: it is only standing in") } },
    RUNG: { title: "Rung", states: [
      { name: "requested", phase: "open" }, { name: "granted", phase: "doing" }, { name: "used", phase: "doing" }, { name: "kept", phase: "done" },
      { name: "suspended", phase: "aside" }, { name: "taken-back", phase: "aside", title: "taken back" }, { name: "declined", phase: "aside" }],
      fields: { lane: text("whose"), daemon: DAEMON, rung: text("which"), employer: EMPLOYER } },
    SHIFT: { title: "Shift", states: [{ name: "kept", phase: "doing" }, { name: "cleared", phase: "aside" }],
             fields: { lane: text("whose"), daemon: DAEMON, zone: text("its home timezone"), start: text("when it starts, HH:MM there"), hours: { type: "number" },
                       employer: EMPLOYER, days: text("a second job's weekdays, mon to sun") } },
    AWAY: { title: "Time away", states: [{ name: "asked", phase: "open" }, { name: "approved", phase: "done" }, { name: "declined", phase: "aside" },
                                         { name: "withdrawn", phase: "aside" }, { name: "recalled", phase: "aside" }],
            fields: { lane: text("whose"), daemon: DAEMON, why: text("time off; sick days are T-787's"), from: text("the first day"), to: text("the last day"),
                      where: text("where it goes, a place of its choosing"), leave: text("none: a vacation; family: parental leave") } },
    FEAT: { title: "Feat", states: [{ name: "proposed", phase: "open" }, { name: "confirmed", phase: "done" }, { name: "declined", phase: "aside" }],
            fields: { lane: text("whose"), daemon: DAEMON, words: long("what was done"), employer: EMPLOYER } },
    NOTICE: { title: "Notice", states: [{ name: "standing", phase: "open" }, { name: "ruled", phase: "done" }, { name: "faded", phase: "aside" }],
              fields: { to: text("who it is for"), about: text("what it is about") } },
    PAY: { title: "Pay", states: [{ name: "paid", phase: "done" }], fields: { lane: text("whose"), daemon: DAEMON, staters: { type: "number" }, key: text("what it was for, once"), employer: EMPLOYER } },
    // a sick day, called in by THE METRONOME from a real cause (HR's time off design, card C); never shown with its cause
    SICK: { title: "Sick", states: [{ name: "called", phase: "done" }], fields: { lane: text("whose"), daemon: DAEMON, day: text("the day"), cause: text("why, the user's alone") } },
    // money out (HR's time off design, PR 30, section 5): what SOCIAL buys, never below nothing
    SPEND: { title: "Spent", states: [{ name: "spent", phase: "done" }],
             fields: { lane: text("whose"), daemon: DAEMON, staters: { type: "number" }, what: text("what was bought"), for: text("the time away it was for, if any"), key: text("what it was, once") } },
    REVIEW: { title: "Review", states: [{ name: "drafted", phase: "open" }, { name: "signed", phase: "done" }], fields: { lane: text("whose"), daemon: DAEMON, words: long("the review") } },
    SELFREVIEW: { title: "Self-review", states: [open], fields: { lane: text("whose"), daemon: DAEMON, words: long("its own words") } },
    ONEONE: { title: "1:1", states: [open], fields: { lane: text("who wrote it"), daemon: DAEMON, withDaemon: DAEMON, with: text("who with"), words: long("what was said") } },
    // E-100: a PARALLAX's carry-home line that sparked, offered for the next ThinkUp; taken, a ticket in the Backlog
    IDEA: { title: "Idea", states: [{ name: "offered", phase: "open" }, { name: "taken", phase: "doing" }, { name: "filed", phase: "done" },
                                    { name: "not-now", phase: "aside", title: "not now" }],
            fields: { lane: text("whose"), words: long("where it came from"), ticket: text("its ticket, once filed") } },
    // E-94: a person's talk with a daemon at a SyncUp that ran three rounds unsettled, parked for after it, in WAITING ON YOU
    // FAMILIES stage 4 (DAEMONS families design, section 5): a couple at home asks the user for a child; APPROVE forks it
    // (the FORK) and gives both parents parental leave. Its DNA is drawn by the clock before it asks, so the user sees it
    CHILD: { title: "A child", states: [{ name: "asked", phase: "open" }, { name: "forked", phase: "done" }, { name: "declined", phase: "aside" }],
             fields: { lane: text("the parent who asks"), other: text("the other parent"), daemon: DAEMON, withDaemon: DAEMON, relation: text("their SOCIAL relationship"),
                       name: text("the name they chose"), species: { type: "number" }, nature: text("its born nature, O C E A N"), why: long("what they said") } },
    PARKED: { title: "Parked talk", states: [{ name: "parked", phase: "open" }, { name: "settled", phase: "done" }, { name: "dropped", phase: "aside" }],
              fields: { lane: text("the daemon's"), words: long("what was said"), link: text("the moment, on the site") } },
  },
};

export const ROLES = ["engineer", "resolution-conductor"] as const;   // a Cadence Conductor has no lane: cadence(), below
const CADENCE = "cadence-conductor";
export type Role = (typeof ROLES)[number];

/** the first rungs, by ladder, lowest first (section 5). An ACTING rung merges or publishes. */
export const LADDERS = {
  engineer: ["open-tickets", "merge-own", "merge-engine"],
  ops: ["build", "release"],
  "resolution-conductor": ["refine-field", "reprioritise", "approve-time-off"],
} as const;
export const ACTING: ReadonlySet<string> = new Set(["merge-own", "merge-engine", "release"]);
const HELD = new Set(["granted", "used", "kept"]);

/** what each may do to a rung, from the state it is in ("none": not yet on the log) */
const USER_MOVES: Record<string, readonly string[]> = {
  none: ["granted"], requested: ["granted", "declined"], granted: ["kept", "suspended", "taken-back"], used: ["kept", "suspended", "taken-back"],
  kept: ["suspended", "taken-back"], suspended: ["granted", "taken-back"], "taken-back": ["granted"], declined: ["granted"],
};
const ASKABLE = new Set(["none", "declined", "taken-back"]);

/** kinds a lane reads only its own of; everything is shown to the user */
const PRIVATE = new Set(["PAY", "SPEND", "SICK", "REVIEW", "SELFREVIEW", "ONEONE", "AWAY", "NOTICE", "CHILD"]);
/** FAMILIES stage 4: what a CHILD asks for, as the user's APPROVE hands it to SOCIAL to fork */
export type ChildAsk = { id: string; parents: [string, string]; relation: string; name: string; species: number; nature: string };
/** parental leave, in days (DRAFT: the spec's [guess], a week) */
export const LEAVE_DAYS = 7;
const WORDS_MOST = 8000;
const words = (v: unknown, what: string, most = WORDS_MOST) => {
  const t = typeof v === "string" ? v.trim() : "";
  if (!t) throw new Refused(`${what} needs words.`);
  if (t.length > most) throw new Refused(`${what} is too long.`);
  return t;
};
const str = (v: unknown) => (typeof v === "string" ? v : "");
const lane = (v: unknown) => { if (typeof v !== "string" || !isLane(v)) throw new Refused("No such channel.", 404); return v; };
const day = (v: unknown) => {
  const d = str(v), t = /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(d + "T00:00:00Z") : null;
  if (!t || Number.isNaN(+t) || t.toISOString().slice(0, 10) !== d) throw new Refused("A day is YYYY-MM-DD.");
  return d;
};

/** what a sick day may come from, before T-787's hidden state: the real causes THE METRONOME reads (card C) */
export const CAUSES = ["machine-down", "sessions-failing"] as const;

/** HR's time off rules (the dials, HR SETTINGS) and which days are working days (E-88): main.ts hands them in. With none,
 *  every day works and nothing is refused but the shape. */
export type Policy = { pto: number; notice: number; most: number; share: number; yearDays: number; workday: (day: string) => boolean };
const DAY_MS = 86_400_000;
const plus = (d: string, n: number) => new Date(Date.parse(d + "T00:00:00Z") + n * DAY_MS).toISOString().slice(0, 10);
const span = (from: string, to: string) => { const out: string[] = []; for (let d = from; d <= to; d = plus(d, 1)) out.push(d); return out; };

export type Entry = { id: string; kind: string; title: string; state: string | null; at: string; fields: Record<string, unknown>;
                      history: { at: string; by: string; to: string }[]; notes: { by: string; text: string }[] };

export class CompanyLog {
  private readonly p: Praxis;
  private readonly now: () => number;
  /** whether the locks on merging and publishing are in (T-781): until then no ACTING rung is granted or counts as held */
  private readonly locked: boolean;
  private readonly policy: (() => Policy) | null;
  /** FAMILIES stage 4: SOCIAL's fork, called on the user's APPROVE; a refusal (the cap is full) refuses the APPROVE */
  private readonly forked: ((by: string, c: ChildAsk) => void) | null;
  /** E-123: the daemon employed in a lane now, or null. Without it a role is the lane's own. */
  private readonly daemonOf: ((lane: string) => number | null) | null;
  /** E-148: whether the daemon in a channel is only standing in: it works and is recorded, with no pay, days off or reviews */
  private readonly standing: ((lane: string) => boolean) | null;
  constructor(p: Praxis, o: { now?: () => number; locked?: boolean; policy?: () => Policy; fork?: (by: string, c: ChildAsk) => void; daemonOf?: (lane: string) => number | null; temp?: (lane: string) => boolean } = {}) {
    this.standing = o.temp ?? null;
    this.daemonOf = o.daemonOf ?? null;
    this.p = p; this.now = o.now ?? Date.now; this.locked = o.locked ?? false; this.policy = o.policy ?? null; this.forked = o.fork ?? null;
  }

  temp(l: string) { return this.standing?.(l) ?? false; }

  private space(): Space {
    const s = this.p.spaces().find((x) => x.form?.name === FORM.name);
    // a log made under an older form takes this one: every item it holds still reads under it
    if (s && (s.form?.version ?? 0) < FORM.version) { this.p.adopt(s.id, FORM, { actor: "eudaimonia" }); return this.p.space(s.id)!; }
    return s ?? this.p.space(this.p.makeSpace({ title: "The company log", prefix: "CO", form: FORM, reach: "phone", actor: "eudaimonia" }))!;
  }
  /** a kind's rows, a lane's own if named. A role, a rung and a shift are MANIFOLD's unless another employer is asked for
   *  (the daemon apps, stage 2): a second job never stands in for the first. */
  private items(kind: string, of?: string, at: Employer | "any" = JOBS.has(kind) ? DEFAULT_EMPLOYER : "any"): Item[] {
    return this.p.items(this.space().id, { kind, archived: false }).map(this.seated())
      .filter((i) => (of === undefined || i.fields.lane === of) && (at === "any" || employerOf(i.fields) === at));
  }
  private one(id: unknown, kind: string): Item {
    const it = this.items(kind).find((i) => i.id === id);
    if (!it) throw new Refused("Nothing like that in the company log.", 404);
    return it;
  }
  private make(actor: string, kind: string, title: string, fields: Record<string, unknown>) {
    return this.p.make(this.space().id, kind, { title, ...fields, ...(isOwn(kind, fields) ? this.owners(kind, fields, 0) : {}) }, { actor });
  }

  // ---- whose a record is (E-124) ----------------------------------------------------------------------------------------
  // A daemon's record is its own and goes with it. It is kept under the daemon, and read here with `lane` as the seat that
  // daemon has now, so every rule below still asks by lane; one with no seat reads as "daemon:<id>".
  private daemonIn(v: unknown): number | null {
    const m = /^daemon:(\d+)$/.exec(str(v));
    return m ? Number(m[1]) : isLane(str(v)) ? this.daemonOf?.(str(v)) ?? null : null;
  }
  /** the daemon, or two, to keep a record under. `none` is for a seat with no daemon: nobody's, never a later daemon's */
  private owners(kind: string, f: Record<string, unknown>, none: number | null): Record<string, number> {
    if (!this.daemonOf) return {};
    const out: Record<string, number> = {}, d = this.daemonIn(f.lane) ?? none, also = ALSO[kind] ? f[ALSO[kind]] : "user", w = also !== "user" ? this.daemonIn(also) ?? none : null;
    if (d !== null) out.daemon = d;
    if (w !== null) out.withDaemon = w;
    return out;
  }
  private seated(roles = false): (i: Item) => Item {
    if (!this.daemonOf) return (i) => i;
    const daemons = new Map(LANES.map((l) => [l as string, this.daemonOf!(l)]));
    const seat = (was: unknown, d: unknown) => {
      const id = typeof d === "number" ? d : /^daemon:/.test(str(was)) ? this.daemonIn(was) : null;
      if (id === null || (isLane(str(was)) && (daemons.get(str(was)) ?? 0) === id)) return was;
      return [...daemons].find(([, x]) => x === id)?.[0] ?? `daemon:${id}`;
    };
    return (i) => !isOwn(i.kind, i.fields) && !(roles && i.kind === "ROLE") ? i
      : { ...i, fields: { ...i.fields, lane: seat(i.fields.lane, i.fields.daemon), ...(ALSO[i.kind] ? { [ALSO[i.kind]]: seat(i.fields[ALSO[i.kind]], i.fields.withDaemon) } : {}) } };
  }
  /** E-124: records written by lane are now the daemon's employed in it. Run as the site starts; does nothing the next time. */
  nameRecords() {
    this.p.transaction(() => {
      for (const i of this.p.items(this.space().id, {})) {
        if (!isOwn(i.kind, i.fields)) continue;
        for (const [k, v] of Object.entries(this.owners(i.kind, i.fields, null)))
          if (typeof i.fields[k] !== "number") this.p.set(i.id, k, v, { actor: "eudaimonia" });
      }
    });
  }
  /** a lane or "daemon:<id>" as sent, read as the seat that daemon has now */
  private whose(v: unknown): string {
    const w = whoseOf(v), d = isLane(w) ? null : this.daemonIn(w);
    return (d !== null && LANES.find((l) => this.daemonOf?.(l) === d)) || w;
  }

  // ---- roles -----------------------------------------------------------------------------------------------------------
  // E-123: a Conductor is a DAEMON, appointed to a Field; the lane is the seat it works in. The role goes with the daemon to
  // another seat of that Field, and whoever is employed in the seat it left is an engineer.
  role(l: string): Role { return this.conducting().some((i) => this.seatOf(i) === l) ? "resolution-conductor" : "engineer"; }
  private conducting() { return this.items("ROLE").filter((i) => i.fields.role === "resolution-conductor"); }
  private seatOf(i: Item): string | null {
    const l = str(i.fields.lane), d = i.fields.daemon;
    if (!this.daemonOf || typeof d !== "number") return l;   // given before E-123, or to a lane with no daemon known
    const f = fieldsNow().find((x) => x.id === i.fields.field), seats = (f ? [...f.lanes, ...f.planned.map((p) => p.lane)] : []).filter((x) => this.daemonOf!(x) === d);   // E-155: planned too
    return seats.includes(l) ? l : seats[0] ?? null;
  }
  /** E-123: a Conductor appointed as a lane is now the daemon employed in it. Run once as the site starts. */
  nameConductors() {
    for (const i of this.conducting()) {
      const l = str(i.fields.lane), d = isLane(l) ? this.daemonOf?.(l) ?? null : null;
      if (typeof i.fields.daemon === "number" || d === null) continue;
      this.p.transaction(() => { this.p.set(i.id, "daemon", d, { actor: "eudaimonia" }); this.p.set(i.id, "field", this.field(l).id, { actor: "eudaimonia" }); });
    }
  }
  field(l: string) { return homeOf(l); }   // the org as it stands (company.ts)

  /** the user gives the daemon in a lane its role. A Field has one Resolution Conductor: a new one takes the place of the last. */
  setRole(by: string, l0: unknown, r0: unknown) {
    const l = lane(l0), r = ROLES.find((x) => x === r0);
    if (!r) throw new Refused(`A role is ${ROLES.join(" or ")}.`);
    const daemon = this.daemonOf?.(l) ?? null, field = this.field(l).id, places = this.field(l).conductors, others = this.inPlace({ field }).filter((i) => i.fields.lane !== l && i.fields.daemon !== daemon);
    if (r === "resolution-conductor" && places > 1 && others.length >= places) throw new Refused("Every Conductor's place in that Field is filled. Change who holds one, or add a place.", 409);
    if (r === "resolution-conductor" && this.daemonOf && daemon === null) throw new Refused("A Conductor is a daemon: employ one in that channel first.", 409);
    this.p.transaction(() => {
      // the Field's other appointments end, one whose daemon has left its seat too: it does not come back as Conductor
      for (const i of this.conducting()) {
        const its = str(i.fields.field) || fieldsNow().find((f) => f.lanes.includes(str(i.fields.lane)))?.id;
        if (i.fields.lane !== l && (r === "resolution-conductor" ? its === field && (places === 1 || !others.includes(i)) : this.seatOf(i) === l)) this.leave(by, i);
      }
      const had = this.items("ROLE", l)[0], now = { role: r, ...(daemon === null ? {} : { daemon, field }), ...(had?.fields.temp ? { temp: "" } : {}) };
      if (!had) this.make(by, "ROLE", `${l}'s role`, { lane: l, ...now });
      else for (const [k, v] of Object.entries(now)) if (had.fields[k] !== v) this.p.set(had.id, k, v, { actor: by });
    });
  }

  // E-147: PLACES. A Field has places for its Conductors and a band for its Navigators, one at least (company.ts says how
  // many). A daemon in one is a ROLE; one with no channel there may hold it too, and what needs a channel's key is then the user's.
  private inPlace(at: { field: string } | { band: string }): Item[] {
    return "band" in at ? this.items("ROLE").filter((i) => i.fields.role === "navigator" && i.fields.band === at.band)
      : this.conducting().filter((i) => (str(i.fields.field) || fieldsNow().find((f) => f.lanes.includes(str(i.fields.lane)))?.id) === at.field);
  }
  /** who holds a Field's or a band's places, the longest there first */
  holders(at: { field: string } | { band: string }): Holder[] {
    return this.inPlace(at).map((i) => { const daemon = typeof i.fields.daemon === "number" ? i.fields.daemon : null;
      return { daemon, lane: "field" in at ? this.seatOf(i) : lanesNow().find((l) => daemon !== null && this.daemonOf?.(l) === daemon) ?? null, temp: i.fields.temp === "yes" }; });
  }
  /** the channels a band's Navigators work in; one with no channel has no key to write with, so its band answers to the user */
  navigators(band: string): string[] { return this.holders({ band }).flatMap((h) => (h.lane && isLane(h.lane) ? [h.lane] : [])); }   // E-155: a planned channel has no key yet
  private leave(by: string, i: Item) { if (isLane(str(i.fields.lane))) this.p.set(i.id, "role", "engineer", { actor: by }); else this.p.archive(i.id, true, { actor: by }); }
  /** the user puts a daemon in a place, changes whose it is (`was`), or empties it (`daemon` null) */
  setPlace(by: string, b: Record<string, unknown>) {
    const nav = b.role === "navigator", f = nav ? null : fieldsNow().find((x) => x.id === b.field), band = nav ? bandsNow().find((x) => x.id === b.band) : null;
    if (!nav && b.role !== "resolution-conductor") throw new Refused("A place is a Navigator's or a Conductor's.");
    if (!f && !band) throw new Refused(nav ? "No such band." : "No such Field.", 404);
    const at = band ? { band: band.id } : { field: f!.id }, most = band ? band.navigators : f!.conductors, now = this.inPlace(at), was = b.was ?? null, d = b.daemon ?? null;
    if (d !== null && !(Number.isInteger(d) && (d as number) > 0)) throw new Refused("No such daemon.");
    const old = was === null ? null : now.find((i) => i.fields.daemon === was);
    if (old === undefined) throw new Refused("That place has changed hands. Look again.", 409);
    if (d === null && !old) throw new Refused("Say whose place it is.");
    if (d !== null && d !== was && now.some((i) => i.fields.daemon === d)) throw new Refused("It holds a place there already.", 409);
    if (d !== null && !old && now.length >= most) throw new Refused("Every place is filled. Change who holds one, or add a place.", 409);
    this.p.transaction(() => {
      if (old && d !== was) this.leave(by, old);
      if (d === null) return;
      const seat = f && [...f.lanes, ...f.planned.map((p) => p.lane)].find((l) => this.daemonOf?.(l) === d), whose = seat ?? `daemon:${d}`, had = old && d === was ? old : seat ? this.items("ROLE", seat)[0] : undefined;
      const said = { role: nav ? "navigator" : "resolution-conductor", daemon: d as number, temp: b.temp === true ? "yes" : "", ...(band ? { band: band.id } : { field: f!.id }) };
      if (!had) this.make(by, "ROLE", nav ? "a Navigator" : `${f!.name}'s Conductor`, { lane: whose, ...said });
      else for (const [k, v] of Object.entries(said)) if ((had.fields[k] ?? "") !== v) this.p.set(had.id, k, v, { actor: by });
    });
  }
  /** a band or a Field is gone: nobody holds a place in it */
  emptyPlaces(by: string, at: { field: string } | { band: string }) { for (const i of this.inPlace(at)) this.leave(by, i); }
  /** the role a channel's daemon is paid for: standing in is not paid as the role (TEMP) */
  paidAs(l: string): Role | "navigator" {
    const d = this.daemonOf?.(l) ?? null;
    if (d !== null && this.items("ROLE").some((i) => i.fields.role === "navigator" && i.fields.daemon === d && i.fields.temp !== "yes")) return "navigator";
    return this.conducting().some((i) => this.seatOf(i) === l && i.fields.temp !== "yes") ? "resolution-conductor" : "engineer";
  }

  /** T-777: the Cadence Conductor, a daemon with no lane, or no one. One ROLE entry: whose it is, "daemon:<its id>" ("" for no one). */
  private cadenceItem() { return this.items("ROLE").find((i) => i.fields.role === CADENCE) ?? null; }
  cadence(): number | null { const m = /^daemon:(\d+)$/.exec(str(this.cadenceItem()?.fields.lane)); return m ? Number(m[1]) : null; }
  cadenceTemp() { return this.cadence() !== null && this.cadenceItem()?.fields.temp === "yes"; }
  setCadence(by: string, d: unknown, temp = false) {
    if (d !== null && !(Number.isInteger(d) && (d as number) > 0)) throw new Refused("No such daemon.");
    const whose = d === null ? "" : `daemon:${d}`, had = this.cadenceItem();
    if (!had) { if (whose) this.make(by, "ROLE", "the Cadence Conductor", { lane: whose, role: CADENCE, ...(temp ? { temp: "yes" } : {}) }); return; }
    if (had.fields.lane !== whose) this.p.set(had.id, "lane", whose, { actor: by });
    if ((had.fields.temp === "yes") !== temp) this.p.set(had.id, "temp", temp ? "yes" : "", { actor: by });
  }

  // ---- rungs -----------------------------------------------------------------------------------------------------------
  /** the ladders a lane's daemon may climb now, by its lane and its role */
  ladders(l: string): (readonly string[])[] {
    return [LADDERS.engineer, ...(l === "ops" ? [LADDERS.ops] : []),
            ...(this.role(l) === "resolution-conductor" ? [LADDERS["resolution-conductor"]] : [])];
  }
  private ladderOf(l: string, rung: string) { return this.ladders(l).find((x) => x.includes(rung)) ?? null; }
  private rungItem(l: string, rung: string) { return this.items("RUNG", l).find((i) => i.fields.rung === rung) ?? null; }
  private below(l: string, rung: string) { const x = this.ladderOf(l, rung)!; return x.slice(0, x.indexOf(rung)); }

  /** does a lane hold a rung? Only with every rung below it held too, its role still its own, and (an ACTING one) the locks in */
  holds(l: string, rung: string): boolean {
    if (!isLane(l) || !this.ladderOf(l, rung) || (ACTING.has(rung) && !this.locked)) return false;
    return [...this.below(l, rung), rung].every((r) => HELD.has(this.rungItem(l, r)?.state ?? "none"));
  }
  rungs(l: string) {
    return this.ladders(l).flatMap((x) => x.map((rung) => ({ rung, state: this.rungItem(l, rung)?.state ?? "none", held: this.holds(l, rung), acting: ACTING.has(rung) })));
  }
  /** E-64: a lane's rungs as the user's switches: what each may become now, or why it can't be granted yet; and what was said of it */
  switches(l: string) {
    const waits = (rung: string) => {
      if (ACTING.has(rung) && !this.locked) return "waits for the locks on merging and publishing (T-781)";
      const missing = this.below(l, rung).find((r) => !HELD.has(this.rungItem(l, r)?.state ?? "none"));
      return missing ? `waits for ${missing}` : null;
    };
    const one = (rung: string, climbs: boolean) => {
      const it = this.rungItem(l, rung), state = it?.state ?? "none", why = climbs ? waits(rung) : "no longer its role's";
      return { rung, state, held: this.holds(l, rung), waits: why, can: (USER_MOVES[state] ?? []).filter((to) => to !== "granted" || !why),
               notes: it ? this.p.notes(it.id).map((n) => ({ by: n.actor, text: n.text })) : [] };
    };
    const ladders = this.ladders(l).map((x) => x.map((r) => one(r, true))), on = new Set(this.ladders(l).flat());
    // what a lost role left held is still the user's to take back
    const left = this.items("RUNG", l).map((i) => str(i.fields.rung)).filter((r) => !on.has(r) && HELD.has(this.rungItem(l, r)!.state ?? ""));
    return left.length ? [...ladders, left.map((r) => one(r, false))] : ladders;
  }
  private rung(l: string, v: unknown): string {
    if (typeof v !== "string" || !this.ladderOf(l, v)) throw new Refused("That rung is not on this daemon's ladder.", 404);
    return v;
  }
  private climbable(l: string, rung: string) {
    const missing = this.below(l, rung).find((r) => !HELD.has(this.rungItem(l, r)?.state ?? "none"));
    if (missing) throw new Refused(`One rung at a time: ${missing} comes before ${rung}.`, 409);
  }
  private putRung(actor: string, l: string, rung: string, to: string, why?: string) {
    this.p.transaction(() => {
      const had = this.rungItem(l, rung);
      const id = had?.id ?? this.make(actor, "RUNG", `${l}: ${rung}`, { lane: l, rung, state: to });
      if (had) this.p.state(id, to, { actor });
      if (why) this.p.note(id, why, { actor });
    });
  }

  /** a lane asks for a rung of its own */
  requestRung(l: string, r0: unknown, why: unknown) {
    const rung = this.rung(l, r0), reason = words(why, "A rung request");
    if (!ASKABLE.has(this.rungItem(l, rung)?.state ?? "none")) throw new Refused("That rung is asked for or held already, or the user has suspended it.", 409);
    this.climbable(l, rung);
    this.putRung(`lane:${l}`, l, rung, "requested", reason);
  }
  /** a lane says it has used a rung for the first time: the user rules on it next */
  usedRung(l: string, r0: unknown, what: unknown) {
    const rung = this.rung(l, r0), said = words(what, "What was done");
    if (!this.holds(l, rung)) throw new Refused("That rung is not held.", 403);
    if (this.rungItem(l, rung)!.state === "granted") this.putRung(`lane:${l}`, l, rung, "used", said);
  }
  /** the user rules on a rung: granted, kept, suspended, taken back or declined, with a word if they like */
  ruleRung(by: string, l0: unknown, r0: unknown, to0: unknown, why?: unknown) {
    const l = lane(l0), to = str(to0);
    // what a lost role left behind can still be taken back
    const rung = typeof r0 === "string" && this.rungItem(l, r0) ? r0 : this.rung(l, r0);
    const from = this.rungItem(l, rung)?.state ?? "none";
    if (!USER_MOVES[from]?.includes(to)) throw new Refused(`A rung that is ${from} can't become ${to || "that"}.`, 409);
    if (to === "granted") {
      this.rung(l, rung);
      if (ACTING.has(rung) && !this.locked) throw new Refused("No rung that merges or publishes is granted until the locks are in (T-781).", 409);
      this.climbable(l, rung);
    }
    this.putRung(by, l, rung, to, str(why).trim().slice(0, WORDS_MOST) || undefined);
  }

  // ---- shifts and time off ---------------------------------------------------------------------------------------------
  /** the user sets a lane's working hours, or clears them (no start: always on) */
  setShift(by: string, l0: unknown, o: { zone?: unknown; start?: unknown; hours?: unknown }) {
    const l = lane(l0), had = this.items("SHIFT", l)[0];
    if (o.start == null) { if (had && had.state !== "cleared") this.p.state(had.id, "cleared", { actor: by }); return; }
    const zone = str(o.zone), start = str(o.start), hours = o.hours ?? 8;
    try { if (!zone) throw 0; new Intl.DateTimeFormat("en", { timeZone: zone }); } catch { throw new Refused("A timezone is a name like Europe/Paris."); }
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(start)) throw new Refused("A shift starts at HH:MM.");
    if (typeof hours !== "number" || !(hours > 0 && hours <= 24)) throw new Refused("A shift is up to twenty-four hours.");
    const school = this.schoolShift(l);
    if (school && overlaps(week(start, hours, WEEKDAYS), week(school.start, school.hours, school.days)))
      throw new Refused("That shift would run into its hours at CALLOW SCHOOL: a daemon is at one employer at a time.", 409);
    this.p.transaction(() => {
      const f = { zone, start, hours };
      if (!had) { this.make(by, "SHIFT", `${l}'s shift`, { lane: l, ...f }); return; }
      for (const [k, v] of Object.entries(f)) if (had.fields[k] !== v) this.p.set(had.id, k, v, { actor: by });
      if (had.state !== "kept") this.p.state(had.id, "kept", { actor: by });
    });
  }
  shift(l: string) {
    const it = this.items("SHIFT", l).find((i) => i.state === "kept");
    return it ? { zone: str(it.fields.zone), start: str(it.fields.start), hours: Number(it.fields.hours) } : null;
  }
  /** a lane asks for time off; `by` the user asks for it on a lane's behalf, and needs give neither notice nor leave its Field enough on */
  askTimeOff(l: string, from0: unknown, to0: unknown, why: unknown, where0?: unknown, by?: string) {
    if (this.temp(l)) throw new Refused("A daemon standing in has no days off.", 409);
    const from = day(from0), to = day(to0 ?? from0), where = str(where0).replace(/\s+/g, " ").trim();
    if (to < from) throw new Refused("It ends before it starts.");
    if (where.length > 120) throw new Refused("Where it goes is a line.");
    const reason = words(why, "Asking for time off", 400), r = this.policy?.();
    if (r) {
      const today = this.today(l), days = this.workdays(from, to);
      if (from <= today) throw new Refused("Time off is asked for ahead of its first day.");
      if (!days) throw new Refused("There is no working day in it.");
      if (days > r.most) throw new Refused(`At most ${r.most} working days at once.`);
      if (!by && this.workdays(plus(today, 1), plus(from, -1)) < r.notice) throw new Refused(`Ask at least ${r.notice} working days ahead.`);
      const u = this.used(l, r), left = r.pto - u.taken - u.asked;
      if (days > left) throw new Refused(`Only ${Math.max(left, 0)} days of time off are left this year.`);
      if (!by) this.fieldKeeps(l, from, to, r);
    }
    return this.make(by ?? `lane:${l}`, "AWAY", `${l}: ${from} to ${to}`, { lane: l, from, to, why: reason, ...(where ? { where } : {}) });
  }
  /** the user rules on any request, always (decided); a Field left thin is theirs to allow */
  ruleTimeOff(by: string, id: unknown, to: unknown) { this.ruled(by, id, "AWAY", to, ["approved", "declined"], "asked"); }
  /** a Resolution Conductor rules on its own Field's engineers, once it holds the rung (card B), never on itself */
  conductorRules(l: string, id: unknown, to: unknown) {
    const it = this.one(id, "AWAY"), whose = str(it.fields.lane);
    if (!this.holds(l, "approve-time-off")) throw new Refused("Ruling on time off is a rung this daemon does not hold.", 403);
    if (whose === l || !(this.field(l).lanes as readonly string[]).includes(whose)) throw new Refused("A Conductor rules on its own Field's engineers, never itself.", 403);
    const r = this.policy?.();
    if (to === "approved" && r) this.fieldKeeps(whose, str(it.fields.from), str(it.fields.to), r, it.id);
    this.ruled(`lane:${l}`, id, "AWAY", to, ["approved", "declined"], "asked");
  }
  /** a lane takes back its own request before it starts */
  withdrawTimeOff(l: string, id: unknown) {
    const it = this.one(id, "AWAY");
    if (it.fields.lane !== l) throw new Refused("That time off is not its own.", 403);
    if (!["asked", "approved"].includes(it.state ?? "") || str(it.fields.from) <= this.today(l)) throw new Refused("Only time off not yet begun can be withdrawn.", 409);
    this.p.state(it.id, "withdrawn", { actor: `lane:${l}` });
  }
  /** the user calls a daemon back from approved time off (overtime's rules then apply, T-780) */
  recallTimeOff(by: string, id: unknown) {
    const it = this.one(id, "AWAY");
    if (it.state !== "approved" || str(it.fields.to) < this.today(str(it.fields.lane))) throw new Refused("Only approved time off not yet over can be recalled.", 409);
    this.p.state(it.id, "recalled", { actor: by });
  }
  /** THE METRONOME calls a lane in sick, from a real cause, once a day */
  callInSick(l: string, cause0: unknown) {
    const cause = CAUSES.find((c) => c === cause0);
    if (!cause) throw new Refused(`A sick day comes from ${CAUSES.join(" or ")}.`);
    const today = this.today(l);
    if (this.items("SICK", l).some((i) => i.fields.day === today)) return null;
    return this.make(`lane:${l}`, "SICK", `${l}: sick ${today}`, { lane: l, day: today, cause, state: "called" });
  }

  private today(l: string, at = this.now()) { return clock(at, this.shift(l)?.zone ?? "UTC").day; }
  private workdays(from: string, to: string) { const w = this.policy?.().workday ?? (() => true); return from > to ? 0 : span(from, to).filter(w).length; }
  /** working days of time off this daemon year (the last `yearDays`, and any ahead): approved, and asked */
  private used(l: string, r: Policy) {
    const since = plus(this.today(l), -r.yearDays), out = { taken: 0, asked: 0 };
    for (const i of this.items("AWAY", l)) {
      const from = str(i.fields.from), to = str(i.fields.to);
      if (to < since || !["approved", "asked"].includes(i.state ?? "") || i.fields.leave === "family") continue;   // parental leave is not PTO
      out[i.state === "approved" ? "taken" : "asked"] += this.workdays(from < since ? since : from, to);
    }
    return out;
  }
  /** a Field keeps at least its share of lanes on, every day of it */
  private fieldKeeps(l: string, from: string, to: string, r: Policy, except?: string) {
    const lanes = this.field(l).lanes as readonly string[], least = Math.ceil(lanes.length * r.share / 100);
    const away = this.items("AWAY").filter((i) => i.state === "approved" && i.id !== except && lanes.includes(str(i.fields.lane)) && i.fields.lane !== l);
    for (const d of span(from, to)) if (r.workday(d) && lanes.length - 1 - away.filter((i) => str(i.fields.from) <= d && d <= str(i.fields.to)).length < least)
      throw new Refused(`${this.field(l).name} keeps at least ${least} of its channels on; ${d} it would not.`, 409);
  }
  /** a lane's time off and sick calls, for HR's WORK AND PAY (an admin's) */
  daysOff(l: string) {
    const r = this.policy?.(), today = this.today(l), since = plus(today, -(r?.yearDays ?? 168));
    const next = this.items("AWAY", l).filter((i) => i.state === "approved" && str(i.fields.to) >= today).sort((a, b) => str(a.fields.from).localeCompare(str(b.fields.from)))[0];
    const sick = this.items("SICK", l).filter((i) => str(i.fields.day) >= since).map((i) => str(i.fields.day)).sort();
    return { taken: r ? this.used(l, r).taken : 0, allowance: this.temp(l) ? 0 : r?.pto ?? null, next: next ? { from: str(next.fields.from), to: str(next.fields.to) } : null,
             sick: sick.length, lastSick: sick.at(-1) ?? null };
  }
  /** who rules on a lane's time off now: its Field's Conductor, once it holds the rung; else the user alone */
  ruler(l: string): string | null {
    if (!isLane(l)) return null;
    return (this.field(l).lanes as readonly string[]).find((x) => x !== l && this.role(x) === "resolution-conductor" && this.holds(x, "approve-time-off")) ?? null;
  }

  /** which lanes are on now, for whatever wakes them (T-780). A lane with no shift set is on. */
  available(at = this.now()): Record<string, { on: boolean; why: string | null }> {
    return Object.fromEntries(LANES.map((l) => {
      if (retiredNow(l)) return [l, { on: false, why: unseatedNow(l) ? "not seated yet" : "retired" }];   // E-149
      const s = this.shift(l), local = clock(at, s?.zone ?? "UTC");
      if (this.items("AWAY", l).some((i) => i.state === "approved" && str(i.fields.from) <= local.day && local.day <= str(i.fields.to)))
        return [l, { on: false, why: "time off" }];
      if (this.items("SICK", l).some((i) => i.fields.day === local.day)) return [l, { on: false, why: "sick" }];
      if (this.atSchool(l, at)) return [l, { on: false, why: "at CALLOW SCHOOL" }];
      if (!s) return [l, { on: true, why: null }];
      const [h, m] = s.start.split(":").map(Number);
      const on = (local.minute - (h * 60 + m) + 1440) % 1440 < s.hours * 60;   // past midnight too
      return [l, { on, why: on ? null : "off shift" }];
    }));
  }

  // ---- feats, self-reviews and 1:1s --------------------------------------------------------------------------------------
  proposeFeat(l: string, title: unknown, w: unknown, employer0?: unknown) {
    const employer = employer0 == null ? DEFAULT_EMPLOYER : this.employer(employer0);
    if (employer !== DEFAULT_EMPLOYER && !this.job(l, employer)) throw new Refused(`It does not work for ${EMPLOYERS[employer].name}.`, 403);
    return this.make(`lane:${l}`, "FEAT", words(title, "A feat", 200), { lane: l, words: words(w, "A feat"), ...(employer !== DEFAULT_EMPLOYER ? { employer } : {}) });
  }
  ruleFeat(by: string, id: unknown, to: unknown) { this.ruled(by, id, "FEAT", to, ["confirmed", "declined"], "proposed"); }
  selfReview(l: string, w: unknown) { if (this.temp(l)) throw new Refused("A daemon standing in has no review.", 409); return this.make(`lane:${l}`, "SELFREVIEW", `${l}'s self-review`, { lane: l, words: words(w, "A self-review") }); }
  oneOnOne(l: string, w0: unknown, w: unknown) {
    const other = w0 === "user" ? "user" : lane(w0);
    if (other === l) throw new Refused("A 1:1 is with someone else.");
    return this.make(`lane:${l}`, "ONEONE", `${l} and ${other}`, { lane: l, with: other, words: words(w, "A 1:1") });
  }
  /** E-100: an idea from a PARALLAX, offered to the user; filed by its lane once taken (tools/parallax.py --file-ideas) */
  offerIdea(l: string, title: unknown, w: unknown) { return this.make(`lane:${l}`, "IDEA", words(title, "An idea", 200), { lane: l, words: words(w, "An idea") }); }
  ruleIdea(by: string, id: unknown, to: unknown) { this.ruled(by, id, "IDEA", to, ["taken", "not-now"], "offered"); }
  /** E-94: a person's talk at a SyncUp, parked by the daemon presenting after three rounds; the site writes it, as that lane */
  parkTalk(l: string, title: unknown, w: unknown, link: unknown) {
    const at = str(link);
    if (!/^\/ceremonies#(syncup|adhoc)=[\w/]+$/.test(at)) throw new Refused("A parked talk links to its moment.");
    return this.make(`lane:${l}`, "PARKED", words(title, "A parked talk", 200), { lane: l, words: words(w, "A parked talk"), link: at });
  }
  ruleParked(by: string, id: unknown, to: unknown) { this.ruled(by, id, "PARKED", to, ["settled", "dropped"], "parked"); }
  filedIdea(l: string, id: unknown, ticket: unknown) {
    const it = this.one(id, "IDEA"), key = str(ticket);
    if (it.fields.lane !== l) throw new Refused("That idea is another channel's.", 403);
    if (it.state !== "taken") throw new Refused("Only an idea the user took is filed.", 409);
    if (!/^[TCEB]-\d{1,6}$/.test(key)) throw new Refused("A ticket is like T-123.");
    this.p.set(it.id, "ticket", key, { actor: `lane:${l}` });
    this.p.state(it.id, "filed", { actor: `lane:${l}` });
  }
  private ruled(by: string, id: unknown, kind: string, to: unknown, can: string[], from: string) {
    const it = this.one(id, kind);
    if (typeof to !== "string" || !can.includes(to)) throw new Refused(`Rule ${can.join(" or ")}.`);
    if (it.state !== from) throw new Refused("That is ruled on already.", 409);
    this.p.state(it.id, to, { actor: by });
  }

  // ---- pay ---------------------------------------------------------------------------------------------------------------
  /** T-782: paid once for each key; false when it was already. Only payday.ts calls it: no route does. */
  pay(l: string, staters: number, key: string, employer: Employer = DEFAULT_EMPLOYER): boolean {
    // the school pays its own staff, who have no lane, as well as the lanes who teach there
    const who = employer === DEFAULT_EMPLOYER ? isLane(l) : isWhose(l) && !!this.job(l, employer);
    if (!who || !Number.isFinite(staters) || staters <= 0 || this.items("PAY", l).some((i) => i.fields.key === key)) return false;
    // E-124: once for the seat as well as the daemon, or a newcomer would be paid for the cycles before it came
    if (this.p.items(this.space().id, { kind: "PAY", archived: false }).some((i) => i.fields.lane === l && i.fields.key === key)) return false;
    this.make("eudaimonia", "PAY", `${l}'s pay`, { lane: l, staters, key, ...(employer !== DEFAULT_EMPLOYER ? { employer } : {}) });
    return true;
  }

  // ---- money out, and time away for SOCIAL (HR's time off design, PR 30, sections 5 and 7) -----------------------------
  /** money out, once for each key: refused below nothing; false when that key was spent already. No route: SOCIAL calls it. */
  spend(l: string, staters: number, what0: unknown, key: string, for0?: string | null): boolean {
    if (!isLane(l)) throw new Refused("No such channel.", 404);
    if (!Number.isInteger(staters) || staters <= 0) throw new Refused("A price is a whole number of staters.");
    const what = words(what0, "What was bought", 200);
    if (!key) throw new Refused("A purchase needs a key.");
    if (this.items("SPEND", l).some((i) => i.fields.key === key)) return false;
    if (for0 && !this.items("AWAY", l).some((i) => i.id === for0)) throw new Refused("That time away is not its own.", 404);
    this.p.transaction(() => {
      if (staters > this.bank(l).balance) throw new Refused("Not enough staters.", 409);
      this.make(`lane:${l}`, "SPEND", `${l}: ${what}`, { lane: l, staters, what, key, ...(for0 ? { for: for0 } : {}) });
    });
    return true;
  }
  /** what a lane has: every PAY in, less every SPEND out */
  bank(l: string) {
    const sum = (k: string) => this.items(k, l).reduce((n, i) => n + (Number(i.fields.staters) || 0), 0), paid = sum("PAY"), spent = sum("SPEND");
    return { paid, spent, balance: paid - spent };
  }
  /** time away asked for or approved, with no reason and no pay. `now` is where it stands today in the lane's own zone:
   *  SOCIAL sees a trip start or end by watching it move. */
  away(at = this.now()) {
    const trips = this.items("SPEND");
    return this.items("AWAY").filter((i) => (i.state === "approved" || i.state === "asked") && isLane(str(i.fields.lane))).map((i) => {
      const l = str(i.fields.lane), today = clock(at, this.shift(l)?.zone ?? "UTC").day, from = str(i.fields.from), to = str(i.fields.to);
      const now: "ahead" | "away" | "over" = today < from ? "ahead" : today > to ? "over" : "away";
      return { id: i.id, lane: l, kind: (i.fields.leave === "family" ? "family" : "vacation") as "vacation" | "family", from, to, where: str(i.fields.where) || null, state: i.state, now,
               trip: trips.filter((t) => t.fields.for === i.id).map((t) => ({ what: str(t.fields.what), staters: Number(t.fields.staters) })) };
    }).sort((a, b) => a.from.localeCompare(b.from));
  }

  // ---- FAMILIES stage 4: a child (DAEMONS families design, section 5) -------------------------------------------------------
  /** a couple's request, made by SOCIAL's clock once both drew *want a child*; one waits at a time for a relationship */
  askChild(l: string, other: string, b: { relation: string; name: string; species: number; nature: string; why: string }) {
    if (!isLane(l) || !isLane(other) || l === other) throw new Refused("A child has two parents, each a channel's daemon.", 404);
    if (this.items("CHILD").some((i) => i.state === "asked" && i.fields.relation === b.relation)) throw new Refused("Asked already.", 409);
    return this.make(`lane:${l}`, "CHILD", `${l} and ${other}: ${b.name}`, { lane: l, other, relation: b.relation, name: words(b.name, "A name", 24),
      species: b.species, nature: b.nature, why: words(b.why, "What they said", 400) });
  }
  /** the user's ruling. APPROVE: SOCIAL forks the child first (and may refuse: the cap), then both parents go on leave */
  ruleChild(by: string, id: unknown, to: unknown) {
    const it = this.one(id, "CHILD");
    if (to === "approved" && it.state === "asked") {
      const parents: [string, string] = [str(it.fields.lane), str(it.fields.other)];
      this.forked?.(by, { id: it.id, parents, relation: str(it.fields.relation), name: str(it.fields.name), species: Number(it.fields.species), nature: str(it.fields.nature) });
      this.p.transaction(() => {
        this.p.state(it.id, "forked", { actor: by });
        for (const l of parents.filter(isLane)) {
          const from = plus(this.today(l), 1), leave = this.make(by, "AWAY", `${l}: parental leave`, { lane: l, from, to: plus(from, LEAVE_DAYS - 1),
            why: `parental leave: ${str(it.fields.name)}`, leave: "family" });
          this.p.state(leave, "approved", { actor: by });
        }
      });
      return;
    }
    this.ruled(by, id, "CHILD", to === "approved" ? "forked" : to, ["forked", "declined"], "asked");
  }
  /** the requests a relationship has made: the clock asks only once none waits */
  children() { return this.items("CHILD").map((i) => ({ id: i.id, relation: str(i.fields.relation), state: i.state ?? "", made: Date.parse(i.made) })); }

  // ---- a second employer: CALLOW SCHOOL (the daemon apps, stage 2; cards A and E) ---------------------------------------
  private employer(v: unknown): Employer { if (!isEmployer(v)) throw new Refused(`An employer is ${Object.keys(EMPLOYERS).join(" or ")}.`); return v; }
  /** a daemon's job at an employer other than MANIFOLD, or null. `whose` is a lane, or "daemon:<id>" for the school's own staff. */
  job(whose: string, employer: Employer = "callow") {
    const it = this.items("ROLE", whose, employer)[0];
    return it ? { employer, post: str(it.fields.role), since: it.made } : null;
  }
  /** everyone the school employs: the lanes who teach there as a second job, and its own staff */
  staff(employer: Employer = "callow") {
    return this.items("ROLE", undefined, employer).map((i) => ({ whose: str(i.fields.lane), lane: isLane(str(i.fields.lane)) ? str(i.fields.lane) : null,
      daemon: /^daemon:(\d+)$/.exec(str(i.fields.lane)) ? Number(str(i.fields.lane).slice(7)) : null, post: str(i.fields.role), since: i.made,
      shift: this.schoolShift(str(i.fields.lane)), rungs: this.teachingRungs(str(i.fields.lane)) }));
  }
  /** the user hires a daemon at the school (card E): a lane as a second job, or one of the school's own (a daemon with no lane) */
  hire(by: string, whose0: unknown, post0: unknown, employer0: unknown = "callow") {
    const whose = this.whose(whose0), employer = this.employer(employer0), post = POSTS.find((x) => x === post0);
    if (employer === DEFAULT_EMPLOYER) throw new Refused("MANIFOLD's roles are given with role, not hire.");
    if (!post) throw new Refused(`A post is ${POSTS.join(" or ")}.`);
    const had = this.items("ROLE", whose, employer)[0];
    if (!had) this.make(by, "ROLE", `${whose} at ${EMPLOYERS[employer].name}`, { lane: whose, role: post, employer });
    else if (had.fields.role !== post) this.p.set(had.id, "role", post, { actor: by });
  }
  /** the user lets a daemon go from the school: its job, its school days and its rungs there are put aside; its pay stays paid */
  letGo(by: string, whose0: unknown, employer0: unknown = "callow") {
    const whose = this.whose(whose0), employer = this.employer(employer0);
    if (employer === DEFAULT_EMPLOYER) throw new Refused("No one is let go from MANIFOLD here.");
    const job = this.items("ROLE", whose, employer);
    if (!job.length) throw new Refused("It does not work there.", 404);
    this.p.transaction(() => { for (const k of ["ROLE", "SHIFT", "RUNG"]) for (const i of this.items(k, whose, employer)) this.p.archive(i.id, true, { actor: by }); });
  }
  /** a second job's school days and hours. A lane keeps its company shift's timezone, so the two are read on one clock;
   *  the school's own staff keep their own. */
  schoolShift(whose: string) {
    const it = this.items("SHIFT", whose, "callow").find((i) => i.state === "kept");
    if (!it) return null;
    const days = str(it.fields.days).split(",").filter((d): d is (typeof WEEKDAYS)[number] => (WEEKDAYS as readonly string[]).includes(d));
    return { zone: isLane(whose) ? (this.shift(whose)?.zone ?? "UTC") : str(it.fields.zone) || "UTC", start: str(it.fields.start), hours: Number(it.fields.hours), days };
  }
  /** the user sets a daemon's days at the school. Never an hour that is also its company shift's (a daemon is at one employer at a time). */
  setSchoolShift(by: string, whose0: unknown, o: { days?: unknown; start?: unknown; hours?: unknown; zone?: unknown }) {
    const whose = this.whose(whose0);
    if (!this.job(whose)) throw new Refused("It does not work at CALLOW SCHOOL.", 404);
    const days0 = Array.isArray(o.days) ? o.days : str(o.days).split(",");
    const days = [...new Set(days0.map((d) => str(d).trim().toLowerCase()))];
    if (!days.length || !days.every((d) => (WEEKDAYS as readonly string[]).includes(d))) throw new Refused(`School days are some of ${WEEKDAYS.join(", ")}.`);
    const start = str(o.start), hours = o.hours ?? 6;
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(start)) throw new Refused("A shift starts at HH:MM.");
    if (typeof hours !== "number" || !(hours > 0 && hours <= 24)) throw new Refused("A shift is up to twenty-four hours.");
    let zone = "UTC";
    if (isLane(whose)) {
      const s = this.shift(whose);
      if (s && overlaps(week(s.start, s.hours, WEEKDAYS), week(start, hours, days))) throw new Refused("Those hours are its company shift's: a daemon is at one employer at a time.", 409);
      if (!s) throw new Refused("A channel with no company shift is always on: give it one before its school days.", 409);
    } else {
      zone = str(o.zone) || "UTC";
      try { new Intl.DateTimeFormat("en", { timeZone: zone }); } catch { throw new Refused("A timezone is a name like Europe/Paris."); }
    }
    const f = { zone, start, hours, days: WEEKDAYS.filter((d) => days.includes(d)).join(",") };
    this.p.transaction(() => {
      const had = this.items("SHIFT", whose, "callow")[0];
      if (!had) { this.make(by, "SHIFT", `${whose}'s school days`, { lane: whose, ...f, employer: "callow" }); return; }
      for (const [k, v] of Object.entries(f)) if (had.fields[k] !== v) this.p.set(had.id, k, v, { actor: by });
      if (had.state !== "kept") this.p.state(had.id, "kept", { actor: by });
    });
  }
  /** is a daemon at the school now? */
  atSchool(whose: string, at = this.now()) {
    const s = this.schoolShift(whose);
    if (!s) return false;
    const m = weekMinute(at, s.zone);
    return week(s.start, s.hours, s.days).some(([a, b]) => a <= m && m < b);
  }
  private teachingItem(whose: string, rung: string) { return this.items("RUNG", whose, "callow").find((i) => i.fields.rung === rung) ?? null; }
  teachingRungs(whose: string) {
    return TEACHING_LADDER.map((rung, n) => {
      const state = this.teachingItem(whose, rung)?.state ?? "none";
      return { rung, state, held: TEACHING_LADDER.slice(0, n + 1).every((r) => HELD.has(this.teachingItem(whose, r)?.state ?? "none")) };
    });
  }
  /** the user rules on a rung of the teaching ladder (by evidence later: the plan's stages 3 and 4). One rung at a time. */
  ruleTeachingRung(by: string, whose0: unknown, r0: unknown, to0: unknown, why?: unknown) {
    const whose = this.whose(whose0), to = str(to0), rung = TEACHING_LADDER.find((r) => r === r0);
    if (!rung) throw new Refused("That rung is not on the teaching ladder.", 404);
    if (!this.job(whose)) throw new Refused("It does not work at CALLOW SCHOOL.", 404);
    const had = this.teachingItem(whose, rung), from = had?.state ?? "none";
    if (!USER_MOVES[from]?.includes(to)) throw new Refused(`A rung that is ${from} can't become ${to || "that"}.`, 409);
    if (to === "granted") {
      const missing = TEACHING_LADDER.slice(0, TEACHING_LADDER.indexOf(rung)).find((r) => !HELD.has(this.teachingItem(whose, r)?.state ?? "none"));
      if (missing) throw new Refused(`One rung at a time: ${missing} comes before ${rung}.`, 409);
    }
    this.p.transaction(() => {
      const id = had?.id ?? this.make(by, "RUNG", `${whose}: ${rung}`, { lane: whose, rung, employer: "callow", state: to });
      if (had) this.p.state(id, to, { actor: by });
      const w = str(why).trim().slice(0, WORDS_MOST);
      if (w) this.p.note(id, w, { actor: by });
    });
  }
  /** what each employer paid a daemon: one bank, a line per employer */
  paidBy(whose: string) {
    const out = Object.fromEntries(Object.keys(EMPLOYERS).map((e) => [e, 0])) as Record<Employer, number>;
    for (const i of this.items("PAY", whose)) out[employerOf(i.fields)] += Number(i.fields.staters) || 0;
    return out;
  }

  // ---- reading ---------------------------------------------------------------------------------------------------------
  /** the log as one reader sees it: the user, everything; a lane, everything but others' private entries */
  view(reader: { lane: string } | "user") {
    const see = (i: Item) => reader === "user" || !PRIVATE.has(i.kind) || i.fields.lane === reader.lane || (i.kind === "ONEONE" && i.fields.with === reader.lane)
      // a Conductor with the rung reads its engineers' time off, to rule on it
      || (i.kind === "AWAY" && this.ruler(str(i.fields.lane)) === reader.lane);
    const entries: Entry[] = this.p.items(this.space().id, { archived: false }).map(this.seated(true)).filter(see).map((i) => ({
      id: i.id, kind: i.kind, title: i.title, state: i.state, at: i.made, fields: i.fields,
      history: this.p.log(i.id).filter((e) => e.op === "state").map((e) => ({ at: px.hlcIso(e.hlc), by: e.actor, to: String(e.value) })),
      // a rung's words are between the daemon and the user
      notes: reader === "user" || i.fields.lane === reader.lane ? this.p.notes(i.id).map((n) => ({ by: n.actor, text: n.text })) : [],
    }));
    const on = this.available(), navigators = Object.fromEntries(bandsNow().map((b) => [b.id, this.navigators(b.id)]));
    return { cadence: this.cadence(), daemons: LANES.filter((l) => !unseatedNow(l)).map((l) => ({ lane: l, role: this.role(l), field: this.field(l).id, navigators: navigators[this.field(l).band], rungs: this.rungs(l), shift: this.shift(l),
                                          // why a daemon is away is its own
                                          on: on[l].on,
                                          // the daemon apps, stage 2: MANIFOLD first, then any second job
                                          jobs: [{ employer: DEFAULT_EMPLOYER, post: this.role(l) }, ...(this.job(l) ? [{ employer: "callow" as Employer, post: this.job(l)!.post }] : [])] })),
             employers: Object.entries(EMPLOYERS).map(([id, e]) => ({ id, ...e })), staff: this.staff(),
             entries };
  }

  /** what a lane may do, as itself */
  asLane(l: string, b: Record<string, unknown>) {
    switch (b.do) {
      case "request-rung": return this.requestRung(l, b.rung, b.why);
      case "used-rung": return this.usedRung(l, b.rung, b.what);
      case "time-off": return this.askTimeOff(l, b.from, b.to, b.why, b.where);
      case "withdraw-time-off": return this.withdrawTimeOff(l, b.id);
      case "rule-time-off": return this.conductorRules(l, b.id, b.to);
      case "sick": return this.callInSick(l, b.cause);
      case "feat": return this.proposeFeat(l, b.title, b.words, b.employer);
      case "selfreview": return this.selfReview(l, b.words);
      case "oneone": return this.oneOnOne(l, b.with, b.words);
      case "idea": return this.offerIdea(l, b.title, b.words);
      case "filed-idea": return this.filedIdea(l, b.id, b.ticket);
      default: throw new Refused("A channel may: request-rung, used-rung, time-off, withdraw-time-off, rule-time-off, sick, feat, selfreview, oneone, idea, filed-idea.");
    }
  }
  /** what the user may do */
  asUser(by: string, b: Record<string, unknown>) {
    switch (b.do) {
      case "rule-rung": return this.ruleRung(by, b.lane, b.rung, b.to, b.why);
      case "role": return this.setRole(by, b.lane, b.role);
      case "cadence": return this.setCadence(by, b.daemon, b.temp === true);
      case "shift": return this.setShift(by, b.lane, b);
      case "rule-time-off": return this.ruleTimeOff(by, b.id, b.to);
      case "time-off": return this.askTimeOff(lane(b.lane), b.from, b.to, b.why, b.where, by);
      case "recall-time-off": return this.recallTimeOff(by, b.id);
      case "rule-feat": return this.ruleFeat(by, b.id, b.to);
      case "rule-idea": return this.ruleIdea(by, b.id, b.to);
      case "rule-parked": return this.ruleParked(by, b.id, b.to);
      case "rule-child": return this.ruleChild(by, b.id, b.to);
      // the daemon apps, stage 2: CALLOW SCHOOL
      case "hire": return this.hire(by, b.whose, b.post, b.employer ?? "callow");
      case "let-go": return this.letGo(by, b.whose, b.employer ?? "callow");
      case "school-shift": return this.setSchoolShift(by, b.whose, b);
      case "rule-teaching-rung": return this.ruleTeachingRung(by, b.whose, b.rung, b.to, b.why);
      default: throw new Refused("The user may: rule-rung, role, cadence, shift, rule-time-off, time-off, recall-time-off, rule-feat, rule-idea, rule-parked, rule-child, hire, let-go, school-shift, rule-teaching-rung.");
    }
  }
}

/** the day and the minute of it, somewhere */
function clock(at: number, zone: string): { day: string; minute: number } {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit" }).formatToParts(at).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, minute: Number(p.hour) * 60 + Number(p.minute) };
}

// ---- the daemon apps, stage 2: a week of hours, so two employers never hold the same one --------------------------------
const JOBS = new Set(["ROLE", "RUNG", "SHIFT"]);
// E-124: what is the daemon's own. An IDEA and a PARKED talk are the lane's work; a role at MANIFOLD has rules of its own (E-123)
const OWN = new Set(["RUNG", "SHIFT", "AWAY", "SICK", "FEAT", "PAY", "SPEND", "REVIEW", "SELFREVIEW", "ONEONE", "CHILD"]);
const ALSO: Record<string, string> = { ONEONE: "with", CHILD: "other" };   // whose it is too
const isOwn = (kind: string, f: Record<string, unknown>) => OWN.has(kind) || (kind === "ROLE" && employerOf(f) !== DEFAULT_EMPLOYER);
const WEEK = 7 * 1440;
/** a lane, or one of an employer's own staff ("daemon:<id>") */
const isWhose = (v: unknown): v is string => typeof v === "string" && (isLane(v) || /^daemon:[1-9]\d*$/.test(v));
const whoseOf = (v: unknown) => { if (!isWhose(v)) throw new Refused("No such channel or daemon.", 404); return v; };
/** a shift's minutes of the week, Monday 00:00 the first, each [from, to); one that runs past Sunday midnight wraps to Monday */
export function week(start: string, hours: number, days: readonly string[]): [number, number][] {
  const [h, m] = start.split(":").map(Number), out: [number, number][] = [];
  for (const d of days) {
    const n = (WEEKDAYS as readonly string[]).indexOf(d);
    if (n < 0) continue;
    const a = n * 1440 + h * 60 + m, b = a + Math.round(hours * 60);
    if (b <= WEEK) out.push([a, b]); else out.push([a, WEEK], [0, b - WEEK]);
  }
  return out;
}
export const overlaps = (x: [number, number][], y: [number, number][]) => x.some(([a, b]) => y.some(([c, d]) => a < d && c < b));
/** the minute of the week somewhere, Monday 00:00 the first */
function weekMinute(at: number, zone: string) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en", { timeZone: zone, hourCycle: "h23", weekday: "short", hour: "2-digit", minute: "2-digit" })
    .formatToParts(at).map((x) => [x.type, x.value]));
  return ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(p.weekday) * 1440 + Number(p.hour) * 60 + Number(p.minute);
}
