// The daemon apps, stage 2 (DAEMONS plan 2026-12-14-daemon-apps-suite.md): a second employer. Rows that name none are
// MANIFOLD's, so every older row still reads; CALLOW SCHOOL hires lanes as a second job and daemons of its own (card E);
// a daemon is never at two employers in the same hour; one bank, a line per employer.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { px, type Db } from "../src/praxis.ts";
import { CompanyLog, FORM, overlaps, week } from "../src/company_log.ts";
import { EMPLOYERS, employerOf } from "../src/employers.ts";
import { Hr, HrSettings } from "../src/hr.ts";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const praxis = () => new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia" });
const U = "person:admin";
// Monday 2026-12-14, in UTC
const at = (day: string, hm: string) => Date.parse(`${day}T${hm}:00Z`);

test("the two employers, and a row that names none is MANIFOLD's", () => {
  assert.deepEqual(Object.values(EMPLOYERS).map((e) => e.name), ["MANIFOLD", "CALLOW SCHOOL"]);
  assert.equal(employerOf({}), "manifold");
  assert.equal(employerOf({ employer: "callow" }), "callow");
  assert.equal(employerOf({ employer: "nonsense" }), "manifold");
  assert.deepEqual(px.checkForm(FORM), []);
  assert.equal(FORM.version, 10);
});

test("a log written under form 4 still reads: its roles and pay are MANIFOLD's", () => {
  const p = praxis();
  const old = { ...FORM, version: 4, kinds: Object.fromEntries(Object.entries(FORM.kinds).map(([k, v]) => {
    const f = { ...(v.fields ?? {}) } as Record<string, unknown>; delete f.employer; delete f.days;
    return [k, { ...v, fields: f }];
  })) } as typeof FORM;
  const s = p.makeSpace({ title: "The company log", prefix: "CO", form: old, reach: "phone", actor: "eudaimonia" });
  p.make(s, "ROLE", { title: "game's role", lane: "game", role: "resolution-conductor" }, { actor: U });
  p.make(s, "PAY", { title: "game's pay", lane: "game", staters: 40, key: "w1" }, { actor: "eudaimonia" });
  const c = new CompanyLog(p);
  assert.equal(c.role("game"), "resolution-conductor");
  assert.deepEqual(c.paidBy("game"), { manifold: 40, callow: 0 });
  assert.equal(p.space(s)!.form!.version, 10, "the space took form 10");
});

test("a lane takes a second job at the school; its role at MANIFOLD is untouched", () => {
  const c = new CompanyLog(praxis());
  c.setRole(U, "game", "resolution-conductor");
  c.hire(U, "game", "teacher");
  assert.equal(c.role("game"), "resolution-conductor", "a second job never stands in for the first");
  assert.equal(c.job("game")?.post, "teacher");
  assert.equal(c.job("art"), null);
  const d = c.view("user").daemons.find((x) => x.lane === "game")!;
  assert.deepEqual(d.jobs.map((j) => j.employer), ["manifold", "callow"]);
  assert.throws(() => c.hire(U, "game", "janitor"), /post/);
  assert.throws(() => c.hire(U, "game", "teacher", "manifold"), /role, not hire/);
  assert.throws(() => c.hire(U, "nobody", "teacher"), /No such/);
});

test("the school hires a daemon of its own, with no lane, and pays it", () => {
  const c = new CompanyLog(praxis());
  c.hire(U, "daemon:255", "teacher");
  assert.deepEqual(c.staff().map((x) => [x.whose, x.lane, x.daemon, x.post]), [["daemon:255", null, 255, "teacher"]]);
  assert.equal(c.pay("daemon:255", 30, "lesson-1", "callow"), true);
  assert.equal(c.pay("daemon:255", 30, "lesson-1", "callow"), false, "once a key");
  assert.equal(c.pay("daemon:255", 30, "w1"), false, "MANIFOLD pays lanes only");
  assert.equal(c.pay("daemon:7", 30, "x", "callow"), false, "the school pays only its own");
  assert.deepEqual(c.bank("daemon:255"), { paid: 30, spent: 0, balance: 30 });
  c.setSchoolShift(U, "daemon:255", { days: ["tue", "fri"], start: "09:00", hours: 6, zone: "Europe/Paris" });
  assert.deepEqual(c.schoolShift("daemon:255"), { zone: "Europe/Paris", start: "09:00", hours: 6, days: ["tue", "fri"] });
});

test("one bank, a line per employer", () => {
  const c = new CompanyLog(praxis());
  c.hire(U, "game", "teacher");
  c.pay("game", 100, "w1");
  c.pay("game", 25, "lesson-1", "callow");
  assert.deepEqual(c.paidBy("game"), { manifold: 100, callow: 25 });
  assert.equal(c.bank("game").balance, 125);
});

