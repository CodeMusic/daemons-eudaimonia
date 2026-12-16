// E-102: LATENT cycles in credit -- two to start, March and September planned; a call spends one, takes the next planned
// one off, and stands as "the next cycle" a while; an admin calls, a lane reads.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { Latent } from "../src/latent.ts";
import { makeServer } from "../src/server.ts";
import { writeFileSync } from "node:fs";

const at = (s: string) => () => Date.parse(s);

test("credit, the planned months, and a call", () => {
  const file = join(mkdtempSync(join(tmpdir(), "eud-lat-")), "latent.json");
  const l = new Latent(file, at("2026-12-13T12:00:00Z"));
  assert.deepEqual([l.view().credit, l.view().planned, l.view().next, l.view().called], [2, ["March 2027", "September 2027"], "March 2027", null]);
  const v = l.call("admin", "  the daemons  have ideas ");
  assert.deepEqual([v.credit, v.next, v.called?.why, v.planned], [1, "the next cycle", "the daemons have ideas", ["September 2027", "March 2028"]]);
  assert.throws(() => l.call("admin", ""), /LATENT already/);
  const later = new Latent(file, at("2027-01-20T12:00:00Z"));                 // kept, and no longer the next cycle a month on
  assert.deepEqual([later.view().credit, later.view().next], [1, "September 2027"]);
  later.call("admin", "");
  const spent = new Latent(file, at("2027-03-01T12:00:00Z"));
  assert.deepEqual([spent.view().credit, spent.view().next], [0, "March 2028"]);
  assert.throws(() => spent.call("admin", ""), /No LATENT cycle is left/);
  assert.throws(() => new Latent(null).call("admin", "x".repeat(301)), /300 letters/);
  const uncalled = new Latent(null, at("2027-10-01T12:00:00Z"));          // March and September came uncalled: both spent
  assert.deepEqual([uncalled.view().credit, uncalled.view().planned], [0, ["March 2028", "September 2028"]]);
  assert.equal(new Latent(null, at("2027-04-01T12:00:00Z")).view().credit, 1);
});

test("over HTTP: anyone signed in reads it, an admin calls it, a lane reads it by its key", async () => {
  const dir = mkdtempSync(join(tmpdir(), "eud-lat-web-"));
  writeFileSync(join(dir, "cards.json"), JSON.stringify({ type_colours: {}, cards: {} }));
  const accounts = new Accounts(null, 1 << 10);
  await accounts.open();
  const admin = accounts.byName("admin")!;
  delete admin.mustChange; delete admin.firstPassword;
  const agent = await accounts.make(admin, "game", "agent");
  const server = makeServer({ accounts, avatars: new Avatars(join(dir, "cards.json"), dir), web: dir, latent: new Latent(null), laneOf: async (k) => (k === "ops-key" ? "ops" : null), log: () => {} });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const cookie = (await fetch(base + "/api/signin", { method: "POST", headers: { "content-type": "application/json", origin: base }, body: JSON.stringify({ name: "admin", password: "admin" }) }))
    .headers.get("set-cookie")!.split(";")[0];
  const post = (p: string, b: object, h: Record<string, string>) => fetch(base + p, { method: "POST", headers: { "content-type": "application/json", origin: base, ...h }, body: JSON.stringify(b) });
  try {
    assert.equal((await fetch(base + "/api/latent")).status, 401);
    assert.equal((await (await fetch(base + "/api/latent", { headers: { authorization: `Bearer ${agent.secret}` } })).json()).credit, 2);
    assert.equal((await post("/api/latent/call", {}, { authorization: `Bearer ${agent.secret}` })).status, 403);
    assert.equal((await (await post("/api/latent/call", { why: "ideas" }, { cookie })).json()).credit, 1);
    assert.equal((await post("/api/latent/call", {}, { cookie })).status, 409);
    assert.equal((await (await fetch(base + "/api/latent", { headers: { "x-redmine-key": "ops-key" } })).json()).next, "the next cycle");
    assert.equal((await fetch(base + "/api/latent", { headers: { "x-redmine-key": "nobody" } })).status, 403);
  } finally { server.close(); }
});
