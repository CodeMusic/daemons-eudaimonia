// E-106 (RESONANCE, docs/superpowers/specs/2026-12-13-resonance-design.md; its plan, step 2.1): the company's numbers and
// its LINER NOTES, read from DAEMONS' FRM folders beside this repository (tools/resonance.py writes resonance.json each
// working day, T-851; the Cadence Conductor liner.json once a cycle has ended, T-853) and never kept here. Signed in only.
// No rank of lanes (the user, 2026-12-13; FRM/COMPANY.md's anti-goal): lanes are listed by name, and a key that would
// order them is taken out here too, whatever a file holds.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export const FIELDS = ["Worlds", "Companions", "Platform"] as const;   // DAEMONS' FRM/COMPANY.md section 1
const FOLDER = /^(R(\d{1,3})C(\d{1,2})([FH])) (Forward|Horizon)$/;
const CYCLE = /^R\d{1,3}C\d{1,2}[FH]$/;
/** a key a ranking would use: never served */
const RANKING = /rank|^top|best|leader|score/i;

export type Week = { week: string; count: number; so_far: boolean };
export type Measure = {
  tempo: { weeks: Week[]; this_week: number; accelerando: number | null; mean: number | null };
  phrase: { count: number; before?: number; accelerando?: number | null };
  sustain: { hours: number | null }; ring: { days: number | null };
  pitch: { share: number | null; groomed: string[]; landed: string[] };
  chord: { mean: number; most: number; dial: number; over: boolean };
  ties: { in: string[]; out: string[] }; overtones: { count: number }; echoes: { count: number; share: number | null };
  rests: { count: number; tickets: string[] }; response: { hours: number | null };
  timbre: Record<string, number>; swell?: { day: string; scope: number; started: number; done: number; pace?: number }[];
  health?: string; why?: string; quiet?: boolean; field?: string;
};
/** a Revolution or a year: the Fields and the Unified Field over several cycles, never a lane's */
export type Span = { start: string; end: string; cycles: number; unified: Measure; fields: Record<string, Measure> };
export type Numbers = { cycle: string; long: string; start: string; end: string; at: string; final: boolean;
                        unified: Measure; fields: Record<string, Measure>; lanes: Record<string, Measure>;
                        followups?: { line: string; watch: string; before: number | null; after: number | null; verdict: string; oneone?: string }[];
                        ranges?: { revolution: Span; year: Span } };
export type Liner = { cycle: string; headline: string | null; written: string;
                      lines: { part: string; text: string; field: string | null; daemons: string[]; routes: string[] }[] };
export type View = { cycles: string[]; cycle: string | null; numbers: Numbers | null; liner: Liner | null;
                     revolution: { cycle: string; long: string; fields: Record<string, { phrase: number; pitch: number | null }> }[] };

/** a copy with every key a ranking would use taken out, and lanes in the order of their names */
export function unranked<T>(v: T): T {
  if (Array.isArray(v)) return v.map(unranked) as T;
  if (v && typeof v === "object") {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(v)) if (!RANKING.test(k)) out[k] = unranked((v as Record<string, unknown>)[k]);
    return out as T;
  }
  return v;
}

/** what anyone signed in may read (the spec's sections 2 and 6): a TUNING line about a daemon is for its own 1:1 and its
 *  Conductor's brief, and a 1:1's promise is the 1:1's (CEREMONIES shows those to an admin alone), so neither is served */
export function forAnyone(v: View): View {
  return { ...v,
    liner: v.liner && { ...v.liner, lines: (v.liner.lines ?? []).filter((l) => !(l.part === "TUNING" && l.daemons?.length)),
                        headline: (v.liner.lines ?? []).some((l) => l.part === "TUNING" && l.daemons?.length && l.text === v.liner!.headline) ? null : v.liner.headline },
    numbers: v.numbers && { ...v.numbers, followups: (v.numbers.followups ?? []).filter((f) => !f.oneone && !/^lanes\./.test(f.watch)) } };
}

const read = <T>(p: string): T | null => { try { return JSON.parse(readFileSync(p, "utf8")) as T; } catch { return null; } };
const order = (name: string) => { const m = /^R(\d+)C(\d+)/.exec(name)!; return Number(m[1]) * 100 + Number(m[2]); };

export class Resonance {
  private o: { root: string };
  constructor(o: { root: string }) { this.o = o; }

  /** every cycle with numbers, newest first: [name, folder] */
  private folders(): [string, string][] {
    const frm = join(this.o.root, "FRM");
    if (!existsSync(frm)) return [];
    return readdirSync(frm).map((d) => [FOLDER.exec(d)?.[1], d] as [string | undefined, string])
      .filter((x): x is [string, string] => !!x[0] && existsSync(join(frm, x[1], "resonance.json")))
      .sort((a, b) => order(b[0]) - order(a[0]));
  }

  /** E-108: every SOLO the LINER NOTES gave each lane, newest first (at most six a lane): evidence for its review on
   *  HR, and a kind word its daemon may post about on SOCIAL */
  solos(): Record<string, { at: string; cycle: string; words: string }[]> {
    const frm = join(this.o.root, "FRM"), out: Record<string, { at: string; cycle: string; words: string }[]> = {};
    for (const [name, d] of this.folders()) {
      const l = read<Liner>(join(frm, d, "liner.json"));
      for (const line of l?.lines ?? []) {
        if (line.part !== "SOLOS" || typeof line.text !== "string") continue;
        for (const lane of line.daemons ?? []) if ((out[lane] ??= []).length < 6) out[lane].push({ at: l!.written, cycle: name, words: line.text });
      }
    }
    return out;
  }

  /** E-108: the newest SOLO for a lane written within `days`, or null */
  kudos(lane: string, now = Date.now(), days = 14): string | null {
    const s = this.solos()[lane]?.[0];
    return s && now - Date.parse(s.at) <= days * 86_400_000 ? s.words : null;
  }

  /** one cycle's numbers and notes (the newest without a name), with its Revolution's PHRASE and PITCH per Field */
  view(cycle?: string | null): View {
    const all = this.folders(), frm = join(this.o.root, "FRM");
    if (cycle != null && !CYCLE.test(cycle)) throw new Error("Which cycle? R1C3H, for one.");
    const at = cycle ? all.find(([n]) => n === cycle) : all[0];
    if (!at) return { cycles: all.map(([n]) => n), cycle: null, numbers: null, liner: null, revolution: [] };
    const numbers = read<Numbers>(join(frm, at[1], "resonance.json"));
    const liner = read<Liner>(join(frm, at[1], "liner.json"));
    const rev = /^R(\d+)/.exec(at[0])![1];
    const revolution = all.filter(([n]) => n.startsWith(`R${rev}C`)).reverse().map(([n, d]) => {
      const r = read<Numbers>(join(frm, d, "resonance.json"));
      const fields: Record<string, { phrase: number; pitch: number | null }> = {};
      for (const f of FIELDS) fields[f] = { phrase: r?.fields?.[f]?.phrase?.count ?? 0, pitch: r?.fields?.[f]?.pitch?.share ?? null };
      return { cycle: n, long: r?.long ?? n, fields };
    });
    const lanes = numbers?.lanes ? Object.fromEntries(Object.keys(numbers.lanes).sort().map((k) => [k, numbers.lanes[k]])) : {};
    return unranked({ cycles: all.map(([n]) => n), cycle: at[0], numbers: numbers && { ...numbers, lanes }, liner, revolution });
  }
}
