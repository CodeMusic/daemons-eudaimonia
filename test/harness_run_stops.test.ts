// E-152: STOP, and what can't begin.
import assert from "node:assert/strict";
import { rmSync, writeFileSync } from "node:fs";
import { test } from "node:test";
import { at, branches, call, did, go, job, mind, QUESTION, skip } from "./harness_kit.ts";

test("STOP: nothing it made goes anywhere, and its lock is let go; a lock that is gone is left alone", { skip }, async () => {
  for (const [code, came] of [[4, "stopped: STOP is on"], [5, "stopped: its lock is gone"]] as const) {
    rmSync(at("told"), { force: true }); rmSync(at("beat"), { force: true });
    mind.does = [() => { writeFileSync(at("beat"), String(code)); return { calls: [["edit", { path: "add.ts", old: "a - b", new: "a + b" }]] }; }, call("finish", { title: "add adds", summary: "It took b away from a. Now it adds them." })];
    assert.equal((await go(job())).came, came);
    assert.deepEqual(branches(), ["main"]); assert.equal(did("gh", "create").length + did("tickets", "note").length + did("tickets", "review").length, 0);
    assert.equal(did("metronome", "release").length, code === 4 ? 1 : 0);
  }
});

test("what it can't do at all is refused before a model is asked", { skip }, async () => {
  for (const [j, why] of [[job({}, { code: false }), /may not change code/], [job({ asked: { ...QUESTION!, choices: ["Ready to merge", "Not yet"] } }), /signs nothing/], [job({}, { tested: "" }), /TEST has not passed/], [job({}, { model: "other" }), /TEST fails now/]] as const) assert.match((await go(j)).came, why);
  assert.equal(mind.heard.length, 0);
});

