// FACULTY and the hire card (the CALLOW SCHOOL design, DAEMONS docs/superpowers/specs/2026-12-20-callow-owl-and-faculty-design.md,
// approved by the user 2026-12-20): what a daemon loves to teach, and who it is, read at a glance. Pure. Every word is DRAFT.
//
// A species' FACULTY is DAEMONS' docs/faculty.csv, carried on the companion's INDEX cards (avatars.ts). A daemon's own
// lean grows from courses it taught that the learner passed: LEAN_EVERY of them in one discipline raise it a point (to 3),
// or bring a new one in at 1, and it keeps its strongest three (a tie keeps its species' own). Mood is shown, never scored (card 3): the work face, and a
// blend when one holds.
import { readFileSync } from "node:fs";
import { strongMood, workFace, type WorkFace } from "./fields.ts";
import { cardMood, type Blend } from "./mood_words.ts";

/** the twelve, as DAEMONS tools/faculty.py and the companion's teaching.ts have them */
export const DISCIPLINES = ["LANGUAGE", "MIND", "NUMBER", "MAKING", "LIFE", "EARTH AND SKY", "HISTORY", "SYSTEMS", "ERROR",
  "MUSIC AND ART", "PEOPLE", "FRONTIERS"] as const;
export type Discipline = (typeof DISCIPLINES)[number];
export type Faculty = { discipline: Discipline; strength: number }[];
export type Nature = { O: number; C: number; E: number; A: number; N: number };
export const LEAN_EVERY = 5;

/** a course's subject in its words, when the hub cannot be asked (the keyword fallback) */
const SUBJECT_WORDS: Record<Discipline, string> = {
  LANGUAGE: "language languages writing write grammar poetry poem story stories novel literature reading spanish french english latin japanese spelling essay rhetoric",
  MIND: "psychology philosophy mind attention memory meditation consciousness ethics thinking emotion emotions cognition dreams",
  NUMBER: "math maths mathematics algebra geometry calculus statistics probability arithmetic logic numbers proof",
  MAKING: "code coding programming software engineering build building craft woodwork electronics robotics design typescript python javascript",
  LIFE: "biology botany ecology animals plants gardening garden nature medicine health anatomy cooking farming",
  "EARTH AND SKY": "physics chemistry geology astronomy space weather climate oceans earth stars planets",
  HISTORY: "history ancient archaeology past war wars empire civilisation civilization",
  SYSTEMS: "economics systems business markets finance money networks supply cities logistics",
  ERROR: "debugging security safety testing errors mistakes risk",
  "MUSIC AND ART": "music song songs piano guitar singing art drawing painting photography film dance theatre theater colour color",
  PEOPLE: "sociology people leadership teamwork communication parenting relationships community politics law",
  FRONTIERS: "future quantum frontier ai intelligence research speculation unknown",
};
export function disciplineOf(subject: string): Discipline | null {
  const words = new Set(subject.toLowerCase().split(/[^a-z]+/).filter(Boolean));
  let best: Discipline | null = null, most = 0;
  for (const d of DISCIPLINES) {
    const n = SUBJECT_WORDS[d].split(" ").filter((w) => words.has(w)).length;
    if (n > most) { best = d; most = n; }
  }
  return best;
}
export const isDiscipline = (v: unknown): v is Discipline => (DISCIPLINES as readonly string[]).includes(String(v));

/** a daemon's FACULTY as it is now: its species', leaned by the courses it taught that were passed */
export function leaned(base: Faculty, passed: Discipline[]): Faculty {
  const at = new Map(base.map((f) => [f.discipline, f.strength]));
  const count = new Map<Discipline, number>();
  for (const d of passed) count.set(d, (count.get(d) ?? 0) + 1);
  for (const [d, n] of count) {
    const up = Math.floor(n / LEAN_EVERY);
    if (up) at.set(d, Math.min(3, (at.get(d) ?? 0) + up));
  }
  const own = (d: Discipline) => (base.some((f) => f.discipline === d) ? 0 : 1);   // a tie keeps what its species loves
  return [...at].map(([discipline, strength]) => ({ discipline, strength }))
    .sort((a, b) => b.strength - a.strength || own(a.discipline) - own(b.discipline) || DISCIPLINES.indexOf(a.discipline) - DISCIPLINES.indexOf(b.discipline)).slice(0, 3);
}

/** NATURE in words: the companion's nature_words.json, the one table every platform reads (DAEMONS
 *  docs/superpowers/specs/2026-12-22-shared-nature-words-design.md); its phrases are for a model, and not read here */
