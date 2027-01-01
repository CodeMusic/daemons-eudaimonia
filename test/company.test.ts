// E-59: every lane is in exactly one Field, a Field has two lanes or more, and only an admin sees THE COMPANY.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { company, FIELDS, Fields, lines, Reporting } from "../src/company.ts";
import { LANES, LATER } from "../src/redmine.ts";
import { makeServer } from "../src/server.ts";

test("every lane is in exactly one Field, and every Field has more than one", () => {
  assert.deepEqual(FIELDS.flatMap((f) => f.lanes).sort(), LANES.filter((l) => !LATER.includes(l)).sort());
  for (const f of FIELDS) assert.ok(f.lanes.length > 1, f.name);
});

test("a Field renamed keeps its id and its lanes, and is kept", () => {
  const file = join(mkdtempSync(join(tmpdir(), "eud-fields-")), "fields.json"), f = new Fields(file);
  assert.equal(f.set({ field: "field-1", name: "  The\nGames ", about: "x" })[0].name, "The Games");
  const again = new Fields(file).view();
  assert.deepEqual([again[0].id, again[0].name, again[0].about, again[0].lanes, again[1].name], ["field-1", "The Games", "x", FIELDS[0].lanes, "Companions"]);
  for (const b of [{ field: "field-9", name: "a" }, { field: "field-1", name: " " }, { field: "field-1", name: "platform" }, { field: "field-1", name: "x".repeat(41) }, { field: "__proto__", name: "a" }])
    assert.throws(() => f.set(b));
  writeFileSync(file, "broken");
  assert.equal(new Fields(file).view()[0].name, "Worlds");
});

test("one Navigator: the first admin", async () => {
  const accounts = new Accounts(null, 1 << 10);
  await accounts.open();
  const { navigator } = company(accounts);
  assert.equal(navigator.scope, "one");
  assert.equal(navigator.holder?.name, "admin");
});

test("over HTTP: an admin sees it; nobody signed out or not an admin does", async () => {
  const dir = mkdtempSync(join(tmpdir(), "eud-company-"));
  writeFileSync(join(dir, "cards.json"), JSON.stringify({ type_colours: {}, cards: {} }));
  const accounts = new Accounts(null, 1 << 10);
  await accounts.open();
  const server = makeServer({ accounts, avatars: new Avatars(join(dir, "cards.json"), dir), web: dir, fields: new Fields(), reporting: new Reporting(), log: () => {} });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const admin = accounts.byName("admin")!;
  delete admin.mustChange; delete admin.firstPassword;
  const agent = await accounts.make(admin, "game", "agent", false, null);
  try {
    assert.equal((await fetch(base + "/api/company")).status, 401);
    assert.equal((await fetch(base + "/api/company", { headers: { authorization: `Bearer ${agent.secret}` } })).status, 403);
    const signin = await fetch(base + "/api/signin", { method: "POST", headers: { "content-type": "application/json", origin: base },
                                                       body: JSON.stringify({ name: "admin", password: "admin" }) });
    assert.equal(signin.status, 200);
    const r = await fetch(base + "/api/company", { headers: { cookie: signin.headers.get("set-cookie")!.split(";")[0] } });
    assert.equal(r.status, 200);
    assert.deepEqual((await r.json()).fields.map((f: { name: string }) => f.name), ["Worlds", "Companions", "Platform"]);
    const post = (h: Record<string, string>) => fetch(base + "/api/company", { method: "POST", headers: { "content-type": "application/json", origin: base, ...h }, body: JSON.stringify({ field: "field-1", name: "Games", about: "" }) });
    assert.equal((await post({ authorization: `Bearer ${agent.secret}` })).status, 403);
    assert.equal((await (await post({ cookie: signin.headers.get("set-cookie")!.split(";")[0] })).json()).fields[0].name, "Games");
    const report = (h: Record<string, string>, to: string) => fetch(base + "/api/company", { method: "POST", headers: { "content-type": "application/json", origin: base, ...h }, body: JSON.stringify({ reporting: to }) });
    assert.equal((await report({ authorization: `Bearer ${agent.secret}` }, "navigator")).status, 403);   // E-95
    assert.equal((await (await report({ cookie: signin.headers.get("set-cookie")!.split(";")[0] }, "navigator")).json()).reporting.engineers, "navigator");
    assert.equal((await report({ cookie: signin.headers.get("set-cookie")!.split(";")[0] }, "everyone")).status, 400);
  } finally { server.close(); server.closeAllConnections(); }
});

