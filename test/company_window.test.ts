// THE COMPANY'S SETTINGS, the parts of its pages that are only thinking (E-143, E-148).
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { Avatars } from "../src/avatars.ts";
import { shown } from "../web/company_pick.js";

const card = (number: string, name: string, types: string[], native: unknown) => ({ number, name, types, category: "TEST", art: { front: `gfx/daemons/${name}.png` }, native });
test("the picker finds a daemon by name, by type, and by the edition it is native to", () => {
  const f = join(mkdtempSync(join(tmpdir(), "pick-")), "cards.json");
  writeFileSync(f, JSON.stringify({ type_colours: { GROWTH: "#1", RECALL: "#2" }, cards: {
    1: card("001", "ROVERCUB", ["GROWTH"], null), 2: card("002", "ONLYLEFT", ["RECALL"], { editions: ["CONTENT"] }), 3: card("003", "ONLYRIGHT", ["RECALL", "GROWTH"], { editions: ["CONTEXT"] }), 4: card("004", "EITHER", ["RECALL"], { editions: null }) } }));
  const all = new Avatars(f, "/nowhere").groups.flatMap((g) => g.daemons).sort((a, b) => a.id - b.id), names = (q: object) => shown(all, q).map((d: { name: string }) => d.name);
  assert.equal(names({}).length, 4);
  assert.deepEqual(names({ edition: "CONTENT" }), ["ROVERCUB", "ONLYLEFT", "EITHER"], "one found in both editions is in each");
  assert.deepEqual(names({ edition: "CONTEXT", type: "GROWTH" }), ["ROVERCUB", "ONLYRIGHT"], "its second type counts");
  assert.deepEqual(names({ find: " only" }), ["ONLYLEFT", "ONLYRIGHT"]);
});
