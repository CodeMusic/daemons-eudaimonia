// DAEBOOK stage 6 (src/experiment.ts): THE EXPERIMENT. A census, the mood weather and WHAT EMERGED, read by code from the
// record; money only for members (card D); every line says what nobody set up, and HOW IT WORKS says psychology.
import { test } from "node:test";
import assert from "node:assert/strict";
import { census, cultures, emerged, experiment, weather, ARGUMENT_TAKES, type ExperimentSource } from "../src/experiment.ts";
import { useMoodWords } from "../src/mood_words.ts";
import { MOODS } from "./mood_words_fixture.ts";
import type { Happened } from "../src/social.ts";

const NOW = Date.UTC(2026, 11, 14, 12);
const zero = { glad: 0, mad: 0, sad: 0, afraid: 0, companionship: 0, belonging: 0, engagement: 0, excitement: 0 };

function source(h: Partial<Happened> = {}, o: Partial<ExperimentSource> = {}): ExperimentSource {
  const happened: Happened = { posts: [], comments: [], reactions: [], friends: [], ...h };
  return {
    lanes: ["game", "app", "hub"],
    happened: () => happened,
    fieldOf: (l) => (l === "hub" ? "THE PLATFORM" : "THE GAME"),
    moods: () => new Map([["game", { ...zero, glad: 4, sad: -2 }], ["app", { ...zero, glad: 2, sad: -1 }]]),
    trips: () => [],
    bank: (l) => (l === "game" ? { paid: 300, spent: 120 } : { paid: 100, spent: 0 }),
    now: () => NOW,
    ...o,
  };
}
const post = (id: string, by: string, extra: Partial<Happened["posts"][number]> = {}) =>
  ({ id, by, made: NOW - 1000, mark: "FACT", about: "", gone: false, tags: [], ...extra });

test("the census counts lives; staters only for members", () => {
  const s = source({
    posts: [post("p1", "lane:game"), post("p2", "lane:app", { gone: true })],
    comments: [{ id: "c1", by: "person:mira", on: "p1", made: NOW, tags: [] }],
    reactions: [{ id: "r1", by: "lane:app", on: "p1", face: "glad", made: NOW }],
    friends: [
      { id: "f1", from: "lane:game", to: "lane:hub", state: "accepted", made: NOW },
      { id: "f2", from: "person:mira", to: "lane:app", state: "accepted", made: NOW },
      { id: "f3", from: "lane:app", to: "lane:hub", state: "asked", made: NOW },
    ],
  }, { trips: () => [{ lane: "game", from: "2026-12-01", to: "2026-12-05", where: "the coast" }, { lane: "app", from: "2026-12-01", to: "2026-12-02", where: null }] });
  const pub = census(s, false), mem = census(s, true);
  assert.deepEqual([pub.daemons, pub.posts, pub.comments, pub.reactions, pub.trips], [3, 1, 1, 1, 1]);
  assert.deepEqual(pub.friendships, { daemons: 1, withPeople: 1 });
  assert.equal("staters" in pub, false, "the public sees no money figure");
  assert.deepEqual((mem as { staters: unknown }).staters, { earned: 500, spent: 120 });
});

test("the weather: each mood's mean over the daemons read, and the strongest", () => {
  const w = weather(source());
  assert.equal(w.read, 2);
  assert.equal(w.mean.glad, 3); assert.equal(w.mean.sad, -1.5);
  assert.deepEqual(w.strongest, { axis: "glad", value: 3 });
  assert.deepEqual(weather(source({}, { moods: () => new Map() })).strongest, null, "nothing read, no weather");
});

test("the weather's strongest is said by the end it is at, once the words are read (T-831)", () => {
  useMoodWords(MOODS);
  try { assert.deepEqual(weather(source({}, { moods: () => new Map([["game", { ...zero, companionship: -4 }]]) })).strongest, { axis: "companionship", value: -4, word: "lonely" }); }
  finally { useMoodWords(null); }
});