test("E-95: an engineer reports to its Conductor, or the Navigator as set; a Field with no Conductor to the Navigator", () => {
  const role = (l: string) => (l === "audio" || l === "hub" ? "resolution-conductor" : "engineer");
  const by = (ls: ReturnType<typeof lines>) => Object.fromEntries(ls.map((l) => [l.report, `${l.manager} ${l.group}`]));
  const c = by(lines(role, "conductor", null));
  assert.equal(c.game, "audio CONDUCTORS");
  assert.equal(c.audio, "navigator NAVIGATORS");
  assert.equal(c.app, "navigator NAVIGATORS");          // Companions has no Conductor yet
  assert.equal(c.ops, "hub CONDUCTORS");
  assert.equal(c.cadence, undefined);
  const n = by(lines(role, "navigator", 7));
  assert.equal(n.game, "navigator NAVIGATORS");
  assert.equal(n.cadence, "navigator NAVIGATORS");
  assert.equal(lines(role, "conductor", null).length, LANES.length - LATER.length);
  const file = join(mkdtempSync(join(tmpdir(), "eud-rep-")), "reporting.json"), r = new Reporting(file);
  assert.equal(r.engineers, "conductor");
  r.set("navigator");
  assert.equal(new Reporting(file).engineers, "navigator");
  assert.throws(() => r.set("ceo"));
});

// THE ORG (2026-12-17): MANIFOLD > band > Field > lane
test("the org: bands and Fields added, renamed, removed; a lane moved, described, linked; kept", () => {
  const file = join(mkdtempSync(join(tmpdir(), "eud-org-")), "fields.json"), f = new Fields(file);
  assert.deepEqual(f.bands().map((b) => [b.name, b.fields]), [["Engineering", 3], ["Design", 0], ["Product", 0]]);
  f.act({ do: "band-add", name: "Sales", about: "who it reaches" });
  f.act({ do: "band-edit", band: "band-4", name: "Reach", about: "" });
  f.act({ do: "field-add", band: "band-2", name: "Studio", about: "pictures" });
  f.act({ do: "lane-move", lane: "art", field: "field-4" });
  f.act({ do: "lane-edit", lane: "art", about: "every sprite", session: "https://claude.ai/code/session_01abc" });
  f.act({ do: "lane-add", field: "field-4", lane: "Motion", about: "animation" });
  const again = new Fields(file), studio = again.view().find((x) => x.id === "field-4")!;
  assert.deepEqual([studio.band, studio.lanes, studio.planned], ["band-2", ["art"], [{ lane: "motion", about: "animation" }]]);
  assert.deepEqual(again.note("art"), { title: "", role: "", about: "every sprite", session: "https://claude.ai/code/session_01abc", worker: "claude", temp: 0, daemon: 0, hours: null, fermata: false, limit: null, reports: "" });
  assert.equal(again.bands().find((b) => b.id === "band-4")!.name, "Reach");
  assert.deepEqual(again.view().flatMap((x) => x.lanes).sort(), LANES.filter((l) => !LATER.includes(l)).sort());   // still: every lane in exactly one Field
  for (const b of [{ do: "band-remove", band: "band-2" },                          // it has a Field
                   { do: "field-remove", field: "field-4" },                       // it has lanes
                   { do: "lane-remove", lane: "nope" },                             // a harnessed lane is moved, never removed
                   { do: "lane-add", field: "field-4", lane: "game" }, { do: "lane-add", field: "field-4", lane: "motion" }, { do: "lane-add", field: "field-4", lane: "9x" },
                   { do: "lane-edit", lane: "art", session: "https://example.com/x" }, { do: "lane-move", lane: "nobody", field: "field-1" },
                   { do: "field-add", band: "band-9", name: "x" }, { do: "band-add", name: "design" }, { do: "nothing" }])
    assert.throws(() => again.act(b), JSON.stringify(b));
  again.act({ do: "lane-remove", lane: "motion" }); again.act({ do: "lane-move", lane: "art", field: "field-1" });
  again.act({ do: "field-remove", field: "field-4" }); again.act({ do: "band-remove", band: "band-4" });
  assert.deepEqual(new Fields(file).bands().map((b) => b.id), ["band-1", "band-2", "band-3"]);
});

test("the org: E-59's file is read as it was, and a file that lost a lane gets it back", () => {
  const dir = mkdtempSync(join(tmpdir(), "eud-org-")), old = join(dir, "old.json"), lost = join(dir, "lost.json");
  writeFileSync(old, JSON.stringify({ "field-2": { name: "Friends", about: "y" } }));
  assert.deepEqual(new Fields(old).view().map((x) => [x.name, x.band]), [["Worlds", "band-1"], ["Friends", "band-1"], ["Platform", "band-1"]]);
  writeFileSync(lost, JSON.stringify({ v: 2, bands: [{ id: "band-1", name: "Eng", about: "" }], fields: [{ id: "field-7", name: "All", about: "", band: "band-x", lanes: ["game", "game", "nope"], planned: [] }], notes: {} }));
  const v = new Fields(lost).view();
  assert.deepEqual(v.flatMap((x) => x.lanes).sort(), LANES.filter((l) => !LATER.includes(l)).sort());
  assert.equal(v[0].band, "band-1");
});

