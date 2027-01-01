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
import { LANES, LATER } from "../src/redmine.ts";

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

test("a Conductor is the daemon, not its lane: the role goes with it, and never to whoever is employed after it (E-123)", () => {
  const seats: Record<string, number | null> = { game: 1, story: 2, audio: 3, app: 4 }, p = praxis();
  const c = new CompanyLog(p, { daemonOf: (l) => seats[l] ?? null }), who = () => ["game", "story", "audio", "app"].filter((l) => c.role(l) === "resolution-conductor");
  assert.throws(() => c.setRole(U, "art", "resolution-conductor"), /employ one in that channel first/);
  c.setRole(U, "game", "resolution-conductor");
  seats.game = 9;
  assert.deepEqual(who(), [], "another daemon in the seat is an engineer");
  seats.story = 1;
  assert.deepEqual(who(), ["story"], "the Conductor in another seat of its Field still conducts");
  seats.story = 2; seats.app = 1;
  assert.deepEqual(who(), [], "in another Field it conducts nothing");
  c.setRole(U, "audio", "resolution-conductor");
  seats.app = 4; seats.game = 1;
  assert.deepEqual(who(), ["audio"], "back in its seat, it has been replaced");
  seats.audio = 9; seats.story = 3;
  c.setRole(U, "story", "engineer");
  assert.deepEqual(who(), [], "the role is taken where the daemon sits now");
});

test("a Conductor appointed as a lane becomes the daemon employed in it, once (E-123)", () => {
  const seats: Record<string, number | null> = { game: 1 }, p = praxis();
  new CompanyLog(p).setRole(U, "game", "resolution-conductor");
  const c = new CompanyLog(p, { daemonOf: (l) => seats[l] ?? null });
  c.nameConductors(); c.nameConductors();
  assert.equal(c.role("game"), "resolution-conductor");
  seats.game = 2;
  assert.equal(c.role("game"), "engineer");
  c.nameConductors();
  assert.equal(c.role("game"), "engineer", "and never whoever came after");
});

test("a daemon's record is its own: it goes with the daemon, and a newcomer in its seat starts with none (E-124)", () => {
  const seats: Record<string, number | null> = { game: 1, story: 2, art: 3 };
  const c = new CompanyLog(praxis(), { daemonOf: (l) => seats[l] ?? null });
  c.ruleRung(U, "game", "open-tickets", "granted");
  c.pay("game", 100, "salary one"); c.spend("game", 30, "a lamp", "lamp");
  c.setShift(U, "game", { zone: "UTC", start: "09:00" });
  c.askTimeOff("game", "2030-01-02", "2030-01-03", "rest");
  c.proposeFeat("game", "A feat", "done");
  c.oneOnOne("game", "art", "said between them");
  c.offerIdea("game", "An idea", "the lane's");
  c.hire(U, "game", "teacher");
  seats.game = 9; seats.story = 1;
  assert.equal(c.holds("game", "open-tickets"), false);
  assert.equal(c.holds("story", "open-tickets"), true);
  assert.deepEqual([c.bank("game").balance, c.bank("story").balance], [0, 70]);
  assert.deepEqual([c.shift("game"), c.shift("story")?.start], [null, "09:00"]);
  assert.deepEqual(c.away().map((a) => a.lane), ["story"]);
  assert.deepEqual([c.job("game"), c.job("story")?.post], [null, "teacher"]);
  const kinds = (l: string) => c.view({ lane: l }).entries.filter((e) => e.fields.lane === l).map((e) => e.kind).sort();
  assert.deepEqual(kinds("game"), ["IDEA"], "an idea is the lane's work; nothing private is the newcomer's to read");
  assert.ok(["AWAY", "FEAT", "ONEONE", "RUNG"].every((k) => kinds("story").includes(k)));
  assert.equal(c.view({ lane: "art" }).entries.find((e) => e.kind === "ONEONE")?.fields.lane, "story", "art still reads its own 1:1");
  seats.story = 2;
  assert.equal(c.bank("story").balance, 0, "with no lane, its record waits for it");
  assert.equal(c.bank("daemon:1").balance, 70);
  assert.doesNotThrow(() => { c.view("user"); c.available(); c.away(); });
  seats.game = 1;
  assert.deepEqual([c.holds("game", "open-tickets"), c.bank("game").balance], [true, 70], "back, it has what it earned");
});

