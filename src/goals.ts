// T-880: GOALS -- the user's goals, a short list, each short, medium or long term, and every ticket that serves one naming
// it in its Goal field (PRAXIS's field 103, beside E-119's Band and Field). The user writes, orders and finishes them here;
// anyone signed in reads them, and the channels by their keys. A goal's progress, velocity and acceleration are counted
// from its tickets, never kept. Every word DRAFT.
import { counted } from "./waysteps.ts";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { Refused } from "./accounts.ts";
import { isSetAside, isWorking, PROJECTS, type Ticket } from "./redmine.ts";

export const HORIZONS = ["short", "medium", "long"] as const;
export type Horizon = (typeof HORIZONS)[number];
/** the open goals at most: short enough that every ticket can name one */
export const GOALS_MOST = 7;
/** T-890: larger than a Revolution (covers a Quarterly-Harvest), about one, or smaller (a cycle, a third of one) */
export const SIZES = ["large", "medium", "small"] as const;
export type Size = (typeof SIZES)[number];
/** T-890: where a Campaign sits on THE ALMANAC: a year, one of its eight Revolutions (0 to 7, two a quarter), and for a
 *  small one the cycle (0 to 2) */
export type Placed = { year: number; slot: number; third: number | null };
export type Goal = { id: string; title: string; why: string; horizon: Horizon; size: Size; placed: Placed | null; made: string; done: string | null };
/** how much of a Revolution a Campaign takes, in thirds (a cycle each); a large one takes all of both its quarter's */
export const THIRDS: Record<Size, number> = { large: 3, medium: 3, small: 1 };
/** T-890: what a Revolution holds, in thirds: `fits` as planned, `most` the limit when the estimate is stretched */
export type Room = { fits: number; most: number };
export const roomFor = (machines: number): Room => { const fits = 3 * Math.max(1, machines); return { fits, most: Math.ceil(fits * 1.5) }; };
export type Progress = { total: number; closed: number; working: number; open: number;
                         /** tickets closed a week, over the last two */ velocity: number;
                         /** this week's closings less last week's */ acceleration: number; lanes: string[] };
/** E-134: a Quest (project), between a Campaign and its Challenges (tickets). One with a `project` is a PRAXIS project, always
 *  here, holding each of its tickets that names no other; a smaller one holds the tickets that name it. */
export type Quest = { id: string; title: string; why: string; project: string | null; campaign: string | null;
                      placed: { year: number; slot: number } | null; made: string; done: string | null };
type Kept = { goals: Goal[]; next: number; quests: Quest[]; nextQuest: number };

const DAY = 24 * 60 * 60 * 1000, TITLE_MOST = 120, WHY_MOST = 600;
export const GOAL_ID = /^G-\d{1,4}$/, QUEST_ID = /^Q-\d{1,4}$/;
/** a smaller Quest's titles and goals are as long as a Campaign's; this many open at most */
export const QUESTS_MOST = 60;

const words = (v: unknown, most: number, what: string, needed = true) => {
  const s = typeof v === "string" ? v.trim().replace(/\s+/g, " ") : v === undefined || v === null ? "" : null;
  if (s === null || (needed && !s)) throw new Refused(`A goal needs ${what}.`);
  if (s.length > most) throw new Refused(`${what[0].toUpperCase()}${what.slice(1)} is ${most} letters at most.`);
  return s;
};
const sizeOf = (v: unknown): Size => {
  if (!(SIZES as readonly unknown[]).includes(v)) throw new Refused("A Campaign is large, medium or small.");
  return v as Size;
};
/** the Revolutions (0 to 7) a placed Campaign covers */
export const covers = (g: Pick<Goal, "size" | "placed">): number[] =>
  !g.placed ? [] : g.size === "large" ? [g.placed.slot - (g.placed.slot % 2), g.placed.slot - (g.placed.slot % 2) + 1] : [g.placed.slot];
const horizon = (v: unknown): Horizon => {
  if (!(HORIZONS as readonly unknown[]).includes(v)) throw new Refused("A goal is short, medium or long term.");
  return v as Horizon;
};

/** a Revolution of a year, as a request says it */
const spot = (b: Record<string, unknown>) => {
  const year = Number(b.year), slot = Number(b.slot);
  if (!Number.isInteger(year) || year < 2026 || year > 2100) throw new Refused("Place it in a year.");
  if (!Number.isInteger(slot) || slot < 0 || slot > 7) throw new Refused("Place it on one of the year's eight Revolutions.");
  return { year, slot };
};

