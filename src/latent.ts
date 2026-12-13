// E-102 (CEREMONIES, docs/superpowers/specs/2026-12-13-ceremonies-design.md section 8b): LATENT cycles, as credit. The user,
// 2026-12-13: "the (at least once, up to twice per year) LATENT sprints ... We have 2 in credit, and you can trigger at any
// time the next sprint to be one; right now they would otherwise occur in March and September." Kept here: the credit
// and every time an admin called the next cycle LATENT. A call spends a credit and takes the year's next planned one off.
// Where the Revolutions move to make room is THE DIALS' rule (DAEMONS' FRM/DIALS.md), and DAEMONS' tools/tickets.py does
// not know LATENT cycles yet: until it does, a call is the user's word, read by the lanes (GET as a lane), not a calendar.
// Every word DRAFT.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { Refused } from "./accounts.ts";

export const CREDIT = 2;
/** the months a LATENT cycle falls in when none is called sooner (0 = January) */
export const PLANNED = [2, 8] as const;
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
    // every planned month from the first call (or now) on; each call takes off the first one still standing after it
    const month = (d: Date) => d.getUTCFullYear() * 12 + d.getUTCMonth(), now = month(new Date(this.now()));
    const from = Math.min(now, ...this.calls.map((c) => month(new Date(c.at))));
    const months: number[] = [];
    for (let m = from; months.length < 2 * this.calls.length + 4; m++) if ((PLANNED as readonly number[]).includes(m % 12)) months.push(m);
    for (const c of this.calls) { const k = months.findIndex((m) => m >= month(new Date(c.at))); if (k >= 0) months.splice(k, 1); }
    const planned = months.filter((m) => m >= now).slice(0, 2).map((m) => `${MONTHS[m % 12]} ${Math.floor(m / 12)}`);
    const last = this.calls.at(-1) ?? null;
    const called = last && this.now() - Date.parse(last.at) < FRESH_DAYS * 86_400_000 ? last : null;
    return { credit: Math.max(0, CREDIT - this.calls.length), planned, next: called ? "the next cycle" : planned[0], called, calls: this.calls.slice(-10) };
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
