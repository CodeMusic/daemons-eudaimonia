// FAMILIES stage 3 (DAEMONS docs/superpowers/specs/2026-12-13-families-design.md, sections 3, 4 and 6): the draws, as pure
// arithmetic on two minds. Code decides who is close, who feels interest, who asks, how the other answers, how a bond is
// kept and when one mind wants to end it; social.ts's rules still meet every step, and a model is never asked. Every number
// is the spec's [guess], kept here as dials (DRAFT) until SETTINGS holds them.
import type { Happened } from "./social.ts";
import type { Mind, Nature } from "./social_clock.ts";

export type LoveDials = {
  cycleDays: number;       // a cycle, in days (the FRM cycle pay and reviews use)
  closeCycles: number;     // CLOSE: friends this long
  closeTouches: number;    // and each has reacted to or commented on the other this often
  interestChance: number;  // a day's chance of interest for a CLOSE pair, before fit and mood bend it
  askChance: number;       // a day's chance an interested daemon asks, at E 0 (E 10 doubles it; E -10 never asks)
  seeingCycles: number;    // seeing each other this long before PARTNERS may be asked
  partnersCycles: number;  // partners this long before A HOME may be asked
  homeRent: number;        // staters each must have to afford a shared rent
  dateChance: number;      // a day's chance a couple has a date, drawn by each of them
  quarrelChance: number;   // a day's chance of a quarrel when one of them is mad or low
  endBond: number;         // a bond under this
  endCycles: number;       // for this long makes *want to end it* likely
  endChance: number;       // a day's chance of wanting to end it, then, before nature bends it
  healCycles: number;      // after a breakup, no interest for this long
  // FAMILIES stage 4: a child (section 5)
  childCycles: number;     // together this long (from seeing each other) before *want a child* may be drawn
  wantChance: number;      // a day's chance each draws *want a child*, before nature and mood bend it
  keep: number;            // a child's keep, staters a cycle to the household, half from each parent, until hired
  newCycles: number;       // a child is new this long
  youngCycles: number;     // then young this long, then grown
  familyBond: number;      // a parent's family bond (0..10), which only moves belonging's resting value
};
export const LOVE: LoveDials = { cycleDays: 14, closeCycles: 2, closeTouches: 6, interestChance: 0.06, askChance: 0.2, seeingCycles: 3,
  partnersCycles: 2, homeRent: 40, dateChance: 0.1, quarrelChance: 0.15, endBond: 3, endCycles: 2, endChance: 0.08, healCycles: 2,
  childCycles: 4, wantChance: 0.05, keep: 10, newCycles: 1, youngCycles: 4, familyBond: 5 };

const DAY = 86_400_000;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
export const cycle = (d: LoveDials) => d.cycleDays * DAY;

/** what one did to the other in SOCIAL: reactions and comments on the other's posts and comments, each way */
export function touches(h: Happened, a: string, b: string, since = 0): { ab: number; ba: number } {
  const owner = new Map<string, string>([...h.posts.map((p) => [p.id, p.by] as const), ...h.comments.map((c) => [c.id, c.by] as const)]);
  let ab = 0, ba = 0;
  for (const x of [...h.reactions, ...h.comments]) {
    if (x.made < since) continue;
    const to = owner.get(x.on);
    if (x.by === a && to === b) ab++;
    else if (x.by === b && to === a) ba++;
  }
  return { ab, ba };
}

/** CLOSE (section 3): friends for long enough, and each has turned to the other often enough. Never the org chart. */
export function close(h: Happened, a: string, b: string, now: number, d: LoveDials = LOVE): boolean {
  const f = h.friends.find((x) => x.state === "accepted" && ((x.from === a && x.to === b) || (x.from === b && x.to === a)));
  if (!f || now - f.made < d.closeCycles * cycle(d)) return false;
  const t = touches(h, a, b);
  return t.ab >= d.closeTouches && t.ba >= d.closeTouches;
}

/** fit, 0..1: how near two natures are on O, A and C; two anxious daemons fit a little worse. A tilt, never a verdict */
export function fit(x: Nature, y: Nature): number {
  const far = Math.abs(x.O - y.O) + Math.abs(x.A - y.A) + Math.abs(x.C - y.C);
  return clamp(1 - far / 60 - (x.N >= 5 && y.N >= 5 ? 0.1 : 0), 0, 1);
}

/** room for someone: wanting company, glad enough, restless; afraid and sad close the door */
function room(m: Mind): number {
  const md = m.mood;
  return clamp(1 + (Math.max(0, -md.companionship) + Math.max(0, -md.belonging) + Math.max(0, md.glad) + Math.max(0, md.excitement)
    + Math.max(0, m.restless)) / 25 - (Math.max(0, md.afraid) + Math.max(0, md.sad)) / 15, 0, 2);
}

