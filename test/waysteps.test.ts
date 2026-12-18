// T-897: what counts, what a ticket is tied to, a QA set updated together, and who may change them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Accounts, Refused } from "../src/accounts.ts";
import { doorSaid } from "../src/answers.ts";
import { Avatars } from "../src/avatars.ts";
import { ready, type PlanField, type PlanTicket } from "../src/gameplan.ts";
import { Goals } from "../src/goals.ts";
import { Marks } from "../src/marks.ts";
import type { Ticket } from "../src/redmine.ts";
import { makeServer } from "../src/server.ts";
import { counted, nearest, ties } from "../src/waysteps.ts";

const t = (id: string, more: Partial<Ticket> = {}): Ticket => ({ id, project: "daemons", title: `about ${id}`, status: "Backlog", lane: "game", order: null, updated: "2026-12-18T00:00:00Z", closed: null, ...more });

// tools/test_waysteps.py holds the same cases for its own copy of the rule
test("the card nearest an average, the higher between two", () => {
  assert.deepEqual([[3], [3, 8], [2, 8], [1, 2], [21, 21], [13, 21]].map(nearest), ["3", "5", "5", "2", "21", "21"]);
});
test("a Challenge counts, or its Waysteps do, and never both", () => {
  const is = (...all: Ticket[]) => Object.fromEntries([...counted(all)].map(([k, v]) => [k, [v.counts, v.size]]));
  const one = t("T-1", { estimate: "8" }), two = t("T-2", { stepOf: "T-1" }), three = t("T-3", { stepOf: "T-1", status: "Done" });
  assert.deepEqual(is(one, two, three), { "T-1": [true, "8"], "T-2": [false, null], "T-3": [false, null] });
  assert.deepEqual(is(one, two, { ...three, estimate: "3" }), { "T-1": [false, "8"], "T-2": [true, "3"], "T-3": [true, "3"] });
  const aside = is(one, two, { ...three, estimate: "3", status: "Cancelled" });
  assert.deepEqual([aside["T-1"][0], aside["T-2"][0]], [true, false]);
  assert.deepEqual(is(t("T-2", { stepOf: "T-77", estimate: "2" })), { "T-2": [true, "2"] });
  const g = new Goals(null), p = g.count(g.ladder([one, two, three]));
  assert.deepEqual([p.total, p.closed], [1, 0]);
});
test("in GAMEPLAN what is counted elsewhere goes with what it is counted in, and takes no room", () => {
  const f: PlanField = { name: "Worlds", by: "points", tempo: 1, room: 5, typical: 3 };
  const p = (id: string, own: string | null, more: Partial<PlanTicket> = {}): PlanTicket => ({ id, title: id, field: "Worlds", lane: "game", held: false, own, votes: {}, ...more });
  const goes = (...its: PlanTicket[]) => [...ready([f], its, {})].sort();
  assert.deepEqual(goes(p("T-1", "5"), p("T-2", null, { of: "T-1", in: "T-1" }), p("T-4", "5")), ["T-1", "T-2"]);
  assert.deepEqual(goes(p("T-1", "13", { in: "steps" }), p("T-2", "3", { of: "T-1" }), p("T-3", "3", { of: "T-1" })), ["T-1", "T-2"]);
  assert.deepEqual(goes(p("T-1", "8", { in: "steps" }), p("T-4", "5")), ["T-1", "T-4"]);
});
test("a ticket's ties, read from both sides", () => {
  const all = [t("T-1", { estimate: "8" }), t("T-2", { stepOf: "T-1", status: "Done" }), t("T-10", { stepOf: "T-1" }), t("T-3", { stepOf: "T-1" }), t("T-4", { status: "Duplicate", duplicateOf: "T-1" }), t("T-5", { tests: "T-2 T-1 T-99" })];
  const x = ties(all, "T-1"), ids = (r: { id: string }[]) => r.map((y) => y.id);
  assert.deepEqual([x.of, ids(x.steps), ids(x.duplicates), ids(x.testedBy), x.counts, x.split], [null, ["T-3", "T-10", "T-2"], ["T-4"], ["T-5"], true, true]);
  assert.deepEqual([ties(all, "T-2").of?.id, ties(all, "T-2").counts, ties(all, "T-4").duplicateOf?.id, ids(ties(all, "T-5").tests)], ["T-1", false, "T-1", ["T-2", "T-1"]]);
});

