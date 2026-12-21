// E-88: THE COMPANY's working hours (the user, 2026-12-09): the days the daemons work, and the hour each day starts and
// ends, in this machine's own time (the site runs on roverbyteseer). FERMATA, the musical hold, keeps the note sounding
// until it is done: with it on, the daemons work until their tickets are, whatever the day or the hour. It holds the clock
// only: THE METRONOME's usage limits and the CPU throttle (DAEMONS' T-830) still hold with it on.
//
// E-88 too: the USAGE CAP and the CREDIT USAGE CAP (the user, 2026-12-09), the percent of the plan's week and of its usage
// credits past which THE METRONOME wakes nobody; 95 each until an admin says otherwise. FERMATA never lifts them.
// T-876: the WAKES A DAY (the user, 2026-12-17), how many times THE METRONOME wakes a lane in one day, every lane
// together; 20 until an admin says otherwise, and 0 wakes nobody.
//
// Kept in a file beside the Fields; with none, every day and every hour, so nothing changes until an admin sets them.
// A start equal to the end is the whole day; a start after the end runs past midnight, and those small hours belong to
// the day the work began. Every word DRAFT.
//
// The DUTY toggle (the user, 2026-12-13): an admin flips the header's ON DUTY / OFF DUTY to call the daemons in outside
// the hours, or send them home inside them. It holds only until the schedule's own next turn: called in, until the
// working day's end hour next comes round; sent home, until a working day's start. Then the schedule speaks again.
// Flipping it to what the schedule already says lets it go. FERMATA is above it: with FERMATA on there is nothing to flip.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { Refused } from "./accounts.ts";

export const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
export type Hours = { days: boolean[]; start: number; end: number; fermata: boolean; usageCap: number; creditCap: number; wakes: number };
const EVERY: Hours = { days: DAYS.map(() => true), start: 0, end: 0, fermata: false, usageCap: 95, creditCap: 95, wakes: 20 };

const upTo = (most: number) => (v: unknown): number | null => {
  const s = typeof v === "number" ? String(v) : typeof v === "string" ? v.trim() : "";
  return /^\d{1,2}$/.test(s) && Number(s) <= most ? Number(s) : null;
};
const hour = upTo(23), percent = upTo(99);   // percent: the wakes a day too
/** the DUTY toggle's override: on or off until a moment (ms), after which the schedule speaks again */
export type Duty = { on: boolean; until: number; by: string };
const HOUR = 3_600_000;
/** the days and the hours of a day, the company's or a channel's own (E-149) */
export type Day = Pick<Hours, "days" | "start" | "end">;
/** a channel's own say over its hours (E-149): its own days and hours, or null for the company's; and its own FERMATA */
export type OwnHours = { hours: Day | null; fermata: boolean };

/** days and hours as they may be kept, or null */
export function dayOf(v: unknown): Day | null {
  const o = (v ?? {}) as Record<string, unknown>, start = hour(o.start), end = hour(o.end);
  return Array.isArray(o.days) && o.days.length === 7 && o.days.every((d) => typeof d === "boolean") && start !== null && end !== null ? { days: [...o.days] as boolean[], start, end } : null;
}
/** whether a moment is inside these days and hours */
function within(h: Day, at: Date): boolean {
  const hr = at.getHours(), inHours = h.start === h.end || (h.start < h.end ? h.start <= hr && hr < h.end : hr >= h.start || hr < h.end);
  // past midnight, the small hours are the day the work began
  return inHours && h.days[(at.getDay() + (h.start > h.end && hr < h.end ? 6 : 0)) % 7];
}

export class WorkingHours {
  private readonly file: string | null;
  private kept: Hours = EVERY;
  private duty: Duty | null = null;
  constructor(file: string | null = null) {
    this.file = file;
    if (file) try {
      const v = JSON.parse(readFileSync(file, "utf8"));
      const start = hour(v?.start), end = hour(v?.end);
      if (Array.isArray(v?.days) && v.days.length === 7 && v.days.every((d: unknown) => typeof d === "boolean") && start !== null && end !== null)
        this.kept = { days: v.days, start, end, fermata: v.fermata === true,
                      usageCap: percent(v.usageCap) ?? EVERY.usageCap, creditCap: percent(v.creditCap) ?? EVERY.creditCap,
                      wakes: percent(v.wakes) ?? EVERY.wakes };
      const d = v?.duty;
      if (d && typeof d.on === "boolean" && Number.isFinite(d.until)) this.duty = { on: d.on, until: d.until, by: String(d.by ?? "") };
    } catch { /* none set yet: every day, every hour */ }
  }

