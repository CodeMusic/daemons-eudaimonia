// CALLOW SCHOOL's door (the daemon apps, DAEMONS docs/superpowers/plans/2026-12-14-daemon-apps-suite.md, stage 3): the
// house course, a learner's progress and marks, and the certificates. What the CALLOW SCHOOL app talks to, and nothing
// past it: the teacher's chat (stage 4) is relayed to the hub from here, never reached by an app.
//
// THE HOUSE COURSE is the game's seven floors and THE TEXTBOOK, as DAEMONS tools/school_export.py writes them into
// school/house.json: never edited here. A learner's course is a LEARNING space (the companion's form, C-433, as it
// is: Course, Module = floor, Lesson = topic, Quiz), one space a learner, in the site's own database (main.ts). A
// certificate is one item, numbered CS- by this site as the space's keeper, with a public check page.
//
// A MODEL ONLY FILLS WORDS: every mark is code. round(correct * 100 / total), and the game's own grades turn it into a
// letter. The midway quiz (five, after 4F) is never on a certificate. The final exam is about thirty of the game's paper,
// a new draw each sitting; a sitting at the pass mark (80, B-) or above makes the certificate (card D); another sitting
// waits a day after the last; the better mark stands. Short answers marked by the teacher come with stage 4.
//
// ONE LEARNER'S WORK IS THEIRS: a space is found by its learner and read by nobody else here; a check page shows only what
// the certificate says. Every word DRAFT.
import { readFileSync } from "node:fs";
import { Refused } from "./accounts.ts";
import type { Form, Item, Praxis, Space } from "./praxis.ts";

// ---- the house course, as the export wrote it ------------------------------------------------------------------------
export type Topic = { n: string; topic: string; title: string; board: string; book: string };
export type Floor = { floor: string; subject: string; chapter: number; title: string; placard: string; syllabus: string; objectives: string[];
                      intro: string; topics: Topic[]; summary: string[]; terms: string; questions: string[]; reading: string };
export type Question = { q: number; title: string; text: string; choices: string[]; answer: number };
export type House = { course: string; school: string; title: string; pass_mark: number; grades: { from: number; letter: string }[];
                      floors: Floor[]; paper: { section: string; questions: Question[] }[] };
export const readHouse = (file: string): House => JSON.parse(readFileSync(file, "utf8")) as House;

// ---- the forms ------------------------------------------------------------------------------------------------------
const TEXT = { type: "text" as const }, LONG = { type: "long" as const }, NUM = { type: "number" as const };
const OPEN = { name: "open", phase: "open" as const }, DONE = { name: "done", phase: "done" as const };
/** the companion's LEARNING form, as it is (daemons-companion server/src/lifemanagement/learning.ts, C-433, version 2) */
export const LEARNING: Form = {
  name: "learning", version: 2,
  kinds: {
    course: { title: "Course", prefix: "COURSE", states: [OPEN, DONE], fields: { subject: TEXT, tutor: TEXT, error: TEXT } },
    module: { title: "Module", prefix: "MODULE", states: [OPEN, DONE] },
    lesson: { title: "Lesson", prefix: "LESSON", states: [OPEN, DONE], fields: { body: LONG, writing: TEXT } },
    card: { title: "Card", prefix: "CARD", states: [OPEN], fields: { back: LONG, interval: NUM, ease: NUM, reps: NUM } },
    quiz: { title: "Quiz", prefix: "QUIZ", states: [OPEN, { name: "passed", phase: "done" }],
            fields: { questions: LONG, answers: LONG, marks: LONG, by: TEXT, tries: NUM } },
  },
  views: [{ name: "syllabus" }, { name: "review" }],
  rules: [{ kind: "lesson", arete: 3, cap: 9, daemon: [] }, { kind: "card", arete: 1, cap: 20, daemon: [] }, { kind: "quiz", arete: 5, cap: 15, daemon: [] }],
};
/** the certificates CALLOW SCHOOL gives, numbered by this site (it is the space's keeper): CS-1 is shown CS-0001 */
export const CERTIFICATES: Form = {
  name: "callow-certificates", version: 1,
  kinds: {
    cert: { title: "Certificate", prefix: "CS", states: [{ name: "given", phase: "done" }],
            fields: { learner: TEXT, course: TEXT, mark: NUM, letter: TEXT, teacher: TEXT, day: TEXT } },
  },
};