export class Goals {
  private readonly file: string | null;
  private readonly now: () => number;
  private kept: Kept = { goals: [], next: 1, quests: [], nextQuest: 1 };
  /** `file` null keeps them in memory (the tests) */
  constructor(file: string | null, now: () => number = Date.now) {
    this.file = file; this.now = now;
    if (file) try { const k = JSON.parse(readFileSync(file, "utf8")); if (Array.isArray(k.goals)) this.kept = { goals: k.goals.map((g: Goal) => ({ ...g, size: g.size ?? "medium", placed: g.placed ?? null })), next: Number(k.next) || k.goals.length + 1,
        quests: Array.isArray(k.quests) ? k.quests : [], nextQuest: Number(k.nextQuest) || 1 }; }
      catch (e) { if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e; }
    for (const p of PROJECTS) if (!this.kept.quests.some((q) => q.project === p.ident))
      this.kept.quests.push({ id: `Q-${this.kept.nextQuest++}`, title: p.name, why: "", project: p.ident, campaign: null, placed: null, made: new Date(this.now()).toISOString(), done: null });
  }
  private save() {
    if (!this.file) return;
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(this.file + ".tmp", JSON.stringify(this.kept, null, 1), { mode: 0o600 });
    renameSync(this.file + ".tmp", this.file);
  }
  private find(id: unknown) {
    const g = this.kept.goals.find((x) => x.id === id);
    if (!g) throw new Refused("No such goal.", 404);
    return g;
  }

  /** every goal, open ones first in the user's order, then the ones done, newest first */
  list(): Goal[] {
    const open = this.kept.goals.filter((g) => !g.done), done = this.kept.goals.filter((g) => g.done);
    return [...open, ...done.sort((a, b) => b.done!.localeCompare(a.done!))].map((g) => ({ ...g }));
  }
  /** E-134: every Quest, the open ones first, the PRAXIS projects at their head */
  quests(): Quest[] {
    return [...this.kept.quests].sort((a, b) => Number(!!a.done) - Number(!!b.done) || Number(!a.project) - Number(!b.project)).map((q) => ({ ...q }));
  }
  quest(id: unknown): Quest {
    const q = this.kept.quests.find((x) => x.id === id);
    if (!q) throw new Refused("No such Quest.", 404);
    return q;
  }
  /** each ticket with the Quest it is in and the Campaign it serves: its own, else its project's, else its Quest's */
  ladder<T extends Ticket>(tickets: T[]): T[] {
    const by = new Map(this.kept.quests.map((q) => [q.id, q])), home = new Map(this.kept.quests.filter((q) => q.project).map((q) => [q.project!, q])), c = counted(tickets);
    return tickets.map((t) => { const q = by.get(t.quest ?? "") ?? home.get(t.project); return { ...t, counts: c.get(t.id)!.counts, quest: q?.id ?? null, goal: t.goal || q?.campaign || null }; });
  }
  has(id: string) { return this.kept.goals.some((g) => g.id === id); }

  /** what one Revolution of a year holds already, in thirds */
  used(year: number, slot: number, but?: string): number {
    return this.kept.goals.filter((g) => !g.done && g.id !== but && g.placed?.year === year && covers(g).includes(slot))
      .reduce((n, g) => n + THIRDS[g.size], 0);
  }

