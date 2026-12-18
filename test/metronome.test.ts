// E-57: THE METRONOME's choices -- kept, refused when they are not choices, and the fewest woken when unreadable.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { MetronomeChoices } from "../src/metronome.ts";
import { makeServer } from "../src/server.ts";

const at = () => join(mkdtempSync(join(tmpdir(), "eud-metronome-")), "deep", "metronome.json");

test("a new install's, then what is chosen", () => {
  const f = at(), m = new MetronomeChoices(f);
  assert.deepEqual(m.view(), { lanes: "desk", after: "ops-builds", merge: "me", tickets: [] });
  m.set({ lanes: "manual", after: "earned" });
  m.set({ ticket: "T-1", on: true }); m.set({ ticket: "T-1", on: true }); m.set({ ticket: "E-2", on: true });
  assert.deepEqual(new MetronomeChoices(f).view(), { lanes: "manual", after: "earned", merge: "me", tickets: ["T-1", "E-2"] });
  assert.deepEqual(m.set({ ticket: "T-1", on: false }).tickets, ["E-2"]);
  assert.equal(m.set({ merge: "auto" }).merge, "auto");
  for (const b of [{ merge: "yes" }, { lanes: "all" }, { after: "" }, { ticket: "X" , on: true }, { ticket: "T-1" }]) assert.throws(() => m.set(b));
  for (const bad of ["{", "null", '{"lanes":"everything","tickets":"T-1"}']) {
    writeFileSync(f, bad);
    assert.deepEqual(m.view(), { lanes: "manual", after: "by-hand", merge: "me", tickets: [] }, bad);
  }
});

test("over HTTP: a lane reads them by its key and writes nothing; an admin chooses", async () => {
  const web = mkdtempSync(join(tmpdir(), "eud-metronome-web-"));
  writeFileSync(join(web, "cards.json"), JSON.stringify({ type_colours: {}, cards: {} }));
  const accounts = new Accounts(null, 1 << 10);
  await accounts.open();
  const server = makeServer({ accounts, avatars: new Avatars(join(web, "cards.json"), web), web, metronome: new MetronomeChoices(at()),
                              laneOf: async (k) => (k === "ops-key" ? "ops" : null), log: () => {} });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`, admin = accounts.byName("admin")!;
  delete admin.mustChange; delete admin.firstPassword;
  const go = (method: string, h: Record<string, string>, b?: unknown) => fetch(base + "/api/metronome", { method, headers: { "content-type": "application/json", origin: base, ...h }, body: b ? JSON.stringify(b) : undefined });
  try {
    assert.equal((await go("GET", {})).status, 401);
    assert.equal((await go("GET", { "x-redmine-key": "no" })).status, 403);
    assert.equal((await (await go("GET", { "x-redmine-key": "ops-key" })).json()).lanes, "desk");
    for (const b of [{ lanes: "every" }, { merge: "auto" }]) assert.equal((await go("POST", { "x-redmine-key": "ops-key" }, b)).status, 403);
    const { secret } = await accounts.make(admin, "game", "agent");
    assert.equal((await go("POST", { authorization: `Bearer ${secret}` }, { merge: "auto" })).status, 403, "T-896: no agent turns on AUTO MERGE");
    const s = await fetch(base + "/api/signin", { method: "POST", headers: { "content-type": "application/json", origin: base }, body: JSON.stringify({ name: "admin", password: "admin" }) });
    const cookie = s.headers.get("set-cookie")!.split(";")[0];
    assert.equal((await (await go("POST", { cookie }, { lanes: "every" })).json()).lanes, "every");
    assert.equal((await (await go("GET", { "x-redmine-key": "ops-key" })).json()).lanes, "every");
  } finally { server.close(); server.closeAllConnections(); }
});