/** the house course's teacher (DRAFT, the mockup's: the user's to change); stage 4 gives each floor its own */
export const HOUSE_TEACHER = { id: 255, name: "PERIHELION" };
const MIDWAY = { after: 4, size: 5 };
export const EXAM_SIZE = 30;
export const RETAKE_MS = 24 * 3_600_000;
const QUIZ = "MIDWAY QUIZ", EXAM = "FINAL EXAM";

/** a learner: a person's account, or a DAEBOOK visitor (card C: the house course is open to both) */
export type Learner = { who: string };
const handleOf = (who: string, called?: (who: string) => string | null) => `@${called?.(who) ?? who.slice(who.indexOf(":") + 1)}`;
type Drawn = { id: string; section: string; title: string; text: string; choices: string[] }[];
type Marks = { mark: number; letter: string; passed: boolean; at: string; right: string[]; wrong: { id: string; answer: number }[] };

export const certNumber = (n: number) => `CS-${String(n).padStart(4, "0")}`;

export class School {
  private readonly p: Praxis;
  private readonly house: House;
  private readonly now: () => number;
  private readonly random: () => number;
  private readonly questions: Map<string, Question & { section: string }>;
  private readonly called?: (who: string) => string | null;
  constructor(p: Praxis, house: House, o: { now?: () => number; random?: () => number; /** E-128 */ called?: (who: string) => string | null } = {}) {
    this.called = o.called;
    this.p = p; this.house = house; this.now = o.now ?? Date.now; this.random = o.random ?? Math.random;
    this.questions = new Map(house.paper.flatMap((s, i) => s.questions.map((q) => [`${i + 1}.${q.q}`, { ...q, section: s.section }] as const)));
  }

  // ---- marking: code, the game's own ----------------------------------------------------------------------------------
  letter(mark: number): string { return this.house.grades.find((g) => mark >= g.from)?.letter ?? "F"; }
  mark(correct: number, total: number): number { return total ? Math.round((correct * 100) / total) : 0; }
  passes(mark: number): boolean { return mark >= this.house.pass_mark; }

  // ---- spaces ---------------------------------------------------------------------------------------------------------
  private spaceOf(l: Learner, make: boolean): Space | null {
    const title = `CALLOW SCHOOL: ${l.who}`;
    const s = this.p.spaces().find((x) => x.form?.name === LEARNING.name && x.title === title);
    if (s || !make) return s ?? null;
    return this.p.space(this.p.makeSpace({ title, prefix: "LEARN", form: LEARNING, reach: "home", actor: "eudaimonia" }))!;
  }
  private certSpace(): Space {
    const s = this.p.spaces().find((x) => x.form?.name === CERTIFICATES.name);
    return s ?? this.p.space(this.p.makeSpace({ title: "CALLOW SCHOOL's certificates", prefix: "CS", form: CERTIFICATES, reach: "home", actor: "eudaimonia" }))!;
  }
  private course(l: Learner): { space: Space; course: Item } | null {
    const space = this.spaceOf(l, false);
    const course = space && this.p.items(space.id, { kind: "course", archived: false }).find((c) => c.fields.subject === this.house.title);
    return space && course ? { space, course } : null;
  }