  /** an admin's change: {do: add, title, why?, horizon, size?} | {do: edit, id, title?, why?, horizon?, size?} | {do: move, id, to}
   *  | {do: done, id, done} | {do: remove, id} (only a goal no ticket names) | {do: place, id, year, slot, third?} | {do: unplace, id} */
  act(b: Record<string, unknown>, named: (id: string) => number = () => 0, room: Room = roomFor(1)): Goal[] {
    const at = new Date(this.now()).toISOString(), open = this.kept.goals.filter((g) => !g.done);
    switch (b.do) {
      case "add": {
        if (open.length >= GOALS_MOST) throw new Refused(`${GOALS_MOST} open goals at most: finish one first.`, 409);
        const title = words(b.title, TITLE_MOST, "a title"), why = words(b.why, WHY_MOST, "why", false), h = horizon(b.horizon);
        const size = b.size === undefined ? "medium" : sizeOf(b.size);
        const g: Goal = { id: `G-${this.kept.next++}`, title, why, horizon: h, size, placed: null, made: at, done: null };   // an id only for a goal made
        const i = this.kept.goals.findIndex((x) => x.done);
        this.kept.goals.splice(i < 0 ? this.kept.goals.length : i, 0, g);
        break;
      }
      case "edit": {
        const g = this.find(b.id);
        if (b.title !== undefined) g.title = words(b.title, TITLE_MOST, "a title");
        if (b.why !== undefined) g.why = words(b.why, WHY_MOST, "why", false);
        if (b.horizon !== undefined) g.horizon = horizon(b.horizon);
        if (b.size !== undefined && sizeOf(b.size) !== g.size) {
          const was = g.size;
          g.size = sizeOf(b.size);
          if (g.placed) {
            if (g.size === "small") g.placed.third ??= 0; else g.placed.third = null;
            try { this.fits(g, room); } catch (e) { g.size = was; throw e; }
          }
        }
        break;
      }
      case "move": {
        const g = this.find(b.id);
        if (g.done) throw new Refused("A goal that is done keeps its place.");
        const to = Number(b.to);
        if (!Number.isInteger(to) || to < 0 || to >= open.length) throw new Refused("Move it to a place among the open goals.");
        const rest = open.filter((x) => x !== g);
        rest.splice(to, 0, g);
        this.kept.goals = [...rest, ...this.kept.goals.filter((x) => x.done)];
        break;
      }
      case "done": {
        const g = this.find(b.id);
        if (typeof b.done !== "boolean") throw new Refused("done is true or false.");
        if (!b.done && g.done && open.length >= GOALS_MOST) throw new Refused(`${GOALS_MOST} open goals at most: finish one first.`, 409);
        if (b.done !== !!g.done) {
          g.done = b.done ? at : null;
          this.kept.goals = [...this.kept.goals.filter((x) => !x.done), ...this.kept.goals.filter((x) => x.done)];
        }
        break;
      }
      case "remove": {
        const g = this.find(b.id), n = named(g.id);
        if (n) throw new Refused(`${n} ticket${n === 1 ? " names" : "s name"} ${g.id}: mark it done instead.`, 409);
        this.kept.goals = this.kept.goals.filter((x) => x !== g);
        for (const q of this.kept.quests) if (q.campaign === g.id) q.campaign = null;
        break;
      }
      case "place": {
        const g = this.find(b.id);
        if (g.done) throw new Refused("A Campaign that is done keeps its place.");
        const { year, slot } = spot(b), third = g.size === "small" ? Number(b.third ?? 0) : null;
        if (third !== null && (!Number.isInteger(third) || third < 0 || third > 2)) throw new Refused("A small Campaign goes in one of a Revolution's three cycles.");
        const was = g.placed;
        g.placed = { year, slot, third };
        try { this.fits(g, room); } catch (e) { g.placed = was; throw e; }
        break;
      }
      case "unplace": this.find(b.id).placed = null; break;
      case "quest-add": {
        if (this.kept.quests.filter((q) => !q.done).length >= QUESTS_MOST) throw new Refused(`${QUESTS_MOST} open Quests at most: finish one first.`, 409);
        const title = words(b.title, TITLE_MOST, "a title"), why = words(b.why, WHY_MOST, "why", false), campaign = this.campaign(b.campaign);
        this.kept.quests.push({ id: `Q-${this.kept.nextQuest++}`, title, why, project: null, campaign, placed: null, made: at, done: null });
        break;
      }
      case "quest-edit": {
        const q = this.quest(b.id), title = b.title === undefined ? q.title : words(b.title, TITLE_MOST, "a title");
        if (q.project && title !== q.title) throw new Refused("A PRAXIS project keeps its name.");
        if (b.why !== undefined) q.why = words(b.why, WHY_MOST, "why", false);
        q.title = title;
        break;
      }
      case "quest-campaign": { const q = this.quest(b.id); q.campaign = this.campaign(b.campaign); break; }
      case "quest-done": {
        const q = this.quest(b.id);
        if (typeof b.done !== "boolean") throw new Refused("done is true or false.");
        if (q.project) throw new Refused("A PRAXIS project stays open: its new tickets come into it.");
        if (b.done !== !!q.done) q.done = b.done ? at : null;
        break;
      }
      case "quest-remove": {
        const q = this.quest(b.id), n = named(q.id);
        if (q.project) throw new Refused("A PRAXIS project is always a Quest.");
        if (n) throw new Refused(`${n} ticket${n === 1 ? " is" : "s are"} in ${q.id}: mark it done instead.`, 409);
        this.kept.quests = this.kept.quests.filter((x) => x !== q);
        break;
      }
      case "quest-place": { const q = this.quest(b.id); q.placed = spot(b); break; }
      case "quest-unplace": this.quest(b.id).placed = null; break;
      default: throw new Refused("Send {do: add | edit | move | done | remove | place | unplace, or quest-add | quest-edit | quest-campaign | quest-done | quest-remove | quest-place | quest-unplace}.");
    }
    this.save();
    return this.list();
  }