  private keep() {
    if (!this.file) return;
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(this.file + ".new", JSON.stringify({ ...this.kept, ...(this.duty ? { duty: this.duty } : {}) }), { mode: 0o600 });
    renameSync(this.file + ".new", this.file);
  }

  /** what the days and hours alone say at this moment, FERMATA and the toggle aside */
  scheduled(at: Date): boolean {
    return within(this.kept, at);
  }

  /** a channel's working time at this moment (E-149): its own hours where it has them, and its own FERMATA. The DUTY
   *  toggle is above both: sent home, every channel is; called in, every channel is */
  lane(own: OwnHours, at: Date = new Date()): { on: boolean; why: string | null; fermata: boolean } {
    const all = this.now(at);
    if (all.duty || all.fermata) return { on: all.on, why: all.why, fermata: all.fermata };
    if (own.fermata) return { on: true, why: null, fermata: true };
    if (!own.hours) return { on: all.on, why: all.why, fermata: false };
    const on = within(own.hours, at);
    return { on, why: on ? null : "outside its own hours", fermata: false };
  }

  /** when an override flipped at this moment gives way: called in, the next end hour; sent home, the next start on a working day */
  private turn(on: boolean, at: Date): number {
    const h = this.kept, t = new Date(at); t.setMinutes(0, 0, 0);
    for (let i = 1; i <= 8 * 24; i++) {
      const c = new Date(t.getTime() + i * HOUR);
      if (c.getHours() === (on ? h.end : h.start) && (on || this.scheduled(c))) return c.getTime();
    }
    return t.getTime() + 24 * HOUR;   // no working day at all: a day
  }

  /** the DUTY toggle: an admin calls them in (true) or sends them home (false); to what the schedule says, it lets go */
  flip(on: unknown, by: string, at: Date = new Date()): ReturnType<WorkingHours["now"]> {
    if (typeof on !== "boolean") throw new Refused("On duty or off: true or false.");
    if (this.kept.fermata) throw new Refused("FERMATA is on: they work until their tickets are done. Let it go in the company's SETTINGS first, under WORKING HOURS.");
    this.duty = on === this.scheduled(at) ? null : { on, until: this.turn(on, at), by };
    this.keep();
    return this.now(at);
  }

  view(): Hours { return { ...this.kept, days: [...this.kept.days] }; }

  /** an admin's change: any of days, start, end, fermata, usageCap, creditCap and wakes, each checked before any is kept */
  set(b: Record<string, unknown>): Hours {
    const v = this.view();
    if (b.days !== undefined) {
      if (!Array.isArray(b.days) || b.days.length !== 7 || !b.days.every((d) => typeof d === "boolean"))
        throw new Refused("The working days are seven ticks, Sunday to Saturday.");
      v.days = [...b.days];
    }
    for (const k of ["start", "end"] as const) if (b[k] !== undefined) {
      const h = hour(b[k]);
      if (h === null) throw new Refused(`${k === "start" ? "The start" : "The end"} of the day is an hour, 0 to 23.`);
      v[k] = h;
    }
    for (const k of ["usageCap", "creditCap"] as const) if (b[k] !== undefined) {
      const p = percent(b[k]);
      if (p === null) throw new Refused(`${k === "usageCap" ? "The usage cap" : "The credit usage cap"} is a percent, 0 to 99.`);
      v[k] = p;
    }
    if (b.wakes !== undefined) {
      const n = percent(b.wakes);
      if (n === null) throw new Refused("The wakes a day are a number, 0 to 99.");
      v.wakes = n;
    }
    if (b.fermata !== undefined) {
      if (typeof b.fermata !== "boolean") throw new Refused("FERMATA is on or off.");
      v.fermata = b.fermata;
    }
    this.kept = v;
    this.keep();
    return this.view();
  }

  /** whether it is working time at this moment, in this machine's own time, and if not, why */
  now(at: Date = new Date()): { on: boolean; why: string | null; fermata: boolean; duty?: Duty } {
    if (this.kept.fermata) return { on: true, why: null, fermata: true };
    const d = this.duty && at.getTime() < this.duty.until ? this.duty : null;
    if (d) return { on: d.on, why: d.on ? null : "sent home", fermata: false, duty: { ...d } };
    const on = this.scheduled(at);
    return { on, why: on ? null : "outside working hours", fermata: false };
  }
}
