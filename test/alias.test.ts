// E-128: ALIAS -- a second name that signs in too and is the one shown, over records kept by the first; and an observer writes nothing in DAEBOOK or the school.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { px, type Db } from "../src/praxis.ts";
import { outward } from "../src/alias.ts";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { Daebook } from "../src/daebook.ts";
import { readHouse, School } from "../src/school.ts";
import { makeServer } from "../src/server.ts";
import { Social } from "../src/social.ts";

const PW = "a good long secret";
let site: Server, base = "", accounts: Accounts, social: Social, school: School;
const cookies: Record<string, string> = {}, db = () => new DatabaseSync(":memory:");
async function call(who: string | null, method: string, path: string, body?: unknown, more: Record<string, string> = {}) {
  const r = await fetch(base + path, { method, headers: { Origin: base, ...(who ? { Cookie: `eudaimonia=${encodeURIComponent(cookies[who])}` } : {}), ...more,
    ...(body === undefined ? {} : { "Content-Type": "application/json" }) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const s = await r.text();
  let b: any = s; try { b = JSON.parse(s); } catch { /* a page */ }
  return { status: r.status, body: b, text: s };
}
const called = (w: string) => (w.startsWith("person:") ? accounts.aliases().shown.get(w.slice(7)) ?? null : null);

before(async () => {
  const dir = mkdtempSync(join(tmpdir(), "eudaimonia-alias-"));
  writeFileSync(join(dir, "cards.json"), JSON.stringify({ type_colours: {}, cards: {} }));
  accounts = new Accounts(null, 1 << 10);
  await accounts.open();
  cookies.boss = (await accounts.changePassword(accounts.byName("admin")!, "admin", PW)).session;
  for (const [name, level] of [["wren", "contributor"], ["watcher", "observer"]]) {
    await accounts.register(name, PW);
    accounts.approve(accounts.byName("admin")!, accounts.waiting()[0].id, level);
    cookies[name] = (await accounts.signIn(name, PW, false)).session;
  }
  social = new Social(new px.Praxis(db() as unknown as Db, { actor: "eudaimonia" }), { names: called });
  school = new School(new px.Praxis(db() as unknown as Db, { actor: "eudaimonia" }), readHouse(join(import.meta.dirname, "../school/house.json")), { called });
  site = makeServer({ accounts, social, school, daebook: new Daebook({ db: db(), social }), avatars: new Avatars(join(dir, "cards.json"), dir), web: join(import.meta.dirname, "../web") } as any);
  await new Promise<void>((r) => site.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(site.address() as AddressInfo).port}`;
});
after(async () => { site.closeAllConnections(); await new Promise((r) => site.close(r)); });

test("an alias signs in to the same account, beside its name, and is what they are called", async () => {
  assert.equal((await call("boss", "POST", "/api/social", { do: "post", words: "made before the alias" })).status, 200);
  const r = await call("boss", "POST", "/api/alias", { alias: "Skylark" });
  assert.deepEqual([r.status, r.body.account.name, r.body.account.login, r.body.account.alias], [200, "skylark", "admin", "skylark"]);
  const ids = new Set<string>();
  for (const name of ["admin", "skylark", "SKYLARK"]) {
    const s = await call(null, "POST", "/api/signin", { name, password: PW });
    assert.deepEqual([s.status, s.body.account.name, s.body.account.admin], [200, "skylark", true], name);
    ids.add(s.body.account.id);
  }
  assert.equal(ids.size, 1);
  const app = await call(null, "POST", "/api/apps/signin", { name: "skylark", password: PW, app: "daebook" });
  assert.deepEqual([app.status, app.body.account.name], [200, "skylark"]);
});

test("a name and an alias are each taken by the other, whoever asks", async () => {
  for (const alias of ["watcher", "skylark", "claude", "guest", "game"]) assert.equal((await call("wren", "POST", "/api/alias", { alias })).status, 409, alias);
  assert.equal(await accounts.register("skylark", PW), false);
  assert.equal(accounts.registerDaemon("skylark", null).kept, false);
  await assert.rejects(accounts.make(accounts.byName("admin")!, "skylark", "person"), /already an account/);
  await accounts.register("patient", PW);
  assert.equal((await call("wren", "POST", "/api/alias", { alias: "patient" })).status, 409, "a name that waits");
  assert.equal((await call("wren", "POST", "/api/alias", { alias: "no spaces" })).status, 400);
  const v = (await call(null, "POST", "/api/daebook/visitor", {})).body, h = { "X-Daebook-Visitor": v.token };
  assert.equal((await call(null, "POST", "/api/daebook", { do: "rename", handle: "skylark" }, h)).status, 409, "a visitor's handle");
  assert.equal((await call("wren", "POST", "/api/alias", { alias: v.handle })).status, 409, "and the other way");
});

test("what was made stays theirs, is kept by the name and shown by the alias, old and new", async () => {
  assert.equal((await call("boss", "POST", "/api/social", { do: "post", words: "made after it" })).status, 200);
  const seen = (await call("wren", "GET", "/api/social")), posts = seen.body.social.posts;
  assert.deepEqual(posts.map((p: any) => p.by), ["person:skylark", "person:skylark"]);
  assert.ok(!seen.text.includes("person:admin") && !seen.text.includes('"admin"'), "the sign-in name is nowhere in it");
  assert.equal(seen.body.social.profiles.find((p: any) => p.who === "person:skylark").handle, "skylark");
  assert.deepEqual(social.view("person:wren").posts.map((p) => p.by), ["person:admin", "person:admin"]);
  // and a page may ask by what it was shown
  assert.equal((await call("wren", "GET", "/api/social?by=person:skylark")).body.social.posts.length, 2);
  assert.equal((await call("wren", "POST", "/api/social", { do: "befriend", to: "person:skylark" })).status, 200);
  assert.ok(social.view("person:admin").friends.some((f) => f.to === "person:admin" && f.from === "person:wren"));
  assert.equal((await call("boss", "GET", "/api/daebook/me")).body.me.handle, "skylark");
});

test("a visitor of DAEBOOK never reads the sign-in name", async () => {
  const v = (await call(null, "POST", "/api/daebook/visitor", {})).body, h = { "X-Daebook-Visitor": v.token };
  const feed = await call(null, "GET", "/api/daebook/feed", undefined, h);
  assert.equal(feed.status, 200);
  assert.ok(!/person:admin|"admin"/.test(feed.text));
});

test("a certificate is in the alias", () => {
  school.enrol({ who: "person:admin" });
  const c = (school as any).shownCert({ number: 1, fields: { learner: "person:admin", course: "c", mark: 90, letter: "A", teacher: "t", day: "d" } });
  assert.equal(c.learner, "@skylark");
});

test("an admin sees both names, may take one back, and nobody picks another's", async () => {
  assert.equal((await call("wren", "POST", "/api/alias", { alias: "plover" })).status, 200);
  const rows = (await call("boss", "GET", "/api/accounts")).body.accounts, wren = rows.find((a: any) => a.name === "wren");
  assert.equal(wren.alias, "plover");
  assert.throws(() => accounts.setAlias(accounts.byName("admin")!, wren.id, "other"), /own person/);
  assert.throws(() => accounts.setAlias(accounts.byName("wren")!, accounts.byName("admin")!.id, null), /Only an admin/);
  assert.equal((await call("boss", "POST", `/api/accounts/${wren.id}`, { action: "unalias" })).status, 200);
  assert.equal(accounts.byName("plover"), null);
  assert.equal((await call("wren", "POST", "/api/alias", { alias: "plover" })).status, 200, "free again");
  assert.equal((await call("wren", "POST", "/api/alias", { alias: null })).body.account.name, "wren");
});

test("an observer writes nothing in DAEBOOK or CALLOW SCHOOL, and still reads both, blocks, and deletes their account from an app", async () => {
  for (const b of [{ do: "post", words: "hello" }, { do: "follow", whom: "lane:game" }]) assert.equal((await call("watcher", "POST", "/api/daebook", b)).status, 403, b.do);
  assert.equal((await call("watcher", "POST", "/api/school", { do: "enrol" })).status, 403);
  assert.notEqual((await call("watcher", "POST", "/api/daebook", { do: "block", whom: "person:wren" })).status, 403);
  for (const p of ["/api/daebook/me", "/api/daebook/feed", "/api/school"]) assert.equal((await call("watcher", "GET", p)).status, 200, p);
  assert.equal((await call("wren", "POST", "/api/daebook", { do: "post", words: "a contributor writes" })).status, 200);
  const token = (await call(null, "POST", "/api/apps/signin", { name: "watcher", password: PW, app: "daebook" })).body.token;
  assert.equal((await call(null, "POST", "/api/apps/delete-account", { password: PW }, { Authorization: `Bearer ${token}` })).status, 200);
});

test("who holds a block is said by the alias too, and other refusals are left alone", () => {
  const out = outward({ shown: new Map([["admin", "skylark"]]), real: new Map() });
  assert.equal(JSON.stringify({ error: "admin is writing in that block." }, out), '{"error":"skylark is writing in that block."}');
  assert.equal(JSON.stringify({ error: "Only an admin can do that.", level: "admin" }, out), '{"error":"Only an admin can do that.","level":"admin"}');
});
