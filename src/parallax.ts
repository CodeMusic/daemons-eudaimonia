// E-100 (CEREMONIES, docs/superpowers/specs/2026-12-13-ceremonies-design.md section 8): PARALLAX's year, as the user
// changes it. DAEMONS' tools/parallax.py deals the pairs and keeps the plan; nothing waits on the user to say yes, but they
// may DROP a pair (it does not meet this year) or SWAP two (they trade their days). Kept here, by the pair, and read back by
// tools/parallax.py (GET /api/parallax/changes) and by the plan the site shows, so the two never disagree.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { Refused } from "./accounts.ts";
import type { Plan, Slot } from "./ceremonies.ts";

export type Pair = [string, string];
export type Changes = { dropped: Pair[]; swapped: [Pair, Pair][] };
const LANE = /^[a-z0-9-]{1,24}$/, MOST = 200;
const pairOf = (v: unknown): Pair => {
  if (!Array.isArray(v) || v.length !== 2 || !v.every((x) => typeof x === "string" && LANE.test(x)) || v[0] === v[1]) throw new Refused("A pair is two channels.");
  return [...(v as string[])].sort() as Pair;
};
const same = (x: Pair, y: Pair) => x[0] === y[0] && x[1] === y[1];

/** the user's changes laid on the plan's slots: a dropped pair is gone; two swapped pairs trade their days */
export function applyChanges(slots: Slot[], c: Changes): Slot[] {
  const out = slots.filter((s) => !c.dropped.some((d) => same(d, [s.a, s.b].sort() as Pair))).map((s) => ({ ...s }));
  for (const [x, y] of c.swapped) {
    const i = out.find((s) => same([s.a, s.b].sort() as Pair, x)), j = out.find((s) => same([s.a, s.b].sort() as Pair, y));
    if (i && j) [i.date, j.date, i.period, j.period] = [j.date, i.date, j.period, i.period];
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.a.localeCompare(b.a) || a.b.localeCompare(b.b));
}

/** THE YEAR'S PLAN: what is still to come (not yet held), with its period; and what will not meet this year */
export function yearView(plan: Plan | null, c: Changes, held: Set<string>, today: string) {
  if (!plan) return null;
  const slots = applyChanges(plan.slots, c);
  return { frequency: plan.frequency, from: plan.from, until: plan.until, dose: plan.dose, pairs: plan.pairs,
           coming: slots.filter((s) => s.date >= today && !held.has(`${s.a}-${s.b}`)),
           dropped: c.dropped, uncovered: plan.uncovered ?? [] };
}

export class PlanChanges {
  private readonly file: string | null;
  private v: Changes = { dropped: [], swapped: [] };
  constructor(file: string | null) {
    this.file = file;
    if (file) try {
      const r = JSON.parse(readFileSync(file, "utf8"));
      if (r && Array.isArray(r.dropped) && Array.isArray(r.swapped)) this.v = r;
    } catch { /* none yet */ }
  }
  view(): Changes { return { dropped: this.v.dropped.map((p) => [...p] as Pair), swapped: this.v.swapped.map(([x, y]) => [[...x], [...y]] as [Pair, Pair]) }; }
  drop(p0: unknown): Changes {
    const p = pairOf(p0);
    if (!this.v.dropped.some((d) => same(d, p))) this.v.dropped.push(p);
    return this.save();
  }
  restore(p0: unknown): Changes {
    const p = pairOf(p0);
    this.v.dropped = this.v.dropped.filter((d) => !same(d, p));
    return this.save();
  }
  swap(x0: unknown, y0: unknown): Changes {
    const x = pairOf(x0), y = pairOf(y0);
    if (same(x, y)) throw new Refused("Swap two different pairs.");
    this.v.swapped.push([x, y]);
    return this.save();
  }
  private save(): Changes {
    if (this.v.dropped.length + this.v.swapped.length > MOST) throw new Refused("That is a great many changes: make the plan anew instead.", 409);
    if (this.file) {
      mkdirSync(dirname(this.file), { recursive: true });
      writeFileSync(this.file + ".new", JSON.stringify(this.v), { mode: 0o600 });
      renameSync(this.file + ".new", this.file);
    }
    return this.view();
  }
}
