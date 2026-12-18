// T-894: GAMEPLAN -- the ops lane's votes, the user's numbers, and what fits a Field's TEMPO.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { fits, GamePlan, type PlanField, type PlanTicket } from "../src/gameplan.ts";
import { Marks } from "../src/marks.ts";
import { makeServer } from "../src/server.ts";

const ticket = (id: string, votes: Record<string, string> = {}, more: Partial<PlanTicket> = {}): PlanTicket => ({ id, title: `about ${id}`, field: "Worlds", lane: "game", held: false, own: null, votes, ...more });
const field = (more: Partial<PlanField> = {}): PlanField => ({ name: "Worlds", by: "tickets", tempo: 1, room: 2, typical: 1, ...more });
const plan = (tickets: PlanTicket[], f = field(), cycle = "R2C2F") => ({ cycle, long: cycle, dates: "then", start: "2027-01-04", deadline: "2027-01-04T08:00", fields: [f], tickets });

// tools/test_gameplan.py holds the same cases for its own copy of the rule
test("what fits: in hand first, then in order, a smaller one after a bigger; a Field with nothing in hand gets one", () => {
  const held = (id: string, own: string | null = null) => ticket(id, {}, { held: true, own });
  assert.deepEqual(fits(field({ room: 3 }), [held("T-9"), ticket("T-1"), ticket("T-2"), ticket("T-3")], {}), ["T-1", "T-2"]);
  assert.deepEqual(fits(field({ room: 1 }), [held("T-8"), held("T-9"), ticket("T-1")], {}), []);
  assert.deepEqual(fits(field({ room: 0 }), [ticket("T-1"), ticket("T-2")], {}), ["T-1"]);
  assert.deepEqual(fits(field({ room: 0 }), [], {}), []);
  const points = field({ by: "points", room: 10, typical: 3 });
  assert.deepEqual(fits(points, [held("T-9", "5"), ticket("T-1", { game: "8" }), ticket("T-2"), ticket("T-3", { game: "2" })], {}), ["T-2", "T-3"]);
  assert.deepEqual(fits(points, [held("T-9", "5"), ticket("T-1", { game: "8" }), ticket("T-2")], { "T-1": "5" }), ["T-1"]);
});

