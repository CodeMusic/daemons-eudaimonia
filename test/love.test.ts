// FAMILIES stage 3 (src/love.ts, and its pass in src/social_clock.ts): the romantic draws, once a day and off duty only.
// Code draws from both minds; social.ts allows or refuses each step; the events and the partner bond go to the minds.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import { px, type Db } from "../src/praxis.ts";
import { Social } from "../src/social.ts";
import { LOVE, answerChance, askChance, close, endChance, fit, interestChance, quarrelChance, touches } from "../src/love.ts";
import { mindOf, SocialClock, type Ask, type Mind } from "../src/social_clock.ts";

const DAY = 86_400_000, CYCLE = LOVE.cycleDays * DAY;
const PIP = "lane:game", SPARKS = "lane:audio", TAN = "lane:story";
const make = (now: () => number) => new Social(new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia", now }), { now });
const mind = (o: Partial<{ nature: Partial<Mind["nature"]>; mood: Partial<Mind["mood"]>; restless: number }> = {}): Mind => mindOf({
  nature: { O: 0, C: 0, E: 0, A: 0, N: 0, ...o.nature }, restless: o.restless ?? 0, mood: { ...o.mood } });
/** two friends who have turned to each other `n` times each way */
function warm(s: Social, a: string, b: string, n = 6) {
  s.befriend(a, b); s.befriend(b, a);
  for (const [x, y] of [[a, b], [b, a]]) { const p = s.makePost(x, { words: "a day out" }); for (let i = 0; i < n; i++) s.comment(y, { on: p, words: `yes ${i}` }); }
}

test("CLOSE: friends two cycles, and each turned to the other six times; never less", () => {
  let t = Date.UTC(2026, 11, 1, 12);
  const s = make(() => t);
  warm(s, PIP, SPARKS, 6); t += DAY; warm(s, PIP, TAN, 5);
  assert.deepEqual(touches(s.happened(), PIP, SPARKS), { ab: 6, ba: 6 });
  assert.equal(close(s.happened(), PIP, SPARKS, t), false, "not friends long enough");
  t += 2 * CYCLE;
  assert.equal(close(s.happened(), PIP, SPARKS, t), true);
  assert.equal(close(s.happened(), PIP, TAN, t), false, "five each way is not yet close");
});

test("interest, asking and answering bend with nature and mood, and stop where the design says", () => {
  const n = (o: Partial<Mind["nature"]>) => mind({ nature: o }).nature;
  assert.equal(fit(n({ O: 5, A: 5, C: 5 }), n({ O: 5, A: 5, C: 5 })), 1);
  assert.ok(fit(n({ O: 9, A: 9, C: 9 }), n({ O: -9, A: -9, C: -9 })) < 0.2);
  assert.ok(fit(n({ N: 8 }), n({ N: 8 })) < fit(n({}), n({})), "two anxious daemons fit a little worse");
  const lonely = mind({ mood: { companionship: -6, glad: 3 } }), even = mind(), other = n({});
  assert.ok(interestChance(lonely, other, { taken: false, healing: false, noes: 0 }) > interestChance(even, other, { taken: false, healing: false, noes: 0 }));
  assert.equal(interestChance(lonely, other, { taken: true, healing: false, noes: 0 }), 0, "one partner at a time");
  assert.equal(interestChance(lonely, other, { taken: false, healing: true, noes: 0 }), 0, "healing from a breakup");
  assert.equal(interestChance(lonely, other, { taken: false, healing: false, noes: 2 }), 0, "two noes end it");
  assert.equal(interestChance(lonely, other, { taken: false, healing: false, noes: 1 }), interestChance(lonely, other, { taken: false, healing: false, noes: 0 }) / 2);
  assert.equal(askChance(mind({ nature: { E: -10 } })), 0, "a shy daemon may never ask");
  assert.ok(askChance(mind({ nature: { E: 8 } })) > askChance(mind()));
  const yes = answerChance(mind({ mood: { glad: 6 } }), other, { interested: true, step: "seeing", bond: 0 });
  const no = answerChance(mind({ mood: { afraid: 9, sad: 9 } }), other, { interested: false, step: "seeing", bond: 0 });
  assert.ok(yes > 0.7 && Math.abs(no - 0.05) < 1e-9);
  assert.ok(answerChance(even, other, { interested: false, step: "home", bond: 9 }) > answerChance(even, other, { interested: false, step: "home", bond: 3 }));
  assert.equal(endChance(even, 5, 10 * CYCLE), 0, "a warm bond is not ended");
  assert.equal(endChance(even, 2, CYCLE), 0, "nor one only lately low");
  assert.ok(endChance(mind({ nature: { A: -8, N: 8 } }), 2, 3 * CYCLE) > endChance(mind({ nature: { A: 8 } }), 2, 3 * CYCLE));
  assert.equal(quarrelChance(even), 0);
  assert.ok(quarrelChance(mind({ mood: { mad: 7 } })) > 0);
});

/** a clock over two lanes whose minds the stub hands back; every POST's events and bonds kept */
function world(minds: Record<string, Mind>, love: Partial<typeof LOVE> = {}, off: Record<string, { on: boolean }> = {}) {
  let t = Date.UTC(2026, 11, 1, 12);
  const s = make(() => t), told: { lane: string; events: { kind: string }[]; bonds?: { partner: number } }[] = [];
  const ask: Ask = async (m, p, b) => {
    const lane = p.match(/^\/api\/mind\/lane\/([a-z-]+)/)?.[1];
    if (!lane) return new Response("{}", { status: 404 });
    if (m === "POST") { const j = JSON.parse(b!); told.push({ lane, events: j.events, bonds: j.bonds }); }
    const x = minds[lane] ?? mind();
    return Response.json({ state: { nature: x.nature, mood: x.mood, restless: x.restless } });
  };
  const clock = new SocialClock({ social: s, pictures: tmpdir(), zone: "UTC", now: () => t, seed: 11, ask, love,
    dials: { actChance: 0 },   // nothing but the romantic draws
    daemons: () => [{ lane: "game", species: 25, name: "PIP" }, { lane: "audio", species: 7, name: "SPARKS" }],
    off: () => ({ game: { on: false }, audio: { on: false }, ...off }) });
  return { s, told, clock, day: async () => { const did = await clock.tick(); t += DAY; return did; }, at: () => t };
}

test("two CLOSE friends: interest, an asking, a yes in the other mind, and the bond and events reach both minds", async () => {
  const warmMind = mind({ nature: { E: 6, A: 6 }, mood: { glad: 4, companionship: -3 } });
  const w = world({ game: warmMind, audio: warmMind }, { interestChance: 1, askChance: 1 });
  warm(w.s, PIP, SPARKS);
  w.s.befriend(PIP, TAN);   // a friend who is not close is never drawn
  const did: string[] = [];
  for (let i = 0; i < 2 * LOVE.cycleDays + 5; i++) did.push(...await w.day());
  assert.ok(did.some((x) => /felt interest in lane:(audio|game)/.test(x)), did.join("\n"));
  assert.ok(did.some((x) => /asked lane:(audio|game) out/.test(x)), did.join("\n"));
  assert.ok(did.some((x) => /said yes to lane:(audio|game) \(seeing\)/.test(x)), did.join("\n"));
  assert.ok(!did.some((x) => x.includes(TAN)), "never someone only a friend");
  const rel = w.s.family().relations.find((r) => r.stage === "seeing")!;
  assert.ok(rel, "they are seeing each other");
  const kinds = w.told.flatMap((x) => x.events.map((e) => `${x.lane}:${e.kind}`));
  assert.ok(kinds.some((k) => k.endsWith(":interest")) && kinds.some((k) => k.endsWith(":asked-yes")) && kinds.some((k) => k.endsWith(":date")), kinds.join(" "));
  for (const lane of ["game", "audio"]) assert.ok(w.told.some((x) => x.lane === lane && (x.bonds?.partner ?? 0) >= 3), `${lane}'s mind has its partner bond`);
});

test("consent: two noes and the asker never asks that daemon again, however long it is drawn", async () => {
  const w = world({ game: mind({ nature: { E: 9 }, mood: { companionship: -8 } }), audio: mind({ mood: { afraid: 9, sad: 9 } }) },
    { interestChance: 1, askChance: 1 });
  warm(w.s, PIP, SPARKS);
  for (let i = 0; i < 12 * LOVE.cycleDays; i++) await w.day();
  const courts = w.s.family().courts.filter((c) => c.from === PIP && c.to === SPARKS);
  const second = courts.filter((c) => c.state === "no")[1];
  assert.ok(second, `two noes drawn: ${courts.map((c) => c.state).join(" ")}`);
  assert.ok(!courts.some((c) => c.since > second.since && c.state !== "no"), "nothing asked after the second no");
  assert.ok(courts.filter((c) => c.state === "no").length <= 2);
  assert.ok(w.told.some((x) => x.lane === "game" && x.events.some((e) => e.kind === "asked-no")), "a no lands in the asker");
  assert.ok(w.told.some((x) => x.lane === "audio" && x.events.some((e) => e.kind === "said-no")), "and in the one who said it");
});

test("off duty only: a daemon between tasks draws nothing romantic", async () => {
  const w = world({}, { interestChance: 1, askChance: 1 }, { game: { on: true }, audio: { on: true } });
  warm(w.s, PIP, SPARKS);
  const did: string[] = [];
  for (let i = 0; i < 3 * LOVE.cycleDays; i++) did.push(...await w.day());
  assert.deepEqual(did, []);
  assert.equal(w.s.family().courts.length, 0);
});

test("a bond fades a point a cycle with nothing, and one run low long enough may end: a breakup in both minds", async () => {
  const cold = mind({ nature: { A: -6, N: 6 }, mood: { mad: 2 } });
  const w = world({ game: cold, audio: cold }, { dateChance: 0, quarrelChance: 0, endChance: 0.5 });
  w.s.befriend(PIP, SPARKS); w.s.befriend(SPARKS, PIP);
  w.s.courtAnswer(SPARKS, w.s.court(PIP, SPARKS, "seeing"), true);
  const did: string[] = [];
  for (let i = 0; i < 8 * LOVE.cycleDays && !did.some((x) => x.includes("ended it")); i++) did.push(...await w.day());
  assert.ok(did.some((x) => /ended it with lane:(audio|game)/.test(x)), did.join("\n"));
  assert.equal(w.s.family().relations[0].stage, "ended");
  for (const lane of ["game", "audio"]) assert.ok(w.told.some((x) => x.lane === lane && x.events.some((e) => e.kind === "breakup")), `${lane} feels it`);
  assert.ok(w.told.some((x) => x.lane === "game" && x.bonds?.partner === 0), "and its partner bond is let go");
});
