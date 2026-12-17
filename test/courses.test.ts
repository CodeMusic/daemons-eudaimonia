// CALLOW SCHOOL stage 4.5: a member's own course, its teacher at the hub (a fake one here). Card C: a visitor is refused; the
// week's two courses; a teacher by fit, staff first, another on asking; an edited module kept through a whole regenerate and
// a part changing nothing else; the paper marked by code, a short answer by the teacher against its key; ASK THE TEACHER
// kept as notes, its proposed lesson a proposal, and closed while an exam is open.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { px, type Db } from "../src/praxis.ts";
import { Courses, papersAt, teacherFor, type Teacher } from "../src/courses.ts";

const rowan = { who: "person:rowan" }, fern = { who: "visitor:quiet-fern" };
const staff: Teacher[] = [{ id: 255, name: "PERIHELION", types: ["SIGNAL"], nature: null, staff: true },
                          { id: 16, name: "PACKET", types: ["FLOW"], nature: null, staff: true },
                          { id: 7, name: "CLUSTER", types: ["SWARM"], nature: { O: 9, C: 9, E: 0, A: 0, N: 0 }, staff: false }];
function make(over: Record<string, (b: any) => any> = {}) {
  const asked: any[] = [];
  let clock = Date.parse("2026-12-14T09:00:00Z");
  const answers: Record<string, (b: any) => any> = {
    syllabus: (b) => (b.part ? { plan: [{ title: "Remade", lessons: [{ title: "fresh" }] }] }
      : { plan: [{ title: "One", lessons: [{ title: "a" }, { title: "b" }] }, { title: "Two", lessons: [{ title: "c" }] }, { title: "Three", lessons: [{ title: "d" }] }] }),
    lesson: () => ({ lesson: { placard: "P", objectives: [], board: ["x"], book: ["words"], spotlight: "", source: false, tryit: "", closer: "", predict: "", see: "" } }),
    paper: () => ({ questions: [{ kind: "choice", text: "Q1", choices: ["w", "x", "y", "z"], answer: 2 }, { kind: "short", text: "Q2", key: "roots" }] }),
    mark: (b) => ({ right: /root/.test(b.given) }),
    chat: () => ({ answer: "Roots drink [1].", lesson: "Spacing again" }),
    diagram: () => ({ diagram: { kind: "flow", title: "Growth", steps: ["Seed", "Tree"] } }),
    ...over,
  };
  const hub = async (_m: string, _p: string, b: any) => { asked.push(b); return answers[b.ask](b); };
  // PRAXIS keeps the same clock as the school: a course's `made` is PRAXIS's time, and the week is counted from it
  const c = new Courses(new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia", now: () => clock }),
                        { hub, teachers: () => staff, house: "THE HOUSE COURSE", now: () => clock });
  return { c, asked, tick: (ms: number) => (clock += ms) };
}

test("teachers by fit: staff first, a type the subject names, then nature; papers after the middle and the last", () => {
  assert.equal(teacherFor("flow of rivers", staff)!.id, 16);
  assert.equal(teacherFor("anything", staff)!.id, 16);   // staff tie: the lower id
  assert.equal(teacherFor("anything", staff, [16, 255])!.id, 7);
  assert.deepEqual(papersAt(3), { midway: 1, final: 2 });
});

test("card C: a visitor takes the house course only; a member is held to two new courses a week", async () => {
  const { c, tick } = make();
  assert.throws(() => c.start(fern, "trees"), { status: 403 });
  c.start(rowan, "trees"); c.start(rowan, "rivers");
  assert.throws(() => c.start(rowan, "stars"), { status: 429 });
  tick(8 * 86_400_000);
  assert.ok(c.start(rowan, "stars").id);
  await c.settled();
  assert.deepEqual(c.courses(fern), []);
});

test("a course is asked of its teacher in the background, then laid out; another teacher on asking", async () => {
  const { c, asked } = make();
  const v = c.start(rowan, "flow of rivers");
  assert.equal(v.asking, true);
  assert.equal(v.teacher.name, "PACKET");
  await c.settled();
  const w = c.view(rowan, v.id);
  assert.equal(w.asking, false);
  assert.deepEqual(w.modules.map((m) => m.title), ["One", "Two", "Three"]);
  assert.deepEqual(w.modules.map((m) => [m.quizAfter, m.examAfter]), [[false, false], [true, false], [false, true]]);
  assert.equal(asked[0].species, 16);
  assert.equal(c.another(rowan, v.id).teacher.name, "PERIHELION");
});

test("an edited module survives a whole regenerate; a part changes nothing else", async () => {
  const { c } = make({ syllabus: (b) => (b.part ? { plan: [{ title: "Remade", lessons: [{ title: "fresh" }] }] }
    : { plan: [{ title: b.plan.length ? "New A" : "One", lessons: [{ title: "a" }] }, { title: b.plan.length ? "New B" : "Two", lessons: [{ title: "c" }] }] }) });
  const id = c.start(rowan, "trees").id;
  await c.settled();
  const two = c.view(rowan, id).modules[1];
  c.rename(rowan, two.id, "Mine");
  c.regenerate(rowan, id);
  await c.settled();
  const after = c.view(rowan, id).modules;
  assert.equal(after.length, 3);
  assert.ok(after.some((m) => m.id === two.id && m.title === "Mine" && m.edited));
  assert.ok(after.some((m) => m.title === "New A") && after.some((m) => m.title === "New B"));
  const before = c.view(rowan, id).modules, first = before.find((m) => m.title !== "Mine")!;
  c.regenerate(rowan, id, { module: first.id });
  await c.settled();
  const parted = c.view(rowan, id).modules;
  assert.deepEqual(parted.filter((m) => m.id !== first.id), before.filter((m) => m.id !== first.id));
  assert.equal(parted.find((m) => m.id === first.id)!.title, "Remade");
});

