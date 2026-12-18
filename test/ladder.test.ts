// E-134: the ladder -- Campaign, Quest, Challenge -- and what THE ALMANAC writes on a ticket
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Accounts, Refused } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { cycles } from "../src/calendar.ts";
import { Goals } from "../src/goals.ts";
import { Marks } from "../src/marks.ts";
import type { Ticket } from "../src/redmine.ts";
import { makeServer } from "../src/server.ts";
import { eitherTickets, PraxisTickets } from "../src/tickets.ts";

const NOW = Date.parse("2026-12-18T12:00:00Z");
const t = (id: string, o: Partial<Ticket> = {}): Ticket => ({ id, project: id[0] === "T" ? "daemons" : "eudaimonia", title: `about ${id}`, status: "Backlog", lane: "game", order: null, updated: "2026-12-17", closed: null, ...o });
const code = (n: number) => (e: unknown) => e instanceof Refused && e.status === n;

test("the PRAXIS projects are Quests from the start, hold their own tickets, and pass them their Campaign", () => {
  const file = join(mkdtempSync(join(tmpdir(), "eud-ladder-")), "goals.json"), g = new Goals(file, () => NOW);
  assert.deepEqual(g.quests().map((q) => [q.id, q.project]), [["Q-1", "daemons"], ["Q-2", "companion"], ["Q-3", "eudaimonia"], ["Q-4", "embodied"]]);
  g.act({ do: "add", title: "Ship the slice", horizon: "short" });
  g.act({ do: "add", title: "Run itself", horizon: "long" });
  g.act({ do: "quest-add", title: "THE WALLED GARDEN", campaign: "G-2" });
  g.act({ do: "quest-campaign", id: "Q-1", campaign: "G-1" });
  const on = g.ladder([t("T-1"), t("T-2", { quest: "Q-5" }), t("T-3", { goal: "G-2" }), t("E-1"), t("T-4", { quest: "Q-99" })]);
  assert.deepEqual(on.map((x) => [x.quest, x.goal]), [["Q-1", "G-1"], ["Q-5", "G-2"], ["Q-1", "G-2"], ["Q-3", null], ["Q-1", "G-1"]]);
  assert.equal(g.progress("G-1", on).total, 2);
  const back = new Goals(file, () => NOW);
  assert.deepEqual(back.quests().map((q) => [q.id, q.campaign]), [["Q-1", "G-1"], ["Q-2", null], ["Q-3", null], ["Q-4", null], ["Q-5", "G-2"]]);   // read back, none seeded twice
  // a Campaign taken away leaves its Quests standing
  g.act({ do: "remove", id: "G-2" });
  assert.equal(g.quest("Q-5").campaign, null);
});

test("a Quest is named, placed and finished; a PRAXIS project keeps its name and never goes", () => {
  const g = new Goals(null, () => NOW);
  g.act({ do: "quest-add", title: "small" });
  for (const [b, why] of [[{ do: "quest-add" }, /a title/], [{ do: "quest-edit", id: "Q-1", title: "mine" }, /keeps its name/], [{ do: "quest-remove", id: "Q-1" }, /always a Quest/],
                          [{ do: "quest-done", id: "Q-1", done: true }, /stays open/], [{ do: "quest-campaign", id: "Q-5", campaign: "G-7" }, /No such goal/], [{ do: "quest-place", id: "Q-5", year: 2027, slot: 8 }, /eight Revolutions/]] as const)
    assert.throws(() => g.act(b as Record<string, unknown>), why);
  g.act({ do: "quest-place", id: "Q-5", year: 2027, slot: 2 });
  assert.deepEqual(g.quest("Q-5").placed, { year: 2027, slot: 2 });
  assert.equal(g.used(2027, 2), 0);   // its Campaign is what takes room
  assert.throws(() => g.act({ do: "quest-remove", id: "Q-5" }, () => 3), /3 tickets are in Q-5/);
  g.act({ do: "quest-done", id: "Q-5", done: true });
  assert.ok(g.quests().at(-1)!.done);
});