type NatureEnd = { word: string };
export type NatureWords = { from: number; traits: Record<keyof Nature, { high: NatureEnd; low: NatureEnd }> };
const TRAITS = ["O", "C", "E", "A", "N"] as const;
/** the file, or null where it is missing or not whole: never a second copy of the words kept here */
export function readNatureWords(file: string): NatureWords | null {
  try {
    const t = JSON.parse(readFileSync(file, "utf8")) as NatureWords;
    const whole = typeof t.from === "number" && TRAITS.every((k) => t.traits?.[k]?.high?.word && t.traits[k].low?.word);
    return whole ? t : null;
  } catch { return null; }
}
let said: NatureWords | null = null;
/** set once at the start (main.ts); null: a card says its NATURE is not known */
export const useNatureWords = (t: NatureWords | null) => { said = t; };
/** a trait short of the table's `from` is left out; a pip is two points */
export function natureWords(n: Nature): { trait: keyof Nature; word: string; pips: number }[] {
  const t = said;
  if (!t) return [];
  return TRAITS.filter((k) => Math.abs(n[k]) >= t.from)
    .map((k) => ({ trait: k, word: t.traits[k][n[k] > 0 ? "high" : "low"].word.toUpperCase(), pips: Math.min(5, Math.round(Math.abs(n[k]) / 2)) }));
}
/** how it teaches: the companion's characterOf (lifemanagement/teaching.ts), the same lines its lessons are written in */
export function teachingLine(n: Nature): string {
  const lines: string[] = [];
  if (n.O >= 4) lines.push("Wanders into asides that delight it, then finds its way back to the point.");
  else if (n.O <= -4) lines.push("Keeps to the well-trodden way through a subject, and trusts it.");
  if (n.C >= 4) lines.push("A pedant: words used exactly, steps in order, nothing skipped.");
  else if (n.C <= -4) lines.push("Teaches loosely and by feel, and forgives a messy answer that has the idea.");
  if (n.E >= 4) lines.push("Teaches out loud, warmly, as if to a full room.");
  else if (n.E <= -4) lines.push("Quiet and brief; a pause does some of its teaching.");
  if (n.A >= 4) lines.push("Gentle with a mistake, and says what was right in it first.");
  else if (n.A <= -4) lines.push("Blunt about a mistake; respects the learner too much to pretend.");
  if (n.N >= 4) lines.push("Worries a little that a point did not land, and checks.");
  return lines.join(" ") || "Teaches evenly, without a strong lean.";
}

/** the mood on the card: the work face, `said` in the words every platform uses (the mood's, never the face's), and a blend when one holds (read.ts's three, against the base its nature rests at) */
export function moodOf(mood: Record<string, number> | null, n: Nature): { face: WorkFace | null; blend: Blend | null; said: string | null; known: boolean } {
  if (!mood) return { face: null, blend: null, said: null, known: false };
  const r = (x: number) => Math.sign(x) * Math.round(Math.abs(x)) || 0;
  const base: Record<string, number> = { glad: r(-n.N / 3), afraid: r(n.N / 3), companionship: r(n.A / 3), engagement: r(n.O / 3), excitement: r(n.E / 3) };
  const d = (a: string) => (mood[a] ?? 0) - (base[a] ?? 0), at = 4;
  const blend: Blend | null = d("mad") >= at && d("sad") >= at ? "hurt" : d("sad") >= at && d("companionship") <= -at ? "homesick"
    : d("afraid") >= at && d("engagement") >= at ? "in awe" : null;
  const said = cardMood(strongMood(mood), blend);
  return { face: workFace(mood), blend, said, known: said !== null };
}

export type TeacherCard = { id: number; name: string; types: string[]; nature: ReturnType<typeof natureWords>;
                            /** false: no nature or no words for it, which is not the same as an even one */ natureKnown: boolean; teaches: string;
                            mood: ReturnType<typeof moodOf> | null; faculty: Faculty };
/** a candidate as the hire card shows it; `mood` is left off where the reader is a learner (a teacher, not its weather) */
export function teacherCard(d: { id: number; name: string; types: string[]; nature?: Nature | null; faculty?: Faculty | null },
                            o: { mood?: Record<string, number> | null; passed?: Discipline[]; withMood?: boolean } = {}): TeacherCard {
  const n = d.nature ?? { O: 0, C: 0, E: 0, A: 0, N: 0 };
  return { id: d.id, name: d.name, types: d.types, nature: natureWords(n), natureKnown: !!d.nature && !!said, teaches: teachingLine(n),
           mood: o.withMood === false ? null : moodOf(o.mood ?? null, n), faculty: leaned(d.faculty ?? [], o.passed ?? []) };
}