  /** the house course for a learner: made once, the floors as modules and their topics as lessons */
  enrol(l: Learner) {
    const had = this.course(l);
    if (had) return this.view(l);
    const space = this.spaceOf(l, true)!, by = { actor: l.who };
    this.p.transaction(() => {
      const course = this.p.make(space.id, "course", { title: this.house.title, subject: this.house.title, tutor: HOUSE_TEACHER.name }, by);
      for (const f of this.house.floors) {
        const m = this.p.make(space.id, "module", { title: `${f.floor}  ${f.subject}` }, { ...by, parent: course });
        for (const t of f.topics) this.p.make(space.id, "lesson", { title: `${t.n} ${t.title}` }, { ...by, parent: m });
      }
    });
    return this.view(l);
  }

  private lessons(space: Space, course: Item) {
    const mods = this.p.items(space.id, { kind: "module", parent: course.id, archived: false });
    return mods.map((m) => ({ module: m, lessons: this.p.items(space.id, { kind: "lesson", parent: m.id, archived: false }) }));
  }
  private quizzes(space: Space, course: Item, title: string) {
    return this.p.items(space.id, { kind: "quiz", parent: course.id, archived: false }).filter((q) => q.title === title);
  }
  private marksOf(q: Item): Marks | null { return q.fields.marks ? JSON.parse(String(q.fields.marks)) as Marks : null; }

  // ---- reading --------------------------------------------------------------------------------------------------------
  /** the course as the app shows it: every floor, its topics and which are read; the quiz, the exam, the certificate */
  view(l: Learner) {
    const c = this.course(l);
    const outline = this.house.floors.map((f) => ({ floor: f.floor, subject: f.subject, title: f.title, topics: f.topics.map((t) => ({ n: t.n, topic: t.topic, title: t.title })) }));
    const base = { course: { title: this.house.title, school: this.house.school, teacher: HOUSE_TEACHER, pass_mark: this.house.pass_mark, floors: outline } };
    if (!c) return { ...base, enrolled: false as const, certificates: this.certificatesOf(l) };
    const read = this.readOf(c.space, c.course);
    const sat = (title: string) => this.quizzes(c.space, c.course, title).map((q) => ({ id: q.id, at: q.made, marks: this.marksOf(q) }));
    const exams = sat(EXAM), done = exams.filter((e) => e.marks).map((e) => e.marks!);
    const best = done.reduce<Marks | null>((a, b) => (!a || b.mark > a.mark ? b : a), null);
    const last = done.reduce<string | null>((a, b) => (!a || b.at > a ? b.at : a), null);
    return {
      ...base, enrolled: true as const, read: [...read].sort(),
      quiz: { open: this.midwayOpen(read), sittings: sat(QUIZ).map((q) => ({ id: q.id, mark: q.marks?.mark ?? null })) },
      exam: { open: read.size === this.house.floors.length * 5, best: best && { mark: best.mark, letter: best.letter, passed: best.passed },
              sittings: exams.length, next: last ? new Date(Date.parse(last) + RETAKE_MS).toISOString() : null },
      certificate: this.certificateOf(l), certificates: this.certificatesOf(l),
    };
  }
  private readOf(space: Space, course: Item): Set<string> {
    return new Set(this.lessons(space, course).flatMap((m) => m.lessons.filter((x) => x.phase === "done").map((x) => x.title.split(" ")[0])));
  }
  private midwayOpen(read: Set<string>) {
    return this.house.floors.slice(0, MIDWAY.after).every((f) => f.topics.every((t) => read.has(t.n)));
  }

  /** a lesson, THE BOARD, THEN THE BOOK: the floor's placard and objectives, the board word for word, the book's section */
  lesson(n: string) {
    const f = this.house.floors.find((x) => x.topics.some((t) => t.n === n));
    if (!f) throw new Refused("No such lesson.", 404);
    const t = f.topics.find((x) => x.n === n)!, i = f.topics.indexOf(t);
    return { floor: f.floor, subject: f.subject, placard: f.placard, objectives: f.objectives, intro: i === 0 ? f.intro : null,
             n: t.n, topic: t.topic, title: t.title, board: t.board, book: t.book,
             // the floor's review comes after its last topic
             review: i === f.topics.length - 1 ? { summary: f.summary, terms: f.terms, questions: f.questions, reading: f.reading } : null };
  }

