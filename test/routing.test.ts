// THE ROUTE (E-119): a ticket goes to a band, its Navigator gives it to a Field, the Field's Conductor to a lane; where it
// is stands on the ticket itself.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { Accounts, Refused } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { Fields, Reporting } from "../src/company.ts";
import type { Ticket } from "../src/redmine.ts";
import { chain, type Place, placeOf, sendTo, Sends } from "../src/routing.ts";
import { makeServer } from "../src/server.ts";

const tk = (id: string, lane: string | null = null, o: Partial<Ticket> = {}): Ticket => ({ id, project: "daemons", title: `the ${id}`, status: "Backlog", lane, order: null, updated: "2026-12-17", closed: null, ...o });
const orgOf = (f: Fields) => ({ bands: f.bands(), fields: f.view() });
const ALL = { all: true, field: null }, HUB = { all: false, field: "field-3" };
const code = (n: number) => (e: unknown) => e instanceof Refused && e.status === n;

test("down the chain and back up, and each step keeps what is still true", () => {
  const org = orgOf(new Fields());
  let t = tk("T-1");
  const send = (to: Record<string, unknown>, may: { all: boolean; field: string | null } = ALL): Place => { const p = sendTo(placeOf(t, org), to, org, may); t = { ...t, ...p }; return p; };
  assert.equal(placeOf(t, org).stage, "company");
  assert.deepEqual(send({ band: "band-1" }), { band: "band-1", field: null, lane: null });
  assert.deepEqual(send({ field: "field-3" }), { band: "band-1", field: "field-3", lane: null });
  // the Field's Conductor gives it to a lane of its own Field, and to no other's
  assert.throws(() => send({ lane: "game" }, HUB), code(403));
  assert.throws(() => send({ field: "field-1" }, HUB), code(403));
  assert.deepEqual(send({ lane: "ops" }, HUB), { band: "band-1", field: "field-3", lane: "ops" });
  assert.deepEqual(send({ field: "field-3" }), { band: "band-1", field: "field-3", lane: "ops" });   // its own Field: the lane stays
  assert.deepEqual(send({ field: "field-1" }), { band: "band-1", field: "field-1", lane: null });    // another: no lane of it yet
  assert.deepEqual(send({ lane: "art" }), { band: "band-1", field: "field-1", lane: "art" });        // straight to a lane: its Field and band follow
  assert.deepEqual(send({ band: "band-2" }), { band: "band-2", field: null, lane: null });
  send({ lane: "ops" });
  assert.equal(send({ back: true }).field, "field-3"); assert.equal(send({ back: true }).band, "band-1"); assert.equal(send({ back: true }).band, null);
  send({ lane: "ops" });
  assert.deepEqual(send({ lane: "" }), { band: "band-1", field: "field-3", lane: null });
  assert.deepEqual(send({ field: "" }), { band: "band-1", field: null, lane: null });
  for (const to of [{ band: "band-9" }, { field: "field-9" }, { lane: "nobody" }]) assert.throws(() => send(to), code(404));
  assert.throws(() => send({}));
});

test("work in hand is moved only by someone sure; the org as it stands says where a ticket is", () => {
  const f = new Fields(), busy = tk("T-2", "game", { status: "In progress" });
  assert.throws(() => sendTo(placeOf(busy, orgOf(f)), { lane: "ops" }, orgOf(f), ALL), code(409));
  assert.equal(sendTo(placeOf(busy, orgOf(f)), { lane: "game" }, orgOf(f), ALL).lane, "game");
  assert.equal(sendTo(placeOf(busy, orgOf(f)), { lane: "ops", sure: true }, orgOf(f), ALL).lane, "ops");
  f.act({ do: "field-add", band: "band-2", name: "Forms", about: "" });
  const waits = tk("T-3", null, { band: "band-2", field: "field-4" });
  assert.equal(placeOf(waits, orgOf(f)).field, "field-4");
  // a lane moved to another Field takes its tickets with it, whatever was written on them
  f.act({ do: "lane-move", lane: "art", field: "field-4" });
  assert.deepEqual([placeOf(tk("T-4", "art", { band: "band-1", field: "field-1" }), orgOf(f)).band], ["band-2"]);
  f.act({ do: "lane-move", lane: "art", field: "field-1" }); f.act({ do: "field-remove", field: "field-4" });
  assert.deepEqual([placeOf(waits, orgOf(f)).stage, placeOf(waits, orgOf(f)).band], ["band", "band-2"]);   // the Field is gone: back at its band
  const v = chain([tk("T-1"), busy, waits], orgOf(f), (x) => (x.id === "field-3" ? "hub" : null));
  assert.deepEqual([v.company.count, v.bands[1].waiting.count, v.bands[0].fields[0].lanes[0], v.bands[0].fields[2].conductor], [1, 1, { lane: "game", has: 1 }, "hub"]);
});

