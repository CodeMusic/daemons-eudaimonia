// E-58: STOP's files, and which pull requests wait on the user to merge. E-50: how near a ticket is to being picked up.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { Changes, type Pull } from "../src/changes.ts";
import { toMerge, verdicts } from "../src/merges.ts";
import { makeServer } from "../src/server.ts";
import { Stops } from "../src/stop.ts";
import { talk, type TalkNote } from "../src/talk.ts";

function dir(metronome = true) {
  const d = mkdtempSync(join(tmpdir(), "eud-stop-"));
  if (metronome) mkdirSync(join(d, "metronome"));
  return d;
}

test("STOP is the metronome's own files, on and off again", () => {
  const d = dir(), s = new Stops(d);
  assert.deepEqual(s.view(), { all: null, lanes: {} });
  assert.ok(s.set("all", true, "admin").all);
  assert.ok(existsSync(join(d, "STOP")));
  assert.deepEqual(Object.keys(s.set("pi-zero", true, "admin").lanes), ["pi-zero"]);
  assert.ok(existsSync(join(d, "STOP-pi-zero")));
  s.set("all", false, "admin"); s.set("all", false, "admin");
  assert.ok(!existsSync(join(d, "STOP")));
  for (const [which, on] of [["../x", true], ["", true], ["all", "yes"], [null, true], ["nobody", false]] as const)
    assert.throws(() => s.set(which, on, "admin"), String(which));
  assert.deepEqual(readdirSync(d).sort(), ["STOP-pi-zero", "metronome"]);
});

test("where the metronome does not run, nothing is written", () => {
  const d = dir(false), s = new Stops(d);
  assert.equal(s.here, false);
  assert.throws(() => s.set("all", true, "admin"), /METRONOME/);
  assert.deepEqual(readdirSync(d), []);
});

test("over HTTP: seen signed in, turned by an admin", async () => {
  const d = dir(), web = mkdtempSync(join(tmpdir(), "eud-stop-web-"));
  writeFileSync(join(web, "cards.json"), JSON.stringify({ type_colours: {}, cards: {} }));
  const accounts = new Accounts(null, 1 << 10);
  await accounts.open();
  const server = makeServer({ accounts, avatars: new Avatars(join(web, "cards.json"), web), web, stops: new Stops(d), log: () => {} });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const admin = accounts.byName("admin")!;
  delete admin.mustChange; delete admin.firstPassword;
  const agent = await accounts.make(admin, "game", "agent", false, null), key = { authorization: `Bearer ${agent.secret}`, "content-type": "application/json" };
  const post = (path: string, b: unknown, h: Record<string, string>) => fetch(base + path, { method: "POST", headers: { "content-type": "application/json", origin: base, ...h }, body: JSON.stringify(b) });
  try {
    assert.equal((await fetch(base + "/api/stop")).status, 401);
    assert.equal((await fetch(base + "/api/stop", { headers: key })).status, 200);
    assert.equal((await post("/api/stop", { which: "all", on: true }, key)).status, 403);
    assert.ok(!existsSync(join(d, "STOP")));
    const cookie = (await post("/api/signin", { name: "admin", password: "admin" }, {})).headers.get("set-cookie")!.split(";")[0];
    const v = await (await post("/api/stop", { which: "all", on: true }, { cookie })).json();
    assert.ok(v.here && v.all);
    assert.ok(existsSync(join(d, "STOP")));
  } finally { server.close(); server.closeAllConnections(); }
});

const ASK = "**Requesting Feedback From: @lane-hub @lane-docs**\nCode review, please: DAEMONS@abc1234.\n\nChoices:\n- Approve\n- Changes needed";
const notes = (...n: [string, string][]): TalkNote[] => n.map(([actor, text], i) => ({ at: `2026-12-07T10:0${i}:00Z`, actor: `lane:${actor}`, text }));
const said = (...n: [string, string][]) => talk([{ id: "T-1", title: "t", status: "Code Review", redmine: 1, closed: false, notes: notes(...n) }]);
const pull = (o: Partial<Pull> = {}) => ({ repo: "DAEMONS", number: 1, draft: false, head: "abc1234" + "0".repeat(33), woken: { lane: "game", ticket: "T-1" }, ...o }) as Pull;

test("to merge: every lane asked said Approve, in the newest review", () => {
  const both = said(["game", ASK], ["hub", "**Approve**"], ["docs", "**Approve** -- nice"]);
  assert.deepEqual(toMerge([pull()], both).map((p) => p.verdicts), [[{ lane: "docs", verdict: "Approve" }, { lane: "hub", verdict: "Approve" }]]);
  assert.deepEqual(toMerge([pull({ draft: true }), pull({ woken: null })], both), []);
  assert.deepEqual(toMerge([pull()], said(["game", ASK], ["hub", "**Approve**"])), [], "one still to answer");
  assert.deepEqual(toMerge([pull()], said(["game", ASK], ["hub", "**Approve**"], ["docs", "**Changes needed** -- no"])), []);
  assert.deepEqual(toMerge([pull()], said(["game", ASK], ["hub", "**Approve**"], ["docs", "**Approve**"], ["game", ASK])), [], "asked again");
  assert.deepEqual(toMerge([pull()], said(["game", ASK], ["hub", "I would approve"], ["docs", "**Approve**"])), [], "not a verdict");
  assert.deepEqual(toMerge([pull({ head: "def5678" + "0".repeat(33) })], both), [], "pushed to since");
  assert.equal(verdicts("T-2", both), null);
});

test("a woken lane's pull request is known by its branch, in our own repository only", async () => {
  const p = (n: number, ref: string, full_name: string) => ({ number: n, title: "x", html_url: "u", updated_at: "2026-12-07T10:00:00Z", head: { ref, repo: { full_name } } });
  const pulls = [p(1, "lane/pi-zero/C-9", "CodeMusic/DAEMONS"), p(2, "lane/game/T-1", "someone/DAEMONS"), p(3, "lane/game/T-1/more", "CodeMusic/DAEMONS")];
  const c = new Changes({ repos: [{ name: "DAEMONS", dir: "/d", title: "D" }], git: async () => "",
    fetch: async (u) => ({ ok: true, status: 200, json: async () => (u.includes("/reviews") ? [] : pulls) }) });
  assert.deepEqual((await c.view()).pulls.map((x) => [x.number, x.woken]), [[1, { lane: "pi-zero", ticket: "C-9" }], [2, null], [3, null]]);
});