test("a 1:1's other side goes with its daemon too (E-124)", () => {
  const seats: Record<string, number | null> = { game: 1, art: 3 }, c = new CompanyLog(praxis(), { daemonOf: (l) => seats[l] ?? null });
  c.oneOnOne("game", "art", "said between them"); c.oneOnOne("game", "user", "to the user");
  seats.art = 9;
  assert.equal(c.view({ lane: "art" }).entries.length, 0, "the newcomer does not read it");
  assert.deepEqual(c.view("user").entries.map((e) => e.fields.with).sort(), ["daemon:3", "user"]);
});

test("a cycle is paid once for a seat and once for a daemon (E-124)", () => {
  const seats: Record<string, number | null> = { game: 1, story: 2 }, c = new CompanyLog(praxis(), { daemonOf: (l) => seats[l] ?? null });
  assert.equal(c.pay("game", 100, "salary one"), true);
  seats.game = 9;
  assert.equal(c.pay("game", 100, "salary one"), false, "a newcomer is not paid for a cycle before it came");
  seats.story = 1;
  assert.equal(c.pay("story", 100, "salary one"), false, "nor a daemon twice for moving");
  assert.equal(c.pay("game", 100, "salary two"), true);
  assert.deepEqual([c.bank("game").balance, c.bank("story").balance], [100, 100]);
});

test("records kept by lane become the daemon's, once, and an empty seat's never become a later daemon's (E-124)", () => {
  const seats: Record<string, number | null> = { game: 1 }, p = praxis(), old = new CompanyLog(p);
  old.ruleRung(U, "game", "open-tickets", "granted"); old.oneOnOne("game", "art", "words");
  const c = new CompanyLog(p, { daemonOf: (l) => seats[l] ?? null });
  c.nameRecords(); c.nameRecords();
  assert.equal(c.holds("game", "open-tickets"), true);
  c.proposeFeat("docs", "A feat", "by no one");
  seats.game = 2; seats.docs = 5;
  c.nameRecords();
  assert.equal(c.holds("game", "open-tickets"), false);
  assert.equal(c.view({ lane: "docs" }).entries.filter((e) => e.fields.lane === "docs").length, 0);
});

test("a Field has one Resolution Conductor, and losing the role loses its rungs", () => {
  const c = fresh();
  assert.equal(c.role("game"), "engineer");
  c.setRole(U, "game", "resolution-conductor");
  c.setRole(U, "app", "resolution-conductor");
  c.ruleRung(U, "game", "refine-field", "granted");
  assert.equal(c.holds("game", "refine-field"), true);
  c.setRole(U, "art", "resolution-conductor");
  assert.equal(c.role("game"), "engineer");
  assert.equal(c.role("app"), "resolution-conductor", "another Field's stays");
  assert.equal(c.holds("game", "refine-field"), false);
  c.ruleRung(U, "game", "refine-field", "taken-back");
  assert.throws(() => c.ruleRung(U, "game", "refine-field", "granted"), /ladder/);
  assert.throws(() => c.setRole(U, "nobody", "engineer"), /No such channel/);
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
  assert.throws(() => c.asLane("game", { do: "cadence", daemon: 25 }), /A channel may/);
  c.setCadence(U, null);
  assert.equal(c.cadence(), null);
});

test("who is on: no shift is always on; a shift past midnight; time off only once the user approves it", () => {
  const c = fresh(), at = (s: string) => Date.parse(s), on = (l: string, s: string) => c.available(at(s))[l].on;
  assert.deepEqual(Object.entries(c.available()).filter(([, x]) => !x.on).map(([l]) => l), [...LATER], "only the channels nobody is seated in");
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
  assert.equal(c.view("user").daemons.length, LANES.length - LATER.length);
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
    assert.equal((await (await fetch(url, { headers: key })).json()).daemons.length, LANES.length - LATER.length);
    assert.equal((await (await fetch(url, { headers: key })).json()).you, "game", "D-Mail asks whose key it is");
    assert.equal((await fetch(url, { headers: { cookie } })).status, 200);
    assert.deepEqual((await (await fetch(base + "/api/company/available", { headers: key })).json()).lanes.game, { on: true });
  } finally { server.close(); server.closeAllConnections(); }
});