  /** the open Campaign a Quest is given to; null or "" is none */
  private campaign(id: unknown): string | null {
    if (id === undefined || id === null || id === "") return null;
    const g = this.find(id);
    if (g.done) throw new Refused("That Campaign is done: open it again first.", 409);
    return g.id;
  }

  /** refused when a Revolution it covers would hold more than the limit */
  private fits(g: Goal, room: Room) {
    for (const slot of covers(g)) {
      const n = this.used(g.placed!.year, slot, g.id) + THIRDS[g.size];
      if (n > room.most) throw new Refused(`That Revolution would hold ${n} cycles of work; with the machines connected it holds ${room.fits}, and ${room.most} at most.`, 409);
    }
  }

  /** a goal's progress from the tickets that name it */
  progress(id: string, tickets: Ticket[]): Progress { return this.count(tickets.filter((t) => t.goal === id)); }
  /** what a set of tickets comes to */
  count(all: Ticket[]): Progress {
    const its = all.filter((t) => !isSetAside(t.status) && t.counts !== false);   // T-893: a duplicate or a cancelled one is neither done nor to do
    const now = this.now();
    const closedIn = (from: number, to: number) => its.filter((t) => t.closed && Date.parse(t.closed) > now - to * DAY && Date.parse(t.closed) <= now - from * DAY).length;
    const thisWeek = closedIn(0, 7), lastWeek = closedIn(7, 14), open = its.filter((t) => !t.closed);
    return { total: its.length, closed: its.length - open.length, working: open.filter((t) => isWorking(t.status)).length, open: open.length,
             velocity: (thisWeek + lastWeek) / 2, acceleration: thisWeek - lastWeek,
             lanes: [...new Set(open.map((t) => t.lane).filter((l): l is string => !!l))].sort() };
  }
}

/** T-890: one of THE ALMANAC's eight panes: the half of a quarter, and the real Revolution whose middle falls in it */
export type Pane = { slot: number; from: string; to: string;
                     revolution: { name: string; start: string; end: string; cycles: { name: string; long: string; start: string; end: string }[] } | null;
                     latent: { name: string; long: string; start: string; end: string }[] };
type C = { name: string; long: string; start: string; end: string };
const day = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);
const mid = (a: string, b: string) => new Date((Date.parse(a) + Date.parse(b)) / 2).toISOString().slice(0, 10);

/** the year's eight panes: each quarter split at its middle day; `cycles` the calendar's (calendar.ts) */
export function almanac(year: number, cycles: C[]): Pane[] {
  const revs = new Map<string, C[]>();
  for (const c of cycles) { const r = /^(R\d+)C\d+[FH]$/.exec(c.name)?.[1]; if (r) revs.set(r, [...(revs.get(r) ?? []), c]); }
  return Array.from({ length: 8 }, (_, slot) => {
    const q = Math.floor(slot / 2), qFrom = day(year, 3 * q, 1), qTo = day(year, 3 * q + 3, 0), half = mid(qFrom, qTo);
    const from = slot % 2 ? day(year, 3 * q, 1 + Math.round((Date.parse(half) - Date.parse(qFrom)) / 864e5) + 1) : qFrom, to = slot % 2 ? qTo : half;
    const r = [...revs].find(([, cs]) => { const m = mid(cs[0].start, cs[cs.length - 1].end); return m >= from && m <= to; });
    return { slot, from, to,
             revolution: r ? { name: r[0], start: r[1][0].start, end: r[1][r[1].length - 1].end, cycles: r[1] } : null,
             latent: cycles.filter((c) => /L$/.test(c.name) && c.start <= to && c.end >= from) };
  });
}