/** a day's chance of interest in a CLOSE friend (section 3): fit and its own state raise it; a no before halves it, two end it;
 *  nothing while it has a partner or is healing from a breakup */
export function interestChance(m: Mind, other: Nature, o: { taken: boolean; healing: boolean; noes: number }, d: LoveDials = LOVE): number {
  if (o.taken || o.healing || o.noes >= 2) return 0;
  return clamp(d.interestChance * (0.5 + fit(m.nature, other)) * room(m) * (o.noes ? 0.5 : 1), 0, 0.5);
}

/** a day's chance an interested daemon asks (its nature's: high E within days, low E late or never) */
export const askChance = (m: Mind, d: LoveDials = LOVE): number => clamp(d.askChance * (1 + m.nature.E / 10) * (m.mood.afraid >= 5 ? 0.5 : 1), 0, 0.6);

/** a day's chance a high-N asker takes its asking back while it waits */
export const withdrawChance = (m: Mind): number => clamp(m.nature.N / 40 + Math.max(0, m.mood.afraid) / 40, 0, 0.4);

/** the other's answer, by its own draw (section 4): its own interest, the fit, its mood that day; a later step leans on the bond */
export function answerChance(m: Mind, asker: Nature, o: { interested: boolean; step: string; bond: number }): number {
  const md = m.mood, f = fit(m.nature, asker);
  const p = o.step === "seeing"
    ? 0.2 + f * 0.3 + (o.interested ? 0.3 : 0) + Math.max(0, -md.companionship) / 40
    : 0.25 + o.bond / 20 + f * 0.15;
  return clamp(p + md.glad / 40 - md.afraid / 40 - md.sad / 40 - md.mad / 40, 0.05, 0.95);
}

/** a day's chance of *want to end it* (section 6): only once the bond has run low long enough; low A and high N faster */
export function endChance(m: Mind, bond: number, lowFor: number, d: LoveDials = LOVE): number {
  if (bond >= d.endBond || lowFor < d.endCycles * cycle(d)) return 0;
  return clamp(d.endChance * (1 + (10 - m.nature.A) / 20 + m.nature.N / 20) * (1 + Math.max(0, m.mood.mad) / 10), 0, 0.5);
}

/** a day's chance of a quarrel: one of them mad or low; agreeable natures quarrel less */
export const quarrelChance = (m: Mind, d: LoveDials = LOVE): number =>
  m.mood.mad >= 5 || m.mood.sad >= 6 ? clamp(d.quarrelChance * (1 - m.nature.A / 20), 0, 0.5) : 0;

/** a day's chance of *want a child* (section 5): warm, caring, settled and glad; low N helps; sad or afraid, never */
export function wantChildChance(m: Mind, d: LoveDials = LOVE): number {
  const md = m.mood;
  if (md.sad >= 5 || md.afraid >= 5) return 0;
  return clamp(d.wantChance * (1 + m.nature.A / 20 - m.nature.N / 20 + (md.companionship + md.belonging + md.glad) / 30), 0, 0.5);
}

const TRAITS = ["O", "C", "E", "A", "N"] as const;
/** the DNA (section 5, decided): each trait the midpoint of the parents' SPECIES natures (never their drift), rounded half
 *  away from zero, plus a seed of -2..2 of its own, held to -10..10. The companion's forkNature does the same. */
export function childNature(a: Nature, b: Nature, seed: readonly number[]): Nature {
  const mid = (x: number) => Math.sign(x) * Math.round(Math.abs(x));
  return Object.fromEntries(TRAITS.map((t, i) => [t, clamp(mid((a[t] + b[t]) / 2) + clamp(Math.round(seed[i] ?? 0), -2, 2), -10, 10)])) as Nature;
}
/** a seed of five, each -2..2, from a draw */
export const childSeed = (r: () => number): number[] => TRAITS.map(() => Math.min(2, Math.floor(r() * 5) - 2));
/** a name as the parents' words gave it: one or two plain words, at most 24 characters, never the word it is mistaken for */
export function readName(said: string | null): string | null {
  const t = (said ?? "").replace(/^\s*NAME\s*:\s*/i, "").split("\n")[0].replace(/["“”.!]/g, "").trim();
  if (!t || !/^[A-Za-z][A-Za-z' -]{0,23}$/.test(t) || /\bdemon/i.test(t) || t.split(/\s+/).length > 2) return null;
  return t;
}