test("a mark is written through the door: a cycle's backlog, a Revolution's, or neither; work in hand keeps its status", async () => {
  const sent: { method: string; path: string; body: any }[] = [];
  const FIELDS = [[1, "Ticket", "T-1"], [103, "Goal", "G-1"], [104, "Quest", null], [105, "Revolution", null]] as const;
  const issue: any = { id: 7, status: { name: "Backlog" }, assigned_to: { name: "Lane game" }, custom_fields: FIELDS.map(([id, name, value]) => ({ id, name, value })) };
  const STATUSES = ["Backlog", "Revolution Backlog", "Cycle Backlog", "Ready for Development", "In progress", "Latent Backlog"].map((name, i) => ({ id: i + 1, name }));
  const door = async (url: string | URL | Request, init?: RequestInit) => {
    const path = String(url).replace("http://door", ""), method = init?.method ?? "GET";
    if (method !== "GET") sent.push({ method, path, body: JSON.parse(String(init!.body)) });
    if (method === "PUT") return new Response(null, { status: 204 });
    if (method === "POST") return Response.json({ version: { id: 50, name: "made" } }, { status: 201 });
    return Response.json(path.includes("versions") ? { versions: [{ id: 40, name: "R2C1F" }] } : path.includes("statuses") ? { issue_statuses: STATUSES } : { issues: [issue] });
  };
  const m = new Marks("http://door", "k", { fetch: door as typeof fetch }), cs = cycles("2026-12-18", "2027-03-31");
  const r2c1 = cs.find((c) => c.name === "R2C1F")!, r2c2 = cs.find((c) => c.name === "R2C2F")!;
  const put = () => sent.filter((x) => x.method === "PUT").pop()!.body.issue;
  await m.put("T-1", { quest: "Q-5", goal: "" }, "In.");
  assert.deepEqual(put(), { custom_fields: [{ id: 104, value: "Q-5" }, { id: 103, value: "" }], notes: "In." });
  await m.put("T-1", { when: { cycle: r2c1 } }, "When.");
  assert.deepEqual(put(), { fixed_version_id: 40, status_id: 3, notes: "When." });
  await m.put("T-1", { when: { cycle: r2c2 } }, "When.");
  const made = sent.find((x) => x.method === "POST")!;
  assert.equal(made.path, "/projects/daemons/versions.json");
  assert.deepEqual([made.body.version.name, made.body.version.due_date, put().fixed_version_id], ["R2C2F", r2c2.end, 50]);
  await m.put("T-1", { when: { cycle: r2c1, ready: true } }, "Now.");
  assert.equal(put().status_id, 4);
  issue.fixed_version = { id: 40, name: "R2C1F" }; issue.status.name = "Cycle Backlog";
  await m.put("T-1", { when: { revolution: "R3" } }, "Later.");
  assert.deepEqual(put(), { fixed_version_id: "", status_id: 2, custom_fields: [{ id: 105, value: "R3" }], notes: "Later." });
  const n = sent.length;
  await m.put("T-1", { when: { cycle: r2c1 } }, "Again.");
  assert.equal(sent.length, n);   // it says so already: nothing is written
  issue.fixed_version = { id: 9, name: "2026-11-12 a goal list" };
  await m.put("T-1", { when: { backlog: true } }, "Back.");
  assert.deepEqual(put(), { status_id: 1, notes: "Back." });   // a version that is no cycle stays
  await m.put("T-1", { when: { latent: true } }, "Mine.");
  assert.deepEqual(put(), { status_id: 6, notes: "Mine." });
  issue.status.name = "Latent Backlog";
  await m.put("T-1", { when: { revolution: "R2" } }, "Wanted.");
  assert.deepEqual(put(), { status_id: 2, custom_fields: [{ id: 105, value: "R2" }], notes: "Wanted." });
  issue.status.name = "In progress";
  await m.put("T-1", { when: { cycle: r2c1 } }, "On.");
  assert.deepEqual(put(), { fixed_version_id: 40, notes: "On." });
  await assert.rejects(m.put("T-1", { when: { backlog: true } }, "x"), code(409));
  delete issue.assigned_to;
  await assert.rejects(m.put("T-1", { when: { cycle: r2c1, ready: true } }, "x"), code(409));
  issue.custom_fields.splice(2, 1);
  await assert.rejects(m.put("T-1", { quest: "Q-5" }, "x"), code(503));   // a replica from before the field
});

