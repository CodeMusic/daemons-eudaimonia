// E-54, THE TESTS: each suite's latest result, from a made-up GitHub and a made-up ~/.daemons/tests.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { localSuites, suitesOf, Tests } from "../src/tests.ts";

const repo = { name: "daemons-companion", dir: "/c", title: "THE COMPANION" };
const run = (n: number, conclusion: string | null, o: object = {}) => ({ name: "tests", head_branch: "main", event: "push",
  status: conclusion ? "completed" : "in_progress", conclusion, run_started_at: `2026-12-0${n}T10:00:00Z`, html_url: `https://x/${n}`,
  head_commit: { message: `C-${n}: a change\n\nand its body, T-999` }, ...o });

test("a suite's latest finished run on main; a tag's, a pull request's and a build's are not its result", () => {
  const s = suitesOf(repo, [run(9, "failure", { head_branch: "v0.6.0" }), run(8, "failure", { event: "pull_request" }),
                            run(7, "success", { name: "site" }), run(6, "cancelled"), run(5, "success"), run(4, "failure")]);
  assert.deepEqual(s.map((x) => [x.suite, x.ok, x.url, x.tickets, x.since]), [["tests", true, "https://x/5", ["C-5"], null]]);
});

test("a failing suite says since when, with every ticket since; a run still going does not hide it", () => {
  const [s] = suitesOf(repo, [run(5, null), run(4, "failure"), run(3, "timed_out"), run(2, "success")]);
  assert.deepEqual([s.ok, s.url, s.tickets, s.since, s.running], [false, "https://x/4", ["C-4", "C-3"], "2026-12-03T10:00:00Z", true]);
  assert.equal(suitesOf(repo, [run(5, null)])[0].ok, null);
  assert.equal(suitesOf(repo, [run(4, "failure")])[0].since, null, "since when is not known");
});

test("this machine's suites, a bad file left out; failures first; GitHub failing keeps what was read", async () => {
  const dir = mkdtempSync(join(tmpdir(), "tests-"));
  assert.deepEqual(localSuites(join(dir, "none")), []);
  writeFileSync(join(dir, "a.json"), JSON.stringify({ suite: "the ROM smoke test", title: "THE GAME", repo: "r", tier: "every release", ok: false,
                                                    at: "2026-12-01T00:00:00Z", tickets: ["T-643"] }));
  writeFileSync(join(dir, "b.json"), "{not json");
  writeFileSync(join(dir, "c.json"), JSON.stringify({ suite: "x", ok: "yes", at: "2026-12-01T00:00:00Z" }));
  let t = 0, calls = 0, status = 200;
  const tests = new Tests({ repos: [repo], local: dir, now: () => t, fetch: async () => { calls++; return { ok: status === 200, status,
    json: async () => ({ workflow_runs: [run(5, "success")] }) }; } });
  const v = await tests.view();
  assert.deepEqual(v.suites.map((s) => [s.title, s.ok]), [["THE GAME", false], ["THE COMPANION", true]]);
  assert.deepEqual(v.suites[0].tickets, ["T-643"]);
  await tests.view();
  assert.equal(calls, 1, "half an hour at a time");
  t += 31 * 60_000; status = 403;
  const w = await tests.view();
  assert.equal(w.suites.length, 2);
  assert.match(w.why!, /403/);
});
