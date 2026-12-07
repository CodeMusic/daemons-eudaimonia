// E-53: what changes the always-on replica asks a site's own key, and nothing without one gets in.
import { test } from "node:test";
import assert from "node:assert/strict";
import { remote, replicaEnv, whoseKey } from "../src/replica.ts";

const A = "a".repeat(40), B = "b".repeat(40);

test("the env file: the key a site sends, and the keys a replica takes", () => {
  const e = replicaEnv(`# PRAXIS_KEY=${B}\nPRAXIS_KEY=${A}\nexport PRAXIS_KEY_SEER='${A}'\nPRAXIS_KEY_LAPTOP="${B}"\nPRAXIS_KEY_SHORT=x\nPRAXIS_KEY_EMPTY=\n`);
  assert.equal(e.mine, A);
  assert.deepEqual([...e.taken], [["SEER", A], ["LAPTOP", B]]);
});

test("only a key it takes, whole", () => {
  const { taken } = replicaEnv(`PRAXIS_KEY=${B}\nPRAXIS_KEY_SEER=${A}`);
  assert.equal(whoseKey(`Bearer ${A}`, taken), "SEER");
  for (const no of [undefined, "", "Bearer", "Bearer ", `Bearer ${B}`, `Bearer ${A}x`, A, `Bearer ${A.slice(1)}`]) assert.equal(whoseKey(no, taken), null, String(no));
  assert.equal(whoseKey("Bearer ", new Map()), null);
});

test("a site sends its key with what it gives, and none when it has none", async () => {
  const sent: (string | null)[] = [];
  const f = (async (_: unknown, init?: RequestInit) => { sent.push(new Headers(init?.headers).get("authorization")); return new Response("{}"); }) as typeof fetch;
  await remote("http://x", { fetch: f, key: A }).receive([]);
  await remote("http://x", { fetch: f }).receive([]);
  assert.deepEqual(sent, [`Bearer ${A}`, null]);
});
