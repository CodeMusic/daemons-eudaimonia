// THE MANIFOLD WORKSPACE (d-Suite stage 2): its tabs, HOME and one search are read from what the site keeps; the page and
// its API are for the signed in alone.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { makeServer } from "../src/server.ts";
import { home, search, TABS, tabsFor, unread } from "../src/workspace.ts";

test("tabs: only the built, MAIL the admin's, the Fields' only where there are Fields", () => {
  const ids = (v: { admin: boolean; fields: boolean }) => tabsFor(v).map((t) => t.id);
  assert.deepEqual(ids({ admin: true, fields: true }), ["mail", "chat", "meet", "praxis"]);
  assert.deepEqual(ids({ admin: false, fields: true }), ["chat", "meet", "praxis"]);
  assert.deepEqual(ids({ admin: true, fields: false }), ["meet", "praxis"]);
  assert.equal(new Set(TABS.map((t) => t.id)).size, TABS.length);
  for (const t of TABS) if (t.built) assert.ok(t.open?.startsWith("/"), t.id);
});

test("HOME: today's ceremonies, what is new newest first, a hash opens on THE DASHBOARD", () => {
  const fresh = (id: string, when: string, field?: string) => ({ id, cycle: "R1C3H", long: "Revolution 1, Cycle 3", covers: "", when, href: `#syncup=${id}`, ...(field ? { field } : {}) });
  const h = home({ now: new Date(2026, 11, 14, 12), waiting: 2, mail: null, items: [
    { kind: "syncups", name: "SYNCUPS", one: "SyncUp", fresh: [fresh("a", "2026-12-14T09:00:00", "WORLDS"), fresh("b", "2026-12-12T09:00:00")] },
    { kind: "showcases", name: "SHOWCASES", one: "ShowCase", fresh: [fresh("c", "2026-12-13T10:00:00")] },
  ] });
  assert.deepEqual(h.today.map((r) => r.title), ["WORLDS · Revolution 1, Cycle 3"]);
  assert.deepEqual(h.fresh.map((r) => r.what), ["SyncUp", "ShowCase", "SyncUp"]);
  assert.equal(h.fresh[0].href, "/dashboard#syncup=a");
  assert.equal(h.waiting, 2);
});

test("unread letters: a list waiting, or letters not read; anything else is not counted", () => {
  assert.equal(unread({ waiting: [1, 2] }), 2);
  assert.equal(unread({ letters: [{ read: true }, {}, { read: false }] }), 2);
  assert.equal(unread({ nope: 1 }), null);
  assert.equal(unread(null), null);
});

test("one search: every word found, a title first, and nothing for nothing", () => {
  const help = [{ id: "word-navigator", group: "WORDS" as const, title: "Navigator", page: "WORDS", text: "Leads a Field's roadmap.", source: "x" },
                { id: "hr", group: "SITE" as const, title: "HR", page: "HR", text: "A navigator's pay is kept here.", source: "x", open: "/dashboard#hr" }];
  const hits = search("navigator", help, [{ group: "SYNCUPS", title: "WORLDS", text: "SyncUp", href: "/dashboard#syncup=x" }]);
  assert.deepEqual(hits.map((h) => h.title), ["Navigator", "HR"]);
  assert.equal(hits[0].href, "/help#word-navigator");
  assert.equal(hits[1].href, "/dashboard#hr");
  assert.deepEqual(search("navigator nonsense", help), []);
  assert.deepEqual(search(" ", help), []);
});

test("/workspace/ and its API: the signed in alone", async () => {
  const dir = mkdtempSync(join(tmpdir(), "eud-ws-"));
  const accounts = new Accounts(join(dir, "accounts.json"));
  await accounts.open();
  const admin = accounts.byName("admin")!;
  delete admin.mustChange; delete admin.firstPassword;
  const server = makeServer({ accounts, avatars: new Avatars(join(dir, "cards.json"), join(dir, "DAEMONS")), web: join(import.meta.dirname, "..", "web"), log: () => {} });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    assert.equal((await fetch(base + "/workspace", { redirect: "manual" })).headers.get("location"), "/workspace/");
    const away = await fetch(base + "/workspace/", { redirect: "manual" });
    assert.deepEqual([away.status, away.headers.get("location")], [302, "/"]);
    assert.equal((await fetch(base + "/api/workspace/home")).status, 401);
    const cookie = (await fetch(base + "/api/signin", { method: "POST", headers: { "content-type": "application/json", origin: base }, body: JSON.stringify({ name: "admin", password: "admin" }) }))
      .headers.get("set-cookie")!.split(";")[0];
    const page = await fetch(base + "/workspace/", { headers: { cookie } });
    assert.equal(page.status, 200);
    assert.match(await page.text(), /workspace\.js/);
    const v = await (await fetch(base + "/api/workspace/home", { headers: { cookie } })).json();
    assert.deepEqual(v.tabs.map((t: { id: string }) => t.id), ["meet", "calendar", "praxis"]);   // CALENDAR is a view: always kept
    assert.deepEqual([v.home.today, v.home.fresh, v.home.waiting, v.home.mail], [[], [], null, null]);
    assert.deepEqual((await (await fetch(base + "/api/workspace/search?q=x", { headers: { cookie } })).json()).hits, []);
  } finally { server.closeAllConnections(); await new Promise<void>((r) => server.close(() => r())); }
});
