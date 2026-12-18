// T-880: GOALS -- the user's goals, their order and terms, and their progress counted from the tickets that name them
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, statSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { almanac, Goals, GOALS_MOST, roomFor } from "../src/goals.ts";
import { cycles } from "../src/calendar.ts";
import type { Ticket } from "../src/redmine.ts";
import { makeServer } from "../src/server.ts";

const NOW = Date.parse("2026-12-17T12:00:00Z"), daysAgo = (n: number) => new Date(NOW - n * 864e5).toISOString();
const t = (id: string, goal: string | null, status: string, lane: string | null, closed: string | null = null): Ticket =>
  ({ id, project: "daemons", title: `about ${id}`, status, lane, order: null, updated: daysAgo(1), closed, goal });

test("written, ordered, finished and opened again; kept on disk for its owner only", () => {
  const file = join(mkdtempSync(join(tmpdir(), "eud-goals-")), "goals.json"), g = new Goals(file, () => NOW);
  g.act({ do: "add", title: "  Ship the  slice ", horizon: "short" });
  g.act({ do: "add", title: "A company that runs itself", why: "so I steer, not start", horizon: "long" });
  g.act({ do: "add", title: "Three bands", horizon: "medium" });
  assert.deepEqual(g.list().map((x) => [x.id, x.title, x.horizon]), [["G-1", "Ship the slice", "short"], ["G-2", "A company that runs itself", "long"], ["G-3", "Three bands", "medium"]]);
  g.act({ do: "move", id: "G-3", to: 0 });
  assert.deepEqual(g.list().map((x) => x.id), ["G-3", "G-1", "G-2"]);
  g.act({ do: "done", id: "G-3", done: true });
  assert.deepEqual(g.list().map((x) => [x.id, !!x.done]), [["G-1", false], ["G-2", false], ["G-3", true]]);
  assert.throws(() => g.act({ do: "move", id: "G-3", to: 0 }), /keeps its place/);
  g.act({ do: "done", id: "G-3", done: false });
  g.act({ do: "edit", id: "G-1", horizon: "medium", why: "" });
  assert.equal(g.list().find((x) => x.id === "G-1")!.horizon, "medium");
  assert.equal(new Goals(file).list().length, 3);   // read back
  assert.equal(statSync(file).mode & 0o777, 0o600);
  assert.equal(JSON.parse(readFileSync(file, "utf8")).next, 4);
});

