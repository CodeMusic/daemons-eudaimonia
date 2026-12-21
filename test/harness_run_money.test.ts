// E-152: the day's money runs out.
import assert from "node:assert/strict";
import { rmSync } from "node:fs";
import { test } from "node:test";
import { at, branches, call, did, git, go, job, last, mind, skip, told } from "./harness_kit.ts";

const REPO = "daemons-eudaimonia";
test("the money runs out: what it has goes to its branch with a note, and no pull request; the next run goes on from there", { skip }, async () => {
  mind.does = [() => ({ calls: [["edit", { path: "add.ts", old: "a - b", new: "a + b" }]], cost: 0.6 }), () => ({ calls: [["list", {}]], cost: 0.4 })];
  const { came, said } = await go(job({}, { most: 1, price: { in: 8, out: 80 } }));   // so that a question may cost that much
  assert.match(came, /^stopped early: its \$1\.00 for today is spent/, said);
  assert.equal(mind.heard.length, 2); assert.deepEqual(branches(), ["lane/hub/E-9", "main"]);
  assert.match(did("tickets", "note")[0].at(-1)!, /^Stopped before it was done: its \$1\.00.*What there is, is on lane\/hub\/E-9 \(eudaimonia@[0-9a-f]{9}\)\. By Small/);
  assert.equal(did("gh", "create").length, 0);
  // and one that begins with nothing left does not begin
  mind.heard = []; assert.match((await go(job({}, { most: 1, price: { in: 1, out: 1 } }))).came, /^could not begin: its \$1\.00 for today is spent/); assert.equal(mind.heard.length, 0);
  assert.deepEqual(told().at(-1), ["metronome", "release", "hub", "--run", "r1", "--not-started"]);
  rmSync(at("runs.jsonl"));
  mind.does = [call("read", { path: "add.ts" }), call("finish", { title: "add adds", summary: "It was done already. I looked at it again." })];
  assert.equal((await go(job({ kind: "unfinished" }))).came, "its pull request is open, and in review");
  assert.match(last(mind.heard[1].messages), /a \+ b/);
  git(at("github", `${REPO}.git`), "branch", "-D", "lane/hub/E-9");
});