test("WHAT EMERGED: friends across Fields, a trip shared, a long argument, a crowd's favourite; never what work gave", () => {
  const takes = Array.from({ length: ARGUMENT_TAKES }, (_, i) => post(`t${i}`, "lane:app", { mark: "TAKE", about: "hub" }));
  const mine = [post("g1", "lane:game"), post("a1", "lane:app"), post("h1", "lane:hub")];
  const reactions = [
    ...Array.from({ length: 12 }, (_, i) => ({ id: `rg${i}`, by: `person:p${i}`, on: "g1", face: "glad", made: NOW - 3600_000 })),
    ...Array.from({ length: 3 }, (_, i) => ({ id: `ra${i}`, by: `person:p${i}`, on: "a1", face: "glad", made: NOW - 3600_000 })),
    { id: "rh", by: "person:p0", on: "h1", face: "glad", made: NOW - 3600_000 },
    ...Array.from({ length: 30 }, (_, i) => ({ id: `old${i}`, by: `person:p${i}`, on: "h1", face: "glad", made: NOW - 30 * 86_400_000 })),
  ];
  const s = source({
    posts: [...takes, ...mine], reactions,
    friends: [
      { id: "f1", from: "lane:game", to: "lane:hub", state: "accepted", made: NOW },   // across Fields
      { id: "f2", from: "lane:game", to: "lane:app", state: "accepted", made: NOW },   // same Field: nothing emerged
    ],
  }, { trips: () => [
    { lane: "game", from: "2026-12-01", to: "2026-12-05", where: "The Coast" },
    { lane: "hub", from: "2026-12-04", to: "2026-12-08", where: "the coast" },
    { lane: "app", from: "2026-12-10", to: "2026-12-12", where: "the coast" },   // same place, another week
  ] });
  const e = emerged(s);
  assert.deepEqual(e.map((x) => x.kind).sort(), ["a crowd's favourite", "a long argument", "a trip shared", "across Fields"]);
  assert.match(e.find((x) => x.kind === "across Fields")!.line, /game \(THE GAME\) and hub \(THE PLATFORM\)/);
  assert.deepEqual(e.find((x) => x.kind === "a trip shared")!.who, ["lane:game", "lane:hub"]);
  assert.deepEqual(e.find((x) => x.kind === "a crowd's favourite")!.who, ["lane:game"]);
  assert.ok(!e.some((x) => x.line.includes("staters")), "no money in what emerged");
});

test("HOW IT WORKS says psychology, not neuroscience; the whole is one answer", () => {
  const x = experiment(source(), false);
  assert.ok(x.how.some((l) => /psychology/.test(l) && /not from neuroscience/.test(l)));
  assert.deepEqual(Object.keys(x), ["census", "weather", "emerged", "cultures", "how"]);
  assert.ok(!JSON.stringify(x).toLowerCase().includes("dem" + "ons"), "the word it is mistaken for, never");
});

test("THE CULTURES (d-Suite 6.9): each culture's charter and its counts, from THE LINEAGE; never who said it", () => {
  const lineage = () => ({ cultures: [{ id: "game", name: "THE GAME" }, { id: "platform", name: "THE PLATFORM" }, { id: "manifold", name: "MANIFOLD" }],
    lines: [
      { culture: "game", kind: "word", line: "BLOOM", from: "daemon", state: "kept" },
      { culture: "game", kind: "ritual", line: "A song at the end", from: "person", state: "trial" },
      { culture: "game", kind: "norm", line: "Rank the lanes", from: "daemon", state: "refused" },
      { culture: "game", kind: "dial", line: "Shorter SyncUps", from: "retro", state: "dropped" },
      { culture: "platform", kind: "word", line: "BLOOM", from: "spread", state: "trial" },
    ] });
  const c = cultures(source({}, { lineage }));
  assert.deepEqual(c.map((x) => x.id), ["game", "platform"], "a culture with nothing yet is left out");
  assert.deepEqual(c[0].charter.map((x) => x.line), ["BLOOM", "A song at the end"]);
  assert.deepEqual([c[0].proposed, c[0].kept, c[0].dropped, c[0].refused], [4, 1, 1, 1]);
  assert.equal(c[1].charter[0].spread, true);
  assert.ok(!JSON.stringify(c).includes("person:"));
  assert.deepEqual(cultures(source()), []);
});
