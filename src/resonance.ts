// E-106 (RESONANCE, docs/superpowers/specs/2026-12-13-resonance-design.md; its plan, step 2.1): the company's numbers and
// its LINER NOTES, read from DAEMONS' FRM folders beside this repository and never kept here. DAEMONS' tools/resonance.py
// counts them (no model) into FRM/<cycle>/resonance.json; the Cadence Conductor writes FRM/<cycle>/liner.json once a
// cycle has ended, and tools/liner.py checks every line. Only those two files are read, by name (E-27: never a folder).
//
// What leaves here holds the Unified Field's and each Field's numbers, never a lane's: a lane's own numbers stay in the
// file, for the briefs. **No response orders lanes or daemons** (COMPANY.md's anti-goal; decided by the user, 2026-12-13,
// card 1): SOLOS name a daemon for what it did, in the Cadence Conductor's words, and nothing here sorts anyone.
// E-108: a SOLO is also evidence for that daemon's next review (HR, an admin's) and an offer to SOCIAL. Every word DRAFT.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export const RANGES = ["cycle", "revolution", "year"] as const;
export type Range = (typeof RANGES)[number];
export const FIELDS = ["Worlds", "Companions", "Platform"] as const;   // DAEMONS' FRM/COMPANY.md section 1
export const SCOPES = ["Unified", ...FIELDS] as const;
export type Scope = (typeof SCOPES)[number];
export const PARTS = ["IN RESONANCE", "SOLOS", "TUNING", "OPEN NOTES"] as const;
/** the gauges and the smaller signals, in the page's order; TIMBRE is a mix, not one number */
export const METRICS = ["TEMPO", "PHRASE", "SUSTAIN", "RING", "PITCH", "CHORD", "TIES", "OVERTONES", "ECHOES", "RESTS", "RESPONSE"] as const;
export type Metric = (typeof METRICS)[number];

type Num = { value: number | null; tickets?: string[]; change?: number | null; word?: string | null; [k: string]: unknown };
type Numbers = Record<Metric, Num> & { TIMBRE: Record<string, { value: number; tickets: string[] }> };
type Day = { day: string; scope: number; started: number; done: number; pace: number };
type Health = { state: "CONSONANT" | "TENSE" | "DISSONANT"; why: string; rule: string };
type RangeFile = { from: string; to: string; unified: Numbers; fields: Record<string, Numbers>; lanes: Record<string, unknown>;
                   swell?: { unified: Day[]; fields: Record<string, Day[]> }; health?: Record<string, Health> };
export type ResonanceFile = { cycle: string; long: string; dates: string; made: string; final: boolean; dial: { "at-once": number };
                              "health rules": string[]; ranges: Record<Range, RangeFile>; watch: Watch[]; notes?: string };
export type Watch = { what: string; by: string; metric: string; before: number | null; after: number | null; verdict: string; "before cycle": string };
export type Line = { part: (typeof PARTS)[number]; text: string; cites: string[]; numbers?: Record<string, unknown>; tickets: string[];
                     field: string | null; daemons: string[]; dial: string | null; ask: string | null; routes: string[]; watch?: string };
export type LinerFile = { cycle: string; long: string; headline: string | null; by: { lane: string; name?: string } | null; lines: Line[] };

const CYCLE = /^R\d{1,3}(?:C\d{1,2}[FHL]|L)$/;
const FOLDER = /^(R\d{1,3}(?:C\d{1,2}[FHL]|L)) (Forward|Horizon|Latent)$/;
const read = <T>(file: string): T | null => { try { return JSON.parse(readFileSync(file, "utf8")) as T; } catch { return null; } };
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const order = (c: string) => { const m = /^R(\d+)(?:C(\d+))?/.exec(c)!; return Number(m[1]) * 100 + Number(m[2] ?? 99); };