test("seven open at most, a title and a term always, and a goal a ticket names is finished, never removed", () => {
  const g = new Goals(null, () => NOW);
  for (const [b, why] of [[{ do: "add", horizon: "short" }, /a title/], [{ do: "add", title: "x", horizon: "soon" }, /short, medium or long/],
                          [{ do: "add", title: "x".repeat(121), horizon: "short" }, /120 letters/], [{ do: "edit", id: "G-9" }, /No such goal/],
                          [{ do: "fly" }, /Send \{do/]] as const)
    assert.throws(() => g.act(b as Record<string, unknown>), why);
  for (let i = 0; i < GOALS_MOST; i++) g.act({ do: "add", title: `goal ${i}`, horizon: "short" });
  assert.throws(() => g.act({ do: "add", title: "one more", horizon: "short" }), /7 open goals at most/);
  g.act({ do: "done", id: "G-1", done: true });
  g.act({ do: "add", title: "one more", horizon: "short" });
  assert.throws(() => g.act({ do: "done", id: "G-1", done: false }), /7 open goals at most/);
  assert.throws(() => g.act({ do: "remove", id: "G-2" }, () => 2), /2 tickets name G-2: mark it done/);
  g.act({ do: "remove", id: "G-2" }, () => 0);
  assert.equal(g.list().some((x) => x.id === "G-2"), false);
});

test("progress, velocity and acceleration come from the tickets that name the goal", () => {
  const g = new Goals(null, () => NOW);
  g.act({ do: "add", title: "a goal", horizon: "short" });
  const tickets = [t("T-1", "G-1", "Closed", "game", daysAgo(2)), t("T-2", "G-1", "Closed", "game", daysAgo(3)), t("T-3", "G-1", "Closed", "art", daysAgo(9)),
                   t("T-4", "G-1", "In progress", "art"), t("T-5", "G-1", "Ready for Development", "story"), t("T-6", "G-1", "Backlog", null),
                   t("T-7", "G-2", "In progress", "hub"), t("T-8", null, "In progress", "ops"), t("T-9", "G-1", "Closed", "game", daysAgo(30))];
  assert.deepEqual(g.progress("G-1", tickets), { total: 7, closed: 4, working: 1, open: 3, velocity: 1.5, acceleration: 1, lanes: ["art", "story"] });
  assert.deepEqual(g.progress("G-3", tickets), { total: 0, closed: 0, working: 0, open: 0, velocity: 0, acceleration: 0, lanes: [] });
});

test("the CEO comes in at GOALS; anyone signed in reads them, a channel by its key; only an admin who is a person changes them", async () => {
  const root = mkdtempSync(join(tmpdir(), "eud-goals-")), accounts = new Accounts(null, 1 << 10);
  await accounts.open();
  const admin = accounts.byName("admin")!;
  delete admin.mustChange; delete admin.firstPassword;
  const agent = await accounts.make(admin, "game", "agent");
  const tickets = [t("T-1", "G-1", "In progress", "game"), t("T-2", "G-1", "Closed", "game", daysAgo(1))];
  const server = makeServer({ accounts, avatars: new Avatars(join(root, "none.json"), root), web: join(import.meta.dirname, "..", "web"), log: () => {},
    goals: new Goals(null), redmine: { goaled: async () => tickets }, laneOf: async (key: string) => ({ "game-key": "game" })[key] ?? null } as unknown as Parameters<typeof makeServer>[0]);
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const as = (auth: Record<string, string>) => async (method: string, path: string, b?: unknown) => {
    const r = await fetch(base + path, { method, redirect: "manual", headers: { "content-type": "application/json", origin: base, ...auth }, body: b ? JSON.stringify(b) : undefined });
    return { status: r.status, at: r.headers.get("location"), body: await r.json().catch(() => null) };
  };
  try {
    const cookie = (await fetch(base + "/api/signin", { method: "POST", headers: { "content-type": "application/json", origin: base }, body: JSON.stringify({ name: "admin", password: "admin" }) })).headers.get("set-cookie")!.split(";")[0];
    const me = as({ cookie }), it = as({ authorization: `Bearer ${agent.secret}` }), game = as({ "x-redmine-key": "game-key" }), nobody = as({});
    assert.equal((await me("GET", "/")).at, "/almanac");
    assert.equal((await nobody("GET", "/almanac")).status, 200);   // the page holds nothing; its list does
    assert.equal((await nobody("GET", "/goals")).at, "/almanac");
    assert.equal((await nobody("GET", "/api/goals")).status, 401);
    const made = await me("POST", "/api/goals", { do: "add", title: "Ship the slice", horizon: "short" });
    assert.equal(made.status, 200);
    assert.equal(made.body.mine, true);
    assert.equal((await it("POST", "/api/goals", { do: "add", title: "mine", horizon: "short" })).status, 403);
    assert.equal((await game("POST", "/api/goals", { do: "add", title: "mine", horizon: "short" })).status, 403);
    const seen = (await it("GET", "/api/goals")).body;
    assert.equal(seen.mine, false);
    assert.deepEqual(seen.goals.map((g: { id: string; progress: { total: number; closed: number }; daemons: { lane: string }[] }) => [g.id, g.progress.total, g.progress.closed, g.daemons.map((d) => d.lane)]),
                     [["G-1", 2, 1, ["game"]]]);
    assert.equal((await game("GET", "/api/goals")).body.goals[0].tickets.length, 2);
    assert.equal((await me("POST", "/api/goals", { do: "remove", id: "G-1" })).status, 409);
  } finally { server.close(); }
});

test("T-890: a Campaign has a size, and is placed on a Revolution, a whole Harvest or a cycle, within what the machines allow", () => {
  const g = new Goals(null, () => NOW), one = roomFor(1);
  assert.deepEqual(one, { fits: 3, most: 5 });
  assert.deepEqual(roomFor(2), { fits: 6, most: 9 });
  g.act({ do: "add", title: "big", horizon: "long", size: "large" });
  g.act({ do: "add", title: "mid", horizon: "short" });
  g.act({ do: "add", title: "wee", horizon: "short", size: "small" });
  assert.equal(g.list()[1].size, "medium");   // the default
  assert.throws(() => g.act({ do: "add", title: "x", horizon: "short", size: "huge" }), /large, medium or small/);
  g.act({ do: "place", id: "G-1", year: 2027, slot: 3 }, undefined, one);
  assert.deepEqual([g.used(2027, 2), g.used(2027, 3), g.used(2027, 4)], [3, 3, 0]);   // a large one covers its Harvest
  g.act({ do: "place", id: "G-3", year: 2027, slot: 2, third: 1 }, undefined, one);
  assert.deepEqual(g.list()[2].placed, { year: 2027, slot: 2, third: 1 });
  assert.equal(g.used(2027, 2), 4);
  assert.throws(() => g.act({ do: "place", id: "G-2", year: 2027, slot: 2 }, undefined, one), /would hold 7 cycles of work; .* holds 3, and 5 at most/);
  assert.equal(g.list()[1].placed, null);   // refused, so not moved
  g.act({ do: "place", id: "G-2", year: 2027, slot: 2 }, undefined, roomFor(2));   // more machines, more room
  assert.throws(() => g.act({ do: "place", id: "G-2", year: 2027, slot: 8 }), /eight Revolutions/);
  assert.throws(() => g.act({ do: "edit", id: "G-3", size: "large" }, undefined, one), /at most/);
  assert.equal(g.list()[2].size, "small");
  g.act({ do: "unplace", id: "G-1" });
  assert.equal(g.used(2027, 3), 0);
});

test("T-890: THE ALMANAC's eight panes take the real Revolutions, a Revolution to the half of the quarter its middle falls in", () => {
  const panes = almanac(2027, cycles("2026-10-01", "2028-03-31"));
  assert.deepEqual(panes.map((p) => p.revolution?.name), ["R2", "R3", "R4", "R5", "R6", "R7", "R8", "R9"]);
  assert.deepEqual([panes[0].from, panes[0].to, panes[1].from, panes[7].to], ["2027-01-01", "2027-02-14", "2027-02-15", "2027-12-31"]);
  assert.deepEqual(panes.map((p) => p.latent.map((l) => l.name).join("")), ["", "R3L", "", "", "", "R7L", "", ""]);
  assert.equal(almanac(2026, cycles("2025-10-01", "2027-03-31"))[7].revolution?.name, "R1");
});
