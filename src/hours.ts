// E-88: THE COMPANY's working hours (the user, 2026-12-09): the days the daemons work, and the hour each day starts and
// ends, in this machine's own time (the site runs on roverbyteseer). FERMATA, the musical hold, keeps the note sounding
// until it is done: with it on, the daemons work until their tickets are, whatever the day or the hour. It holds the clock
// only: THE METRONOME's usage limits and the CPU throttle (DAEMONS' T-830) still hold with it on.
//
// E-88 too: the USAGE CAP and the CREDIT USAGE CAP (the user, 2026-12-09), the percent of the plan's week and of its usage
// credits past which THE METRONOME wakes nobody; 95 each until an admin says otherwise. FERMATA never lifts them.
//
// Kept in a file beside the Fields; with none, every day and every hour, so nothing changes until an admin sets them.
// A start equal to the end is the whole day; a start after the end runs past midnight, and those small hours belong to
// the day the work began. Every word DRAFT.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { Refused } from "./accounts.ts";

export const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
export type Hours = { days: boolean[]; start: number; end: number; fermata: boolean; usageCap: number; creditCap: number };
const EVERY: Hours = { days: DAYS.map(() => true), start: 0, end: 0, fermata: false, usageCap: 95, creditCap: 95 };

const upTo = (most: number) => (v: unknown): number | null => {
  const s = typeof v === "number" ? String(v) : typeof v === "string" ? v.trim() : "";
  return /^\d{1,2}$/.test(s) && Number(s) <= most ? Number(s) : null;
};
const hour = upTo(23), percent = upTo(99);

export class WorkingHours {
  private readonly file: string | null;
  private kept: Hours = EVERY;
  constructor(file: string | null = null) {
    this.file = file;
    if (file) try {
      const v = JSON.parse(readFileSync(file, "utf8"));
      const start = hour(v?.start), end = hour(v?.end);
      if (Array.isArray(v?.days) && v.days.length === 7 && v.days.every((d: unknown) => typeof d === "boolean") && start !== null && end !== null)
        this.kept = { days: v.days, start, end, fermata: v.fermata === true,
                      usageCap: percent(v.usageCap) ?? EVERY.usageCap, creditCap: percent(v.creditCap) ?? EVERY.creditCap };
    } catch { /* none set yet: every day, every hour */ }
  }

  view(): Hours { return { ...this.kept, days: [...this.kept.days] }; }

  /** an admin's change: any of days, start, end, fermata, usageCap and creditCap, each checked before any is kept */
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
    if (b.fermata !== undefined) {
      if (typeof b.fermata !== "boolean") throw new Refused("FERMATA is on or off.");
      v.fermata = b.fermata;
    }
    if (this.file) {
      mkdirSync(dirname(this.file), { recursive: true });
      writeFileSync(this.file + ".new", JSON.stringify(v), { mode: 0o600 });
      renameSync(this.file + ".new", this.file);
    }
    this.kept = v;
    return this.view();
  }

  /** whether it is working time at this moment, in this machine's own time, and if not, why */
  now(at: Date = new Date()): { on: boolean; why: string | null; fermata: boolean } {
    const h = this.kept;
    if (h.fermata) return { on: true, why: null, fermata: true };
    const hr = at.getHours();
    const inHours = h.start === h.end || (h.start < h.end ? h.start <= hr && hr < h.end : hr >= h.start || hr < h.end);
    // past midnight, the small hours are the day the work began
    const day = (at.getDay() + (h.start > h.end && hr < h.end ? 6 : 0)) % 7;
    const on = inHours && h.days[day];
    return { on, why: on ? null : "outside working hours", fermata: false };
  }
}
