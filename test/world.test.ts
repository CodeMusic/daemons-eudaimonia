// THE WORLD (src/world.ts; the user, 2026-12-15: "use the map from the games"): trips go to the towns of the game's own
// map, drawn by code; DAEBOOK draws that map with who is where. Only the mainland; dates for members only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { existsSync } from "node:fs";
import { px, type Db } from "../src/praxis.ts";
import { Social } from "../src/social.ts";
import { SocialClock, type Ask, type Away, type Money } from "../src/social_clock.ts";
import { loadWorld, pickTown, readWorld, sectionOf, towns, worldView } from "../src/world.ts";

const REGIONS = {
  regions: [
    { key: "mainland", name: "GAMUT", hidden_until: null, maps: [{ grid: [["MAPSEC_NONE", "MAPSEC_A"], ["MAPSEC_R1", "MAPSEC_B"]] }],
      sections: { MAPSEC_A: { name: "SLATE CITY", visited_flag: 1 }, MAPSEC_B: { name: "BLANCHE TOWN", visited_flag: 2 }, MAPSEC_R1: { name: "ROUTE 1", visited_flag: null } } },
    { key: "islands", name: "THE MARGINS", hidden_until: "game_clear", maps: [{ grid: [["MAPSEC_X"]] }, { grid: [] }, { grid: [] }],
      sections: { MAPSEC_X: { name: "SECRET ISLE", visited_flag: 3 } } },
  ],
};

test("the mainland only: a grid of sections and names; towns are the places with a record in the save", () => {
  const w = readWorld(REGIONS)!;
  assert.equal(w.name, "GAMUT");
  assert.deepEqual(w.grid, [[null, "MAPSEC_A"], ["MAPSEC_R1", "MAPSEC_B"]]);
  assert.deepEqual(towns(w), ["BLANCHE TOWN", "SLATE CITY"]);
  assert.ok(!JSON.stringify(w).includes("SECRET ISLE"), "THE MARGINS stay hidden");
  assert.equal(pickTown(w, () => 0.99), "SLATE CITY");
  assert.equal(sectionOf(w, " slate  city "), "MAPSEC_A");
  assert.equal(sectionOf(w, "Lake Vire"), null, "a place invented before the map is off it");
  assert.equal(readWorld({}), null);
  assert.equal(loadWorld(join(tmpdir(), "no-such-regions.json")), null);
});

test("the companion's own map reads, when it is checked out beside", () => {
  const f = join(import.meta.dirname, "..", "..", "daemons-companion", "server", "data", "regions.json");
  if (!existsSync(f)) return;
  const w = loadWorld(f)!;
  assert.equal(w.name, "GAMUT");
  assert.ok(towns(w).length >= 8 && !towns(w).some((t) => t.startsWith("ROUTE")));
});

test("THE WORLD's view: who is away where now, visits per town; dates for members only", () => {
  const w = readWorld(REGIONS)!;
  const trips = [
    { lane: "game", from: "2026-12-14", to: "2026-12-16", where: "SLATE CITY", now: "away" as const },
    { lane: "app", from: "2026-12-01", to: "2026-12-02", where: "SLATE CITY", now: "over" as const },
    { lane: "hub", from: "2026-12-20", to: "2026-12-22", where: "BLANCHE TOWN", now: "ahead" as const },
    { lane: "art", from: "2026-12-14", to: "2026-12-15", where: "Lake Vire", now: "away" as const },
  ];
  const pub = worldView(w, trips, false), mem = worldView(w, trips, true);
  assert.deepEqual(pub.here, [{ lane: "game", place: "SLATE CITY", section: "MAPSEC_A" }, { lane: "art", place: "Lake Vire", section: null }]);
  assert.deepEqual(mem.here[0], { lane: "game", place: "SLATE CITY", section: "MAPSEC_A", from: "2026-12-14", to: "2026-12-16" });
  assert.deepEqual(pub.visits, { MAPSEC_A: 2 }, "a trip ahead is no visit yet");
});

test("a trip with no place goes to a town of the map, drawn by code; the model only writes about it", async () => {
  const t = Date.UTC(2026, 11, 13, 17), now = () => t;
  const s = new Social(new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia", now }), { now });
  const trips: Away[] = [{ id: "away-1", lane: "game", from: "2026-12-15", to: "2026-12-16", where: null, state: "approved", now: "ahead", trip: [] }];
  const spent: string[] = [];
  const money: Money = {
    bank: () => ({ balance: 400 }),
    spend: (_l, staters, what, _k, f) => { spent.push(what); trips.find((a) => a.id === f)!.trip.push({ what, staters }); return true; },
    away: () => trips,
  };
  let asked = "";
  const ask: Ask = async (_m, p, b) => {
    if (p.startsWith("/api/mind/lane/")) return Response.json({ state: { nature: { E: 5 }, mood: { excitement: 8 } } });
    if (p === "/api/ai/say") { asked = JSON.parse(b!).how; return Response.json({ answer: "PLACE: Lake Vire\nPRICE: 100\nPOST: Booked it.\nPICTURE: A town." }); }
    return new Response("{}", { status: 404 });
  };
  const clock = new SocialClock({ social: s, pictures: tmpdir(), zone: "UTC", now, seed: 5, ask, money, dials: { actChance: 5 },
    towns: () => ["BLANCHE TOWN", "SLATE CITY"], daemons: () => [{ lane: "game", species: 1, name: "ROVERCUB" }], off: () => ({ game: { on: false } }) });
  const did = await clock.tick();
  assert.match(did[0], /booked a trip to (BLANCHE TOWN|SLATE CITY)/);
  assert.match(asked, /'PLACE: (BLANCHE TOWN|SLATE CITY)'/, "the place is given, not asked for");
  assert.ok(!spent[0].includes("Lake Vire"), "the model's own place is not taken");
});