/** a resonance.json as tools/resonance.py writes it, or why not */
export function checkNumbers(v: unknown): string | null {
  if (!isObj(v) || typeof v.cycle !== "string" || !CYCLE.test(v.cycle)) return "no cycle";
  if (!isObj(v.ranges)) return "no ranges";
  for (const r of RANGES) {
    const x = v.ranges[r];
    if (!isObj(x) || !isObj(x.unified) || !isObj(x.fields)) return `no ${r}`;
    for (const f of FIELDS) if (!isObj(x.fields[f])) return `no ${f} in ${r}`;
    for (const m of METRICS) if (!isObj((x.unified as Record<string, unknown>)[m])) return `no ${m} in ${r}`;
  }
  return null;
}

/** a liner.json's lines that are as tools/liner.py keeps them; anything else is left out */
export function checkNotes(v: unknown): LinerFile | null {
  if (!isObj(v) || typeof v.cycle !== "string" || !Array.isArray(v.lines)) return null;
  const lines = v.lines.filter((l): l is Line => isObj(l) && (PARTS as readonly unknown[]).includes(l.part) && typeof l.text === "string"
    && Array.isArray(l.cites) && l.cites.length > 0 && Array.isArray(l.routes));
  return { cycle: v.cycle, long: String(v.long ?? ""), headline: typeof v.headline === "string" ? v.headline : null,
           by: isObj(v.by) && typeof v.by.lane === "string" ? { lane: v.by.lane, name: typeof v.by.name === "string" ? v.by.name : undefined } : null,
           lines };
}

/** the numbers of one scope, as the page draws them: never a lane's */
function scopeOf(n: Numbers) {
  const one = (m: Metric) => { const x = n[m] ?? { value: null }; return { value: x.value ?? null, change: x.change ?? null, word: x.word ?? null,
                                                                             tickets: Array.isArray(x.tickets) ? x.tickets : [] }; };
  return { ...Object.fromEntries(METRICS.map((m) => [m, one(m)])) as Record<Metric, ReturnType<typeof one>>,
           weeks: Array.isArray(n.TEMPO?.weeks) ? (n.TEMPO.weeks as { from: string; count: number }[]).map((w) => ({ from: w.from, count: w.count })) : [],
           phrases: Array.isArray(n.PHRASE?.cycles) ? (n.PHRASE.cycles as { cycle: string; count: number }[]).map((c) => ({ cycle: c.cycle, count: c.count })) : [],
           dial: typeof n.CHORD?.dial === "number" ? n.CHORD.dial : null,
           pastDial: Array.isArray(n.CHORD?.["past the dial"]) ? (n.CHORD["past the dial"] as string[]).length : 0,
           restsNow: Array.isArray(n.RESTS?.now) ? (n.RESTS.now as string[]).length : 0,
           timbre: Object.fromEntries(Object.entries(n.TIMBRE ?? {}).map(([k, v]) => [k, v.value])) };
}

/** What GET /api/resonance answers: one range of one scope, its Fields side by side, THE SWELL and health (for the cycle),
 *  and the LINER NOTES. Pure: the page's rules, tested with no network. */
export function view(res: ResonanceFile, notes: LinerFile | null, range: Range, scope: Scope, cycles: string[]) {
  const r = res.ranges[range];
  const pick = scope === "Unified" ? r.unified : r.fields[scope];
  const swell = range === "cycle" && r.swell ? (scope === "Unified" ? r.swell.unified : r.swell.fields[scope]) ?? [] : [];
  const health = range === "cycle" && r.health ? FIELDS.map((f) => ({ field: f, ...(r.health![f] ?? { state: "CONSONANT", why: "", rule: "" }) })) : [];
  const lines = (notes?.lines ?? []).filter((l) => scope === "Unified" || l.field === scope || !l.field)
    .map((l) => ({ part: l.part, text: l.text, ask: l.part === "TUNING" ? l.ask : null, field: l.field, watch: l.watch ?? null,
                   goes: l.routes.map(goes).filter((x, i, a) => x && a.indexOf(x) === i) }));
  return {
    cycle: res.cycle, long: res.long, dates: res.dates, made: res.made, final: res.final, cycles, range, scope,
    from: r.from, to: r.to, numbers: scopeOf(pick),
    fields: FIELDS.map((f) => ({ field: f, ...scopeOf(r.fields[f]) })),   // FRM/COMPANY.md's order, always
    swell: swell.map((d) => ({ day: d.day, scope: d.scope, started: d.started, done: d.done, pace: d.pace })),
    health, rules: res["health rules"] ?? [],
    headline: notes?.headline ?? null, by: notes?.by ?? null, notesCycle: notes?.cycle ?? null, notes: lines,
    waiting: notes ? null : res.notes ?? (res.final ? "The LINER NOTES are not written yet." : "The LINER NOTES come once the cycle ends."),
    watch: (res.watch ?? []).map((w) => ({ what: w.what, metric: w.metric, before: w.before, after: w.after, verdict: w.verdict, since: w["before cycle"] })),
  };
}