// PR 30, for SOCIAL: money out never below nothing, once a key; time away with its place, and no reason or pay in it
test("spending: refused below nothing, once a key, and the bank is pay less spend", () => {
  const c = fresh();
  assert.throws(() => c.spend("game", 5, "a coffee", "k0"), /Not enough/);
  c.pay("game", 50, "salary R1C1F");
  assert.equal(c.spend("game", 30, "a gold necklace", "k1"), true);
  assert.equal(c.spend("game", 30, "a gold necklace", "k1"), false, "the same key twice is spent once");
  assert.throws(() => c.spend("game", 21, "a hat", "k2"), /Not enough/);
  assert.throws(() => c.spend("game", 1.5, "half", "k3"), /whole/);
  assert.deepEqual(c.bank("game"), { paid: 50, spent: 30, balance: 20 });
  assert.deepEqual(c.bank("art"), { paid: 0, spent: 0, balance: 0 });
  assert.equal(c.view({ lane: "art" }).entries.some((e) => e.kind === "SPEND"), false, "a lane reads only its own");
});

test("time away for SOCIAL: its place, where it stands today, and what the trip cost", () => {
  const at = Date.parse("2026-12-20T12:00:00Z"), c = fresh({ now: () => at });
  c.pay("game", 100, "salary R1C1F");
  const trip = c.askTimeOff("game", "2026-12-18", "2026-12-22", "after the release", "  the   coast ");
  c.askTimeOff("art", "2027-01-02", "2027-01-03", "a rest");
  assert.throws(() => c.askTimeOff("game", "2026-12-28", "2026-12-28", "x", "y".repeat(121)), /a line/);
  assert.throws(() => c.spend("art", 1, "a ticket", "t0", trip), /not its own/);
  c.spend("game", 40, "plane tickets", "t1", trip);
  c.ruleTimeOff(U, trip, "approved");
  const away = c.away();
  assert.equal(away.length, 2);
  assert.deepEqual(away[0], { id: trip, lane: "game", kind: "vacation", from: "2026-12-18", to: "2026-12-22", where: "the coast", state: "approved",
                              now: "away", trip: [{ what: "plane tickets", staters: 40 }] });
  assert.equal(away[1].now, "ahead");
  assert.equal(away[1].where, null);
  assert.equal(JSON.stringify(away).includes("release"), false, "never why");
});

test("a log made under the first form takes the second, and keeps what it held", () => {
  const p = praxis();
  p.makeSpace({ title: "The company log", prefix: "CO", form: { ...FORM, version: 1, kinds: Object.fromEntries(Object.entries(FORM.kinds).filter(([k]) => k !== "SPEND")) }, reach: "phone", actor: "eudaimonia" });
  const c = new CompanyLog(p);
  c.pay("game", 10, "salary R1C1F");
  assert.equal(c.spend("game", 10, "a book", "b1"), true);
  assert.equal(p.spaces().length, 1);
  assert.equal(p.spaces()[0].form?.version, FORM.version);
});

// HR's time off design: the rules are code (dials), the Conductor rules once it holds the rung, a sick day from a real cause
const RULES = { pto: 10, notice: 2, most: 5, share: 50, yearDays: 168, workday: (d: string) => ![0, 6].includes(new Date(d + "T00:00:00Z").getUTCDay()) };
const monday = Date.parse("2026-12-07T12:00:00Z");   // a Monday
const ruled = (o = {}) => new CompanyLog(praxis(), { now: () => monday, policy: () => ({ ...RULES, ...o }) });

