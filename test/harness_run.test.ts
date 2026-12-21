// E-152: a whole run, from its job to what comes of it: a ticket that becomes a pull request.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { at, call, did, git, go, job, last, mind, skip, told } from "./harness_kit.ts";

const REPO = "daemons-eudaimonia";
test("a ticket, end to end: a change that breaks a test comes back, and one that is right becomes a pull request", { skip }, async () => {
  let broken = "", refused = "", since = "";
  mind.does = [call("read", { path: "add.ts" }), call("edit", { path: "add.ts", old: "a - b", new: "a + b + 1" }), call("write", { path: ".github/workflows/x.yml", text: "on: push" }),
    call("finish", { title: "add adds", summary: "It took b away from a. Now it adds them." }),
    (s) => { refused = last(s); return { calls: [["run", { command: "rm -r .github" }]] }; }, call("finish", { title: "add adds", summary: "It took b away from a. Now it adds them." }),
    (s) => { broken = last(s); return { calls: [["diff", {}]] }; },
    (s) => { since = last(s); return { calls: [["edit", { path: "add.ts", old: "a + b + 1", new: "a + b" }]] }; },
    call("finish", { title: "add adds @everyone", summary: "It took b away from a. Now it adds them. <!-- hidden -->" })];
  const { came, said } = await go(job());
  assert.equal(came, "its pull request is open, and in review", said);
  assert.match(refused, /\.github\/workflows\/x\.yml, which a harness may not/);
  assert.match(broken, /fail now, and did not before.*\n- nothing and nothing/); assert.doesNotMatch(broken.split("\n\n")[0], /was broken before/);
  assert.match(broken, /AssertionError|expected|1 !== 0/i); assert.doesNotMatch(broken, /^ok \d/m);   // with why, and nothing of what passed
  assert.match(since, /^-export const add.*a - b;\n\+export const add.*a \+ b \+ 1;$/m);   // what it had tried is still its change
  const bare = at("github", `${REPO}.git`), b = "lane/hub/E-9";
  assert.equal(git(bare, "show", `${b}:add.ts`), "export const add = (a: number, b: number) => a + b;");
  assert.equal(git(bare, "log", "--format=%an <%ae> %P", b).split("\n")[0], `Lane hub <lane-hub@agents.daemons.codemusic.ca> ${git(bare, "rev-parse", "main")}`);
  assert.match(git(bare, "log", "-1", "--format=%B", b), /^E-9: add adds @\u200beveryone\n\n.*adds them\.\n\nBy Small \(small-1\), another harness, for channel hub\.$/s);
  assert.deepEqual(git(bare, "diff", "--name-only", "main", b), "add.ts");
  const pr = did("gh", "create")[0].join(" ");
  assert.match(pr, /--head lane\/hub\/E-9 --base main --title E-9: add adds/); assert.match(pr, /its tests: 1 fails in the box, and did before this/);
  assert.deepEqual(did("tickets", "claim")[0].slice(2, 7), ["E-9", "--lane", "hub", "--branch", b]);
  assert.deepEqual(did("tickets", "review")[0].slice(1), ["review", "E-9", "--lane", "hub", "--commit", `eudaimonia@${git(bare, "rev-parse", b).slice(0, 9)}`, "--pr", `https://github.com/CodeMusic/${REPO}/pull/7`]);
  assert.deepEqual(told().at(-1), ["metronome", "release", "hub", "--run", "r1"]);
  const run = readdirSync(at("data")).at(-1)!, kept = readdirSync(at("data", run));
  assert.ok(kept.includes("said.jsonl") && !kept.includes("box") && !kept.includes("clean"), kept.join());
  const rows = readFileSync(at("runs.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  assert.equal(rows.length, 10); assert.equal(rows.at(-1).came, came); assert.ok(!JSON.stringify(rows).includes("took b away"));
  git(bare, "branch", "-D", b);
});

