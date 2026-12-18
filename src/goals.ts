// T-880: GOALS -- the user's goals, a short list, each short, medium or long term, and every ticket that serves one naming
// it in its Goal field (PRAXIS's field 103, beside E-119's Band and Field). The user writes, orders and finishes them here;
// anyone signed in reads them, and the channels by their keys. A goal's progress, velocity and acceleration are counted
// from its tickets, never kept. Every word DRAFT.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { Refused } from "./accounts.ts";
import { isWorking, type Ticket } from "./redmine.ts";

export const HORIZONS = ["short", "medium", "long"] as const;
export type Horizon = (typeof HORIZONS)[number];
/** the open goals at most: short enough that every ticket can name one */
export const GOALS_MOST = 7;
export type Goal = { id: string; title: string; why: string; horizon: Horizon; made: string; done: string | null };
export type Progress = { total: number; closed: number; working: number; open: number;
                         /** tickets closed a week, over the last two */ velocity: number;
                         /** this week's closings less last week's */ acceleration: number; lanes: string[] };
type Kept = { goals: Goal[]; next: number };

const DAY = 24 * 60 * 60 * 1000, TITLE_MOST = 120, WHY_MOST = 600;
export const GOAL_ID = /^G-\d{1,4}$/;

const words = (v: unknown, most: number, what: string, needed = true) => {
  const s = typeof v === "string" ? v.trim().replace(/\s+/g, " ") : v === undefined || v === null ? "" : null;
  if (s === null || (needed && !s)) throw new Refused(`A goal needs ${what}.`);
  if (s.length > most) throw new Refused(`${what[0].toUpperCase()}${what.slice(1)} is ${most} letters at most.`);
  return s;
};
const horizon = (v: unknown): Horizon => {
  if (!(HORIZONS as readonly unknown[]).includes(v)) throw new Refused("A goal is short, medium or long term.");
  return v as Horizon;
};

export class Goals {
  private readonly file: string | null;
  private readonly now: () => number;
  private kept: Kept = { goals: [], next: 1 };
  /** `file` null keeps them in memory (the tests) */
  constructor(file: string | null, now: () => number = Date.now) {
    this.file = file; this.now = now;
    if (file) try { const k = JSON.parse(readFileSync(file, "utf8")); if (Array.isArray(k.goals)) this.kept = { goals: k.goals, next: Number(k.next) || k.goals.length + 1 }; }
      catch (e) { if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e; }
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
  has(id: string) { return this.kept.goals.some((g) => g.id === id); }

  /** an admin's change: {do: add, title, why?, horizon} | {do: edit, id, title?, why?, horizon?} | {do: move, id, to}
   *  | {do: done, id, done} | {do: remove, id} (only a goal no ticket names) */
  act(b: Record<string, unknown>, named: (id: string) => number = () => 0): Goal[] {
    const at = new Date(this.now()).toISOString(), open = this.kept.goals.filter((g) => !g.done);
    switch (b.do) {
      case "add": {
        if (open.length >= GOALS_MOST) throw new Refused(`${GOALS_MOST} open goals at most: finish one first.`, 409);
        const title = words(b.title, TITLE_MOST, "a title"), why = words(b.why, WHY_MOST, "why", false), h = horizon(b.horizon);
        const g: Goal = { id: `G-${this.kept.next++}`, title, why, horizon: h, made: at, done: null };   // an id only for a goal made
        const i = this.kept.goals.findIndex((x) => x.done);
        this.kept.goals.splice(i < 0 ? this.kept.goals.length : i, 0, g);
        break;
      }
      case "edit": {
        const g = this.find(b.id);
        if (b.title !== undefined) g.title = words(b.title, TITLE_MOST, "a title");
        if (b.why !== undefined) g.why = words(b.why, WHY_MOST, "why", false);
        if (b.horizon !== undefined) g.horizon = horizon(b.horizon);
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
        break;
      }
      default: throw new Refused("Send {do: add | edit | move | done | remove}.");
    }
    this.save();
    return this.list();
  }

  /** a goal's progress from the tickets that name it */
  progress(id: string, tickets: Ticket[]): Progress {
    const its = tickets.filter((t) => t.goal === id), now = this.now();
    const closedIn = (from: number, to: number) => its.filter((t) => t.closed && Date.parse(t.closed) > now - to * DAY && Date.parse(t.closed) <= now - from * DAY).length;
    const thisWeek = closedIn(0, 7), lastWeek = closedIn(7, 14), open = its.filter((t) => !t.closed);
    return { total: its.length, closed: its.length - open.length, working: open.filter((t) => isWorking(t.status)).length, open: open.length,
             velocity: (thisWeek + lastWeek) / 2, acceleration: thisWeek - lastWeek,
             lanes: [...new Set(open.map((t) => t.lane).filter((l): l is string => !!l))].sort() };
  }
}
