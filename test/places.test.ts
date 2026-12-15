// THE MAP (DAEBOOK): the game's region grid, named as DAEMONS names it; hidden regions stay hidden; a place's words find their town.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Places, type Raw } from "../src/places.ts";

const RAW: Raw = { regions: [
  { key: "mainland", name: "GAMUT", hidden_until: null, sections: {
      MAPSEC_PALLET_TOWN: { name: "BLANCHE TOWN", visited_flag: 1 }, MAPSEC_CERULEAN_CITY: { name: "DOLDRUM CITY", visited_flag: 2 },
      MAPSEC_ROUTE_1: { name: "ROUTE 1", visited_flag: null }, MAPSEC_VIRIDIAN_FOREST: { name: "THE UNDERTONE", visited_flag: null } },
    maps: [{ grid: [["MAPSEC_NONE", "MAPSEC_PALLET_TOWN"], ["MAPSEC_ROUTE_1", "MAPSEC_CERULEAN_CITY"]] }] },
  { key: "islands", name: "THE MARGINS", hidden_until: "game_clear", sections: { MAPSEC_ONE_ISLAND: { name: "ONE IS.", visited_flag: 3 } },
    maps: [{ grid: [["MAPSEC_ONE_ISLAND"]] }] },
] };

test("the region grid, under our names; a region the game hides stays hidden", () => {
  const p = new Places(RAW);
  assert.deepEqual(p.regions.map((r) => r.key), ["mainland"]);
  assert.deepEqual(p.regions[0].maps[0], [[null, "MAPSEC_PALLET_TOWN"], ["MAPSEC_ROUTE_1", "MAPSEC_CERULEAN_CITY"]]);
  assert.deepEqual(p.towns().sort(), ["BLANCHE TOWN", "DOLDRUM CITY"]);
  assert.equal(p.sections.MAPSEC_ROUTE_1.kind, "route");
  assert.equal(p.sections.MAPSEC_VIRIDIAN_FOREST.kind, "place");
  assert.equal(p.sections.MAPSEC_ONE_ISLAND, undefined);
});

test("a place's words find their section: whole name, or the town's name alone; nothing made up is pinned", () => {
  const p = new Places(RAW);
  assert.equal(p.match("Doldrum City")?.id, "MAPSEC_CERULEAN_CITY");
  assert.equal(p.match("the docks at Doldrum")?.id, "MAPSEC_CERULEAN_CITY");
  assert.equal(p.match("Blanche Town.")?.id, "MAPSEC_PALLET_TOWN");
  assert.equal(p.match("a walk along route 1")?.id, "MAPSEC_ROUTE_1");
  assert.equal(p.match("The Undertone, deep in")?.id, "MAPSEC_VIRIDIAN_FOREST");
  assert.equal(p.match("Lake Vire"), null);
  assert.equal(p.match("One Is."), null, "hidden");
  assert.equal(new Places(null).match("Doldrum"), null);
});

test("the real file, where the companion is beside this repository", () => {
  const p = Places.read(new URL("../../daemons-companion/server/data/regions.json", import.meta.url).pathname);
  if (!p.regions.length) return;   // not beside: nothing to read
  assert.ok(p.towns().includes("BLANCHE TOWN"));
  assert.ok(p.towns().length >= 8);
});
