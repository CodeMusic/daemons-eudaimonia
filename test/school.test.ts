// CALLOW SCHOOL's door (the daemon apps, stage 3): the house course as the export wrote it, progress, the midway quiz, the
// final exam marked by code with the game's own grades, the certificate at 80 (B-), a retake a day later, the better
// mark standing, and the public check page that says plainly it is not a real qualification.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import { px, type Db } from "../src/praxis.ts";
import { CERTIFICATES, EXAM_SIZE, LEARNING, RETAKE_MS, School, checkPage, readHouse } from "../src/school.ts";

const house = readHouse(join(import.meta.dirname, "../school/house.json"));
const praxis = () => new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia" });
let clock = Date.parse("2026-12-14T09:00:00Z");
const school = () => new School(praxis(), house, { now: () => clock, random: (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })() });
const rowan = { who: "person:rowan" }, fern = { who: "visitor:quiet-fern" };
const ALL = house.floors.flatMap((f) => f.topics.map((t) => t.n));
const truth = new Map<string, number>(house.paper.flatMap((s, i) => s.questions.map((q): [string, number] => [`${i + 1}.${q.q}`, q.answer])));
/** answer a sitting with `right` of its questions right */
const answers = (qs: { id: string }[], right: number) =>
  Object.fromEntries(qs.map((q, i) => [q.id, i < right ? truth.get(q.id)! : (truth.get(q.id)! + 1) % 4]));

test("the forms are sound, and the house course is the game's seven floors of five topics", () => {
  assert.deepEqual(px.checkForm(LEARNING), []);
  assert.deepEqual(px.checkForm(CERTIFICATES), []);
  assert.equal(house.floors.length, 7);
  for (const f of house.floors) assert.equal(f.topics.length, 5, f.floor);
  assert.equal(house.pass_mark, 80);
});

test("marks are code, and the game's grades: 80 is B- and passes, 79 does not", () => {
  const s = school();
  assert.equal(s.letter(80), "B-");
  assert.ok(s.passes(80));
  assert.equal(s.letter(79), "C+");
  assert.ok(!s.passes(79));
  assert.equal(s.mark(24, 30), 80);
  assert.equal(s.mark(23, 30), 77);
});

test("a lesson is the board, then the book; reading it is kept, and a floor is done with its five", () => {
  const s = school();
  assert.equal(s.view(rowan).enrolled, false);
  s.enrol(rowan);
  const l = s.lesson("1.1");
  assert.equal(l.topic, "NAMES");
  assert.match(l.board, /A name is a handle/);
  assert.match(l.book, /Saussure/);
  assert.ok(!/\{\{board/.test(l.book), "the board mark is filled, not left in the book");
  for (const n of ["1.1", "1.2", "1.3", "1.4", "1.5"]) s.read(rowan, n);
  const v = s.view(rowan);
  assert.ok(v.enrolled && v.read.length === 5);
  assert.throws(() => s.lesson("9.9"), /No such lesson/);
  assert.equal(s.view(fern).enrolled, false, "one learner's progress is not another's");
});

test("the midway quiz: after the first four floors, five questions, marked at once, never on the certificate", () => {
  const s = school();
  s.enrol(rowan);
  assert.throws(() => s.quiz(rowan), /first 4 floors/);
  for (const n of ALL.slice(0, 20)) s.read(rowan, n);
  const q = s.quiz(rowan);
  assert.equal(q.questions.length, 5);
  assert.ok(q.questions.every((x) => Number(x.id.split(".")[0]) <= 4));
  assert.ok(!("answer" in q.questions[0]), "the answers are not sent with the questions");
  const r = s.answer(rowan, q.id, answers(q.questions, 5));
  assert.equal(r.mark, 100);
  assert.equal(r.passed, false);
  assert.equal(r.certificate, null);
});

test("the exam: once every lesson is read; about thirty, a new draw each sitting; 79 fails, a retake waits a day; 80 certifies; the better mark stands", () => {
  const s = school();
  s.enrol(rowan);
  assert.throws(() => s.sit(rowan), /every lesson/);
  for (const n of ALL) s.read(rowan, n);
  const a = s.sit(rowan);
  assert.equal(a.questions.length, EXAM_SIZE);
  assert.equal(s.sit(rowan).id, a.id, "a sitting not handed in is the same sitting, not a new draw");
  const first = s.answer(rowan, a.id, answers(a.questions, 23));
  assert.equal(first.mark, 77);
  assert.equal(first.passed, false);
  assert.throws(() => s.answer(rowan, a.id, {}), /handed in already/);
  assert.throws(() => s.sit(rowan), (e: Error & { status?: number }) => e.status === 429);
  clock += RETAKE_MS;
  const b = s.sit(rowan);
  assert.notDeepEqual(b.questions.map((x) => x.id), a.questions.map((x) => x.id), "a new paper each sitting");
  const second = s.answer(rowan, b.id, answers(b.questions, 24));
  assert.equal(second.mark, 80);
  assert.equal(second.letter, "B-");
  assert.equal(second.certificate?.number, "CS-0001");
  assert.equal(second.certificate?.learner, "@rowan");
  assert.equal(second.certificate?.teacher, "PERIHELION");
  clock += RETAKE_MS;
  const c = s.sit(rowan);
  assert.equal(s.answer(rowan, c.id, answers(c.questions, 27)).certificate?.mark, 90, "the better mark stands");
  clock += RETAKE_MS;
  const d = s.sit(rowan);
  assert.equal(s.answer(rowan, d.id, answers(d.questions, 25)).certificate?.mark, 90, "a lower mark does not take it away");
  const v = s.view(rowan);
  assert.ok(v.enrolled && v.exam.best?.mark === 90 && v.exam.sittings === 4);
});

test("a visitor takes the house course too, and the check page says what the certificate says, and that it is not a real qualification", () => {
  const s = school();
  for (const n of ALL) s.read(fern, n);
  const e = s.sit(fern);
  const r = s.answer(fern, e.id, answers(e.questions, 30));
  assert.equal(r.certificate?.learner, "@quiet-fern");
  const c = s.check("CS-0001");
  assert.equal(c?.mark, 100);
  assert.equal(s.check("cs-1")?.number, "CS-0001");
  assert.equal(s.check("CS-0002"), null);
  const page = checkPage(c, "CS-0001");
  assert.match(page, /@quiet-fern/);
  assert.match(page, /not a real qualification/);
  assert.match(checkPage(null, "<b>"), /&lt;b&gt;/);
});

test("a learner's account is deleted: their course and certificate are taken down", () => {
  const s = school(), gone = { who: "person:gone" };
  s.enrol(gone);
  for (const n of ALL) s.read(gone, n);
  const p = s.sit(gone);
  s.answer(gone, p.id, answers(p.questions, p.questions.length));
  assert.equal(s.certificatesOf(gone).length, 1);
  assert.ok(s.forget(gone) > 1);
  assert.equal(s.certificatesOf(gone).length, 0);
  assert.equal(s.view(gone).enrolled, false);
});
