// The CALLOW SCHOOL design (DAEMONS docs/superpowers/specs/2026-12-20-callow-owl-and-faculty-design.md): FACULTY, a course's
// discipline from its words, the lean from courses taught and passed, NATURE in words with pips, and the mood shown on the
// hire card (never scored); a teacher picked by FACULTY in the course's discipline.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { disciplineOf, leaned, LEAN_EVERY, moodOf, natureWords, readNatureWords, teacherCard, useNatureWords } from "../src/faculty.ts";
import { readMoodWords, useMoodWords } from "../src/mood_words.ts";
import { MOODS } from "./mood_words_fixture.ts";
import { teacherFor, type Teacher } from "../src/courses.ts";

// the shape of the companion's server/data/nature_words.json (a checkout of this repository alone does not have it)
const end = (word: string) => ({ word, phrase: `${word} and more` });
const WORDS = { from: 3, very: 7, traits: {
  O: { high: end("curious"), low: end("conventional") }, C: { high: end("careful"), low: end("impulsive") },
  E: { high: end("outgoing"), low: end("quiet") }, A: { high: end("warm"), low: end("blunt") }, N: { high: end("worried"), low: end("steady") } } };
const dir = mkdtempSync(join(tmpdir(), "nature-")), file = join(dir, "nature_words.json");
writeFileSync(file, JSON.stringify(WORDS));
useNatureWords(readNatureWords(file));

const PERIHELION = { O: 6, C: -3, E: 5, A: 1, N: 4 };

test("a course's subject is read into one discipline, or none", () => {
  assert.equal(disciplineOf("Beginner Spanish grammar"), "LANGUAGE");
  assert.equal(disciplineOf("intro to astronomy"), "EARTH AND SKY");
  assert.equal(disciplineOf("knots"), null);
});

test("the lean: every few passed courses in one discipline raise it, or bring it in; the strongest three are kept", () => {
  const base = [{ discipline: "LANGUAGE" as const, strength: 2 }, { discipline: "MUSIC AND ART" as const, strength: 2 }, { discipline: "FRONTIERS" as const, strength: 1 }];
  assert.deepEqual(leaned(base, Array(LEAN_EVERY - 1).fill("LIFE")), base);
  const life = leaned(base, Array(LEAN_EVERY).fill("LIFE"));
  assert.equal(life.length, 3);
  assert.ok(!life.some((f) => f.discipline === "LIFE"));   // a newcomer at 1 does not push out its species' own at 1
  assert.equal(leaned(base, Array(LEAN_EVERY * 2).fill("LIFE"))[2].discipline, "LIFE");
  assert.equal(leaned(base, Array(LEAN_EVERY * 5).fill("LANGUAGE"))[0].strength, 3);   // never past 3
});

test("NATURE in words: an even trait is left out, a pip is two points", () => {
  assert.deepEqual(natureWords(PERIHELION).map((x) => `${x.word} ${x.pips}`), ["CURIOUS 3", "IMPULSIVE 2", "OUTGOING 3", "WORRIED 2"]);
  assert.deepEqual(natureWords({ O: 0, C: 2, E: -2, A: 0, N: 0 }), []);
});

test("no words to read, or no nature: the card says it is not known, never that it is even", () => {
  const d = { id: 255, name: "PERIHELION", types: ["SIGNAL"], nature: PERIHELION };
  assert.equal(teacherCard(d).natureKnown, true);
  assert.equal(teacherCard({ ...d, nature: null }).natureKnown, false);
  assert.equal(readNatureWords(join(dir, "none.json")), null);
  const torn = join(dir, "torn.json");
  writeFileSync(torn, JSON.stringify({ from: 3, traits: { O: WORDS.traits.O } }));
  assert.equal(readNatureWords(torn), null);
  useNatureWords(null);
  try { assert.deepEqual([teacherCard(d).natureKnown, teacherCard(d).nature], [false, []]); } finally { useNatureWords(WORDS); }
});

test("the mood on the card: a strong feeling shows its face, a blend when one holds, and nothing when unknown", () => {
  const calm = { O: 0, C: 0, E: 0, A: 0, N: 0 };
  assert.deepEqual(moodOf(null, calm), { face: null, blend: null, said: null, known: false });
  assert.equal(moodOf({ glad: 1, excitement: 6 }, calm).face, "wow");
  assert.equal(moodOf({ afraid: 4, engagement: 4 }, calm).blend, "in awe");
  assert.equal(moodOf({ glad: 2 }, calm).face, null);
});

test("the card's MOOD is the mood's own word, never its face's, and a blend stands for its two moods (T-831)", () => {
  const calm = { O: 0, C: 0, E: 0, A: 0, N: 0 }, on = (m: Record<string, number>) => moodOf(m, calm).said;
  assert.equal(moodOf({ glad: 6 }, calm).known, false);   // no words read: not known, never at ease
  useMoodWords(MOODS);
  try {
    assert.equal(on({ glad: 2 }), "at ease");
    assert.equal(on({ companionship: 7 }), "close");
    assert.equal(on({ companionship: -7 }), "lonely");
    assert.equal(on({ engagement: 7 }), "absorbed");
    assert.equal(on({ engagement: -7 }), "bored");   // it shows no face, and is still said
    assert.equal(on({ afraid: 6, engagement: 5 }), "in awe");
    assert.equal(on({ afraid: 4, engagement: 5, glad: -8 }), "in awe, joyless");
    assert.deepEqual(readMoodWords(join(dir, "none.json")), null);
  } finally { useMoodWords(null); }
});

test("a learner's card leaves the mood off", () => {
  const card = teacherCard({ id: 255, name: "PERIHELION", types: ["SIGNAL"], nature: PERIHELION, faculty: [] }, { withMood: false });
  assert.equal(card.mood, null);
  assert.match(card.teaches, /asides/);
});

test("teacherFor: given a discipline, FACULTY in it decides among staff, before nature", () => {
  const t = (id: number, strength: number, O = 0): Teacher => ({ id, name: `D${id}`, types: ["FLOW"], staff: true, nature: { O, C: 0, E: 0, A: 0, N: 0 },
    faculty: strength ? [{ discipline: "LIFE", strength }] : [] });
  assert.equal(teacherFor("botany", [t(1, 0, 9), t(2, 1), t(3, 3)], [], "LIFE")!.id, 3);
  assert.equal(teacherFor("botany", [t(1, 0, 9), t(2, 1)], [], "LIFE")!.id, 2);
});