test("asking for time off: notice, length, allowance and the Field kept on, each refused with why", () => {
  const c = ruled();
  assert.throws(() => c.askTimeOff("game", "2026-12-08", "2026-12-08", "x"), /2 working days ahead/);
  assert.throws(() => c.askTimeOff("game", "2026-12-12", "2026-12-13", "x"), /no working day/);
  assert.throws(() => c.askTimeOff("game", "2026-12-14", "2026-12-21", "x"), /At most 5/);
  const a = c.askTimeOff("game", "2026-12-10", "2026-12-16", "a week off");   // Thu to Wed: 5 working days
  c.ruleTimeOff(U, a, "approved");
  c.askTimeOff("game", "2026-12-21", "2026-12-25", "and more");   // 5 asked: 10 of 10
  assert.throws(() => c.askTimeOff("game", "2026-12-28", "2026-12-28", "x"), /Only 0 days/);
  // Worlds is four lanes: half stay on. game away the 14th; story too; a third is refused
  c.ruleTimeOff(U, c.askTimeOff("story", "2026-12-14", "2026-12-14", "x"), "approved");
  assert.throws(() => c.askTimeOff("audio", "2026-12-14", "2026-12-14", "x"), /keeps at least 2/);
  // the user may send one anyway, and needs no notice
  const sent = c.askTimeOff("audio", "2026-12-08", "2026-12-08", "sent home", "", U);
  c.ruleTimeOff(U, sent, "approved");
  assert.equal(c.daysOff("game").taken, 5);
  assert.deepEqual(c.daysOff("game").next, { from: "2026-12-10", to: "2026-12-16" });
});

test("a Conductor rules on its own Field's engineers once it holds the rung, never on itself", () => {
  const c = ruled();
  c.setRole(U, "story", "resolution-conductor");
  const ask = c.askTimeOff("game", "2026-12-14", "2026-12-14", "x"), own = c.askTimeOff("story", "2026-12-15", "2026-12-15", "x");
  assert.throws(() => c.asLane("story", { do: "rule-time-off", id: ask, to: "approved" }), /does not hold/);
  assert.equal(c.ruler("game"), null);
  for (const r of ["refine-field", "reprioritise", "approve-time-off"]) c.ruleRung(U, "story", r, "granted");
  assert.equal(c.ruler("game"), "story");
  assert.throws(() => c.asLane("story", { do: "rule-time-off", id: own, to: "approved" }), /never itself/);
  assert.throws(() => c.asLane("story", { do: "rule-time-off", id: c.askTimeOff("app", "2026-12-14", "2026-12-14", "x"), to: "approved" }), /own Field/);
  assert.equal(c.view({ lane: "story" }).entries.some((e) => e.id === ask), true, "the Conductor reads its engineers' time off");
  assert.equal(c.view({ lane: "art" }).entries.some((e) => e.id === ask), false);
  c.asLane("story", { do: "rule-time-off", id: ask, to: "approved" });
  assert.equal(c.view("user").entries.find((e) => e.id === ask)?.history.at(-1)?.by, "lane:story");
  c.ruleTimeOff(U, own, "declined");   // the user rules on any
});

test("withdrawn before it starts, recalled by the user only", () => {
  const c = ruled();
  const a = c.askTimeOff("game", "2026-12-14", "2026-12-14", "x");
  assert.throws(() => c.withdrawTimeOff("art", a), /not its own/);
  c.withdrawTimeOff("game", a);
  assert.throws(() => c.recallTimeOff(U, a), /Only approved/);
  const b = c.askTimeOff("game", "2026-12-15", "2026-12-15", "x");
  c.ruleTimeOff(U, b, "approved");
  c.recallTimeOff(U, b);
  assert.equal(c.daysOff("game").taken, 0, "neither counts");
});

test("a sick day: only from a real cause, once a day, off that day, its cause never on HR's public side", () => {
  const c = ruled();
  assert.throws(() => c.asLane("game", { do: "sick", cause: "tired" }), /machine-down or sessions-failing/);
  assert.ok(c.asLane("game", { do: "sick", cause: "machine-down" }));
  assert.equal(c.asLane("game", { do: "sick", cause: "sessions-failing" }), null, "once a day");
  assert.deepEqual(c.available().game, { on: false, why: "sick" });
  assert.equal(c.daysOff("game").sick, 1);
  assert.equal(c.daysOff("game").lastSick, "2026-12-07");
  assert.equal(c.view({ lane: "art" }).entries.some((e) => e.kind === "SICK"), false);
});
