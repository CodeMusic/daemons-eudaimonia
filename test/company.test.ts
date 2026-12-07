// E-59: every lane is in exactly one Field, a Field has two lanes or more, and only an admin sees THE COMPANY.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { company, FIELDS, Fields } from "../src/company.ts";
import { LANES } from "../src/redmine.ts";
import { makeServer } from "../src/server.ts";

test("every lane is in exactly one Field, and every Field has more than one", () => {
  assert.deepEqual(FIELDS.flatMap((f) => f.lanes).sort(), [...LANES].sort());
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
  const server = makeServer({ accounts, avatars: new Avatars(join(dir, "cards.json"), dir), web: dir, fields: new Fields(), log: () => {} });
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
  } finally { server.close(); server.closeAllConnections(); }
});