test("a place is written on the ticket through the door, and not over a change made since", async () => {
  const put: unknown[] = [];
  const issue = { id: 7, status: { name: "Backlog" }, assigned_to: null as { name: string } | null, custom_fields: [{ id: 1, name: "Ticket", value: "T-1" }, { id: 101, name: "Band", value: null }, { id: 102, name: "Field", value: null }] };
  const answer = async (url: string | URL | Request, init?: RequestInit) => {
    if (init?.method === "PUT") { put.push(JSON.parse(String(init.body)).issue); return new Response(null, { status: 204 }); }
    return Response.json(String(url).includes("memberships") ? { memberships: [{ user: { id: 9, name: "Lane art" } }] } : { issues: [issue] });
  };
  const s = new Sends("http://door", "k", { fetch: answer as typeof fetch }), none = { band: null, field: null, lane: null };
  await s.put("T-1", none, { band: "band-1", field: "field-1", lane: "art" }, "Sent.");
  assert.deepEqual(put.pop(), { assigned_to_id: 9, notes: "Sent.", custom_fields: [{ id: 101, value: "band-1" }, { id: 102, value: "field-1" }] });
  await assert.rejects(s.put("T-1", none, { band: "band-1", field: "field-3", lane: "ops" }, "Sent."), code(409));   // no member of that project
  issue.assigned_to = { name: "Lane game" }; issue.status.name = "In progress";
  await assert.rejects(s.put("T-1", none, { ...none, band: "band-2" }, "Sent."), code(409));                      // a lane took it meanwhile
  await assert.rejects(s.put("T-1", { ...none, lane: "game" }, none, "Sent."), code(409));                        // and is working it
  await s.put("T-1", { ...none, lane: "game" }, none, "Sent.", true);
  assert.deepEqual(put.pop(), { assigned_to_id: "", notes: "Sent.", custom_fields: [{ id: 101, value: "" }, { id: 102, value: "" }] });
  await assert.rejects(s.put("T-9", none, none, "Sent."), code(404));
});

test("over HTTP: the Navigator sends; a Conductor gives on; a lane's key reads the org", async () => {
  const dir = mkdtempSync(join(tmpdir(), "eud-route-http-"));
  writeFileSync(join(dir, "cards.json"), JSON.stringify({ type_colours: {}, cards: {} }));
  const accounts = new Accounts(null, 1 << 10);
  await accounts.open();
  const open = [tk("T-1"), tk("T-2", "game", { status: "In progress" })], said: string[] = [];
  const redmine = { board: async () => ({ at: "", stale: false, projects: [], lanes: [], waiting: [] }), ticket: async () => null, lane: async () => null, forget: () => {}, open: async () => open };
  const route = { put: async (id: string, _was: Place, p: Place, note: string) => { said.push(note); Object.assign(open.find((x) => x.id === id)!, p); } };
  const roles: Record<string, string> = { hub: "resolution-conductor" };
  const server = makeServer({ accounts, avatars: new Avatars(join(dir, "cards.json"), dir), web: dir, fields: new Fields(), reporting: new Reporting(), route,
    redmine: redmine as never, laneOf: async (k) => ({ "key-hub": "hub", "key-ops": "ops" } as Record<string, string>)[k] ?? null,
    companyLog: { role: (l: string) => roles[l] ?? "engineer" } as never, log: () => {} });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const admin = accounts.byName("admin")!;
  delete admin.mustChange; delete admin.firstPassword;
  try {
    for (const p of ["/api/routing", "/api/ticket/T-1/route"]) assert.equal((await fetch(base + p)).status, 401);
    assert.equal((await fetch(base + "/api/company/org")).status, 403);
    const signin = await fetch(base + "/api/signin", { method: "POST", headers: { "content-type": "application/json", origin: base }, body: JSON.stringify({ name: "admin", password: "admin" }) });
    const cookie = signin.headers.get("set-cookie")!.split(";")[0];
    const get = async (p: string, h: Record<string, string>) => (await fetch(base + p, { headers: h })).json();
    const post = (h: Record<string, string>, b: unknown) => fetch(base + "/api/routing", { method: "POST", headers: { "content-type": "application/json", origin: base, ...h }, body: JSON.stringify(b) });
    assert.equal((await get("/api/routing", { cookie })).route.company.count, 1);
    assert.equal((await post({ cookie }, { ticket: "T-1", field: "field-3" })).status, 200);
    assert.equal(said.pop(), "Sent by admin on THE ROUTE: from MANIFOLD, in no band yet to Engineering > Platform.");
    const r = await get("/api/ticket/T-1/route", { cookie });
    assert.deepEqual([r.at.field, r.canSend, r.bands[0].fields[2].lanes.length], ["field-3", true, 5]);
    assert.equal((await post({ cookie }, { ticket: "T-2", band: "band-2" })).status, 409);       // being worked
    assert.equal((await post({ cookie }, { ticket: "T-2", band: "band-2", sure: true })).status, 200);
    assert.equal((await post({ cookie }, { ticket: "T-9", band: "band-2" })).status, 404);
    for (const k of ["key-ops", "nobody"]) assert.equal((await post({ "x-redmine-key": k }, { ticket: "T-1", lane: "ops" })).status, 403);   // not the Conductor
    const hub = await get("/api/routing", { "x-redmine-key": "key-hub" });
    assert.deepEqual([hub.lane, hub.field.waiting.count], ["hub", 1]);
    assert.equal((await post({ "x-redmine-key": "key-hub" }, { ticket: "T-1", lane: "ops" })).status, 200);
    assert.equal(open[0].lane, "ops");
    open[0].status = "In progress";
    assert.equal((await post({ "x-redmine-key": "key-hub" }, { ticket: "T-1", lane: "docs", sure: true })).status, 409);   // a Conductor never moves work in hand
    const org = await get("/api/company/org", { "x-redmine-key": "key-ops" });
    assert.deepEqual([org.company, org.fields[2], org.workers.ops], ["MANIFOLD", { id: "field-3", name: "Platform", band: "band-1", lanes: ["hub", "playground", "docs", "ops", "writer"], conductor: "hub", conductors: ["hub"] }, "claude"]);
  } finally { server.close(); }
});
