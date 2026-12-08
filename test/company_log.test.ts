// E-61: the company log -- a lane only asks, and as itself; the user rules; nothing that merges or publishes is granted
// before the locks (T-781); and who is on shift.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { AddressInfo } from "node:net";
import { px, type Db } from "../src/praxis.ts";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { CompanyLog, FORM } from "../src/company_log.ts";
import { makeServer } from "../src/server.ts";

const praxis = () => new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia" });
const fresh = (o = {}) => new CompanyLog(praxis(), o);
const U = "person:admin";
const state = (c: CompanyLog, l: string, r: string) => c.rungs(l).find((x) => x.rung === r)?.state;

test("the form is sound, and the space is made once and never offered to a replica", () => {
  assert.deepEqual(px.checkForm(FORM), []);
  const p = praxis();
  new CompanyLog(p).view("user"); new CompanyLog(p).view("user");
  assert.equal(p.spaces().length, 1);
  assert.deepEqual(p.missing({}, { reaches: ["home", "shared", "public"] }), []);
});

test("a rung: asked for, granted, used, kept, and taken back", () => {
  const c = fresh();
  assert.equal(c.holds("game", "open-tickets"), false);
  c.requestRung("game", "open-tickets", "I find bugs");
  assert.equal(c.holds("game", "open-tickets"), false, "asking is not holding");
  assert.throws(() => c.requestRung("game", "open-tickets", "again"), /already/);
  c.ruleRung(U, "game", "open-tickets", "granted");
  assert.equal(c.holds("game", "open-tickets"), true);
  assert.equal(c.holds("art", "open-tickets"), false, "each its own ladder");
  c.usedRung("game", "open-tickets", "opened T-1");
  assert.equal(state(c, "game", "open-tickets"), "used");
  c.ruleRung(U, "game", "open-tickets", "kept");
  c.ruleRung(U, "game", "open-tickets", "suspended");
  assert.equal(c.holds("game", "open-tickets"), false);
  assert.throws(() => c.requestRung("game", "open-tickets", "please"), /suspended/);
  c.ruleRung(U, "game", "open-tickets", "taken-back", "too many");
  assert.throws(() => c.ruleRung(U, "game", "open-tickets", "kept"), /can't become/);
  c.requestRung("game", "open-tickets", "I learned");
  assert.equal(state(c, "game", "open-tickets"), "requested");
  const e = c.view("user").entries.find((x) => x.kind === "RUNG")!;
  assert.deepEqual(e.history.map((h) => [h.by, h.to])[0], [U, "granted"]);
});

test("nothing that merges or publishes before the locks; one rung at a time, and none held above one lost", () => {
  const c = fresh();
  c.ruleRung(U, "game", "open-tickets", "granted");
  assert.throws(() => c.ruleRung(U, "game", "merge-own", "granted"), /locks/);
  c.ruleRung(U, "ops", "build", "granted");
  assert.throws(() => c.ruleRung(U, "ops", "release", "granted"), /locks/);
  const p = praxis(), open = new CompanyLog(p, { locked: true });
  assert.throws(() => open.ruleRung(U, "game", "merge-own", "granted"), /One rung at a time/);
  open.ruleRung(U, "game", "open-tickets", "granted");
  open.ruleRung(U, "game", "merge-own", "granted");
  assert.equal(open.holds("game", "merge-own"), true);
  assert.equal(new CompanyLog(p).holds("game", "merge-own"), false, "the locks gone, it is not held");
  open.ruleRung(U, "game", "open-tickets", "suspended");
  assert.equal(open.holds("game", "merge-own"), false);
  assert.throws(() => open.requestRung("game", "release", "x"), /not on this daemon's ladder/);
});

test("a Field has one Resolution Conductor, and losing the role loses its rungs", () => {
  const c = fresh();
  assert.equal(c.role("game"), "engineer");
  c.setRole(U, "game", "resolution-conductor");
  c.setRole(U, "app", "resolution-conductor");
  c.ruleRung(U, "game", "groom-field", "granted");
  assert.equal(c.holds("game", "groom-field"), true);
  c.setRole(U, "art", "resolution-conductor");
  assert.equal(c.role("game"), "engineer");
  assert.equal(c.role("app"), "resolution-conductor", "another Field's stays");
  assert.equal(c.holds("game", "groom-field"), false);
  c.ruleRung(U, "game", "groom-field", "taken-back");
  assert.throws(() => c.ruleRung(U, "game", "groom-field", "granted"), /ladder/);
  assert.throws(() => c.setRole(U, "nobody", "engineer"), /No such lane/);
  assert.throws(() => c.setRole(U, "game", "king"), /role/);
});

test("T-777: one Cadence Conductor, a daemon with no lane; nobody's role moves", () => {
  const c = fresh();
  assert.equal(c.view("user").cadence, null);
  c.setCadence(U, null);
  assert.equal(c.view("user").entries.length, 0);
  c.asUser(U, { do: "cadence", daemon: 25 }); c.setCadence(U, 26);
  assert.equal(c.cadence(), 26);
  assert.equal(c.view("user").entries.filter((e) => e.kind === "ROLE").length, 1);
  assert.ok(c.view({ lane: "game" }).daemons.every((d) => d.role === "engineer"));
  for (const d of [undefined, "25", 0, -1, 1.5, NaN]) assert.throws(() => c.setCadence(U, d), /daemon/);
  assert.throws(() => c.asLane("game", { do: "cadence", daemon: 25 }), /A lane may/);
  c.setCadence(U, null);
  assert.equal(c.cadence(), null);
});

test("who is on: no shift is always on; a shift past midnight; time off only once the user approves it", () => {
  const c = fresh(), at = (s: string) => Date.parse(s), on = (l: string, s: string) => c.available(at(s))[l].on;
  assert.ok(Object.values(c.available()).every((x) => x.on));
  c.setShift(U, "game", { zone: "Asia/Tokyo", start: "22:00", hours: 8 });   // 13:00 to 21:00 UTC
  assert.equal(on("game", "2026-12-07T12:59:00Z"), false);
  assert.equal(on("game", "2026-12-07T13:00:00Z"), true);
  assert.equal(on("game", "2026-12-07T20:59:00Z"), true);
  assert.equal(on("game", "2026-12-07T21:00:00Z"), false);
  c.setShift(U, "game", { start: null });
  assert.equal(on("game", "2026-12-07T21:00:00Z"), true);
  c.setShift(U, "game", { zone: "UTC", start: "00:00", hours: 24 });
  assert.equal(on("game", "2026-12-07T21:00:00Z"), true);
  const id = c.askTimeOff("art", "2026-12-24", "2026-12-26", "the holiday");
  assert.equal(on("art", "2026-12-25T10:00:00Z"), true, "asked is not approved");
  c.ruleTimeOff(U, id, "approved");
  assert.equal(on("art", "2026-12-25T10:00:00Z"), false);
  assert.equal(on("art", "2026-12-27T00:00:00Z"), true);
  assert.throws(() => c.ruleTimeOff(U, id, "declined"), /already/);
  assert.throws(() => c.askTimeOff("art", "2026-02-30", "2026-03-01", "x"), /YYYY/);
  assert.throws(() => c.setShift(U, "art", { zone: "Moon/Base", start: "09:00" }), /timezone/);
  assert.throws(() => c.setShift(U, "art", { zone: "UTC", start: "9:00" }), /HH:MM/);
});

test("a lane reads others' roles and rungs, never their self-reviews, 1:1s or time off", () => {
  const c = fresh();
  c.selfReview("game", "my year");
  c.oneOnOne("game", "art", "we spoke");
  c.askTimeOff("game", "2026-12-24", "2026-12-24", "private");
  c.proposeFeat("game", "A feat", "what I did");
  c.requestRung("game", "open-tickets", "because");
  const kinds = (l: string) => c.view({ lane: l }).entries.map((e) => e.kind).sort();
  assert.deepEqual(kinds("game"), ["AWAY", "FEAT", "ONEONE", "RUNG", "SELFREVIEW"]);
  assert.deepEqual(kinds("art"), ["FEAT", "ONEONE", "RUNG"]);
  assert.deepEqual(kinds("app"), ["FEAT", "RUNG"]);
  assert.deepEqual(c.view({ lane: "app" }).entries.find((e) => e.kind === "RUNG")!.notes, [], "nor its reasons");
  assert.equal(c.view("user").entries.length, 5);
  assert.throws(() => c.oneOnOne("game", "game", "me"), /someone else/);
  assert.equal(c.view("user").daemons.length, 12);
});

test("over HTTP: a lane by its key only asks; an admin, signed in, rules; an agent account never does", async () => {
  const dir = mkdtempSync(join(tmpdir(), "eud-colog-"));
  writeFileSync(join(dir, "cards.json"), JSON.stringify({ type_colours: {}, cards: {} }));
  const accounts = new Accounts(null, 1 << 10);
  await accounts.open();
  const admin = accounts.byName("admin")!;
  delete admin.mustChange; delete admin.firstPassword;
  const agent = await accounts.make(admin, "game", "agent", true, null).catch(() => accounts.make(admin, "game", "agent", false, null));
  const c = fresh(), GAME = "g".repeat(40);
  const server = makeServer({ accounts, avatars: new Avatars(join(dir, "cards.json"), dir), web: dir, log: () => {},
                              companyLog: c, laneOf: async (k) => (k === GAME ? "game" : null) });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`, url = base + "/api/company/log";
  const post = (headers: Record<string, string>, b: unknown) => fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(b) });
  const key = { "x-redmine-key": GAME }, ask = { do: "request-rung", rung: "open-tickets", why: "I can" }, grant = { do: "rule-rung", lane: "game", rung: "open-tickets", to: "granted" };
  try {
    assert.equal((await fetch(url)).status, 401);
    assert.equal((await fetch(base + "/api/company/available")).status, 401);
    assert.equal((await post({ "x-redmine-key": "x".repeat(40) }, ask)).status, 403);
    assert.equal((await post(key, { ...ask, lane: "art" })).status, 200);
    assert.equal(state(c, "game", "open-tickets"), "requested");
    assert.equal(state(c, "art", "open-tickets"), "none", "the key says who, never the body");
    assert.equal((await post(key, grant)).status, 400, "a lane never rules");
    assert.equal((await post({ authorization: `Bearer ${agent.secret}` }, grant)).status, 403);
    const signin = await fetch(base + "/api/signin", { method: "POST", headers: { "content-type": "application/json", origin: base }, body: JSON.stringify({ name: "admin", password: "admin" }) });
    const cookie = signin.headers.get("set-cookie")!.split(";")[0];
    assert.equal((await post({ cookie }, grant)).status, 403, "not from this site's page");
    // a lane's key beside a person's session is still only the lane
    assert.equal((await post({ cookie, origin: base, ...key }, grant)).status, 400);
    assert.equal(c.holds("game", "open-tickets"), false);
    assert.equal((await post({ cookie, origin: base }, grant)).status, 200);
    assert.equal(c.holds("game", "open-tickets"), true);
    assert.equal((await (await fetch(url, { headers: key })).json()).daemons.length, 12);
    assert.equal((await (await fetch(url, { headers: key })).json()).you, "game", "D-Mail asks whose key it is");
    assert.equal((await fetch(url, { headers: { cookie } })).status, 200);
    assert.deepEqual((await (await fetch(base + "/api/company/available", { headers: key })).json()).lanes.game, { on: true });
  } finally { server.close(); server.closeAllConnections(); }
});
