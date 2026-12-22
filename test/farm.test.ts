// THE FARM (E-144): its name, its colours, and a person's own names: who may set them, what is refused, and who is told.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { COLOURS, contrast, Farm } from "../src/farm.ts";
import { Fields } from "../src/company.ts";
import { makeServer } from "../src/server.ts";

const WEB = join(import.meta.dirname, "..", "web");
test("the farm is kept, each part checked before any is", () => {
  const file = join(mkdtempSync(join(tmpdir(), "farm-")), "farm.json"), f = new Farm(file);
  assert.equal(f.view().name, "", "E-156: no name made up for it"); assert.equal(f.css(), "", "the site's own colours need no sheet");
  f.set({ name: "  The  Long Acre Manifold ", since: "2026", colours: { accent: "#A8D8FF" } });
  assert.deepEqual([f.view().name, f.view().since, f.view().colours], ["The Long Acre", "2026", { ...COLOURS, accent: "#a8d8ff" }]);
  assert.deepEqual(new Farm(file).view(), f.view()); assert.equal(statSync(file).mode & 0o777, 0o600);
  for (const b of [{ name: "x".repeat(41) }, { about: "<b>" }, { colours: { accent: "red" } }, { colours: { accent: "#fff;}body{" } }, { colours: { ok: "#202020" } }, { colours: { bad: "#7a1010" } }, { colours: null }]) assert.throws(() => f.set({ since: "1999", ...b }), JSON.stringify(b));
  assert.equal(f.view().since, "2026", "nothing of a refused change is kept");
  assert.equal(f.set({ name: "" }).name, "", "a farm may have no name");
  writeFileSync(file, "broken"); assert.equal(new Farm(file).view().name, "");
});
test("the site's first colours pass its own check, and only what differs is said", () => {
  const f = new Farm(); f.set({ colours: COLOURS }); assert.equal(f.css(), "");
  assert.equal(f.set({ colours: { bad: "#ff9b80" } }).colours.accent, COLOURS.accent); assert.equal(f.css(), ":root:root { --bad: #ff9b80; }\n");
  assert.ok(Math.abs(contrast("#000000", "#ffffff") - 21) < .01);
  assert.match(readFileSync(join(WEB, "bar.css"), "utf8"), /^\/\*[\s\S]*?\*\/\s*(@import url\("\/[a-z]+\.css"\);\s*)*@import url\("\/farm\.css"\);/, "an import below a rule is dropped");
});

test("over HTTP: an admin sets the farm; anyone's page takes its colours; first and last names go no further than the admins", async () => {
  const accounts = new Accounts(null, 1 << 10), farm = new Farm();
  const server = makeServer({ accounts, avatars: new Avatars("/nowhere", "/nowhere"), web: WEB, engine: "t", log: () => {}, fields: new Fields(), farm } as any);
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const jar: Record<string, string> = {};
  const call = async (who: string, method: string, path: string, body?: unknown) => {
    const r = await fetch(base + path, { method, headers: { "content-type": "application/json", origin: base, ...(jar[who] ? { cookie: jar[who] } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    const c = r.headers.get("set-cookie"); if (c) jar[who] = c.split(";")[0];
    const t = await r.text(); return { status: r.status, text: t, body: t.startsWith("{") ? JSON.parse(t) : null };
  };
  try {
    await accounts.open();
    await call("admin", "POST", "/api/signin", { name: "admin", password: "admin" });
    await call("admin", "POST", "/api/password", { old: "admin", new: "a-long-one-for-tests" });
    const made = await call("admin", "POST", "/api/accounts", { name: "wren", kind: "person" });
    await call("wren", "POST", "/api/signin", { name: "wren", password: made.body.secret });
    await call("wren", "POST", "/api/password", { old: made.body.secret, new: "another-long-one-here" });
    const set = await call("admin", "POST", "/api/company", { farm: { name: "Orchard", colours: { accent: "#a8d8ff" } } });
    assert.equal(set.status, 200); assert.equal(set.body.farm.colours.accent, "#a8d8ff");
    assert.equal((await call("wren", "POST", "/api/company", { farm: { name: "mine" } })).status, 403);
    assert.equal((await call("admin", "POST", "/api/company", { farm: { colours: { accent: "#222222" } } })).status, 400);
    const css = await call("nobody", "GET", "/farm.css"); assert.equal(css.text, ":root:root { --accent: #a8d8ff; }\n");
    assert.equal((await call("admin", "POST", "/api/names", { first: " Ada ", last: "Farmer" })).body.account.names.first, "Ada");
    const v = (await call("admin", "GET", "/api/company")).body;
    assert.deepEqual([v.you.first, v.you.login, v.you.role, v.farm.name], ["Ada", "admin", "Stakeholder, the CEO", "Orchard"]);
    assert.deepEqual((await call("admin", "GET", "/api/me")).body.account.names, { first: "Ada", last: "Farmer" });
    assert.equal((await call("admin", "GET", "/api/accounts")).body.accounts.find((a: any) => a.name === "admin").names.last, "Farmer");
    for (const p of ["/api/me", "/api/accounts", "/api/company", "/api/social", "/api/directory"]) assert.doesNotMatch((await call("wren", "GET", p)).text, /Ada|"Farmer"/, p);
    assert.equal((await call("nobody", "POST", "/api/names", { first: "x" })).status, 401);
    assert.equal((await call("admin", "POST", "/api/names", { first: "<b>" })).status, 400);
    assert.equal((await call("admin", "POST", "/api/names", { first: "" })).body.account.names.last, "Farmer", "one is cleared without the other");
  } finally { server.close(); }
});
