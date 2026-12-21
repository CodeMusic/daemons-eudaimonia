// E-152: STOP, and what can't begin.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { test } from "node:test";
import { at, branches, call, did, git, go, job, mind, QUESTION, REPO, skip } from "./harness_kit.ts";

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


const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const add = { edit: ["edit", { path: "add.ts", old: "a - b", new: "a + b" }] as [string, Record<string, unknown>], done: call("finish", { title: "add adds", summary: "It took b away from a. Now it adds them." }) };

test("when it can't be asked whether STOP is on, it stops: soon while it works, and at once before anything goes out", { skip }, async () => {
  mind.does = [() => { writeFileSync(at("beat"), "1"); return { calls: [add.edit] }; }, add.done];
  const { came, said } = await go(job());
  assert.equal(came, "stopped: it could not be asked whether STOP is on", said);
  assert.deepEqual(branches(), ["main"]); assert.equal(did("gh", "create").length + did("tickets", "note").length + did("tickets", "review").length, 0);
  assert.deepEqual(did("harness", "beat").at(-1), ["harness", "beat", "hub", "provider-1", "r1"]);
});

test("a program it left going, out of its folder and with no parent, is stopped with it; so is what a run that was cut off left", { skip }, async () => {
  let pid = 0;
  const stray = `python3 -c 'import os,sys,time
if os.fork()==0:
  os.setsid(); os.chdir("/")
  p=os.fork()
  if p==0: [os.close(n) for n in range(3)]; time.sleep(60)
  print("pid", p); sys.stdout.flush(); os._exit(0)
time.sleep(1)'`;
  mind.does = [call("run", { command: stray }), (m) => { pid = Number(/pid (\d+)/.exec(m.at(-1).content)?.[1]); assert.ok(alive(pid), m.at(-1).content); return { calls: [["ask", { question: "What should it say then?", choices: [] }]] }; }];
  const old = at("data", "20261201-000000-hub-E-8-x"); mkdirSync(`${old}/box/tmp`, { recursive: true }); writeFileSync(`${old}/pid`, "999999"); writeFileSync(`${old}/box/tmp/kept`, ""); execFileSync("/usr/bin/chflags", ["uchg", `${old}/box/tmp/kept`]);
  const { came, said } = await go(job());
  assert.equal(came, "asked the user", said); assert.match(said, /stopped 1 that it had left going/);
  assert.ok(pid > 1 && !alive(pid));
  assert.ok(!existsSync(`${old}/box`), said);
  for (const d of readdirSync(at("data"))) for (const its of ["box", "kit", "clean", "held", "was"]) assert.ok(!existsSync(at("data", d, its)), `${d}/${its}`);
  assert.deepEqual(did("metronome", "release"), [["metronome", "release", "hub", "--run", "r1"]]);
});

test("it does not begin with the disk nearly full, and stops when it fills", { skip }, async () => {
  const GB = 2 ** 30;
  assert.equal((await go(job(), { room: () => 4 * GB })).came, "could not begin: the disk is nearly full"); assert.equal(mind.heard.length, 0);
  let left = 9 * GB; mind.does = [() => { left = GB; return { calls: [["run", { command: "sleep 30" }]] }; }, add.done];
  const { came, said } = await go(job(), { room: () => left });
  assert.equal(came, "stopped: the disk is nearly full", said); assert.deepEqual(branches(), ["main"]);
});

test("a pull request from somebody's own copy, on a branch of the same name, is not taken for ours", { skip }, async () => {
  const url = (n: number) => `https://github.com/CodeMusic/${REPO}/pull/${n}`, theirs = { url: url(66), isCrossRepository: true };
  for (const [open, made, asked] of [[[theirs], 1, 7], [[theirs, { url: url(5), isCrossRepository: false }], 0, 5]] as const) {
    rmSync(at("told"), { force: true }); writeFileSync(at("prs"), JSON.stringify(open)); mind.does = [() => ({ calls: [add.edit] }), add.done];
    const { came, said } = await go(job());
    assert.equal(came, "its pull request is open, and in review", said);
    assert.equal(did("gh", "create").length, made); assert.equal(did("tickets", "review")[0].at(-1), url(asked));
    git(at("github", `${REPO}.git`), "branch", "-D", "lane/hub/E-9");
  }
});
