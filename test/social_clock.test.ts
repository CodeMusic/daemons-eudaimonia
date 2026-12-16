// SOCIAL stage 4 (src/social_clock.ts): the clock that runs the daemons' life away from work. Code chooses, from the mind;
// the hub writes only words and paints pictures; everything goes through social.ts's rules; and the feed feels back.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { px, type Db } from "../src/praxis.ts";
import { Social } from "../src/social.ts";
import { accepts, band, checkInChance, draw, readBuy, tripBand, tripPlace, type Away, type Money, faceOf, feelings, homeHour, leanings, mindOf, pick, quiet, readPost, SocialClock, DIALS, type Ask, type Mind } from "../src/social_clock.ts";

const make = (now: () => number) => new Social(new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia", now }), { now });
const mind = (o: Partial<{ nature: Partial<Mind["nature"]>; mood: Partial<Mind["mood"]>; restless: number }> = {}): Mind => mindOf({
  nature: { O: 0, C: 0, E: 0, A: 0, N: 0, ...o.nature }, restless: o.restless ?? 0,
  mood: { glad: 0, mad: 0, sad: 0, afraid: 0, companionship: 0, belonging: 0, engagement: 0, excitement: 0, ...o.mood } });
const ALL = { answer: true, react: true, comment: true, post: true, befriend: true, buy: true };

test("a mind from the hub is held to what the clock reads; nothing else gets in", () => {
  const m = mindOf({ nature: { O: 30, E: "x" }, mood: { glad: 4, nope: 9 }, restless: -3, thought: { axis: "sad", why: "the rain" }, causes: [{ axis: "nope", why: "x" }] });
  assert.deepEqual(m.nature, { O: 10, C: 0, E: 0, A: 0, N: 0 });
  assert.equal(m.mood.glad, 4); assert.equal((m.mood as Record<string, number>).nope, undefined);
  assert.equal(m.restless, 0); assert.deepEqual(m.thought, { axis: "sad", why: "the rain" }); assert.deepEqual(m.causes, []);
});

test("nature and mood bend what a daemon leans to; what it can't do weighs nothing", () => {
  const shy = leanings(mind({ nature: { E: -8 } }), ALL), out = leanings(mind({ nature: { E: 8 } }), ALL);
  assert.ok(out.react > shy.react && out.comment > shy.comment && out.befriend > shy.befriend);
  const curious = leanings(mind({ nature: { O: 9 }, mood: { engagement: 6 }, restless: 6 }), ALL);
  assert.ok(curious.post > leanings(mind(), ALL).post);
  assert.equal(leanings(mind(), { ...ALL, post: false }).post, 0);
  assert.equal(pick({ a: 0, b: 0 }, 0.5), null);
  assert.equal(pick({ a: 1, b: 0 }, 0.99), "a");
  const r = draw(7), again = draw(7);
  assert.deepEqual([r(), r(), r()], [again(), again(), again()]);   // a seeded draw tells the same again
});

test("faces come from the strongest feeling; low moods mostly stay kind; a person's invite is nearly always taken", () => {
  assert.equal(faceOf(mind({ mood: { companionship: 7 } }), 0.5), "love");
  assert.equal(faceOf(mind({ mood: { excitement: 7 } }), 0.5), "wow");
  assert.equal(faceOf(mind({ mood: { mad: 8 } }), 0.5), "mad");
  assert.ok(["glad", "love"].includes(faceOf(mind({ mood: { sad: 3 } }), 0.5)));
  assert.equal(accepts(mind({ nature: { A: -9 } }), true, 0.9), true);
  assert.equal(accepts(mind({ nature: { A: -9 }, mood: { mad: 8 } }), false, 0.5), false);
  assert.equal(accepts(mind({ nature: { A: 9 } }), false, 0.5), true);
});

test("a post's words and picture read from what the thinker said; the word it is mistaken for is never kept", () => {
  assert.deepEqual(readPost('"Bought a necklace."\nPICTURE: A gold necklace on a velvet stand.'),
    { words: "Bought a necklace.", scene: "A gold necklace on a velvet stand." });
  assert.equal(readPost("We demons at play.").words, "We daemons at play.");
  assert.equal(readPost("Just tea.").scene, null);
});

test("quiet nights, at home", () => {
  assert.equal(quiet(3, DIALS), true); assert.equal(quiet(7, DIALS), false); assert.equal(quiet(0, DIALS), false);
  assert.equal(quiet(23, { ...DIALS, quietFrom: 22, quietTo: 6 }), true);
  assert.equal(homeHour(Date.UTC(2026, 11, 13, 6), "UTC"), 6);
});

test("the feed feels back: liked, commented, gossiped about, befriended, declined, ignored", () => {
  let t = Date.UTC(2026, 11, 13, 15);
  const s = make(() => t), seen = { friends: new Map<string, string>(), ignored: new Set<string>(), first: true };
  s.befriend("lane:art", "lane:game");
  feelings(s.happened(), t, t, seen, 12);   // the first look only learns what is there
  const since = t; t += 60_000;
  const post = s.makePost("lane:game", { words: "Tea." });
  s.react("person:admin", post, "love");
  s.react("lane:audio", post, "glad");
  s.comment("lane:story", { on: post, words: "Nice." });
  s.makePost("lane:audio", { words: "I heard game hums.", mark: "HEARD", about: "game" });
  s.answer("lane:game", s.view("lane:game").friends.find((f) => f.to === "lane:game")!.id, true);
  s.befriend("lane:story", "lane:art"); const ask = s.view("lane:art").friends.find((f) => f.from === "lane:story")!;
  s.answer("lane:art", ask.id, false);
  const out = feelings(s.happened(), since, t, seen, 12);
  const kinds = (l: string) => (out.get(l) ?? []).map((e) => e.kind).sort();
  assert.deepEqual(kinds("game"), ["befriended", "commented-kind", "gossiped-about", "liked", "liked-by-user", "posted"]);
  assert.deepEqual(kinds("art"), ["befriended"]);
  assert.deepEqual(kinds("story"), ["declined"]);
  // the next look, half a day on: game's post was met, audio's HEARD was not
  t += 13 * 3_600_000;
  const later = feelings(s.happened(), t - 1, t, seen, 12);
  assert.deepEqual((later.get("audio") ?? []).map((e) => e.kind), ["ignored"]);
  assert.equal(later.get("game"), undefined);
});

test("the clock: one thing each, off duty only, through the record's rules; words and pictures from the hub; the minds told", async () => {
  let t = Date.UTC(2026, 11, 13, 17);
  const s = make(() => t), dir = mkdtempSync(join(tmpdir(), "soclock-"));
  for (const l of ["game", "art", "audio"]) s.setProfile(`lane:${l}`, { likes: ["tea"] });
  s.befriend("person:admin", "lane:art");
  const asked: { m: string; p: string; b: any }[] = [];
  const ask: Ask = async (m, p, b) => {
    asked.push({ m, p, b: b ? JSON.parse(b) : null });
    if (p.startsWith("/api/mind/lane/")) return Response.json({ state: { nature: { O: 9, C: 0, E: 9, A: 5, N: 0 }, mood: { engagement: 6, companionship: 5 }, restless: 8 } });
    if (p === "/api/ai/say") return Response.json({ answer: "A slow afternoon with tea.\nPICTURE: A cup of tea by a window." });
    if (p === "/api/ai/social/picture") return Response.json({ id: "0123456789abcdef" }, { status: 202 });
    if (p === "/api/ai/social/picture/0123456789abcdef") return Response.json({ state: "done" });
    if (p.endsWith(".png")) return new Response(new Uint8Array([137, 80, 78, 71]));
    return new Response("{}", { status: 404 });
  };
  const clock = new SocialClock({ social: s, pictures: dir, zone: "UTC", now: () => t, seed: 3, ask, dials: { actChance: 5 },
    daemons: () => [{ lane: "game", species: 1, name: "ROVERCUB" }, { lane: "art", species: 4, name: "X" }, { lane: "audio", species: 7, name: "Y" }],
    off: () => ({ game: { on: false }, art: { on: false }, audio: { on: true } }), presence: (l) => (l === "audio" ? "working" : null) });
  let did: string[] = [];
  for (let i = 0; i < 8; i++) { did = did.concat(await clock.tick()); t += 30 * 60_000; }
  assert.ok(did.length >= 8, did.join("\n"));
  assert.ok(did.every((d) => !d.startsWith("audio:")), "a daemon at work does nothing here");
  assert.ok(did.some((d) => d.startsWith("art: accepted person:admin")), "the user's invite is answered");
  const posts = s.view("person:admin").posts;
  assert.ok(posts.length > 0 && posts.every((p) => p.by !== "lane:audio"));
  assert.ok(posts.some((p) => p.picture === "0123456789abcdef") && existsSync(join(dir, "0123456789abcdef.png")));
  assert.ok(asked.some((a) => a.m === "POST" && a.p.startsWith("/api/mind/lane/") && a.b.events.some((e: any) => e.kind === "posted")), "the minds are told");
  // at night, nothing is done
  t = Date.UTC(2026, 11, 14, 3);
  assert.deepEqual(await clock.tick(), []);
});

test("the clock with no hub: it reacts and answers from a quiet mind, and writes nothing", async () => {
  let t = Date.UTC(2026, 11, 13, 17);
  const s = make(() => t);
  s.makePost("person:admin", { words: "Hello, all." });
  const clock = new SocialClock({ social: s, pictures: tmpdir(), zone: "UTC", now: () => t, seed: 1, ask: null, dials: { actChance: 5 },
    daemons: () => [{ lane: "game", species: 1, name: "ROVERCUB" }], off: () => ({ game: { on: false } }) });
  for (let i = 0; i < 4; i++) { await clock.tick(); t += 30 * 60_000; }
  const v = s.view("person:admin");
  assert.equal(v.posts.filter((p) => p.by === "lane:game").length, 0);
  assert.equal(v.posts[0].comments.length, 0);
});

test("money: bands from the bank and the nature; what the thinker bought, read back", () => {
  assert.deepEqual(band(100, -10), { lo: 10, hi: 50 });           // a spender: up to half
  assert.deepEqual(band(100, 10), { lo: 2, hi: 10 });             // a saver: a tenth
  assert.equal(band(1000, -10)!.hi, 200);                         // a thing is never more than 200; something big waits on saving
  assert.equal(band(0, 0), null);
  assert.equal(tripBand(90), null); assert.deepEqual(tripBand(3000), { lo: 50, hi: 600 });
  assert.deepEqual(readBuy("WHAT: a gold necklace.\nPRICE: 120 staters\nPOST: Treated myself.\nPICTURE: Me wearing it."),
    { what: "a gold necklace", price: 120, place: null, post: "Treated myself.", scene: "Me wearing it." });
  assert.equal(tripPlace({ where: null, trip: [{ what: "a trip to Lake Vire", staters: 80 }] } as Away), "Lake Vire");
});

test("buying and trips: SPEND through HR's rules, a trip booked for its AWAY, a check-in a day, home again", async () => {
  let t = Date.UTC(2026, 11, 13, 17);
  const s = make(() => t), spent: { lane: string; staters: number; what: string; key: string; for?: string | null }[] = [];
  let balance = 400;
  const trips: Away[] = [{ id: "away-1", lane: "game", from: "2026-12-15", to: "2026-12-16", where: null, state: "approved", now: "ahead", trip: [] }];
  const money: Money = {
    bank: () => ({ balance }),
    spend: (lane, staters, what, key, f) => { if (spent.some((x) => x.key === key)) return false; if (staters > balance) throw new Error("Not enough staters."); balance -= staters; spent.push({ lane, staters, what, key, for: f }); if (f) trips.find((a) => a.id === f)!.trip.push({ what, staters }); return true; },
    away: () => trips,
  };
  const minds: string[] = [];
  const ask: Ask = async (m, p, b) => {
    if (p.startsWith("/api/mind/lane/")) { for (const e of (b ? JSON.parse(b).events : [])) minds.push(e.kind); return Response.json({ state: { nature: { C: -9, E: 5 }, mood: { excitement: 8, glad: 6 } } }); }
    if (p === "/api/ai/say") {
      const how = JSON.parse(b!).how as string;
      if (how.includes("booking a trip")) return Response.json({ answer: "PLACE: Lake Vire\nPRICE: 9999\nPOST: Booked it.\nPICTURE: A lake." });
      if (how.includes("You just bought")) return Response.json({ answer: "WHAT: a gold necklace\nPRICE: 3\nPOST: Treated myself.\nPICTURE: Me wearing it." });
      return Response.json({ answer: "A good day." });
    }
    return new Response("{}", { status: 404 });
  };
  const clock = new SocialClock({ social: s, pictures: tmpdir(), zone: "UTC", now: () => t, seed: 5, ask, money, dials: { actChance: 5 },
    daemons: () => [{ lane: "game", species: 1, name: "ROVERCUB" }], off: () => ({ game: { on: false } }) });
  const did = await clock.tick();
  assert.match(did[0], /booked a trip to Lake Vire for 200 staters/);          // the price held to its band: half of the bank
  assert.deepEqual(spent[0], { lane: "game", staters: 200, what: "a trip to Lake Vire", key: "social:trip:away-1", for: "away-1" });
  trips[0].now = "away"; t += 30 * 60_000;
  assert.match((await clock.tick())[0], /checked in at Lake Vire/);
  t += 30 * 60_000;
  const again = await clock.tick();
  assert.ok(!again.some((x) => x.includes("checked in")), "once a day");
  assert.ok(s.view("person:admin").posts.some((p) => p.place === "Lake Vire"));
  assert.ok(minds.includes("bought") && minds.includes("trip-day"));
  trips[0].now = "over"; t = Date.UTC(2026, 11, 17, 12);
  assert.match((await clock.tick())[0], /home from Lake Vire/);
  // and then, with money left and nothing ahead, it may buy: within its band, through SPEND
  for (let i = 0; i < 10 && !spent.some((x) => x.what === "a gold necklace"); i++) { t += 30 * 60_000; await clock.tick(); }
  const bought = spent.find((x) => x.what === "a gold necklace");
  assert.ok(bought, "it bought something");
  assert.equal(bought!.staters, band(200, -9)!.lo);   // asked 3, held to the band's floor
});

test("a person's comment on a daemon's post is answered, as a reply", async () => {
  let t = Date.UTC(2026, 11, 13, 17);
  const s = make(() => t);
  const post = s.makePost("lane:game", { words: "Tea." });
  const c = s.comment("person:admin", { on: post, words: "What kind?" });
  const ask: Ask = async (_m, p) => p === "/api/ai/say" ? Response.json({ answer: "Mint, always." }) : Response.json({ state: { nature: { E: 9 }, mood: { companionship: 9 } } });
  const clock = new SocialClock({ social: s, pictures: tmpdir(), zone: "UTC", now: () => t, seed: 2, ask, dials: { actChance: 5 },
    daemons: () => [{ lane: "game", species: 1, name: "ROVERCUB" }], off: () => ({ game: { on: false } }) });
  for (let i = 0; i < 12; i++) { t += 30 * 60_000; await clock.tick(); }
  const replies = s.view("person:admin").posts.find((p) => p.id === post)!.comments.filter((x) => x.reply === c);
  assert.equal(replies.length, 1);
  assert.deepEqual([replies[0].by, replies[0].words], ["lane:game", "Mint, always."]);
});

test("E-108: a SOLO from the LINER NOTES is posted about once at most, in the daemon's own words", async () => {
  let t = Date.UTC(2026, 11, 13, 17);
  const s = make(() => t), abouts: string[] = [];
  const ask: Ask = async (_m, p, b) => {
    if (p.startsWith("/api/mind/lane/")) return Response.json({ state: { nature: { O: 0, C: 0, E: 9, A: 9, N: 0 }, mood: { engagement: 9, excitement: 9 }, restless: 9 } });
    if (p === "/api/ai/say") { abouts.push(JSON.parse(b!).about ?? JSON.stringify(JSON.parse(b!))); return Response.json({ answer: "A good week at work." }); }
    return new Response("{}", { status: 404 });
  };
  const clock = new SocialClock({ social: s, pictures: tmpdir(), zone: "UTC", now: () => t, seed: 4, ask, dials: { actChance: 5, gossipChance: 0 },
    daemons: () => [{ lane: "hub", species: 1, name: "ROVERCUB" }], off: () => ({ hub: { on: false } }),
    kudos: (lane) => (lane === "hub" ? "hub answered other lanes' reviews in two hours." : null) });
  for (let i = 0; i < 12; i++) { await clock.tick(); t += 30 * 60_000; }
  const told = abouts.filter((a) => a.includes("kind word you were given at work"));
  assert.ok(told.length === 1, abouts.join("\n---\n"));
});

test("THE MAP: a trip goes to one of the game's towns, named as asked, or one drawn for it", async () => {
  const { Places } = await import("../src/places.ts");
  const places = new Places({ regions: [{ key: "mainland", name: "GAMUT", hidden_until: null,
    sections: { A: { name: "DOLDRUM CITY", visited_flag: 1 }, B: { name: "BLANCHE TOWN", visited_flag: 2 } }, maps: [{ grid: [["A", "B"]] }] }] });
  for (const [said, want] of [["the docks at Doldrum", "DOLDRUM CITY"], ["Lake Vire", null]] as const) {
    const t = Date.UTC(2026, 11, 13, 17), s = make(() => t);
    const trips: Away[] = [{ id: "away-1", lane: "game", from: "2026-12-15", to: "2026-12-16", where: null, state: "approved", now: "ahead", trip: [] }];
    const money: Money = { bank: () => ({ balance: 400 }), away: () => trips,
      spend: (_l, staters, what, _k, f) => { trips.find((a) => a.id === f)!.trip.push({ what, staters }); return true; } };
    let asked = "";
    const ask: Ask = async (_m, p, b) => {
      if (p.startsWith("/api/mind/lane/")) return Response.json({ state: { nature: { C: -9, E: 5 }, mood: { excitement: 8 } } });
      if (p === "/api/ai/say") { const how = JSON.parse(b!).how as string; if (how.includes("booking a trip")) { asked = how; return Response.json({ answer: `PLACE: ${said}\nPRICE: 60\nPOST: Booked it.\nPICTURE: A town.` }); } return Response.json({ answer: "A good day." }); }
      return new Response("{}", { status: 404 });
    };
    const clock = new SocialClock({ social: s, pictures: tmpdir(), zone: "UTC", now: () => t, seed: 5, ask, money, places, dials: { actChance: 5 },
      daemons: () => [{ lane: "game", species: 1, name: "ROVERCUB" }], off: () => ({ game: { on: false } }) });
    const did = await clock.tick();
    assert.match(asked, /one of these towns, as written: DOLDRUM CITY, BLANCHE TOWN/);
    const to = /booked a trip to (.+) for/.exec(did[0])?.[1];
    if (want) assert.equal(to, want); else assert.ok(["DOLDRUM CITY", "BLANCHE TOWN"].includes(to!), `${to}: a town of the map`);
  }
});

test("start and end of day: likely to post, more so for the outgoing, less for a low one, and never certain", () => {
  const plain = checkInChance(mind(), "EOD");
  assert.ok(plain >= 0.6 && plain < 0.95);
  assert.ok(checkInChance(mind({ nature: { E: 9 }, mood: { engagement: 8 } }), "EOD") > plain);
  assert.ok(checkInChance(mind({ nature: { E: -9 }, mood: { sad: 9 } }), "SOD") < plain);
  assert.ok(checkInChance(mind({ nature: { E: -10 }, mood: { sad: 10, afraid: 10 } }), "SOD") >= 0.35);
  assert.ok(checkInChance(mind({ nature: { E: 10, O: 10 }, mood: { engagement: 10, companionship: 10 }, restless: 10 }), "EOD") <= 0.95);
});

test("the day turning gives every daemon a check-in; most post, each its own choice", async () => {
  let t = Date.UTC(2026, 11, 13, 17);
  const s = make(() => t);
  const lanes = ["game", "art", "audio", "story", "hub", "docs"];
  const ask: Ask = async (_m, p, b) => p === "/api/ai/say"
    ? Response.json({ answer: JSON.parse(b!).about.includes("end of your working day") ? "Long day. Soup tonight." : "Morning. Coffee first." })
    : Response.json({ state: { nature: { E: 4 }, mood: { engagement: 4 } } });
  const clock = new SocialClock({ social: s, pictures: tmpdir(), zone: "UTC", now: () => t, seed: 11, ask,
    daemons: () => lanes.map((lane, i) => ({ lane, species: i + 1, name: lane })), off: () => ({}) });
  assert.deepEqual(await clock.watch(true), []);              // the first look only learns the day
  assert.deepEqual(await clock.watch(true), []);              // nothing turned
  const eod = await clock.watch(false);
  assert.equal(eod.length, lanes.length);
  const posted = eod.filter((x) => x.includes("EOD posted")).length;
  assert.ok(posted >= 3, eod.join("\n"));
  assert.ok(s.view("person:admin").posts.every((p) => p.words === "Long day. Soup tonight."));
  t += 8 * 3_600_000;
  assert.ok((await clock.watch(true)).some((x) => x.includes("SOD posted")));
});

test("a check-in waits for a hub that doesn't answer, an hour at most", async () => {
  let t = Date.UTC(2026, 11, 16, 13), up = false;
  const ask: Ask = async (_m, p) => !up ? Promise.reject(new Error("down"))
    : p === "/api/ai/say" ? Response.json({ answer: "Morning. Coffee first." }) : Response.json({ state: { nature: { E: 10 }, mood: {} } });
  const clock = new SocialClock({ social: make(() => t), pictures: tmpdir(), zone: "UTC", now: () => t, seed: 11, ask,
    daemons: () => ["game", "art", "audio"].map((lane, i) => ({ lane, species: i + 1, name: lane })), off: () => ({}) });
  await clock.watch(false);
  assert.deepEqual(await clock.watch(true), []);
  t += 60_000; assert.deepEqual(await clock.watch(true), []);
  up = true; t += 60_000;
  assert.equal((await clock.watch(true)).length, 3);
  assert.deepEqual(await clock.watch(true), []);              // once
  up = false; await clock.watch(false);
  up = true; t += 3_600_001;
  assert.match((await clock.watch(false)).join(), /no EOD check-ins/);
  assert.deepEqual(await clock.watch(false), []);
});