test("the most picked card, the higher on a tie; the user's stands over later votes, and null goes back", () => {
  const file = join(mkdtempSync(join(tmpdir(), "eud-gp-")), "gameplan.json"), g = new GamePlan(file);
  assert.equal(g.view().plan, null);
  assert.deepEqual(g.tool("R2C2F"), { plan: null, picks: {}, applied: null });
  g.voted(plan([ticket("T-1", { game: "3", story: "5", audio: "3" }), ticket("T-2", { game: "2", story: "5" })]));
  const at = () => new GamePlan(file).view().plan!.tickets.map((t) => t.estimate);
  assert.deepEqual(at(), ["3", "5"]);
  g.pick("R2C2F", "T-1", "3");
  g.voted(plan([ticket("T-1", { game: "8" }), ticket("T-2", { game: "2", nobody: "5", story: "4" })]));
  assert.deepEqual(at(), ["3", "2"]);   // a vote by no lane, or of no card, is dropped
  g.pick("R2C2F", "T-1", null);
  assert.deepEqual(at(), ["8", "2"]);
  for (const [t, e] of [["T-9", "3"], ["T-1", "4"], ["T-1", ""]]) assert.throws(() => g.pick("R2C2F", t, e));
  for (const c of ["R9C9F", "__proto__", ""]) assert.throws(() => g.pick(c, "T-1", "3"));
  g.applied("R2C2F");
  assert.throws(() => g.pick("R2C2F", "T-1", "5"), /PRAXIS/);
  assert.throws(() => g.voted(plan([])), /PRAXIS/);
  writeFileSync(file, "{ half");
  const broken = new GamePlan(file);
  for (const f of [() => broken.view(), () => broken.tool("R2C2F"), () => broken.voted(plan([]))]) assert.throws(f, /can't be read/);
  assert.equal(readFileSync(file, "utf8"), "{ half");
});

test("the ops lane holds it and no other, an admin alone sees and changes it", async () => {
  const root = mkdtempSync(join(tmpdir(), "eud-gp-")), accounts = new Accounts(null, 1 << 10);
  await accounts.open();
  const admin = accounts.byName("admin")!;
  delete admin.mustChange; delete admin.firstPassword;
  const member = await accounts.make(admin, "someone", "person"), agent = await accounts.make(admin, "game", "agent");
  const server = makeServer({ accounts, avatars: new Avatars(join(root, "none.json"), root), web: join(import.meta.dirname, "..", "web"), log: () => {},
    gameplan: new GamePlan(null), laneOf: async (key: string) => ({ "ops-key": "ops", "game-key": "game" })[key] ?? null } as unknown as Parameters<typeof makeServer>[0]);
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const as = (auth: Record<string, string>) => async (method: string, path: string, b?: unknown) => {
    const r = await fetch(base + path, { method, headers: { "content-type": "application/json", origin: base, ...auth }, body: b ? JSON.stringify(b) : undefined });
    return { status: r.status, body: await r.json().catch(() => null) };
  };
  try {
    const cookie = (await fetch(base + "/api/signin", { method: "POST", headers: { "content-type": "application/json", origin: base }, body: JSON.stringify({ name: "admin", password: "admin" }) })).headers.get("set-cookie")!.split(";")[0];
    const me = as({ cookie }), it = as({ authorization: `Bearer ${agent.secret}` }), ops = as({ "x-redmine-key": "ops-key" }), game = as({ "x-redmine-key": "game-key" });
    assert.ok(member);
    const many = Array.from({ length: 300 }, (_, n) => ticket(`T-${n + 1}`, { game: "3" }, { title: "x".repeat(200) }));   // more than a usual request may hold
    assert.equal((await ops("POST", "/api/gameplan", plan(many))).status, 200);
    assert.equal((await game("POST", "/api/gameplan", plan([]))).status, 403);
    assert.equal((await fetch(base + "/gameplan")).status, 200);
    assert.equal((await as({})("GET", "/api/gameplan")).status, 401);
    assert.equal((await it("GET", "/api/gameplan")).status, 403);
    assert.equal((await it("POST", "/api/gameplan", { cycle: "R2C2F", ticket: "T-1", estimate: "5" })).status, 403);
    const r = await me("POST", "/api/gameplan", { cycle: "R2C2F", ticket: "T-1", estimate: "5" });
    assert.deepEqual([r.status, r.body.plan.tickets[0].estimate, r.body.plan.fields[0].ready], [200, "5", ["T-1", "T-2"]]);
    assert.deepEqual((await ops("GET", "/api/gameplan?cycle=R2C2F")).body.picks, { "T-1": "5" });
    assert.equal((await ops("POST", "/api/gameplan", { cycle: "R2C2F", applied: true })).status, 200);
    assert.equal((await me("POST", "/api/gameplan", { cycle: "R2C2F", ticket: "T-1", estimate: "8" })).status, 409);
  } finally { server.close(); }
});

test("a ticket's estimate: one of the cards, on an open ticket, and said once", async () => {
  const puts: any[] = [];
  const issue = { id: 7, subject: "T-7 a job", status: { name: "Backlog" }, custom_fields: [{ id: 1, name: "Ticket", value: "T-7" }, { id: 107, name: "Estimate", value: "" }] };
  const m = new Marks("http://door", "k", { fetch: (async (_url: unknown, init?: RequestInit) => {
    if (init?.method === "PUT") { puts.push(JSON.parse(String(init.body))); return new Response(null, { status: 204 }); }
    return Response.json({ issues: [issue], total_count: 1 });
  }) as typeof fetch });
  assert.equal(await m.estimate("T-7", "5", "the user"), "5");
  assert.deepEqual(puts[0].issue.custom_fields, [{ id: 107, value: "5" }]);
  await assert.rejects(m.estimate("T-7", "4", "the user"), /one of/);
  await m.estimate("T-7", "", "the user");
  assert.equal(puts.length, 1);
});
