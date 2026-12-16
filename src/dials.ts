// T-786: THE DIALS (DAEMONS' FRM/DIALS.md; the user, 2026-12-07): how the work is done, as settings. DAEMONS' FRM/dials.json says
// what each dial is and may be; here is kept every turn of one -- what it was, what it became, who and why -- so a dial's value is
// its last turn's, or where it starts. A person turns them; a lane reads them by its key. The list is read when it is asked for.
// d-Suite 6.3: a dial marked `byField` may be held by each Field's CHARTER (THE COMMONS); read for a Field, it shows that
// Field's value, and the company's beside it.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { Refused } from "./accounts.ts";

export type Value = string | number;
type Base = { id: string; group: string; name: string; line?: string; when: "cycle" | "revolution" | "year";
               /** something reads it: until then a turn is kept, and the page says nothing reads it */ wired?: boolean; /** the daemons may not turn it */ person?: boolean;
               /** d-Suite 6.3: each Field's CHARTER may hold its own value */ byField?: boolean };
export type Dial = Base & ({ kind: "choice"; start: string; choices: [string, string][] }
  | { kind: "number"; start: number; min: number; max: number; unit?: string } | { kind: "shape"; start: string; examples?: string[] });
export type Turn = { dial: string; from: Value; to: Value; by: string; why: string; at: string };
export type DialView = Dial & { value: Value; turns: Omit<Turn, "dial">[]; /** read for a Field (6.3): the company's value, and whose it is */ company?: Value; heldBy?: string | null };
/** a Field, as THE DIALS are read for it: its name and the values its CHARTER holds */
export type HeldBy = { name: string; held: Record<string, string> };
const WHY_MOST = 300, SHOWN = 10;

/** A Revolution's shape, as it is written, or why it can't be: F2 F2 H2 */
export function shape(v: unknown): string {
  const parts = String(v ?? "").trim().toUpperCase().split(/\s+/);
  if (!parts.every((p) => /^[FH][12]$/.test(p))) throw new Refused("A Revolution is cycles like F2 F2 H2: F or H, then 1 or 2 weeks.");
  const weeks = (k: string) => parts.reduce((n, p) => n + (p[0] === k ? Number(p[1]) : 0), 0);
  if (weeks("F") + weeks("H") !== 6) throw new Refused(`A Revolution is six weeks; that is ${weeks("F") + weeks("H")}.`);
  if (!weeks("H")) throw new Refused("A Revolution has at least one Horizon: a Fine-Tuning follows it.");
  if (weeks("H") > weeks("F")) throw new Refused("A Revolution never has more Horizon than Forward.");
  return parts.join(" ");
}

/** a value as its dial may have it, or why it may not */
export function allowed(d: Dial, v: unknown): Value {
  if (d.kind === "shape") return shape(v);
  if (d.kind === "choice") {
    if (!d.choices.some(([k]) => k === v)) throw new Refused(`${d.name}: one of ${d.choices.map(([, t]) => t).join("; ")}.`);
    return v as string;
  }
  if (typeof v !== "number" || !Number.isInteger(v) || v < d.min || v > d.max) throw new Refused(`${d.name}: a whole number from ${d.min} to ${d.max}.`);
  return v;
}

export class Dials {
  private readonly list: string;
  private readonly file: string;
  private readonly now: () => number;
  /** `list`: FRM/dials.json; `file`: where the turns are kept */
  constructor(list: string, file: string, now: () => number = Date.now) { this.list = list; this.file = file; this.now = now; }

  private dials(): Dial[] {
    try {
      const { dials } = JSON.parse(readFileSync(this.list, "utf8"));
      if (Array.isArray(dials)) return dials;
      throw new Error("no list");
    } catch { throw new Refused("The list of dials can't be read.", 503); }
  }
  private turns(): Turn[] {
    if (!existsSync(this.file)) return [];
    try {
      const { turns } = JSON.parse(readFileSync(this.file, "utf8"));
      if (Array.isArray(turns)) return turns;
      throw new Error("no turns");
    } catch { throw new Refused("The dials' turns can't be read.", 503); }   // never written over
  }

  view(field?: HeldBy | null): DialView[] {
    const turns = this.turns();
    return this.dials().map((d) => {
      const mine = turns.filter((t) => t.dial === d.id).reverse();
      let value: Value = d.start;
      try { if (mine.length) value = allowed(d, mine[0].to); } catch { /* the list changed, and no longer allows it */ }
      const v: DialView = { ...d, value, turns: mine.slice(0, SHOWN).map(({ dial: _, ...t }) => t) };
      if (!field) return v;
      const h = d.byField ? field.held[d.id] : undefined;
      if (h !== undefined) try { return { ...v, value: allowed(d, d.kind === "number" ? Number(h) : h), company: value, heldBy: field.name }; } catch { /* no longer allowed */ }
      return { ...v, company: value, heldBy: null };
    });
  }

  /** 6.3: a value a Field's CHARTER may hold for this dial, as it is kept (a string), or why it may not */
  forField(id: string, value: string): string {
    const d = this.dials().find((x) => x.id === id);
    if (!d) throw new Refused(`There is no dial ${id}.`, 404);
    if (!d.byField || d.person) throw new Refused(`${d.name} is the company's, not each Field's.`);
    return String(allowed(d, d.kind === "number" ? Number(value) : value));
  }

  turn(b: Record<string, unknown>, by: string): DialView[] {
    const d = this.view().find((x) => x.id === b.dial);
    if (!d) throw new Refused("There is no such dial.", 404);
    const to = allowed(d, b.to), why = String(b.why ?? "").trim().slice(0, WHY_MOST);
    if (to === d.value) return this.view();
    const turns = [...this.turns(), { dial: d.id, from: d.value, to, by, why, at: new Date(this.now()).toISOString() }];
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(this.file + ".new", JSON.stringify({ turns }), { mode: 0o600 });
    renameSync(this.file + ".new", this.file);
    return this.view();
  }
}