const STATUSES = ["In progress", "Re-Open", "Done", "Duplicate", "Cancelled"].map((name, i) => ({ id: i + 1, name }));
function world(...rows: [string, string, Record<string, string>?][]) {
  const sent: { path: string; body: any }[] = [];
  const all = rows.map(([ticket, status, f = {}], n) => ({ id: n + 1, status: { name: status }, fixed_version: null, custom_fields: [["Ticket", 1], ["Testing", 106], ["Waystep of", 110], ["Duplicate of", 111], ["Tests", 112]].map(([name, id]) => ({ id, name, value: name === "Ticket" ? ticket : f[name as string] ?? null })) }));
  const m = new Marks("http://door", "k", { fetch: (async (url: string | URL | Request, init?: RequestInit) => {
    const path = String(url).replace("http://door", "");
    if (init?.method && init.method !== "GET") { sent.push({ path, body: JSON.parse(String(init.body)) }); return new Response(null, { status: 204 }); }
    return Response.json(path.includes("versions") ? { versions: [] } : path.includes("statuses") ? { issue_statuses: STATUSES } : { issues: all });
  }) as typeof fetch });
  return { m, sent, said: () => sent.map((s) => [s.path, s.body.issue?.custom_fields?.[0].value ?? s.body.issue?.status_id ?? s.body.relation]) };
}
test("moved inside, linked and unlinked, as the door wants it", async () => {
  const { m, said, sent } = world(["T-1", "In progress"], ["T-2", "In progress", { "Waystep of": "T-1" }], ["T-3", "Done", { Tests: "T-1" }]);
  await m.stepOf("T-2", "t-1", "me");
  assert.equal(sent.length, 0);
  await m.stepOf("T-2", "", "me");
  await m.link("T-3", "T-2", "tests", false, "me");
  await m.link("T-3", "T-1", "tests", true, "me");
  await m.link("T-1", "T-2", "follows", false, "me");
  await m.link("T-1", "T-2", undefined, true, "me");
  assert.deepEqual(said(), [["/issues/2.json", ""], ["/issues/3.json", "T-1 T-2"], ["/issues/3.json", ""], ["/issues/2/relations.json", { issue_to_id: 1, relation_type: "precedes" }], ["/issues/1/unrelate.json", { issue_to_id: 2 }]]);
  for (const bad of [m.link("T-1", "T-1", "relates", false, "me"), m.link("T-1", "x", "relates", false, "me"), m.link("T-1", "T-2", "likes", false, "me"), m.stepOf("T-1", "soon", "me")]) await assert.rejects(bad, Refused);
});
test("what the door refuses is said in its own words", async () => {
  const m = new Marks("http://door", "k", { fetch: (async (_u: unknown, init?: RequestInit) => init?.method === "PUT" ? Response.json({ errors: ["T-1 has a Waystep still open: T-2"] }, { status: 422 })
    : Response.json({ issues: [{ id: 1, status: { name: "In progress" }, custom_fields: [{ id: 1, name: "Ticket", value: "T-1" }, { id: 110, name: "Waystep of", value: "T-9" }] }] })) as typeof fetch });
  await assert.rejects(m.stepOf("T-1", "", "me"), /T-1 has a Waystep still open: T-2\./);
  assert.equal(doorSaid('PRAXIS POST /issues.json: 422 {"errors":["no"]}'), "no.");
  assert.equal(doorSaid("gone"), null);
});
test("a QA ticket's set: started, all passed, or the failed ones opened again; nothing is changed by half", async () => {
  const set = (last: string) => world(["T-1", "In progress", { Tests: "T-2 T-3 T-4 T-5" }], ["T-2", "Done"], ["T-3", "Done", { Testing: "Does not require testing" }], ["T-4", "Cancelled"], ["T-5", last]);
  let w = set("In progress");
  assert.deepEqual(await w.m.qa("T-1", { do: "start" }, "me"), { changed: ["T-2"], left: ["T-5"] });
  w = set("In progress");
  await assert.rejects(w.m.qa("T-1", { do: "pass" }, "me"), /T-5/);
  await assert.rejects(w.m.qa("T-1", { do: "fail", failed: ["T-2"], why: "x" }, "me"), /T-5/);
  assert.equal(w.sent.length, 0);
  w = set("Done");
  assert.deepEqual((await w.m.qa("T-1", { do: "pass" }, "me")).changed, ["T-2", "T-5"]);
  w = set("Done");
  await w.m.qa("T-1", { do: "fail", failed: ["T-5"], why: "the door sticks." }, "me");
  assert.deepEqual(w.said(), [["/issues/2.json", "Tested"], ["/issues/5.json", 2], ["/issues/1.json", undefined]]);
  assert.equal(w.sent[2].body.issue.notes, "Failed: T-5: the door sticks. The rest passed. Set by me.");
  for (const bad of [{ do: "fail", failed: ["T-9"], why: "x" }, { do: "fail", failed: ["T-5"] }, { do: "fail", why: "x" }, { do: "maybe" }]) await assert.rejects(w.m.qa("T-1", bad, "me"), Refused);
  await assert.rejects(w.m.qa("T-2", { do: "start" }, "me"), /tests no tickets/);
});

