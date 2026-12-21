// E-152: a pull request that no longer merges.
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { test } from "node:test";
import { at, call, did, git, go, job, last, mind, skip } from "./harness_kit.ts";

const REPO = "daemons-eudaimonia";
test("a pull request that no longer merges: its marks have to go, and the commit has both changes behind it", { skip }, async () => {
  const bare = at("github", `${REPO}.git`), seed = at("seed"), was = git(bare, "rev-parse", "main");
  git(seed, "checkout", "-q", "-b", "w1", "main"); writeFileSync(at("seed/add.ts"), "export const add = (a: number, b: number) => b + a;\n"); git(seed, "commit", "-qam", "mine"); git(seed, "push", "-q", bare, "w1:lane/hub/E-9");
  git(seed, "checkout", "-q", "-b", "w2", "main"); writeFileSync(at("seed/add.ts"), "export const add = (a: number, b: number) => 0 + a + b;\n"); git(seed, "commit", "-qam", "theirs"); git(seed, "push", "-q", bare, "w2:main"); git(seed, "checkout", "-q", "main");
  let left = "";
  mind.does = [call("finish", { title: "both stand", summary: "The two said the same thing. Kept the newest." }), (s) => { left = last(s); return { calls: [["write", { path: "add.ts", text: "export const add = (a: number, b: number) => a + b;\n" }]] }; }, call("finish", { title: "both stand", summary: "The two said the same thing. Kept the newest." })];
  const { came, said } = await go(job({ kind: "conflict", status: "Code Review" }));
  assert.equal(came, "its pull request is open, and in review", said);
  assert.match(left, /still in conflict:\nadd\.ts/); assert.equal(did("tickets", "claim").length, 0);
  assert.equal(git(bare, "log", "-1", "--format=%P", "lane/hub/E-9"), `${git(seed, "rev-parse", "w1")} ${git(seed, "rev-parse", "w2")}`);
  git(bare, "branch", "-D", "lane/hub/E-9"); git(bare, "update-ref", "refs/heads/main", was);
});

