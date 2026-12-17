// THE ROUTE: a ticket goes to a band, its Navigator gives it to a Field, the Field's Conductor to a lane.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { Fields, Reporting } from "../src/company.ts";
import type { Ticket } from "../src/redmine.ts";
import { Routing } from "../src/routing.ts";
import { makeServer } from "../src/server.ts";

const tk = (id: string, lane: string | null = null): Ticket => ({ id, project: "daemons", title: `the ${id}`, status: "Backlog", lane, order: null, updated: "2026-12-17", closed: null });
const orgOf = (f: Fields) => ({ bands: f.bands(), fields: f.view() });
const ALL = { all: true, field: null };

test("down the chain and back up; Redmine's own lane wins; what is gone is not a place", () => {
  const file = join(mkdtempSync(join(tmpdir(), "eud-route-")), "routing.json"), f = new Fields(), r = new Routing(file, () => Date.parse("2026-12-17T12:00:00Z"));
  const a = tk("T-1"), org = orgOf(f), at = () => r.place(a, org);
  assert.equal(at().stage, "company");
  r.send("person:admin", "T-1", { band: "band-1" }, org, ALL, at());
  assert.deepEqual([at().stage, at().band], ["band", "band-1"]);
  r.send("person:admin", "T-1", { field: "field-3" }, org, ALL, at());
  assert.deepEqual([at().stage, at().field], ["field", "field-3"]);
  // the Field's Conductor gives it to a lane of its own Field, and to no other's
  assert.throws(() => r.send("lane:hub", "T-1", { lane: "game" }, org, { all: false, field: "field-3" }, at()));
  assert.throws(() => r.send("lane:hub", "T-1", { field: "field-1" }, org, { all: false, field: "field-3" }, at()));
  r.send("lane:hub", "T-1", { lane: "ops" }, org, { all: false, field: "field-3" }, at());
  assert.deepEqual([at().stage, at().to, at().taken, at().by], ["lane", "ops", false, "lane:hub"]);
  assert.deepEqual(new Routing(file).place(a, org).to, "ops");   // kept
  const v = r.view([a, tk("T-2", "game"), tk("T-3")], org, (x) => (x.id === "field-3" ? "hub" : null));
  assert.equal(v.company.count, 1);
  const platform = v.bands[0].fields.find((x) => x.id === "field-3")!, worlds = v.bands[0].fields.find((x) => x.id === "field-1")!;
  assert.deepEqual([platform.conductor, platform.lanes.find((l) => l.lane === "ops")!.sent.count, worlds.lanes.find((l) => l.lane === "game")!.has], ["hub", 1, 1]);
  // Redmine gives it a lane: it is that lane's, and is not sent anywhere here
  const taken = r.place(tk("T-1", "docs"), org);
  assert.deepEqual([taken.to, taken.taken], ["docs", true]);
  assert.throws(() => r.send("person:admin", "T-1", { band: "band-2" }, org, ALL, taken));
  r.send("person:admin", "T-1", { back: true }, org, ALL, at());
  assert.equal(at().stage, "field");
  r.send("person:admin", "T-1", { back: true }, org, ALL, at()); r.send("person:admin", "T-1", { back: true }, org, ALL, at());
  assert.equal(at().stage, "company");
  for (const [id, to] of [["T-1", { band: "band-9" }], ["T-1", { field: "field-9" }], ["T-1", { lane: "nobody" }], ["T-1", {}], ["nope", { band: "band-1" }]] as const)
    assert.throws(() => r.send("person:admin", id, to, org, ALL, at()));
  assert.throws(() => r.send("person:admin", "T-9", { band: "band-1" }, org, ALL, null));
  // a Field that is removed: the ticket is back at its band
  const g = new Fields(); g.act({ do: "field-add", band: "band-2", name: "Studio", about: "" });
  r.send("person:admin", "T-1", { field: "field-4" }, orgOf(g), ALL, r.place(a, orgOf(g)));
  g.act({ do: "field-remove", field: "field-4" });
  assert.deepEqual([r.place(a, orgOf(g)).stage, r.place(a, orgOf(g)).band], ["band", "band-2"]);
  r.prune(new Set(["T-3"]));
  assert.equal(new Routing(file).place(a, orgOf(g)).by, null);
});

test("over HTTP: the Navigator sends; a lane reads its own; only a Conductor gives on", async () => {
  const dir = mkdtempSync(join(tmpdir(), "eud-route-http-"));
  writeFileSync(join(dir, "cards.json"), JSON.stringify({ type_colours: {}, cards: {} }));
  const accounts = new Accounts(null, 1 << 10);
  await accounts.open();
  const open = [tk("T-1"), tk("T-2", "game")];
  const redmine = { board: async () => ({ at: "", stale: false, projects: [], lanes: [], waiting: [] }), ticket: async () => null, lane: async () => null, forget: () => {}, open: async () => open };
  const roles: Record<string, string> = { hub: "resolution-conductor" };
  const server = makeServer({ accounts, avatars: new Avatars(join(dir, "cards.json"), dir), web: dir, fields: new Fields(), reporting: new Reporting(), routing: new Routing(),
    redmine: redmine as never, laneOf: async (k) => ({ "key-hub": "hub", "key-ops": "ops" } as Record<string, string>)[k] ?? null,
    companyLog: { role: (l: string) => roles[l] ?? "engineer" } as never, log: () => {} });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const admin = accounts.byName("admin")!;
  delete admin.mustChange; delete admin.firstPassword;
  try {
    assert.equal((await fetch(base + "/api/routing")).status, 401);
    const signin = await fetch(base + "/api/signin", { method: "POST", headers: { "content-type": "application/json", origin: base }, body: JSON.stringify({ name: "admin", password: "admin" }) });
    const cookie = signin.headers.get("set-cookie")!.split(";")[0];
    const post = (h: Record<string, string>, b: unknown) => fetch(base + "/api/routing", { method: "POST", headers: { "content-type": "application/json", origin: base, ...h }, body: JSON.stringify(b) });
    assert.equal((await (await fetch(base + "/api/routing", { headers: { cookie } })).json()).route.company.count, 1);
    assert.equal((await post({ cookie }, { ticket: "T-1", field: "field-3" })).status, 200);
    assert.equal((await post({ cookie }, { ticket: "T-2", band: "band-2" })).status, 409);       // Redmine's own
    assert.equal((await post({ "x-redmine-key": "key-ops" }, { ticket: "T-1", lane: "ops" })).status, 403);   // not the Conductor
    assert.equal((await post({ "x-redmine-key": "nobody" }, { ticket: "T-1", lane: "ops" })).status, 403);
    const hub = await (await fetch(base + "/api/routing", { headers: { "x-redmine-key": "key-hub" } })).json();
    assert.deepEqual([hub.lane, hub.field.waiting.count], ["hub", 1]);
    assert.equal((await post({ "x-redmine-key": "key-hub" }, { ticket: "T-1", lane: "ops" })).status, 200);
    const ops = await (await fetch(base + "/api/routing", { headers: { "x-redmine-key": "key-ops" } })).json();
    assert.deepEqual([ops.sent.count, ops.sent.tickets[0].id, ops.field], [1, "T-1", null]);
  } finally { server.close(); }
});