test("THE ALMANAC's lists, marks and new Challenges: read by anyone signed in, changed by the user alone", async () => {
  const root = mkdtempSync(join(tmpdir(), "eud-ladder-")), accounts = new Accounts(null, 1 << 10);
  await accounts.open();
  const admin = accounts.byName("admin")!;
  delete admin.mustChange; delete admin.firstPassword;
  const agent = await accounts.make(admin, "game", "agent");
  const tickets = [t("T-1", { cycle: "R1C3H", status: "Ready for Development" }), t("T-2", { cycle: "R1C3H", status: "Closed", closed: "2026-12-16" }), t("T-3", { status: "Revolution Backlog", cycle: "R1C2F" }),
                   t("T-4", { status: "Revolution Backlog", revolution: "R3" }), t("T-5"), t("T-6"), t("T-7", { cycle: "2026-11-12 a goal list" }), t("E-1")];
  const picked: unknown[][] = [], put: unknown[][] = [], ran: string[][] = [], goals = new Goals(null, () => NOW);
  const server = makeServer({ accounts, avatars: new Avatars(join(root, "none.json"), root), web: join(import.meta.dirname, "..", "web"), log: () => {}, now: () => NOW, goals,
    redmine: { every: async () => tickets, forget: async () => {} }, marks: { put: async (...a: unknown[]) => { if (a[0] === "T-6") throw new Refused("gone", 404); put.push(a); } },
    tickets: async (a: string[]) => { ran.push(a); return "T-9: opened, Backlog"; },
    refinement: { planned: () => ({ cycle: "R2C1F", places: new Map([["T-5", "cycle"], ["T-6", "revolution"], ["T-1", "cycle"], ["T-7", "later"]]) }), view: () => ({ picks: { "T-5": { place: "cycle", lane: "story" } } }), pick: (...a: unknown[]) => picked.push(a) } } as unknown as Parameters<typeof makeServer>[0]);
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const as = (auth: Record<string, string>) => async (method: string, path: string, b?: unknown) => {
    const r = await fetch(base + path, { method, headers: { "content-type": "application/json", origin: base, ...auth }, body: b ? JSON.stringify(b) : undefined });
    return { status: r.status, body: await r.json().catch(() => null) };
  };
  try {
    const cookie = (await fetch(base + "/api/signin", { method: "POST", headers: { "content-type": "application/json", origin: base }, body: JSON.stringify({ name: "admin", password: "admin" }) })).headers.get("set-cookie")!.split(";")[0];
    const me = as({ cookie }), it = as({ authorization: `Bearer ${agent.secret}` }), ids = (r: { body: { tickets: { id: string }[] } }) => r.body.tickets.map((x) => x.id);
    const v = (await me("GET", "/api/goals?year=2026")).body;
    assert.deepEqual(v.marked, { R1C3H: { total: 2, closed: 1, planned: 0 }, R1: { total: 1, closed: 0, planned: 0 }, R3: { total: 1, closed: 0, planned: 0 },
                                 R2C1F: { total: 0, closed: 0, planned: 1 }, R2: { total: 0, closed: 0, planned: 1 } });   // T-1 is past the proposal
    assert.equal(v.quests[0].progress.total, 7);
    assert.equal(v.cycles[0].name, "R1C3H");
    assert.equal((await it("GET", "/api/goals?year=2026")).body.marked.R2C1F, undefined);   // REFINEMENT's choices are the user's
    assert.equal((await as({})("GET", "/api/challenges")).status, 401);
    assert.deepEqual(ids(await it("GET", "/api/challenges?on=R1C3H")), ["T-1", "T-2"]);
    assert.deepEqual(ids(await me("GET", "/api/challenges?on=R2C1F")), ["T-5"]);
    assert.deepEqual(ids(await me("GET", "/api/challenges?open=1&q=t-5")), ["T-5"]);
    assert.deepEqual(ids(await me("GET", "/api/challenges?status=Revolution%20Backlog")), ["T-3", "T-4"]);
    // E-135: each backlog's list holds what is in it and what the picks will put there; a lane sees only what is in it
    const listed = async (who: typeof me, b: string) => { const r = await who("GET", `/api/challenges?backlog=${encodeURIComponent(b)}`); return [ids(r), r.body.backlogs]; };
    const counts = { Backlog: 2, "Revolution Backlog": 3, "Cycle Backlog": 1, "Latent Backlog": 0 };
    assert.deepEqual(await listed(me, "Revolution Backlog"), [["T-3", "T-4", "T-6"], counts]);
    assert.deepEqual(await listed(me, "Cycle Backlog"), [["T-5"], counts]);
    assert.deepEqual((await listed(me, "Backlog"))[0], ["E-1", "T-7"]);
    assert.deepEqual((await listed(it, "Cycle Backlog"))[0], []);
    assert.equal((await me("GET", "/api/challenges")).body.backlogs, undefined);
    assert.equal((await it("POST", "/api/challenges", { ticket: "T-1", backlog: true })).status, 403);
    await me("POST", "/api/goals", { do: "add", title: "Ship", horizon: "short" });
    await me("POST", "/api/goals", { do: "quest-add", title: "GARDEN", campaign: "G-1" });
    assert.equal((await me("POST", "/api/challenges", { tickets: ["T-1", "E-1"], quest: "Q-5" })).status, 200);
    assert.deepEqual(put.map((p) => [p[0], p[1]]), [["T-1", { quest: "Q-5", goal: "" }], ["E-1", { quest: "Q-5", goal: "" }]]);
    assert.equal((await me("POST", "/api/challenges", { ticket: "E-1", quest: "Q-1" })).status, 409);   // another project's
    const half = await me("POST", "/api/challenges", { tickets: ["T-5", "T-6"], quest: "Q-5" });
    assert.deepEqual([half.status, half.body.error], [404, "T-5 done, then: gone"]);
    for (const b of [{ ticket: "T-5", cycle: "R1C1F" }, { ticket: "T-5", revolution: "R0" }, { ticket: "T-5" }, { cycle: "R2C1F" }]) assert.equal((await me("POST", "/api/challenges", b)).status, 400);
    assert.equal((await me("POST", "/api/challenges", { ticket: "T-5", cycle: "R2C1F", ready: true })).status, 409);   // not running yet
    assert.equal((await me("POST", "/api/challenges", { ticket: "T-5", cycle: "R1C3H", ready: true })).status, 200);
    assert.deepEqual(picked, [["R2C1F", "T-5", "later", "story"]]);   // REFINEMENT's pick agrees, its channel kept
    for (const [b, place] of [[{ cycle: "R2C1F" }, "cycle"], [{ revolution: "R2" }, "revolution"], [{ revolution: "R3" }, "later"], [{ backlog: true }, "later"], [{ latent: true }, "later"]] as const) {
      assert.equal((await me("POST", "/api/challenges", { ticket: "T-5", ...b })).status, 200);
      assert.deepEqual(picked.at(-1), ["R2C1F", "T-5", place, "story"]);
    }
    const made = await me("POST", "/api/challenges", { new: { title: "a new\n| one", lane: "game", project: "daemons" }, quest: "Q-5" });
    assert.deepEqual([made.body.made, put.at(-1)![0]], ["T-9", "T-9"]);
    assert.ok(ran[0].includes("--title=a new / one") && ran[0].includes("--to=game"));
    assert.equal((await me("POST", "/api/challenges", { new: { title: "x", lane: "nobody", project: "daemons" } })).status, 400);
  } finally { server.close(); }
});