  /** a lesson read: its Lesson done, and its floor's Module once all five are */
  read(l: Learner, n: string) {
    const c = this.course(l) ?? (this.enrol(l), this.course(l)!);
    const mods = this.lessons(c.space, c.course);
    const m = mods.find((x) => x.lessons.some((y) => y.title.split(" ")[0] === n));
    if (!m) throw new Refused("No such lesson.", 404);
    const lesson = m.lessons.find((y) => y.title.split(" ")[0] === n)!;
    if (lesson.phase !== "done") this.p.state(lesson.id, "done", { actor: l.who });
    if (m.module.phase !== "done" && m.lessons.every((y) => y.id === lesson.id || y.phase === "done")) this.p.state(m.module.id, "done", { actor: l.who });
    return this.view(l);
  }

  // ---- the quiz and the exam ------------------------------------------------------------------------------------------
  private draw(sections: number[], size: number): Drawn {
    const per = sections.map(() => Math.floor(size / sections.length));
    // the rest go one each to sections drawn at random, never two to one
    const rest = size - per.reduce((a, b) => a + b, 0), order = sections.map((_, i) => i);
    for (let k = order.length - 1; k > 0; k--) { const j = Math.floor(this.random() * (k + 1)); [order[k], order[j]] = [order[j], order[k]]; }
    for (const i of order.slice(0, rest)) per[i]++;
    const out: Drawn = [];
    sections.forEach((s, i) => {
      const pool = this.house.paper[s - 1].questions.slice();
      for (let k = pool.length - 1; k > 0; k--) { const j = Math.floor(this.random() * (k + 1)); [pool[k], pool[j]] = [pool[j], pool[k]]; }
      for (const q of pool.slice(0, Math.min(per[i], pool.length)))
        out.push({ id: `${s}.${q.q}`, section: this.house.paper[s - 1].section, title: q.title, text: q.text, choices: q.choices });
    });
    return out;
  }

  /** the midway quiz: five from the first four floors' paper, marked at once, never on the certificate */
  quiz(l: Learner) {
    const c = this.course(l);
    if (!c) throw new Refused("Start the course first.", 409);
    if (!this.midwayOpen(this.readOf(c.space, c.course))) throw new Refused(`The midway quiz opens once the first ${MIDWAY.after} floors are read.`, 409);
    const waiting = this.quizzes(c.space, c.course, QUIZ).find((q) => !q.fields.marks);
    if (waiting) return { id: waiting.id, title: QUIZ, questions: JSON.parse(String(waiting.fields.questions)) as Drawn };
    const questions = this.draw([1, 2, 3, 4], MIDWAY.size);
    const id = this.p.make(c.space.id, "quiz", { title: QUIZ, questions: JSON.stringify(questions), by: "code", tries: 0 }, { actor: l.who, parent: c.course.id });
    return { id, title: QUIZ, questions };
  }

  /** a sitting of the final exam: about thirty, a new draw each sitting; another waits a day after the last was handed in */
  sit(l: Learner) {
    const c = this.course(l);
    if (!c) throw new Refused("Start the course first.", 409);
    const v = this.view(l);
    if (!v.enrolled || !v.exam.open) throw new Refused("The exam opens once every lesson is read.", 409);
    const sittings = this.quizzes(c.space, c.course, EXAM);
    const waiting = sittings.find((q) => !q.fields.marks);
    if (waiting) return { id: waiting.id, title: EXAM, questions: JSON.parse(String(waiting.fields.questions)) as Drawn };
    if (v.exam.next && Date.parse(v.exam.next) > this.now())
      throw new Refused(`Another sitting waits a day after the last: from ${v.exam.next}.`, 429);
    const questions = this.draw(this.house.paper.map((_, i) => i + 1), EXAM_SIZE);
    const id = this.p.make(c.space.id, "quiz", { title: EXAM, questions: JSON.stringify(questions), by: "code", tries: sittings.length + 1 },
                           { actor: l.who, parent: c.course.id });
    return { id, title: EXAM, questions };
  }

