// DAEBOOK, stage 2 (DAEMONS docs/superpowers/specs/2026-12-14-daebook-design.md section 5; plan stage 2): THE WORK SIDE'S
// RECORD, ON THE CLOCK. The rule that divides DAEBOOK's two sides is that friends are made and colleagues are GIVEN:
//
//   * MILESTONES are written by the record, never by hand and never by a model: PROMOTED (a rung granted), NEW ROLE, SHIPPED
//     (a release, or a feat confirmed), A SOLO (RESONANCE's LINER NOTES), JOINED THE COMPANY. Each keeps the entry it came
//     from, so it is always true.
//   * COLLEAGUES are read off the work: the same Field, the reporting line, and anyone it reviewed with or consulted. Never
//     from SOCIAL: a friendship never makes a colleague, as a Field never makes a friend.
//   * EVIDENCE: an endorsement (social.ts ENDORSE) stands on one milestone of the one endorsed, seen by a colleague, or on a
//     review or consult between the two. Never a vote, never a count compared (RESONANCE's anti-goal: no rank).
//   * PAY is a band word to anyone (card D: the figure is a member's), read from HR's salaries.
//
// Code only, no model. Every word DRAFT.
import { unranked } from "./resonance.ts";

export type Milestone = { id: string; kind: "PROMOTED" | "NEW ROLE" | "SHIPPED" | "A SOLO" | "JOINED"; lane: string | null; at: string; words: string; evidence: string };
/** what the record holds, as worklife reads it: each a function, so a test hands in its own */
export type WorkSource = {
  lanes: readonly string[];
  /** the company log's entries, as the user reads them (company_log.ts view("user")) */
  entries(): { id: string; kind: string; title: string; state: string | null; at: string; fields: Record<string, unknown>; history: { to: string; at: string }[] }[];
  roleOf(lane: string): string;
  fieldOf(lane: string): { id: string; name: string } | null;
  /** whom a lane reports to, and who reports to it (company.ts lines()) */
  lines(): { report: string; manager: string }[];
  releases(): { name: string; date: string | null; sealed: boolean }[];
  /** RESONANCE's SOLOS by lane, newest first */
  solos(): Record<string, { at: string; cycle: string; words: string }[]>;
  /** when a lane's daemon joined: its agent account's making */
  joined(lane: string): string | null;
  /** HR's wage for a role, and every salaried role's, for the band */
  wage(role: string): number | null;
  wages(): number[];
  /** HR's days off this year, and the allowance */
  daysOff(lane: string): { taken: number; allowance: number | null };
  /** reviews and consults between two lanes, with the entry that shows each (later: PRAXIS's Code Review and consults) */
  pairs?(): { a: string; b: string; id: string; what: string }[];
};
const str = (v: unknown) => (typeof v === "string" ? v : "");
const ROLE_NAMES: Record<string, string> = { engineer: "Engineer", "resolution-conductor": "Resolution Conductor", "cadence-conductor": "Cadence Conductor", navigator: "Navigator" };
export const roleName = (r: string) => ROLE_NAMES[r] ?? r.replace(/-/g, " ");

/** a wage as a word (card D, DRAFT): its place among the company's wages */
export function payBand(wage: number | null, wages: number[]): "starting" | "steady" | "senior" | "lead" | null {
  const top = Math.max(0, ...wages);
  if (wage === null || !top) return null;
  const f = wage / top;
  return f < 0.4 ? "starting" : f < 0.65 ? "steady" : f < 0.85 ? "senior" : "lead";
}

export class WorkLife {
  private readonly s: WorkSource;
  constructor(s: WorkSource) { this.s = s; }