test("the ticket's page: anyone reads its ties, an admin alone changes them, and a new Waystep is opened inside", async () => {
  const root = mkdtempSync(join(tmpdir(), "eud-ties-")), accounts = new Accounts(null, 1 << 10);
  await accounts.open();
  const admin = accounts.byName("admin")!;
  delete admin.mustChange; delete admin.firstPassword;
  const agent = await accounts.make(admin, "game", "agent"), did: unknown[][] = [], ran: string[][] = [], all = [t("E-1"), t("T-2", { stepOf: "E-1" })];
  const server = makeServer({ accounts, avatars: new Avatars(join(root, "none.json"), root), web: join(import.meta.dirname, "..", "web"), log: () => {}, goals: new Goals(null),
    redmine: { every: async () => all, ticket: async (id: string) => ({ ...all.find((x) => x.id === id)!, description: "", fields: [], notes: [] }), forget: async () => {} },
    marks: { stepOf: async (...a: unknown[]) => { did.push(["of", ...a.slice(0, 2)]); return "E-1"; }, link: async (...a: unknown[]) => { did.push(["link", ...a.slice(0, 4)]); }, qa: async (...a: unknown[]) => { did.push(["qa", a[0], (a[1] as { do: string }).do]); return { changed: [], left: [] }; } },
    tickets: async (a: string[]) => { ran.push(a); return "E-9: opened, Backlog"; } } as unknown as Parameters<typeof makeServer>[0]);
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const as = (auth: Record<string, string>) => async (method: string, path: string, b?: unknown) => {
    const r = await fetch(base + path, { method, headers: { "content-type": "application/json", origin: base, ...auth }, body: b ? JSON.stringify(b) : undefined });
    return { status: r.status, body: await r.json().catch(() => null) };
  };
  try {
    const cookie = (await fetch(base + "/api/signin", { method: "POST", headers: { "content-type": "application/json", origin: base }, body: JSON.stringify({ name: "admin", password: "admin" }) })).headers.get("set-cookie")!.split(";")[0];
    const me = as({ cookie }), it = as({ authorization: `Bearer ${agent.secret}` });
    assert.deepEqual((await it("GET", "/api/ticket/E-1")).body.ticket.ties.steps.map((s: { id: string }) => s.id), ["T-2"]);
    const asks: [string, object][] = [["step", { title: "a part" }], ["step-of", { of: "E-1" }], ["link", { to: "T-2", as: "blocks" }], ["qa", { do: "start" }]];
    for (const [what, b] of asks) { assert.equal((await it("POST", `/api/ticket/E-1/${what}`, b)).status, 403); assert.ok([401, 403].includes((await as({})("POST", `/api/ticket/E-1/${what}`, b)).status)); }
    assert.deepEqual([did, ran], [[], []]);
    for (const [what, b] of asks) assert.equal((await me("POST", `/api/ticket/E-1/${what}`, b)).status, 200, what);
    assert.deepEqual(did, [["of", "E-1", "E-1"], ["link", "E-1", "T-2", "blocks", false], ["qa", "E-1", "start"]]);
    assert.ok(ran[0].includes("--step-of=E-1") && ran[0].includes("--project=eudaimonia") && !ran[0].some((x) => x.startsWith("--to")));
    assert.equal((await me("POST", "/api/ticket/E-1/step", { title: " " })).status, 400);
  } finally { server.close(); }
});
