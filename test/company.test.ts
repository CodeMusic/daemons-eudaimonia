// E-59's stub: every lane is in exactly one Field, a Field has two lanes or more, and only an admin sees THE COMPANY.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { company, FIELDS } from "../src/company.ts";
import { LANES } from "../src/redmine.ts";
import { makeServer } from "../src/server.ts";

test("every lane is in exactly one Field, and every Field has more than one", () => {
  assert.deepEqual(FIELDS.flatMap((f) => f.lanes).sort(), [...LANES].sort());
  for (const f of FIELDS) assert.ok(f.lanes.length > 1, f.name);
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
  const server = makeServer({ accounts, avatars: new Avatars(join(dir, "cards.json"), dir), web: dir, log: () => {} });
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
  } finally { server.close(); server.closeAllConnections(); }
});
