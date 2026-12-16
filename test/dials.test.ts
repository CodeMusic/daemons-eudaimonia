// T-786: THE DIALS -- a value is the last turn's, or where it starts; what a dial may not be is refused; who sees, who turns.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { Dials, shape } from "../src/dials.ts";
import { makeServer } from "../src/server.ts";

const LIST = { dials: [
  { id: "revolution", group: "Rhythm", name: "Shape", kind: "shape", start: "F2 F2 H2", when: "revolution" },
  { id: "retros", group: "Ceremonies", name: "Retros", kind: "choice", start: "cycle", choices: [["cycle", "Every"], ["revolution", "One"]], when: "cycle", byField: true },
  { id: "hands", group: "Daemons", name: "Hands", kind: "number", start: 4, min: 1, max: 6, when: "cycle" }] };
function made() {
  const dir = mkdtempSync(join(tmpdir(), "eud-dials-")), list = join(dir, "list.json"), file = join(dir, "deep", "dials.json");
  writeFileSync(list, JSON.stringify(LIST));
  return { list, file, dials: new Dials(list, file, () => Date.parse("2026-12-07T12:00:00Z")) };
}
const value = (d: Dials, id: string) => d.view().find((x) => x.id === id)!.value;

test("a Revolution's shape is six weeks, never more Horizon than Forward", () => {
  for (const s of ["F2 F2 H2", "f1 f1 h1  f1 f1 h1", "F1 H2 F2 H1"]) assert.equal(shape(s), s.toUpperCase().replace(/\s+/g, " "));
  for (const s of ["", "F2 F2", "F3 F3", "H2 H2 F2", "F2 F2 F2", "F2 F2 H2 F1", "FFH", null]) assert.throws(() => shape(s), String(s));
});

test("a dial starts where it starts, and keeps each turn: what it was, who and why", () => {
  const { dials, list, file } = made();
  assert.equal(value(dials, "hands"), 4);
  dials.turn({ dial: "hands", to: 3, why: " fewer voices " }, "ana");
  dials.turn({ dial: "hands", to: 3 }, "ana");   // already there: no turn
  const again = new Dials(list, file).view().find((x) => x.id === "hands")!;
  assert.deepEqual([again.value, again.turns], [3, [{ from: 4, to: 3, by: "ana", why: "fewer voices", at: "2026-12-07T12:00:00.000Z" }]]);
  for (const b of [{ dial: "hands", to: 9 }, { dial: "hands", to: "3" }, { dial: "hands", to: 2.5 }, { dial: "retros", to: "never" }, { dial: "none", to: 1 }, {}])
    assert.throws(() => dials.turn(b, "ana"), JSON.stringify(b));
  writeFileSync(list, JSON.stringify({ dials: [{ ...LIST.dials[2], min: 4 }] }));   // the list no longer allows 3
  assert.equal(value(dials, "hands"), 4);
  for (const bad of ["{", "{}", "null"]) {   // unreadable: refused, and never written over
    writeFileSync(file, bad);
    assert.throws(() => dials.turn({ dial: "hands", to: 5 }, "ana"), /can't be read/);
    assert.equal(readFileSync(file, "utf8"), bad);
  }
});

test("6.3: a dial held by each Field reads the Field's value, the company's beside it; others are the company's alone", () => {
  const { dials } = made();
  assert.equal(dials.forField("retros", "revolution"), "revolution");
  assert.throws(() => dials.forField("retros", "never"), /one of/);
  assert.throws(() => dials.forField("hands", "3"), /company's/);
  assert.throws(() => dials.forField("nothing", "1"), /no dial/);
  const v = dials.view({ name: "Worlds", held: { retros: "revolution", hands: "2" } });
  const r = v.find((d) => d.id === "retros")!, h = v.find((d) => d.id === "hands")!;
  assert.deepEqual([r.value, r.company, r.heldBy], ["revolution", "cycle", "Worlds"]);
  assert.deepEqual([h.value, h.heldBy], [4, null], "a dial not held by each Field ignores a Field's value");
  assert.equal(dials.view({ name: "Worlds", held: { retros: "gone" } }).find((d) => d.id === "retros")!.value, "cycle", "a value no longer allowed falls back");
  assert.equal(dials.view().find((d) => d.id === "retros")!.heldBy, undefined);
});

test("over HTTP: a lane reads by its key, an admin turns, anyone else signed in looks", async () => {
  const web = mkdtempSync(join(tmpdir(), "eud-dials-web-"));
  writeFileSync(join(web, "cards.json"), JSON.stringify({ type_colours: {}, cards: {} }));
  const accounts = new Accounts(null, 1 << 10);
  await accounts.open();
  const server = makeServer({ accounts, avatars: new Avatars(join(web, "cards.json"), web), web: join(import.meta.dirname, "..", "web"), dials: made().dials,
                              laneOf: async (k) => (k === "ops-key" ? "ops" : null), log: () => {} });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`, admin = accounts.byName("admin")!, PW = "a good long secret";
  const adminIn = { cookie: `eudaimonia=${encodeURIComponent((await accounts.changePassword(admin, "admin", PW)).session)}` };
  const made2 = async (level: string) => {
    await accounts.register(`an-${level}`, PW);
    accounts.approve(admin, accounts.waiting()[0].id, level);
    return { cookie: `eudaimonia=${encodeURIComponent((await accounts.signIn(`an-${level}`, PW, false)).session)}` };
  };
  const contributor = await made2("contributor"), observer = await made2("observer");
  const go = (method: string, h: Record<string, string>, b?: unknown) => fetch(base + "/api/dials", { method, headers: { "content-type": "application/json", origin: base, ...h }, body: b ? JSON.stringify(b) : undefined });
  const turn = { dial: "retros", to: "revolution" };
  try {
    assert.equal((await go("GET", {})).status, 401);
    for (const h of [contributor, observer, adminIn, { "x-redmine-key": "ops-key" }]) assert.equal((await go("GET", h)).status, 200);
    assert.equal((await go("GET", { "x-redmine-key": "another" })).status, 403);
    const forField = (q: string) => fetch(base + "/api/dials?field=" + q, { headers: { "x-redmine-key": "ops-key" } });
    assert.equal((await (await forField("Worlds")).json()).dials[1].heldBy, null, "no COMMONS here: the company's value");
    assert.equal((await forField("nowhere")).status, 404);
    for (const h of [contributor, observer, { "x-redmine-key": "ops-key" }]) assert.equal((await go("POST", h, turn)).status, 403);
    const r = await go("POST", adminIn, turn);
    assert.equal(r.status, 200);
    assert.equal((await r.json()).dials[1].value, "revolution");
    assert.equal((await fetch(base + "/dials")).status, 200);
  } finally { server.closeAllConnections(); await new Promise((r) => server.close(r)); }
});