test("the site's reader passes on everything PRAXIS can list, and lists nothing until PRAXIS holds the tickets", async () => {
  let ready = true;
  const all = [t("T-1"), t("T-2", { goal: "G-1" })];
  const px = Object.assign(Object.create(PraxisTickets.prototype), { ready: () => ready, every: async () => all, goaled: async () => [all[1]] }) as PraxisTickets;
  const site = eitherTickets(px, {} as never)!;
  assert.deepEqual([await site.every!(), await site.goaled!()], [all, [all[1]]]);
  ready = false;
  assert.deepEqual([await site.every!(), await site.goaled!()], [[], []]);
});

test("T-893: a ticket ends, opens again and says how its testing stands, each only when it may", async () => {
  const sent: { method: string; path: string; body: any }[] = [], STATUSES = ["In progress", "Re-Open", "Done", "Duplicate", "Cancelled"].map((name, i) => ({ id: i + 1, name }));
  const make = (id: number, ticket: string, status: string): any => ({ id, status: { name: status }, fixed_version: { id: 40, name: "R1C1F" }, custom_fields: [{ id: 1, name: "Ticket", value: ticket }, { id: 106, name: "Testing", value: null }] });
  const a = make(7, "T-1", "In progress"), other = make(8, "T-2", "Backlog");
  const m = new Marks("http://door", "k", { fetch: (async (url: string | URL | Request, init?: RequestInit) => {
    const path = String(url).replace("http://door", ""), method = init?.method ?? "GET";
    if (method !== "GET") sent.push({ method, path, body: JSON.parse(String(init!.body)) });
    if (method === "POST") return new Response("{}", { status: 422 });   // related already
    if (method === "PUT") return new Response(null, { status: 204 });
    return Response.json(path.includes("versions") ? { versions: [{ id: 41, name: "R1C3H" }] } : path.includes("statuses") ? { issue_statuses: STATUSES } : { issues: [a, other] });
  }) as typeof fetch });
  const last = () => sent.filter((x) => x.method === "PUT").at(-1)!.body.issue, cycle = cycles("2026-12-18", "2026-12-18")[0];
  await assert.rejects(m.testing("T-1", "Tested", "me"), code(409));
  await assert.rejects(m.move("T-1", { state: "Re-Open", why: "x" }, "me"), code(409));
  for (const bad of [{ state: "Closed" }, { state: "Cancelled" }, { state: "Duplicate", of: "T-1" }]) await assert.rejects(m.move("T-1", bad, "me"), Refused);
  await assert.rejects(m.move("T-1", { state: "Duplicate", of: "T-9" }, "me"), code(404));
  assert.equal(sent.length, 0);
  await m.move("T-1", { state: "Cancelled", why: "not needed" }, "me");
  assert.deepEqual(last(), { status_id: 5, notes: "Cancelled: not needed. Set by me." });
  await m.move("T-1", { state: "Duplicate", of: "t-2" }, "me");
  assert.deepEqual([last().notes, sent.at(-1)!.path, sent.at(-1)!.body.relation.issue_to_id], ["Duplicate of T-2. Set by me.", "/issues/7/relations.json", 8]);
  a.status.name = "Closed";   // finished before Done was its name
  await m.testing("T-1", "Tested", "me");
  assert.deepEqual(last().custom_fields, [{ id: 106, value: "Tested" }]);
  await assert.rejects(m.testing("T-1", "Perhaps", "me"), Refused);
  await m.move("T-1", { state: "Re-Open", why: "The door sticks.", cycle }, "me");
  assert.deepEqual([last().status_id, last().fixed_version_id], [2, 41]);
  a.status.name = "Cancelled";
  await assert.rejects(m.move("T-1", { state: "Done" }, "me"), code(409));
});

test("T-893: a duplicate and a cancelled Challenge count neither as done nor as to do", () => {
  const g = new Goals(null, () => NOW);
  const p = g.count([t("T-1", { status: "Done", closed: "2026-12-17T00:00:00Z" }), t("T-2", { status: "Duplicate", closed: "2026-12-17T00:00:00Z" }), t("T-3", { status: "Cancelled", closed: "2026-12-17T00:00:00Z" }), t("T-4")]);
  assert.deepEqual([p.total, p.closed, p.open], [2, 1, 1]);
});
