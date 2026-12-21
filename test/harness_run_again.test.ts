// E-152: a ticket woken for again. What the first run left on the branch is told, and can be put right.
import assert from "node:assert/strict";
import { rmSync, writeFileSync } from "node:fs";
import { test } from "node:test";
import { at, call, git, go, job, last, mind, REPO, skip } from "./harness_kit.ts";

test("the second wake is told what its branch changes already, new files too, and mends it", { skip }, async () => {
  const seed = at("seed"), bare = at("github", `${REPO}.git`), b = "lane/hub/E-9";
  git(seed, "checkout", "-q", "-b", b); writeFileSync(at("seed/add.ts"), "export const add = (a: number, b: number) => a * b;\n"); writeFileSync(at("seed/notes.txt"), "left over\n");
  git(seed, "add", "-A"); git(seed, "commit", "-q", "-m", "as far as it got"); git(seed, "push", "-q", bare, b);
  // the main branch went on meanwhile, which is none of its doing
  git(seed, "checkout", "-q", "main"); writeFileSync(at("seed/other.txt"), "someone else's\n"); git(seed, "add", "-A"); git(seed, "commit", "-q", "-m", "two"); git(seed, "push", "-q", bare, "main");
  let all = "";
  mind.does = [call("edit", { path: "add.ts", old: "a * b", new: "a + b" }), call("write", { path: "new.txt", text: "new\n" }), call("insert", { path: "add.ts", under: 0, text: "// adds" }), call("run", { command: "rm notes.txt" }), call("diff", {}),
    (s) => { all = last(s); return { calls: [["finish", { title: "add adds", summary: "The first try multiplied. Now it adds them." }]] }; }];
  const { came, said } = await go(job({ kind: "unfinished", why: "you were woken for it before", status: "In progress" }));
  assert.equal(came, "its pull request is open, and in review", said);
  const first = mind.heard[0].messages[1].content as string;
  assert.match(first, /## What your branch changes already, before you begin\n- add\.ts \(\+1 -1\)\n- notes\.txt \(\+1 -0\)/); assert.match(first, /\+export const add.*a \* b;/); assert.doesNotMatch(first, /other\.txt/);
  assert.match(all, /^\+export const add.*a \+ b;$/m); assert.match(all, /^\+new$/m); assert.match(all, /^\+\/\/ adds$/m); assert.doesNotMatch(all, /left over|other\.txt/);
  assert.equal(git(bare, "diff", "--name-only", `main...${b}`), "add.ts\nnew.txt");
  rmSync(at("seed/notes.txt"), { force: true });
});
