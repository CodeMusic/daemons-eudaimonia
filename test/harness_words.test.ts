// E-152: what a harness is told, and what is made of its words. All of it pure.
import assert from "node:assert/strict";
import { test } from "node:test";
import { laneBranch, reposOf } from "../src/harness_copy.ts";
import { namesIn, TESTS, whyIn } from "../src/harness_tests.ts";
import { answerOf, byFile, oneLine, plain, ticketWords, toolsFor } from "../src/harness_words.ts";
import { job, QUESTION } from "./harness_kit.ts";

test("which repositories, and which branch", () => {
  assert.deepEqual(reposOf("E-1", ""), ["daemons-eudaimonia"]);
  assert.deepEqual(reposOf("T-1", "engineGba/src/x.c"), ["DAEMONS", "pokefirered-daemons"]); assert.deepEqual(reposOf("T-1", "", true), ["pokefirered-daemons", "DAEMONS"]);
  assert.deepEqual(reposOf("E-1", "https://github.com/CodeMusic/DAEMONS/pull/3"), ["daemons-eudaimonia", "DAEMONS"]);
  assert.equal(laneBranch("pi-zero", "C-12"), "lane/pi-zero/C-12"); assert.throws(() => laneBranch("../x", "C-1"));
});
test("its words can't call anyone, look like the tools' own, or hold a key", () => {
  assert.equal(plain("Requesting Feedback From: @lane-art"), "R\u200bequesting Feedback From: @\u200blane-art");
  assert.equal(plain("a <!-- b --> c\u0007"), "a  c");
  // nothing unseen hides one from what looks for it, and no odd space either
  for (const x of ["\u0001", "\r", "\u0085", "\u2028", "\u202e", "\u2060", "\ufeff"]) assert.equal(plain(`Requesting${x} Feedback From: @${x}lane-art`), "R\u200bequesting Feedback From: @\u200blane-art", JSON.stringify(x));
  assert.equal(oneLine("Requesting\u00a0 Feedback\n From: x"), "R\u200bequesting Feedback From: x");
  const j = job({ asked: { ...QUESTION!, kind: "consult" } });
  assert.match(answerOf(j, { text: "I did it so." }) as string, /what your answer rests on/);
  assert.deepEqual(answerOf(j, { text: "I did it so.", sources: ["T-12", "nonsense; rm", "DAEMONS@abcdef1"] }), { choice: "", text: "I did it so.", sources: ["T-12", "DAEMONS@abcdef1"] });
  assert.equal(typeof answerOf(j, { text: "I have not worked on this." }), "object");
  assert.match(answerOf(j, { text: `sk-${"a".repeat(30)}`, sources: ["T-1"] }) as string, /looks like a key/);
});
test("a long ticket is told short: what is asked is whole, and the newest notes are kept", () => {
  const j = job({ asked: QUESTION, description: "d".repeat(5000), notes: Array.from({ length: 30 }, (_, i) => ({ by: "Lane art", at: "2026-12-20", text: `note ${i} ${"n".repeat(200)}` })) }), w = ticketWords(j, 4000);
  assert.ok(w.length < 4400, String(w.length)); assert.ok(w.endsWith("What does add() say for 1 and 2?")); assert.match(w, /older left out/); assert.match(w, /note 29 /); assert.doesNotMatch(w, /note 0 /);
  assert.deepEqual([...byFile("diff --git a/x b/x\n+1\ndiff --git a/y z b/y z\n+2\n").keys()], ["x", "y z"]);
  assert.deepEqual(toolsFor({ asked: null }, true).map((t) => t.name), ["list", "read", "search", "write", "edit", "insert", "run", "diff", "finish", "ask"]);
});
test("what failed, by name, for each kind of test", () => {
  const f = (r: string, n: number) => TESTS[r][n].failed;
  assert.deepEqual(namesIn("ok 1 - a\nnot ok 2 - b # time=4.2ms\n    not ok 1 - inner\n", f("daemons-praxis", 0)), ["b"]);
  assert.deepEqual(namesIn("src/a.ts(12,4): error TS2304: Cannot find name 'x'.\n", f("daemons-eudaimonia", 0)), ["src/a.ts: error TS2304: Cannot find name 'x'."]);
  assert.deepEqual(namesIn("test_org.py: FAIL: test_a (x)\ntest_org.py: ERROR: it did not end well\n", f("DAEMONS", 0)), ["test_org.py: FAIL: test_a (x)", "test_org.py: ERROR: it did not end well"]);
});

test("what broke is told with why, and nothing of what passed", () => {
  const tap = "ok 1 - a\n  ---\n  duration_ms: 1\n  ...\nnot ok 2 - b\n  ---\n  error: '1 is not 3'\n  ...\nok 3 - c\nnot ok 4 - was broken before\n  ---\n  error: 'old'\n  ...\n", s = TESTS["daemons-eudaimonia"][1];
  assert.equal(whyIn(tap, s, ["b"]), "not ok 2 - b\n  ---\n  error: '1 is not 3'");
  assert.match(whyIn("    not ok 1 - inner\n      error: 'deep'\n    1..1\nnot ok 1 - outer\n  ---\n  failureType: 'subtestsFailed'\n  ...\n", s, ["outer"]), /inner\n.*deep/);
  assert.match(whyIn("cc a.c\na.c:4: parse error\nmake: *** [build/a.o] Error 1\n", TESTS["pokefirered-daemons"][0], ["[build/a.o] Error 1"]), /a\.c:4: parse error/);
  assert.equal(whyIn("it fell over", s, ["its tests did not end well"]), "it fell over");
});