/** a route, as a reader is told where a line goes next; a 1:1's daemon is named, as the line already names it */
function goes(route: string): string {
  const [k, v] = route.split(":");
  return ({ navigator: "the Navigator's brief", finetuning: "Fine-Tuning, as a dial proposal", parallax: "PARALLAX" } as Record<string, string>)[k]
    ?? (k === "conductor" ? `${v}'s Conductor` : k === "oneone" ? `${v}'s 1:1` : k === "hr" ? `${v}'s review` : k === "social" ? "SOCIAL, as kudos" : "");
}

export class Resonance {
  private readonly root: string;
  constructor(o: { root: string }) { this.root = o.root; }

  /** {cycle: its folder}, for every cycle that has numbers */
  private folders(): Map<string, string> {
    const frm = join(this.root, "FRM"), out = new Map<string, string>();
    if (!existsSync(frm)) return out;
    for (const name of readdirSync(frm)) {
      const m = FOLDER.exec(name);
      if (m && existsSync(join(frm, name, "resonance.json"))) out.set(m[1], join(frm, name));
    }
    return out;
  }

  /** the cycles with numbers that can be read, newest first */
  cycles(): string[] { return [...this.folders().keys()].filter((c) => this.numbers(c)).sort((a, b) => order(b) - order(a)); }

  numbers(cycle: string): ResonanceFile | null {
    const dir = this.folders().get(cycle);
    const v = dir ? read<ResonanceFile>(join(dir, "resonance.json")) : null;
    return v && !checkNumbers(v) ? v : null;
  }

  notes(cycle: string): LinerFile | null {
    const dir = this.folders().get(cycle);
    return dir ? checkNotes(read(join(dir, "liner.json"))) : null;
  }

  /** GET /api/resonance?cycle=&range=&field= ; null when there is nothing to show */
  view(q: { cycle?: string | null; range?: string | null; field?: string | null }) {
    const cycles = this.cycles();
    const cycle = q.cycle && cycles.includes(q.cycle) ? q.cycle : cycles[0];
    if (!cycle) return null;
    const res = this.numbers(cycle);
    if (!res) return null;
    const range = (RANGES as readonly string[]).includes(q.range ?? "") ? q.range as Range : "cycle";
    const scope = (SCOPES as readonly string[]).includes(q.field ?? "") ? q.field as Scope : "Unified";
    // a cycle's LINER NOTES are its own; while it runs, the cycle before's are shown, said as theirs
    const notes = this.notes(cycle) ?? cycles.slice(cycles.indexOf(cycle) + 1).map((c) => this.notes(c)).find((n) => n) ?? null;
    return view(res, notes, range, scope, cycles);
  }

  /** E-108: every SOLO naming this lane, newest first: evidence for its next review (HR) */
  solos(lane: string): { cycle: string; text: string }[] {
    return this.cycles().flatMap((c) => (this.notes(c)?.lines ?? [])
      .filter((l) => l.part === "SOLOS" && l.daemons?.includes(lane) && l.routes.includes(`hr:${lane}`))
      .map((l) => ({ cycle: c, text: l.text })));
  }

  /** E-108: the SOLOS offered to SOCIAL as kudos ({id, lane, text}); SOCIAL's own rules decide what is posted */
  kudos(): { id: string; lane: string; text: string }[] {
    return this.cycles().flatMap((c) => (this.notes(c)?.lines ?? []).flatMap((l, k) =>
      l.part === "SOLOS" ? l.daemons.filter((d) => l.routes.includes(`social:${d}`)).map((d) => ({ id: `${c}:${k}:${d}`, lane: d, text: l.text })) : []));
  }
}
