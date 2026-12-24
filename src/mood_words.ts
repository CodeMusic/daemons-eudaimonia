// A daemon's moods in words, the same ones on every platform (T-831; DAEMONS docs/superpowers/specs/
// 2026-12-24-shared-mood-words-design.md). The words are the companion's server/data/mood_words.json, read once at the
// start (main.ts), as faculty.ts reads a nature's; its phrases are for a model, and not read here. Every word is DRAFT.
import { readFileSync } from "node:fs";

export const MOOD_AXES = ["glad", "mad", "sad", "afraid", "companionship", "belonging", "engagement", "excitement"] as const;
export type MoodAxis = (typeof MOOD_AXES)[number];
export const BLENDS = ["hurt", "homesick", "in awe"] as const;
export type Blend = (typeof BLENDS)[number];
type End = { word: string };
export type MoodWords = { atEase: string; moods: Record<MoodAxis, { high: End; low: End }>; blends: Record<Blend, MoodAxis[]> };

/** the file, or null where it is missing or not whole: never a second copy of the words kept here */
export function readMoodWords(file: string): MoodWords | null {
  try {
    const t = JSON.parse(readFileSync(file, "utf8")) as MoodWords;
    const whole = !!t.atEase && MOOD_AXES.every((a) => t.moods?.[a]?.high?.word && t.moods[a].low?.word) && BLENDS.every((b) => Array.isArray(t.blends?.[b]));
    return whole ? t : null;
  } catch { return null; }
}
let said: MoodWords | null = null;
/** set once at the start (main.ts); null: a card says its MOOD is not known yet, and the apps are sent no word */
export const useMoodWords = (t: MoodWords | null) => { said = t; };

/** the word for a mood at this value, or null: at 0, or with no words read */
export const moodWord = (axis: MoodAxis, value: number): string | null => (said && value ? said.moods[axis][value > 0 ? "high" : "low"].word : null);
/** a card's MOOD: a blend in place of the moods it is made of, then the strong mood that shows; null with no words read */
export function cardMood(strong: { axis: MoodAxis; value: number } | null, blend: Blend | null): string | null {
  if (!said) return null;
  const alone = strong && !(blend && said.blends[blend].includes(strong.axis)) ? moodWord(strong.axis, strong.value) : null;
  return [blend, alone].filter(Boolean).join(", ") || said.atEase;
}