test("the org over HTTP: an admin changes it and reads it whole; a lane's agent cannot", async () => {
  const dir = mkdtempSync(join(tmpdir(), "eud-org-http-"));
  writeFileSync(join(dir, "cards.json"), JSON.stringify({ type_colours: {}, cards: {} }));
  const accounts = new Accounts(null, 1 << 10);
  await accounts.open();
  const server = makeServer({ accounts, avatars: new Avatars(join(dir, "cards.json"), dir), web: dir, fields: new Fields(), reporting: new Reporting(), log: () => {} });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const admin = accounts.byName("admin")!;
  delete admin.mustChange; delete admin.firstPassword;
  const agent = await accounts.make(admin, "art", "agent", false, null);
  try {
    const signin = await fetch(base + "/api/signin", { method: "POST", headers: { "content-type": "application/json", origin: base }, body: JSON.stringify({ name: "admin", password: "admin" }) });
    const cookie = signin.headers.get("set-cookie")!.split(";")[0];
    const post = (h: Record<string, string>, b: unknown) => fetch(base + "/api/company", { method: "POST", headers: { "content-type": "application/json", origin: base, ...h }, body: JSON.stringify(b) });
    assert.equal((await post({ authorization: `Bearer ${agent.secret}` }, { do: "band-add", name: "x" })).status, 403);
    assert.equal((await post({ cookie }, { do: "field-add", band: "band-2", name: "Studio", about: "" })).status, 200);
    const moved = await (await post({ cookie }, { do: "lane-move", lane: "art", field: "field-4" })).json();
    const design = moved.org.bands.find((b: { id: string }) => b.id === "band-2");
    assert.deepEqual([moved.org.company, design.fields[0].name, design.fields[0].lanes.map((l: { lane: string }) => l.lane)], ["MANIFOLD", "Studio", ["art"]]);
    assert.equal(design.fields[0].lanes[0].account, agent.account.id);
    assert.equal((await post({ cookie }, { do: "band-remove", band: "band-2" })).status, 409);
    const read = await (await fetch(base + "/api/company", { headers: { cookie } })).json();
    assert.deepEqual(read.bands.map((b: { fields: number }) => b.fields), [3, 1, 0]);
  } finally { server.close(); }
});

test("E-120, E-121: icons, and a seat's name, role and worker; a provider in use is kept", () => {
  const file = join(mkdtempSync(join(tmpdir(), "eud-seat-")), "fields.json"), f = new Fields(file);
  assert.ok(f.bands().every((b) => b.icon) && f.view().every((x) => x.icon));
  f.act({ do: "field-edit", field: "field-1", name: "Worlds", about: "", icon: "\u{1F468}\u200D\u{1F680}" });   // one sign, however many code points
  f.act({ do: "field-edit", field: "field-1", name: "Worlds", about: "" });                                       // unsaid: kept
  assert.equal(f.view()[0].icon, "\u{1F468}\u200D\u{1F680}");
  f.act({ do: "provider-add", name: "House model", url: "http://100.80.1.2:8000/v1", model: "qwen" });
  f.act({ do: "lane-edit", lane: "art", title: "The Painter", role: "Sprite artist", about: "every sprite", worker: "provider-1" });
  f.act({ do: "lane-edit", lane: "art", about: "maps too" });
  const again = new Fields(file);
  assert.deepEqual(again.note("art"), { title: "The Painter", role: "Sprite artist", about: "maps too", session: "", worker: "provider-1", temp: 0, daemon: 0, hours: null, fermata: false, limit: null, reports: "" });
  assert.deepEqual(again.workers().map((w) => [w.id, w.runs]), [["claude", true], ["tiiny", false], ["provider-1", false]]);
  for (const b of [{ do: "field-edit", field: "field-1", name: "Worlds", icon: "two" }, { do: "lane-edit", lane: "art", worker: "provider-9" }, { do: "provider-remove", provider: "provider-1" },
                   { do: "provider-add", name: "x", url: "http://example.com/v1" }, { do: "provider-add", name: "x", url: "https://u:p@example.com" }, { do: "provider-add", name: "x", url: "https://example.com/?key=1" },
                   { do: "provider-add", name: "house model", url: "https://example.com/v1" }])
    assert.throws(() => again.act(b), JSON.stringify(b));
  again.act({ do: "lane-edit", lane: "art", about: "", worker: "claude" }); again.act({ do: "provider-remove", provider: "provider-1" });
  assert.deepEqual(new Fields(file).providers(), []);
});