test("never two employers in the same hour, either way round, over the whole week", () => {
  const c = new CompanyLog(praxis(), { now: () => at("2026-12-14", "12:00") });
  c.hire(U, "game", "teacher");
  assert.throws(() => c.setSchoolShift(U, "game", { days: ["tue"], start: "18:00", hours: 4 }), /no company shift/);
  c.setShift(U, "game", { zone: "UTC", start: "09:00", hours: 8 });   // 09:00 to 17:00 every day
  assert.throws(() => c.setSchoolShift(U, "game", { days: ["tue"], start: "16:00", hours: 3 }), /one employer at a time/);
  c.setSchoolShift(U, "game", { days: ["tue", "fri"], start: "18:00", hours: 4 });
  assert.throws(() => c.setShift(U, "game", { zone: "UTC", start: "12:00", hours: 8 }), /CALLOW SCHOOL/);
  c.setShift(U, "game", { zone: "UTC", start: "08:00", hours: 9 });   // still ends 17:00
  // every minute of the week, five at a time: never on both
  const s = c.schoolShift("game")!, mine = week("08:00", 9, ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]);
  assert.equal(overlaps(mine, week(s.start, s.hours, s.days)), false);
  for (let m = 0; m < 7 * 1440; m += 5) {
    const t = Date.parse("2026-12-14T00:00:00Z") + m * 60_000;
    const on = c.available(t).game.on, school = c.atSchool("game", t);
    assert.ok(!(on && school), `both at minute ${m}`);
  }
  assert.deepEqual(c.available(at("2026-12-15", "19:00")).game, { on: false, why: "at CALLOW SCHOOL" });
  assert.equal(c.available(at("2026-12-16", "19:00")).game.why, "off shift", "a Wednesday is no school day");
});

test("a shift that runs past Sunday midnight wraps to Monday", () => {
  assert.deepEqual(week("22:00", 4, ["sun"]), [[6 * 1440 + 1320, 7 * 1440], [0, 120]]);
  assert.equal(overlaps(week("22:00", 4, ["sun"]), week("01:00", 1, ["mon"])), true);
});

test("the teaching ladder: one rung at a time, only for someone the school employs", () => {
  const c = new CompanyLog(praxis());
  assert.throws(() => c.ruleTeachingRung(U, "game", "student-teacher", "granted"), /does not work/);
  c.hire(U, "game", "teacher");
  assert.throws(() => c.ruleTeachingRung(U, "game", "teacher", "granted"), /student-teacher comes before teacher/);
  c.ruleTeachingRung(U, "game", "student-teacher", "granted", "taught 2F well");
  c.ruleTeachingRung(U, "game", "teacher", "granted");
  assert.deepEqual(c.teachingRungs("game").map((r) => r.held), [true, true, false]);
  assert.deepEqual(c.rungs("game").map((r) => r.rung), ["open-tickets", "merge-own", "merge-engine"], "MANIFOLD's ladder is its own");
  assert.equal(c.holds("game", "open-tickets"), false);
});

test("a feat at the school needs a job there", () => {
  const c = new CompanyLog(praxis());
  assert.throws(() => c.proposeFeat("game", "A floor taught", "2F", "callow"), /does not work for CALLOW SCHOOL/);
  c.hire(U, "game", "teacher");
  c.proposeFeat("game", "A floor taught", "2F", "callow");
  c.proposeFeat("game", "A bug fixed", "T-1");
  const feats = c.view("user").entries.filter((e) => e.kind === "FEAT").map((e) => employerOf(e.fields)).sort();
  assert.deepEqual(feats, ["callow", "manifold"]);
});

test("let go: the job, its days and its rungs put aside; its pay stays paid", () => {
  const c = new CompanyLog(praxis());
  c.setShift(U, "game", { zone: "UTC", start: "09:00", hours: 8 });
  c.hire(U, "game", "teacher");
  c.setSchoolShift(U, "game", { days: "tue", start: "18:00", hours: 2 });
  c.ruleTeachingRung(U, "game", "student-teacher", "granted");
  c.pay("game", 10, "lesson-1", "callow");
  c.letGo(U, "game");
  assert.equal(c.job("game"), null);
  assert.equal(c.schoolShift("game"), null);
  assert.equal(c.paidBy("game").callow, 10);
  assert.equal(c.shift("game")?.start, "09:00", "its company shift stays");
  assert.throws(() => c.letGo(U, "game"), /does not work/);
});

test("HR: WORK AND PAY has a line per employer, and the school's staff list pays only for an admin", () => {
  const c = new CompanyLog(praxis());
  c.hire(U, "game", "teacher");
  c.hire(U, "daemon:255", "marker");
  c.pay("game", 100, "w1");
  c.pay("game", 25, "lesson-1", "callow");
  const settings = new HrSettings(join(mkdtempSync(join(tmpdir(), "hr-")), "hr.json"));
  const hr = new Hr({ log: c, settings, releases: () => [] });
  const admin = hr.view(true), game = admin.people.find((p) => p.lane === "game")!;
  assert.deepEqual(game.private!.work.jobs.map((j) => [j.name, j.paid]), [["MANIFOLD", 100], ["CALLOW SCHOOL", 25]]);
  assert.deepEqual(admin.school.map((x) => [x.whose, x.paid]), [["game", 25], ["daemon:255", 0]]);
  const anyone = hr.view(false);
  assert.deepEqual(anyone.school.map((x) => x.paid), [null, null]);
  assert.equal(anyone.people.find((p) => p.lane === "game")!.private, null);
});