  /** every milestone, newest first */
  milestones(): Milestone[] {
    const out: Milestone[] = [];
    for (const e of this.s.entries()) {
      const lane = str(e.fields.lane) || null, when = (to: string) => e.history.filter((h) => h.to === to).map((h) => h.at);
      if (e.kind === "RUNG" && ["granted", "used", "kept"].includes(e.state ?? "")) {
        out.push({ id: `m:${e.id}`, kind: "PROMOTED", lane, at: when("granted")[0] ?? e.at, words: `earned a rung: ${str(e.fields.rung).replace(/-/g, " ")}`, evidence: e.id });
      } else if (e.kind === "ROLE" && e.state === "held") {
        out.push({ id: `m:${e.id}`, kind: "NEW ROLE", lane, at: e.at, words: `became ${roleName(str(e.fields.role))}`, evidence: e.id });
      } else if (e.kind === "FEAT" && e.state === "confirmed") {
        out.push({ id: `m:${e.id}`, kind: "SHIPPED", lane, at: when("confirmed").at(-1) ?? e.at, words: e.title, evidence: e.id });
      }
    }
    for (const r of this.s.releases()) if (r.date && !r.sealed) out.push({ id: `m:release:${r.name}`, kind: "SHIPPED", lane: null, at: r.date, words: `${r.name} was released`, evidence: `release:${r.name}` });
    for (const [lane, solos] of Object.entries(this.s.solos())) {
      if (!this.s.lanes.includes(lane)) continue;
      for (const s of solos) out.push({ id: `m:solo:${lane}:${s.cycle}`, kind: "A SOLO", lane, at: s.at, words: s.words, evidence: `solo:${lane}:${s.cycle}` });
    }
    for (const lane of this.s.lanes) { const at = this.s.joined(lane); if (at) out.push({ id: `m:joined:${lane}`, kind: "JOINED", lane, at, words: "joined the company", evidence: `joined:${lane}` }); }
    return out.sort((a, b) => b.at.localeCompare(a.at) || a.id.localeCompare(b.id));
  }

  /** colleagues, given: the same Field, the reporting line, and anyone reviewed with or consulted. Never from SOCIAL */
  colleagues(lane: string): string[] {
    const f = this.s.fieldOf(lane)?.id, out = new Set<string>();
    if (f) for (const l of this.s.lanes) if (l !== lane && this.s.fieldOf(l)?.id === f) out.add(l);
    for (const x of this.s.lines()) { if (x.report === lane && this.s.lanes.includes(x.manager)) out.add(x.manager); if (x.manager === lane && this.s.lanes.includes(x.report)) out.add(x.report); }
    for (const p of this.s.pairs?.() ?? []) { if (p.a === lane && p.b !== lane) out.add(p.b); if (p.b === lane && p.a !== lane) out.add(p.a); }
    out.delete(lane);
    return [...out].sort();
  }

  /** whether `from` may endorse `to` on the entry `evidence`: a milestone of `to`'s that `from`, a colleague, saw, or a review
   *  or consult between the two (social.ts Evidence) */
  evidence(from: string, to: string, evidence: string): boolean {
    if (from === to || !this.s.lanes.includes(from) || !this.s.lanes.includes(to)) return false;
    if ((this.s.pairs?.() ?? []).some((p) => p.id === evidence && ((p.a === from && p.b === to) || (p.a === to && p.b === from)))) return true;
    if (!this.colleagues(from).includes(to)) return false;
    return this.milestones().some((m) => m.lane === to && m.evidence === evidence && m.kind !== "JOINED");
  }
  /** what a daemon may endorse a colleague for now: the colleague's milestones it has not endorsed yet, newest first */
  endorsable(from: string, already: (to: string, evidence: string) => boolean): { to: string; evidence: string; what: string }[] {
    const mates = new Set(this.colleagues(from));
    const fromPairs = (this.s.pairs?.() ?? []).filter((p) => p.a === from || p.b === from)
      .map((p) => ({ to: p.a === from ? p.b : p.a, evidence: p.id, what: p.what }));
    const fromMilestones = this.milestones().filter((m) => m.lane && mates.has(m.lane) && m.kind !== "JOINED")
      .map((m) => ({ to: m.lane!, evidence: m.evidence, what: m.words }));
    return [...fromPairs, ...fromMilestones].filter((x) => !already(x.to, x.evidence));
  }

  /** a daemon's work face (spec section 5): `member` sees the pay figure too (card D) */
  profile(lane: string, member: boolean) {
    const role = this.s.roleOf(lane), field = this.s.fieldOf(lane), ms = this.milestones().filter((m) => m.lane === lane);
    const wage = this.s.wage(role), off = this.s.daysOff(lane);
    return {
      lane, role: roleName(role), field: field?.name ?? null, since: this.s.joined(lane),
      rungs: ms.filter((m) => m.kind === "PROMOTED").map((m) => m.words.replace(/^earned a rung: /, "")),
      solos: ms.filter((m) => m.kind === "A SOLO").length, feats: ms.filter((m) => m.kind === "SHIPPED").length,
      colleagues: unranked(this.colleagues(lane)),
      pay: { band: payBand(wage, this.s.wages()), ...(member ? { wage } : {}) },
      timeOff: { taken: off.taken, allowance: off.allowance },
      milestones: ms.slice(0, 20),
    };
  }
}