  /** answers handed in: marked by code, once. The exam's a pass makes the certificate (if none is held yet). */
  answer(l: Learner, id: string, answers: unknown) {
    const c = this.course(l);
    const q = c && this.p.items(c.space.id, { kind: "quiz", parent: c.course.id, archived: false }).find((x) => x.id === id);
    if (!c || !q) throw new Refused("No such quiz of yours.", 404);
    if (q.fields.marks) throw new Refused("That one is handed in already.", 409);
    const drawn = JSON.parse(String(q.fields.questions)) as Drawn;
    const given = answers && typeof answers === "object" ? answers as Record<string, unknown> : {};
    const right: string[] = [], wrong: { id: string; answer: number }[] = [];
    for (const d of drawn) {
      const truth = this.questions.get(d.id)!;
      if (given[d.id] === truth.answer) right.push(d.id); else wrong.push({ id: d.id, answer: truth.answer });
    }
    const mark = this.mark(right.length, drawn.length), exam = q.title === EXAM;
    const marks: Marks = { mark, letter: this.letter(mark), passed: exam && this.passes(mark), at: new Date(this.now()).toISOString(), right, wrong };
    this.p.transaction(() => {
      this.p.set(q.id, "answers", JSON.stringify(given), { actor: l.who });
      this.p.set(q.id, "marks", JSON.stringify(marks), { actor: "code" });
      if (exam && marks.passed) this.p.state(q.id, "passed", { actor: "code" });
    });
    let certificate = this.certificateOf(l);
    if (exam && marks.passed) {
      if (!certificate) certificate = this.certify(l, mark);
      else if (mark > certificate.mark) certificate = this.better(certificate, mark);   // the better mark stands
      if (c.course.phase !== "done") this.p.state(c.course.id, "done", { actor: "code" });
    }
    return { mark, letter: marks.letter, passed: marks.passed, right, wrong, certificate,
             counts: exam ? "the exam: the better mark stands" : "the midway quiz: never on the certificate" };
  }

