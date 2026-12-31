// A new channel on the door: its user, its projects and its key, made like the ones there.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { Door, holderOf, type Book } from "../src/door.ts";
import { keyFor, main, refused, withLane } from "../src/door_lane.ts";
import { laneKeysFrom } from "../src/lanedaemons.ts";
import { Mirror, MIRROR, type Get } from "../src/mirror.ts";
import { px, type Db } from "../src/praxis.ts";
import { PROJECTS } from "../src/redmine.ts";

const KEY = "ab".repeat(20), hash = (s: string) => createHash("sha256").update(s).digest("hex");
const person = (id: number, lane: string, daemon: string) => ({ id, login: `lane-${lane}`, firstname: "Lane", lastname: lane, created_on: "2026-11-17T00:00:00Z",
  custom_fields: [{ id: 18, name: "Kind", value: "AI agent" }, { id: 16, name: "Daemon", value: daemon }, { id: 17, name: "Daemon sprite", value: `![${daemon}](x)` }] });
const book = (): Book => ({
  projects: Object.fromEntries(PROJECTS.map((p, k) => [p.ident, { id: k + 2, name: p.ident, identifier: p.ident, trackers: [], issue_custom_fields: [] }])),
  members: Object.fromEntries(PROJECTS.map((p, k) => [p.ident, [{ id: k * 10 + 1, project: { id: k + 2, name: p.ident }, user: { id: 5, name: "Claude sessions" }, roles: [] },
    { id: k * 10 + 2, project: { id: k + 2, name: p.ident }, user: { id: 6, name: "Lane game" }, roles: [{ id: 4, name: "Lane" }] }]])),
  statuses: [], priorities: [], trackers: [], users: [{ ...person(5, "x", ""), login: "claude-sessions", firstname: "Claude", lastname: "sessions" }, person(6, "game", "ONE")],
  keys: { [hash("game's key")]: 6 }, floor: { issue: 50, journal: 90, version: 9, relation: 3 },
});

test("the door knows it: its key, its daemon, and every project, each with ids nobody had", () => {
  const was = book(), b = withLane(was, "writer", "LANGMUSAI", KEY, new Date("2026-12-31T12:00:00Z"));
  assert.equal(was.users.length, 2);
  const who = holderOf(b, KEY)!;
  assert.deepEqual([who.id, who.login, (who as any).created_on], [7, "lane-writer", "2026-12-31T12:00:00Z"]);
  assert.deepEqual(who.custom_fields.map((f) => f.value), ["AI agent", "LANGMUSAI", ""]);
  assert.equal(holderOf(b, "game's key")!.id, 6);
  assert.doesNotMatch(JSON.stringify(b), new RegExp(KEY));
  const all = Object.values(b.members).flat().map((m) => m.id);
  assert.equal(new Set(all).size, all.length);
  const open = () => new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: MIRROR }), p = open(), past = open();
  const door = new Door(p, past, new Mirror(p, (async () => ({})) as Get, { past }), b, { writes: true });
  assert.equal((door.answer("GET", "/users/current.json", who, null).json as any).user.login, "lane-writer");
  for (const { ident } of PROJECTS) {
    const m = (door.answer("GET", `/projects/${ident}/memberships.json?limit=100`, who, null).json as any).memberships.at(-1);
    assert.deepEqual([m.user, m.roles], [{ id: 7, name: "Lane writer" }, [{ id: 4, name: "Lane" }]]);
  }
});

test("refused: a channel not named, one there already, a daemon with a seat, another's key", () => {
  assert.throws(() => withLane(book(), "poet", "LANGMUSAI", KEY), /name it in/);
  assert.throws(() => withLane(book(), "game", "LANGMUSAI", KEY), /already/);
  assert.throws(() => withLane(book(), "writer", "ONE", KEY), /works in lane-game/);
  const b = book(); b.keys[hash(KEY)] = 6;
  assert.throws(() => withLane(b, "writer", "LANGMUSAI", KEY), /another's/);
});

test("a run: said first, refused while the door answers, then done once, the key kept and never told", async () => {
  const d = mkdtempSync(join(tmpdir(), "door-lane-")), file = join(d, "door.json"), env = join(d, "env"), before = JSON.stringify(book());
  writeFileSync(file, before); writeFileSync(env, "REDMINE_URL=http://door:3333\nREDMINE_KEY_PLAYGROUND=p", { mode: 0o600 });
  const had = process.env.REDMINE_ENV; process.env.REDMINE_ENV = env;
  try {
    const run = (up: boolean, ...more: string[]) => main(["writer", "langmusai", "--book", file, ...more], async () => up);
    assert.match(await run(true), /would add lane-writer, LANGMUSAI, in /);
    await assert.rejects(run(true, "--write"), /stop the replica first/);
    assert.equal(readFileSync(file, "utf8"), before); assert.ok(!existsSync(file + ".before"));
    assert.doesNotMatch(readFileSync(env, "utf8"), /WRITER/);
    const said = await run(false, "--write"), key = laneKeysFrom(readFileSync(env, "utf8")).writer;
    assert.match(key, /^[0-9a-f]{40}$/); assert.ok(!said.includes(key));
    assert.equal(laneKeysFrom(readFileSync(env, "utf8")).playground, "p");
    assert.equal(holderOf(JSON.parse(readFileSync(file, "utf8")), key)?.login, "lane-writer");
    assert.equal(readFileSync(file + ".before", "utf8"), before);
    for (const f of [file, env, file + ".before"]) assert.equal(statSync(f).mode & 0o777, 0o600);
    await assert.rejects(run(false, "--write"), /already/);
    writeFileSync(file, before);                       // the book put back: the same key is used again
    await run(false, "--write");
    assert.equal(holderOf(JSON.parse(readFileSync(file, "utf8")), key)?.login, "lane-writer");
  } finally { if (had === undefined) delete process.env.REDMINE_ENV; else process.env.REDMINE_ENV = had; }
  assert.equal(keyFor("A=1\n", "pi-zero").env.split("\n")[1].split("=")[0], "REDMINE_KEY_PI_ZERO");
});

test("only a refused connection says the door is stopped", async () => {
  const s = createServer((_, res) => res.end()); await new Promise<void>((r) => s.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${(s.address() as { port: number }).port}`;
  await fetch(url).then((r) => r.text());
  s.closeAllConnections(); await new Promise((r) => s.close(r));
  assert.equal(refused(await fetch(url).catch((e) => e)), true);
  assert.equal(refused(Object.assign(new TypeError("fetch failed"), { cause: { code: "ENOTFOUND" } })), false);
  assert.equal(refused(new DOMException("slow", "TimeoutError")), false);
});