test("a lesson is written once; the paper is marked by code and a short answer by the teacher against its key", async () => {
  const { c } = make();
  const id = c.start(rowan, "trees").id;
  await c.settled();
  const mods = c.view(rowan, id).modules;
  const first = mods[0].lessons[0];
  assert.equal((await c.lesson(rowan, first.id)).writing, true);
  await c.settled();
  assert.equal((await c.lesson(rowan, first.id)).lesson.placard, "P");
  assert.throws(() => c.paper(rowan, id, "quiz"), { status: 409 });
  for (const m of mods.slice(0, 2)) for (const x of m.lessons) c.done(rowan, x.id);
  const q = c.paper(rowan, id, "quiz");
  await c.settled();
  const shown = c.readPaper(rowan, q.id);
  assert.equal(shown.questions.length, 2);
  assert.ok(!("answer" in shown.questions[0]) && !("key" in shown.questions[1]));
  const r = await c.answer(rowan, q.id, { 0: 2, 1: "tap roots" });
  assert.equal(r.mark, 100);
  assert.equal((await c.answer(rowan, c.paper(rowan, id, "quiz").id, {}).catch(() => null)), null);   // still being written
});

test("ASK THE TEACHER: kept as notes, handed the module's lessons, a proposed lesson to accept; closed while an exam is open", async () => {
  const { c, asked } = make();
  const id = c.start(rowan, "trees").id;
  await c.settled();
  const mods = c.view(rowan, id).modules;
  const r = await c.say(rowan, mods[0].id, "Why roots?");
  assert.deepEqual(r.chat, [{ who: "learner", said: "Why roots?" }, { who: "teacher", said: "Roots drink [1]." }]);
  const brief = asked.at(-1).briefing;
  assert.equal(brief.module, "One");
  assert.deepEqual(brief.lessons.map((l: { title: string }) => l.title), ["a", "b"]);
  const v = c.view(rowan, id);
  assert.equal(v.proposals[0].title, "Spacing again");
  c.decide(rowan, v.proposals[0].id, true);
  assert.ok(c.view(rowan, id).modules[0].lessons.some((x) => x.title === "Spacing again"));
  for (const m of c.view(rowan, id).modules) for (const x of m.lessons) c.done(rowan, x.id);
  c.paper(rowan, id, "exam");
  await assert.rejects(c.say(rowan, mods[0].id, "Hint?"), { status: 409 });
  await c.settled();
});

test("the dials are read each time; an exam passed at 80 is certified in the school's one series", async () => {
  const { School, readHouse } = await import("../src/school.ts");
  const { join } = await import("node:path");
  const sp = new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia" });
  const school = new School(sp, readHouse(join(import.meta.dirname, "../school/house.json")));
  let week = 1;
  const c = new Courses(sp, { house: "THE HOUSE COURSE", teachers: () => staff, dials: () => ({ coursesAWeek: week }),
    certify: { make: (l, course, mark, teacher) => school.certifyCourse(l, course, mark, teacher), of: (l, course) => school.certificateFor(l, course) },
    hub: async (_m, _p, b: any) => b.ask === "syllabus" ? { plan: [{ title: "One", lessons: [{ title: "a" }] }] }
      : b.ask === "paper" ? { questions: [{ kind: "choice", text: "Q", choices: ["w", "x", "y", "z"], answer: 1 }] } : { right: true } });
  const id = c.start(rowan, "flow").id;
  assert.throws(() => c.start(rowan, "more"), /1 new courses a week/);
  week = 2;
  assert.ok(c.start(rowan, "more").id);
  await c.settled();
  for (const m of c.view(rowan, id).modules) for (const x of m.lessons) c.done(rowan, x.id);
  const p = c.paper(rowan, id, "exam");
  await c.settled();
  const r = await c.answer(rowan, p.id, { 0: 1 });
  assert.equal(r.certificate?.number, "CS-0001");
  assert.equal(r.certificate?.course, "flow");
  assert.equal(r.certificate?.teacher, "PACKET");
  assert.equal(c.view(rowan, id).certificate?.number, "CS-0001");
  assert.deepEqual(school.certificatesOf(rowan).map((x) => x.course), ["flow"]);
});

test("a lesson written before lessons had diagrams is given one, asked once; one that cannot be drawn is never asked again", async () => {
  const { c, asked } = make();
  const id = c.start(rowan, "trees").id;
  await c.settled();
  const first = c.view(rowan, id).modules[0].lessons[0];
  await c.lesson(rowan, first.id); await c.settled();
  assert.equal((await c.lesson(rowan, first.id)).lesson.diagram, undefined);   // the old lesson, while it is drawn
  await c.settled();
  const l = (await c.lesson(rowan, first.id)).lesson;
  assert.deepEqual(l.diagram, { kind: "flow", title: "Growth", steps: ["Seed", "Tree"] });
  assert.equal(l.placard, "P");
  assert.equal(asked.filter((b) => b.ask === "diagram").length, 1);
  const d = asked.find((b) => b.ask === "diagram");
  assert.equal(d.lesson, first.title);
  assert.match(d.book, /words/);

  const none = make({ diagram: () => { throw new Error("no hub"); } });
  const id2 = none.c.start(rowan, "rivers").id;
  await none.c.settled();
  const x = none.c.view(rowan, id2).modules[0].lessons[0];
  await none.c.lesson(rowan, x.id); await none.c.settled();
  await none.c.lesson(rowan, x.id); await none.c.settled();
  assert.equal((await none.c.lesson(rowan, x.id)).lesson.diagram, null);
  await none.c.settled();
  assert.equal(none.asked.filter((b) => b.ask === "diagram").length, 1);
});