  // ---- certificates ---------------------------------------------------------------------------------------------------
  private certs() { return this.p.items(this.certSpace().id, { kind: "cert", archived: false }); }
  private shownCert(it: Item) {
    return { number: certNumber(it.number ?? 0), learner: handleOf(String(it.fields.learner), this.called), course: String(it.fields.course),
             mark: Number(it.fields.mark), letter: String(it.fields.letter), teacher: String(it.fields.teacher), day: String(it.fields.day) };
  }
  certificateOf(l: Learner) {
    const it = this.certs().find((x) => x.fields.learner === l.who && x.fields.course === this.house.title);
    return it ? this.shownCert(it) : null;
  }
  private certify(l: Learner, mark: number) { return this.certifyCourse(l, this.house.title, mark, HOUSE_TEACHER.name); }
  /** a course passed at the pass mark: its certificate, made once; a better mark later stands (the house course's, and a
   *  member's own course's, stage 4: courses.ts hands its passes here, so every certificate is numbered in one series) */
  certifyCourse(l: Learner, course: string, mark: number, teacher: string) {
    const had = this.certs().find((x) => x.fields.learner === l.who && x.fields.course === course);
    if (had) return mark > Number(had.fields.mark) ? this.better(this.shownCert(had), mark) : this.shownCert(had);
    const id = this.p.make(this.certSpace().id, "cert", {
      title: `${course}, ${handleOf(l.who, this.called)}`, learner: l.who, course, mark, letter: this.letter(mark),
      teacher, day: new Date(this.now()).toISOString().slice(0, 10),
    }, { actor: "code" });
    return this.shownCert(this.p.item(id)!);
  }
  /** a learner's account was deleted: their courses (the house course's and their own, one space) and certificates are
   *  taken down; a certificate's check page then finds no such certificate */
  forget(l: Learner): number {
    const space = this.spaceOf(l, false);
    const all = [...(space ? this.p.items(space.id, { archived: false }) : []), ...this.certs().filter((x) => x.fields.learner === l.who)];
    this.p.transaction(() => { for (const i of all) this.p.archive(i.id, true, { actor: "eudaimonia" }); });
    return all.length;
  }
  /** every certificate a learner holds, the house course's and their own courses' */
  certificatesOf(l: Learner) { return this.certs().filter((x) => x.fields.learner === l.who).map((x) => this.shownCert(x)); }
  /** a lane's daemon's certificates, always shown on its work side (stage 5.1) */
  daemonCertificates() {
    return this.certs().filter((x) => String(x.fields.learner).startsWith("daemon:")).map((x) => ({ lane: String(x.fields.learner).slice(7), ...this.shownCert(x) }));
  }
  /** the courses lanes' daemons enrolled in, and when */
  daemonEnrolments() {
    return this.p.spaces().filter((x) => x.form?.name === LEARNING.name && x.title.startsWith("CALLOW SCHOOL: daemon:"))
      .flatMap((x) => this.p.items(x.id, { kind: "course", archived: false }).map((c) => ({ lane: x.title.slice("CALLOW SCHOOL: daemon:".length), course: c.title, at: c.made })));
  }
  /** a course's certificate, by its title */
  certificateFor(l: Learner, course: string) {
    const it = this.certs().find((x) => x.fields.learner === l.who && x.fields.course === course);
    return it ? this.shownCert(it) : null;
  }
  private better(was: ReturnType<School["shownCert"]>, mark: number) {
    const it = this.certs().find((x) => certNumber(x.number ?? 0) === was.number)!;
    this.p.transaction(() => {
      this.p.set(it.id, "mark", mark, { actor: "code" });
      this.p.set(it.id, "letter", this.letter(mark), { actor: "code" });
    });
    return this.shownCert(this.p.item(it.id)!);
  }
  /** every certificate given, with whose it is (DRIVE keeps a copy in its holder's, d-Suite 4.3) */
  certificates() { return this.certs().map((it) => ({ ...this.shownCert(it), who: String(it.fields.learner) })); }
  /** a certificate by its number, for the public check page: what it says and nothing else */
  check(number: string) {
    const m = /^CS-?(\d{1,6})$/i.exec(number.trim());
    const it = m ? this.certs().find((x) => x.number === Number(m[1])) : undefined;
    return it ? this.shownCert(it) : null;
  }
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
/** GET /cs/<n>: the public check page. Plain words, on the house's paper; not a real qualification, said plainly. */
export function checkPage(c: ReturnType<School["check"]>, asked: string): string {
  const body = c
    ? `<p class="k">CALLOW SCHOOL</p><h1>Certificate ${esc(c.number)}</h1>
<p>This certifies that <b>${esc(c.learner)}</b> completed <b>${esc(c.course)}</b> with the mark <b>${c.mark}</b> (${esc(c.letter)}), on ${esc(c.day)}.</p>
<p>Taught by ${esc(c.teacher)}. Examined by THE BOARD.</p>`
    : `<p class="k">CALLOW SCHOOL</p><h1>No certificate ${esc(asked)}</h1><p>No certificate has that number.</p>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>CALLOW SCHOOL certificate check</title><meta name="robots" content="noindex">
<style>body{background:#e9e3d3;font:16px/1.5 Georgia,serif;color:#222;margin:0;padding:24px}main{max-width:560px;margin:auto;background:#f4efe2;border:1px solid #d9cfb8;border-radius:9px;padding:24px}.k{letter-spacing:.2em;font-size:12px;margin:0}h1{margin:.2em 0 .6em;font-size:22px}small{display:block;margin-top:2em;color:#555}</style></head>
<body><main>${body}<small>This is a certificate of CALLOW SCHOOL, a school in a game and on this site. It is not a real qualification.</small></main></body></html>`;
}
