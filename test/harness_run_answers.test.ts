// E-152: a whole run that only answers: a question, a review, and nothing at all.
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { test } from "node:test";
import { at, branches, call, did, git, go, job, last, mind, QUESTION, skip, told } from "./harness_kit.ts";

const REPO = "daemons-eudaimonia";
test("a question: one that may not change code looks and answers, and what it only says is taken as its answer", { skip }, async () => {
  mind.does = [call("run", { command: "echo hi" }), call("write", { path: "x", text: "x" }), call("search", { text: "add" }), () => ({ text: "It says -1, because it takes b away." }), () => ({ text: "It says -1, because it takes b away. @lane-art" })];
  const { came, said } = await go(job({ kind: "question", asked: QUESTION }, { code: false }));
  assert.equal(came, "answered", said);
  assert.ok(!mind.heard[0].tools.some((t: any) => ["run", "write", "edit", "insert", "finish", "ask"].includes(t.function.name)));
  assert.match(last(mind.heard[1].messages), /no tool called run/); assert.match(last(mind.heard[3].messages), /add\.ts:1:/);
  assert.deepEqual(did("tickets", "answer").map((t) => t.slice(1)), [["answer", "E-9", "--lane", "hub", "--text", "It says -1, because it takes b away. @\u200blane-art\n\nBy Small (small-1), another harness, for channel hub."]]);
  assert.equal(did("tickets", "claim").length, 0); assert.deepEqual(branches(), ["main"]);
});

test("a review: the change is put before it, and its answer has to be one of the choices", { skip }, async () => {
  const bare = at("github", `${REPO}.git`);
  git(at("seed"), "checkout", "-q", "-b", "pr"); writeFileSync(at("seed/add.ts"), "export const add = 1;\n"); git(at("seed"), "commit", "-qam", "two"); git(at("seed"), "push", "-q", bare, "pr:refs/pull/3/head"); git(at("seed"), "checkout", "-q", "main");
  writeFileSync(at("diff"), git(at("seed"), "diff", "main", "pr") + "\n");
  mind.does = [call("answer", { choice: "Ready to merge" }), call("answer", { choice: "Changes needed", text: "no" }), call("read", { path: "add.ts" }), call("answer", { choice: "changes needed", text: "add is a number now, and add.test.ts calls it." })];
  const { came, said } = await go(job({ kind: "question", status: "Code Review", asked: { kind: "review", from: "docs", words: "Code review, please.", choices: ["Approve", "Changes needed"], prs: [`https://github.com/CodeMusic/${REPO}/pull/3`] } }, { code: false }));
  assert.equal(came, "answered Changes needed", said);
  assert.match(mind.heard[0].messages[1].content, /- add\.ts \(\+1 -1\)[\s\S]*\+export const add = 1;/);
  assert.match(last(mind.heard[1].messages), /one of: Approve \| Changes needed/); assert.match(last(mind.heard[2].messages), /what has to change/); assert.match(last(mind.heard[3].messages), /export const add = 1/);
  assert.equal(did("tickets", "answer").length, 1);
});

test("a question it could not answer gets no note, which would be taken for its answer", { skip }, async () => {
  const { came } = await go(job({ kind: "question", asked: { ...QUESTION!, choices: ["Yes", "No"] } }, { code: false }));
  assert.equal(came, "no answer: it stopped using its tools");
  assert.deepEqual(told().map((t) => t[0] + " " + t[1]), ["harness beat", "metronome release"]);
});

