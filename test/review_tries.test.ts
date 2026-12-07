// E-68: a failed review is tried again later and later, a new head or a closed pull request starts afresh, and what
// fails is counted for THE MACHINES.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Tries } from "../src/review_tries.ts";
import { shaped } from "../src/machines.ts";

const MIN = 60_000;
test("a failed review waits longer each time, up to a day, and is kept on disk", () => {
  const file = join(mkdtempSync(join(tmpdir(), "tries-")), "x", "t.json");
  let t = Date.parse("2026-12-07T10:00:00Z");
  const make = () => new Tries(file, () => t);
  assert.equal(make().waits("r#1", "a"), null);
  const waits: number[] = [];
  for (let i = 0; i < 9; i++) { make().failed("r#1", "a", "no model"); waits.push((make().waits("r#1", "a")!.getTime() - t) / MIN); t += waits[i] * MIN; }
  assert.deepEqual(waits, [14, 29, 59, 119, 239, 479, 959, 1439, 1439]);
  assert.equal(make().waits("r#1", "a"), null, "its wait is over");
  assert.equal(make().waits("r#1", "b"), null, "a new head waits for nothing");
  assert.deepEqual(make().failing(), { count: 1, since: "2026-12-07T10:00:00.000Z", why: "no model" });
  make().failed("r#1", "b", "again");
  assert.equal((make().waits("r#1", "b")!.getTime() - t) / MIN, 14, "and starts afresh");
});

test("posted, or closed, it is forgotten; another repository's stays; a broken file is none", () => {
  const file = join(mkdtempSync(join(tmpdir(), "tries-")), "t.json"), t = new Tries(file);
  t.failed("r#1", "a", "x"); t.failed("r#2", "a", "x"); t.failed("rr#1", "a", "x");
  t.done("r#1"); t.open("r", []);
  assert.equal(new Tries(file).failing()!.count, 1);
  t.done("rr#1");
  assert.equal(new Tries(file).failing(), null);
  writeFileSync(file, "{oops");
  assert.equal(new Tries(file).failing(), null);
});

test("another machine's failing reviews are taken in their shape alone", () => {
  const s = { name: "M", cores: 8, load: [1, 1, 1], memory: { total: 1, used: 1 }, disk: { total: 1, free: 1 } };
  assert.equal(shaped(s)!.reviews, null);
  assert.equal(shaped({ ...s, reviews: { count: "3", since: "x", why: 1 } })!.reviews, null);
  const r = { count: 3, since: "2026-12-07T10:00:00.000Z", why: "no model" };
  assert.deepEqual(shaped({ ...s, reviews: { ...r, more: "no" } })!.reviews, r);
});

test("the agent asks for its model or none, and has a package.json of its own in the sandbox", () => {
  assert.match(readFileSync(new URL("../src/review_agent.ts", import.meta.url), "utf8"), /disable_fallbacks: true/);
  assert.match(readFileSync(new URL("../src/review_main.ts", import.meta.url), "utf8"), /join\(input, "package.json"\)/);
});
