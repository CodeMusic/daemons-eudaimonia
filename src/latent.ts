// E-102 (CEREMONIES, docs/superpowers/specs/2026-12-13-ceremonies-design.md section 8b): LATENT cycles, as credit. The user,
// 2026-12-13: "the (at least once, up to twice per year) LATENT sprints ... We have 2 in credit, and you can trigger at any
// time the next sprint to be one; right now they would otherwise occur in March and September." Kept here: the credit
// and every time an admin called the next cycle LATENT. A call spends a credit and takes the year's next planned one off.
// DAEMONS' `tools/tickets.py latent --write` (T-850) reads the calls (GET as a lane) into FRM/latent.json: the cycle after
// the one a call was made in is LATENT, R<n>L, two weeks, and every later cycle starts two weeks on. Uncalled, a planned
// month still brings its LATENT cycle (calendar.ts cycles) and spends a credit.
// Every word DRAFT.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { Refused } from "./accounts.ts";
import { monthOf, standing } from "./calendar.ts";
export { PLANNED } from "./calendar.ts";

export const CREDIT = 2;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export type Call = { at: string; by: string; why: string };
export type LatentView = { credit: number; planned: string[]; next: string; called: Call | null; calls: Call[] };
const WHY_MOST = 300, FRESH_DAYS = 14;

export class Latent {
  private readonly file: string | null;
  private readonly now: () => number;
  private calls: Call[] = [];
  constructor(file: string | null, now: () => number = Date.now) {
    this.file = file; this.now = now;
    if (file) try { const v = JSON.parse(readFileSync(file, "utf8")); if (Array.isArray(v?.calls)) this.calls = v.calls; } catch { /* none called yet */ }
  }

  view(): LatentView {
    // the planned months still standing (calendar.ts standing, as tickets.py); one that has passed uncalled was a LATENT
    // cycle all the same, and spent a credit (the user, 2026-12-15: "Yes, automatically")
    const now = monthOf(new Date(this.now()).toISOString()), months: number[] = [];
    for (const m of standing(this.calls)) { months.push(m); if (months.filter((x) => x >= now).length >= 2) break; }
    const passed = months.filter((m) => m < now).length;
    const planned = months.filter((m) => m >= now).map((m) => `${MONTHS[m % 12]} ${Math.floor(m / 12)}`);
    const last = this.calls.at(-1) ?? null;
    const called = last && this.now() - Date.parse(last.at) < FRESH_DAYS * 86_400_000 ? last : null;
    return { credit: Math.max(0, CREDIT - this.calls.length - passed), planned, next: called ? "the next cycle" : planned[0], called, calls: this.calls.slice(-10) };
  }

  /** an admin calls the next cycle LATENT, spending a credit */
  call(by: string, why: unknown): LatentView {
    const v = this.view();
    if (v.called) throw new Refused("The next cycle is LATENT already.", 409);
    if (v.credit <= 0) throw new Refused("No LATENT cycle is left in credit.", 409);
    const w = typeof why === "string" ? why.replace(/\s+/g, " ").trim() : "";
    if (w.length > WHY_MOST) throw new Refused(`Why, in ${WHY_MOST} letters at most.`);
    this.calls.push({ at: new Date(this.now()).toISOString(), by, why: w });
    if (this.file) {
      mkdirSync(dirname(this.file), { recursive: true });
      writeFileSync(this.file + ".new", JSON.stringify({ calls: this.calls }), { mode: 0o600 });
      renameSync(this.file + ".new", this.file);
    }
    return this.view();
  }
}
