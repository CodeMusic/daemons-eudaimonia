// E-8: WAITING ON YOU's player -- the household game's choice, else the person's own, else REASON -- read from the hub a
// few minutes at a time, and its failures never stopping the dashboard.
import { test } from "node:test";
import assert from "node:assert/strict";
import { GamePlayer, which } from "../src/player.ts";

test("the game's choice first, then the account's, then REASON", () => {
  assert.deepEqual(which("INSTINCT", "REASON"), { player: "INSTINCT", from: "game" });
  assert.deepEqual(which(null, "INSTINCT"), { player: "INSTINCT", from: "account" });
  assert.deepEqual(which(null, null), { player: "REASON", from: "default" });
  assert.deepEqual(which(null, undefined), { player: "REASON", from: "default" });
});

test("the hub's profile, kept ten minutes; no save or a stranger's word is no choice; away keeps the last", async () => {
  let t = 0, calls = 0, answer: () => Response = () => Response.json({ choice: "INSTINCT", name: "X" });
  const g = new GamePlayer({ hub: { url: "http://hub", key: "k" }, now: () => t, ask: async () => { calls++; return answer(); } });
  assert.equal(await g.player(), "INSTINCT");
  t += 5 * 60_000; assert.equal(await g.player(), "INSTINCT"); assert.equal(calls, 1);
  t += 6 * 60_000; answer = () => { throw new TypeError("fetch failed"); };
  assert.equal(await g.player(), "INSTINCT", "away: the last known");
  t += 3 * 60_000; answer = () => Response.json({ error: "no save" }, { status: 404 });
  assert.equal(await g.player(), null);
  t += 3 * 60_000; answer = () => Response.json({ choice: "<script>" });
  assert.equal(await g.player(), null);
  assert.equal(calls, 4);
});
