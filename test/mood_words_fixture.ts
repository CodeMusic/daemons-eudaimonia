// the shape of the companion's server/data/mood_words.json (a checkout of this repository alone does not have it)
import type { MoodWords } from "../src/mood_words.ts";
const m = (high: string, low: string) => ({ high: { word: high }, low: { word: low } });
export const MOODS: MoodWords = {
  atEase: "at ease",
  moods: { glad: m("glad", "joyless"), mad: m("mad", "at peace"), sad: m("sad", "light-hearted"), afraid: m("afraid", "calm"), companionship: m("close", "lonely"),
           belonging: m("cared for", "uncared for"), engagement: m("absorbed", "bored"), excitement: m("excited", "flat") },
  blends: { hurt: ["mad", "sad"], homesick: ["sad", "companionship"], "in awe": ["afraid", "engagement"] },
};
