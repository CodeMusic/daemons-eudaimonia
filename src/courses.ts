// CALLOW SCHOOL, a new course and its teacher (the daemon apps plan, DAEMONS docs/superpowers/plans/2026-12-14-daemon-apps-suite.md,
// stage 4.5): what the site keeps of a course a member starts, and the relay to the hub's teacher. The words are the hub's
// (daemons-companion lifemanagement/teaching.ts, POST /api/ai/school); the course, its edits and every mark that code can
// give are kept here, in the learner's own LEARNING space beside the house course (school.ts).
//
// CARD C: a member starts a course; a visitor takes the house course only, and is refused here. THE DIALS: new courses a
// week (two) and regenerates a day (ten), turned in SETTINGS (DAEMONS FRM/dials.json: callow-courses-week, callow-regenerates-day). A course's teacher is chosen by fit (4.6): the school's own staff first, then a lane
// daemon moonlighting, by a type the subject names, then an open and careful nature; the learner may ask for another.
//
// What the teacher is asked runs in the background: the app sees "asking", then the course. The teacher is closed while an
// exam is open. A short answer is marked by the teacher against its key only; a choice by code. Every word is DRAFT.
import { Refused } from "./accounts.ts";
import type { Item, Praxis, Space } from "./praxis.ts";
import { HOUSE_TEACHER, LEARNING, type Learner } from "./school.ts";
import { disciplineOf, isDiscipline, teacherCard, type Discipline, type Faculty } from "./faculty.ts";

export type Nature = { O: number; C: number; E: number; A: number; N: number };
export type Teacher = { id: number; name: string; types: string[]; nature: Nature | null; staff: boolean; faculty?: Faculty };
export type Hub = (method: string, path: string, body: unknown, ms: number) => Promise<any>;
export type Cert = { number: string; learner: string; course: string; mark: number; letter: string; teacher: string; day: string };
/** the school's certificates (school.ts), one series for every course */
export type Certify = { make: (l: Learner, course: string, mark: number, teacher: string) => Cert; of: (l: Learner, course: string) => Cert | null };
export type PlanModule = { title: string; edited?: boolean; lessons: { title: string; edited?: boolean }[] };
type Paper = ({ kind: "choice"; text: string; choices: string[]; answer: number } | { kind: "short"; text: string; key: string })[];
type ChatLine = { who: "learner" | "teacher"; said: string };

export const DIALS = { coursesAWeek: 2, regeneratesADay: 10 };
const WEEK = 7 * 86_400_000, DAY = 86_400_000;
const QUIZ = "MIDWAY QUIZ", EXAM = "FINAL EXAM", REGENERATED = "regenerate asked";
const SIZE = { quiz: { size: 6, shorts: 1 }, exam: { size: 20, shorts: 3 } };
const PASS = 80;
const clean = (v: unknown, most: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, most);
const isMember = (l: Learner) => l.who.startsWith("person:");

/** 4.6, as the companion's teaching.ts has it: staff, then FACULTY in the course's discipline (10 a point of strength;
 *  without a discipline, a type the subject names), then O + C (the CALLOW SCHOOL design, 2026-12-20) */
export function teacherFor(subject: string, all: Teacher[], not: number[] = [], discipline: Discipline | null = null): Teacher | null {
  const words = new Set(subject.toLowerCase().split(/[^a-z]+/).filter(Boolean));
  const fit = (c: Teacher) => discipline ? 10 * (c.faculty?.find((f) => f.discipline === discipline)?.strength ?? 0)
    : (c.types.some((t) => words.has(t.toLowerCase())) ? 30 : 0);
  const score = (c: Teacher) => (c.staff ? 100 : 0) + fit(c) + (c.nature ? c.nature.O + c.nature.C : 0);
  return all.filter((c) => !not.includes(c.id)).sort((a, b) => score(b) - score(a) || a.id - b.id)[0] ?? null;
}
/** the midway quiz after the middle module, the final exam after the last (teaching.ts papersAt) */
export function papersAt(n: number) { return { midway: n >= 3 ? Math.floor((n - 1) / 2) : null, final: n ? n - 1 : null }; }

export class Courses {
  private readonly busy = new Set<Promise<unknown>>();
  private readonly p: Praxis;
  private readonly o: { hub: Hub | null; teachers: () => Teacher[]; now?: () => number; house: string; certify?: Certify;
                        /** THE DIALS, read each time they are needed (SETTINGS turns them: callow-courses-week, callow-regenerates-day) */
                        dials?: () => Partial<typeof DIALS> };
  constructor(p: Praxis, o: Courses["o"]) { this.p = p; this.o = o; }
  private now() { return this.o.now?.() ?? Date.now(); }
  private dial<K extends keyof typeof DIALS>(k: K) { return this.o.dials?.()[k] ?? DIALS[k]; }
  /** for the tests: every ask in the background answered */
  async settled() { while (this.busy.size) await Promise.all([...this.busy]); }
  private later(work: () => Promise<void>) { const t = work().catch(() => undefined).finally(() => this.busy.delete(t)); this.busy.add(t); }

  private member(l: Learner) { if (!isMember(l)) throw new Refused("A new course is for members: sign in. A visitor takes the house course.", 403); }
  private spaceOf(l: Learner): Space {
    const title = `CALLOW SCHOOL: ${l.who}`;
    const s = this.p.spaces().find((x) => x.form?.name === LEARNING.name && x.title === title);
    return s ?? this.p.space(this.p.makeSpace({ title, prefix: "LEARN", form: LEARNING, reach: "home", actor: "eudaimonia" }))!;
  }
  private mine(l: Learner, id: unknown, kind: string): Item {
    const it = this.p.item(String(id ?? ""));
    if (!it || it.archived || it.kind !== kind || it.space !== this.spaceOf(l).id) throw new Refused(`No such ${kind} of yours.`, 404);
    return it;
  }
  private courseOf(it: Item): Item { let c = it; for (let i = 0; i < 4 && c.kind !== "course"; i++) c = this.p.item(c.parent!)!; return c; }
  private teacherOf(c: Item): { id: number; name: string } {
    const [id, name] = String(c.fields.tutor ?? "").split(":");
    return { id: Number(id), name: name ?? "" };
  }
  private kids(id: string, kind: string) { return this.p.items(this.p.item(id)!.space, { kind, parent: id, archived: false }); }
  private edited(l: Learner, it: Item) { return this.p.writes(it.id, "title").some((w) => w.actor === l.who); }
  private plan(l: Learner, c: Item): PlanModule[] {
    return this.kids(c.id, "module").map((m) => ({ title: m.title, edited: this.edited(l, m),
      lessons: this.kids(m.id, "lesson").map((x) => ({ title: x.title, edited: this.edited(l, x) })) }));
  }
  private async ask(c: Item, body: Record<string, unknown>, ms = 300_000): Promise<any> {
    if (!this.o.hub) throw new Error("No teacher answers on this site: it has no hub.");   // DRAFT
    const t = this.teacherOf(c);
    const r = await this.o.hub("POST", "/api/ai/school", { species: t.id, nickname: t.name, ...body }, ms);
    if (!r || r.error) throw new Error(r?.error ?? "The teacher did not answer.");   // DRAFT
    return r;
  }
  /** the teacher as a learner meets it (the CALLOW SCHOOL design): no mood, a teacher and not its weather */
  private card(id: number) {
    const t = this.o.teachers().find((x) => x.id === id);
    return t ? teacherCard(t, { passed: this.passedBy(id), withMood: false }) : null;
  }
  private asking(c: Item) { return /:(asking)$/.test(String(c.fields.tutor ?? "")); }

  /** every member's course and its teacher, for the teacher's TAUGHT milestone (stage 5.1): no learner, no subject */
  taught(): { teacher: number; at: string; id: string }[] {
    return this.p.spaces().filter((x) => x.form?.name === LEARNING.name).flatMap((x) => this.p.items(x.id, { kind: "course", archived: false }))
      .filter((c) => c.fields.subject !== this.o.house && this.kids(c.id, "module").length)
      .map((c) => ({ teacher: this.teacherOf(c).id, at: c.made, id: c.id }));
  }
  /** FACULTY's lean: each member's course a teacher taught whose final exam was passed, by its discipline (read from its words) */
  passedBy(teacher: number): Discipline[] {
    return this.p.spaces().filter((x) => x.form?.name === LEARNING.name).flatMap((x) => this.p.items(x.id, { kind: "course", archived: false }))
      .filter((c) => c.fields.subject !== this.o.house && this.teacherOf(c).id === teacher && this.kids(c.id, "quiz").some((q) =>
        q.title === EXAM && q.fields.marks && (JSON.parse(String(q.fields.marks)) as { mark: number }).mark >= PASS))
      .flatMap((c) => { const d = disciplineOf(String(c.fields.subject)); return d ? [d] : []; });
  }
  // ---- reading -------------------------------------------------------------------------------------------------------
  courses(l: Learner) {
    if (!isMember(l)) return [];
    const s = this.spaceOf(l);
    return this.p.items(s.id, { kind: "course", archived: false }).filter((c) => c.fields.subject !== this.o.house).map((c) => this.view(l, c.id));
  }
  view(l: Learner, id: string) {
    const c = this.mine(l, id, "course"), t = this.teacherOf(c), tutor = String(c.fields.tutor ?? "");
    const mods = this.kids(c.id, "module"), at = papersAt(mods.length);
    const open = this.p.proposals(c.space, "open").filter((pr) => pr.op === "make" && mods.some((m) => (pr.value as { parent?: string })?.parent === m.id));
    const paper = (title: string) => this.kids(c.id, "quiz").filter((q) => q.title === title)
      .map((q) => ({ id: q.id, mark: q.fields.marks ? (JSON.parse(String(q.fields.marks)) as { mark: number }).mark : null }));
    return {
      id: c.id, subject: String(c.fields.subject), teacher: { id: t.id, name: t.name, card: this.card(t.id) },
      asking: /:asking$/.test(tutor), error: String(c.fields.error ?? "") || null, done: c.phase === "done",
      modules: mods.map((m, i) => ({ id: m.id, title: m.title, edited: this.edited(l, m), done: m.phase === "done",
        quizAfter: at.midway === i, examAfter: at.final === i,
        lessons: this.kids(m.id, "lesson").map((x) => ({ id: x.id, title: x.title, edited: this.edited(l, x), written: !!x.fields.body, done: x.phase === "done" })) })),
      proposals: open.map((pr) => ({ id: pr.id, title: String((pr.value as { title?: string })?.title ?? ""), module: String((pr.value as { parent?: string })?.parent ?? "") })),
      quiz: paper(QUIZ), exam: paper(EXAM),
      certificate: this.o.certify?.of(l, String(c.fields.subject)) ?? null,
    };
  }

  // ---- a new course: the member's, given a teacher by fit, its syllabus asked in the background ----------------------
  /** a course's discipline: asked of the hub once (local first, its school ask "discipline"), else read from its words */
  async discipline(subject: string): Promise<Discipline | null> {
    try {
      const r = this.o.hub ? await this.o.hub("POST", "/api/ai/school", { species: HOUSE_TEACHER.id, ask: "discipline", subject }, 10_000) : null;
      if (isDiscipline(r?.discipline)) return r.discipline;
    } catch { /* the keyword fallback */ }
    return disciplineOf(subject);
  }
  /** a new course, its discipline asked first (the route's way in) */
  async begin(l: Learner, subject: unknown) { this.member(l); return this.start(l, subject, [], await this.discipline(clean(subject, 80))); }
  async anotherFor(l: Learner, id: unknown) {
    const c = this.mine(l, id, "course");
    return this.another(l, id, await this.discipline(String(c.fields.subject)));
  }
  start(l: Learner, subject: unknown, not: number[] = [], discipline: Discipline | null = null) {
    this.member(l);
    const sub = clean(subject, 80);
    if (!sub) throw new Refused("Name what you would like to learn.");
    const s = this.spaceOf(l), since = this.now() - WEEK;
    const made = this.p.items(s.id, { kind: "course" }).filter((c) => c.fields.subject !== this.o.house && Date.parse(c.made) > since).length;
    if (made >= this.dial("coursesAWeek")) throw new Refused(`${this.dial("coursesAWeek")} new courses a week: the next one can start later this week.`, 429);   // DRAFT
    const t = teacherFor(sub, this.o.teachers(), not, discipline ?? disciplineOf(sub));
    if (!t) throw new Refused("No teacher is free to take a new course.", 503);
    const id = this.p.make(s.id, "course", { title: sub, subject: sub, tutor: `${t.id}:${t.name}:asking`, error: "" }, { actor: l.who });
    this.later(() => this.syllabus(l, id));
    return this.view(l, id);
  }
  /** another teacher, asked for by the learner (4.6) */
  another(l: Learner, id: unknown, discipline: Discipline | null = null) {
    const c = this.mine(l, id, "course"), was = this.teacherOf(c);
    const had = this.p.writes(c.id, "tutor").map((w) => Number(String(w.value).split(":")[0]));   // every teacher it has had
    const t = teacherFor(String(c.fields.subject), this.o.teachers(), [...had, was.id], discipline ?? disciplineOf(String(c.fields.subject)));
    if (!t) throw new Refused("No other teacher is free for this course.", 409);
    this.p.set(c.id, "tutor", `${t.id}:${t.name}`, { actor: l.who });
    return this.view(l, c.id);
  }
  private async syllabus(l: Learner, id: string, part?: { module: number; lesson?: number }) {
    const c = this.p.item(id)!;
    const t = this.teacherOf(c), base = `${t.id}:${t.name}`;
    try {
      const plan = this.plan(l, c);
      const r = await this.ask(c, { ask: "syllabus", subject: c.fields.subject, plan, part });
      const proposed = (Array.isArray(r.plan) ? r.plan : []) as PlanModule[];
      if (!proposed.length) throw new Error("The teacher gave no syllabus this time. Ask again.");   // DRAFT
      this.lay(l, c, proposed, part);
      this.p.set(id, "tutor", base, { actor: "code" });
      this.p.set(id, "error", "", { actor: "code" });
    } catch (e) {
      this.p.set(id, "tutor", `${base}:failed`, { actor: "code" });
      this.p.set(id, "error", (e as Error).message.slice(0, 200), { actor: "code" });
    }
  }
  /** a proposal laid over the course: whole, every module the learner edited stays; a part, nothing else moves */
  private lay(l: Learner, c: Item, proposed: PlanModule[], part?: { module: number; lesson?: number }) {
    const mods = this.kids(c.id, "module"), by = { actor: "teacher" };
    this.p.transaction(() => {
      const fill = (m: string, lessons: { title: string }[]) => { for (const x of lessons.slice(0, 6)) this.p.make(c.space, "lesson", { title: clean(x.title, 120) }, { ...by, parent: m }); };
      if (part) {
        const m = mods[part.module], fresh = proposed[0];
        if (!m || !fresh) return;
        if (part.lesson === undefined) {
          for (const x of this.kids(m.id, "lesson")) this.p.archive(x.id, true, by);
          this.p.set(m.id, "title", clean(fresh.title, 120), by);
          fill(m.id, fresh.lessons);
        } else {
          const x = this.kids(m.id, "lesson")[part.lesson];
          if (x && fresh.lessons[0]) { this.p.set(x.id, "title", clean(fresh.lessons[0].title, 120), by); this.p.set(x.id, "body", "", by); }
        }
        return;
      }
      const touched = (m: Item) => this.edited(l, m) || this.kids(m.id, "lesson").some((x) => this.edited(l, x));
      const keep = new Set(mods.filter(touched).map((m) => m.title.toLowerCase()));
      const fresh = proposed.filter((m) => !keep.has(m.title.toLowerCase()));
      for (const m of mods) if (!touched(m)) { for (const x of this.kids(m.id, "lesson")) this.p.archive(x.id, true, by); this.p.archive(m.id, true, by); }
      for (const f of fresh.slice(0, 8 - keep.size)) { const m = this.p.make(c.space, "module", { title: clean(f.title, 120) }, { ...by, parent: c.id }); fill(m, f.lessons); }
    });
  }

  // ---- editing and asking again (4.2) --------------------------------------------------------------------------------
  /** the learner's own words for a module or lesson: an edit, which a whole regenerate keeps */
  rename(l: Learner, id: unknown, title: unknown) {
    const it = this.p.item(String(id ?? ""));
    if (!it || (it.kind !== "module" && it.kind !== "lesson")) throw new Refused("A module or a lesson.", 404);
    this.mine(l, id, it.kind);
    const t = clean(title, 120);
    if (!t) throw new Refused("It needs some words.");
    this.p.set(it.id, "title", t, { actor: l.who });
    return this.view(l, this.courseOf(it).id);
  }
  regenerate(l: Learner, id: unknown, part?: { module?: unknown; lesson?: unknown }) {
    const c = this.mine(l, id, "course");
    if (this.asking(c)) throw new Refused("The teacher is still at it.", 409);
    const s = this.spaceOf(l), since = this.now() - DAY;
    const today = this.p.items(s.id, { kind: "course" }).flatMap((x) => this.p.notes(x.id)).filter((n) => n.text === REGENERATED && Date.parse(n.at ?? "") > since).length;
    if (today >= this.dial("regeneratesADay")) throw new Refused(`${this.dial("regeneratesADay")} regenerates a day: ask again tomorrow.`, 429);   // DRAFT
    const mods = this.kids(c.id, "module");
    let at: { module: number; lesson?: number } | undefined;
    if (part?.module !== undefined) {
      const mi = mods.findIndex((m) => m.id === part.module);
      if (mi < 0) throw new Refused("No such module in this course.", 404);
      const li = part.lesson === undefined ? undefined : this.kids(mods[mi].id, "lesson").findIndex((x) => x.id === part.lesson);
      if (li !== undefined && li < 0) throw new Refused("No such lesson in that module.", 404);
      at = { module: mi, lesson: li };
    }
    const t = this.teacherOf(c);
    this.p.transaction(() => {
      this.p.set(c.id, "tutor", `${t.id}:${t.name}:asking`, { actor: "code" });
      this.p.note(c.id, REGENERATED, { actor: l.who, at: new Date(this.now()).toISOString() });
    });
    this.later(() => this.syllabus(l, c.id, at));
    return this.view(l, c.id);
  }

  // ---- a lesson: THE BOARD, THEN THE BOOK, written by the teacher when first opened -----------------------------------
  async lesson(l: Learner, id: unknown) {
    const x = this.mine(l, id, "lesson"), m = this.p.item(x.parent!)!, c = this.courseOf(x);
    if (!x.fields.body) {
      if (x.fields.writing) return { id: x.id, title: x.title, writing: true, lesson: null };
      this.p.set(x.id, "writing", new Date(this.now()).toISOString(), { actor: "code" });
      this.later(async () => {
        try {
          const r = await this.ask(c, { ask: "lesson", course: c.fields.subject, module: m.title, lesson: x.title });
          this.p.transaction(() => { this.p.set(x.id, "body", JSON.stringify(r.lesson), { actor: "teacher" }); this.p.set(x.id, "writing", "", { actor: "code" }); });
        } catch { this.p.set(x.id, "writing", "", { actor: "code" }); }
      });
      return { id: x.id, title: x.title, writing: true, lesson: null };
    }
    const lesson = JSON.parse(String(x.fields.body));
    // the user, 2026-12-16: lessons have diagrams. One written before they did is given one, asked once; a diagram that
    // could not be drawn is kept as null, so it is never asked again
    // (its `writing` field marks the drawing: the LEARNING form's lesson has no field of its own for it)
    if (lesson && lesson.diagram === undefined && !x.fields.writing) {
      this.p.set(x.id, "writing", new Date(this.now()).toISOString(), { actor: "code" });
      this.later(async () => {
        let diagram: unknown = null;
        try {
          const r = await this.ask(c, { ask: "diagram", course: c.fields.subject, module: m.title, lesson: x.title, book: bookOf(String(x.fields.body)) }, 120_000);
          if (r && typeof r.diagram === "object") diagram = r.diagram;
        } catch { /* left without one */ }
        const now = this.p.item(x.id);
        if (!now?.fields.body) return;
        this.p.transaction(() => {
          this.p.set(x.id, "body", JSON.stringify({ ...JSON.parse(String(now.fields.body)), diagram }), { actor: "teacher" });
          this.p.set(x.id, "writing", "", { actor: "code" });
        });
      });
    }
    return { id: x.id, title: x.title, writing: false, lesson };
  }
  done(l: Learner, id: unknown) {
    const x = this.mine(l, id, "lesson"), m = this.p.item(x.parent!)!;
    this.p.transaction(() => {
      if (x.phase !== "done") this.p.state(x.id, "done", { actor: l.who });
      if (m.phase !== "done" && this.kids(m.id, "lesson").every((y) => y.id === x.id || y.phase === "done")) this.p.state(m.id, "done", { actor: l.who });
    });
    return this.view(l, this.courseOf(x).id);
  }
  /** a lesson the teacher proposed, accepted or declined by the learner */
  decide(l: Learner, proposal: unknown, yes: boolean) {
    const pr = this.p.proposal(String(proposal ?? ""));
    if (!pr || pr.status !== "open" || this.p.item(String((pr.value as { parent?: string })?.parent ?? ""))?.space !== this.spaceOf(l).id) throw new Refused("No such proposal of yours.", 404);
    if (yes) this.p.accept(pr.id, { actor: l.who }); else this.p.decline(pr.id, { actor: l.who });
    const m = this.p.item(String((pr.value as { parent?: string }).parent))!;
    return this.view(l, this.courseOf(m).id);
  }

  // ---- the quiz and the exam (4.3) ----------------------------------------------------------------------------------
  private open(c: Item, title: string) { return this.kids(c.id, "quiz").find((q) => q.title === title && !q.fields.marks) ?? null; }
  private shown(q: Item) {
    const paper = JSON.parse(String(q.fields.questions || "[]")) as Paper;
    return { id: q.id, title: q.title, writing: !paper.length, questions: paper.map((x, i) => x.kind === "choice" ? { n: i, kind: x.kind, text: x.text, choices: x.choices } : { n: i, kind: x.kind, text: x.text }) };
  }
  paper(l: Learner, id: unknown, which: "quiz" | "exam") {
    const c = this.mine(l, id, "course"), mods = this.kids(c.id, "module"), at = papersAt(mods.length);
    const upto = which === "quiz" ? at.midway : at.final;
    if (upto === null) throw new Refused("This course has no midway quiz.", 409);
    if (!mods.slice(0, upto + 1).every((m) => m.phase === "done")) throw new Refused(which === "quiz" ? "The quiz opens once the first half is read." : "The exam opens once every lesson is read.", 409);
    const title = which === "quiz" ? QUIZ : EXAM, had = this.open(c, title);
    if (had) return this.shown(had);
    const q = this.p.make(c.space, "quiz", { title, questions: "", answers: "", marks: "", by: "teacher", tries: 0 }, { actor: l.who, parent: c.id });
    const lessons = mods.slice(0, upto + 1).flatMap((m) => this.kids(m.id, "lesson").map((x) => x.title));
    this.later(async () => {
      const r = await this.ask(c, { ask: "paper", course: c.fields.subject, lessons, ...SIZE[which] });
      this.p.set(q, "questions", JSON.stringify(r.questions), { actor: "teacher" });
    });
    return this.shown(this.p.item(q)!);
  }
  readPaper(l: Learner, id: unknown) { return this.shown(this.mine(l, id, "quiz")); }
  /** marked: a choice by code, a short answer by the teacher against its key only (a mark it cannot give is wrong, and says so) */
  async answer(l: Learner, id: unknown, answers: unknown) {
    const q = this.mine(l, id, "quiz"), c = this.courseOf(q);
    if (q.fields.marks) throw new Refused("That one is handed in already.", 409);
    const paper = JSON.parse(String(q.fields.questions || "[]")) as Paper;
    if (!paper.length) throw new Refused("The teacher is still writing it.", 409);
    const given = (answers && typeof answers === "object" ? answers : {}) as Record<string, unknown>;
    const right: number[] = [], unmarked: number[] = [];
    for (const [i, x] of paper.entries()) {
      if (x.kind === "choice") { if (given[i] === x.answer) right.push(i); continue; }
      const said = clean(given[i], 300);
      if (!said) continue;
      const r = await this.ask(c, { ask: "mark", question: x.text, key: x.key, given: said }, 60_000).catch(() => null);
      if (r?.right === true) right.push(i); else if (!r) unmarked.push(i);
    }
    const mark = Math.round((right.length * 100) / paper.length), exam = q.title === EXAM, passed = exam && mark >= PASS;
    this.p.transaction(() => {
      this.p.set(q.id, "answers", JSON.stringify(given), { actor: l.who });
      this.p.set(q.id, "marks", JSON.stringify({ mark, right, unmarked, at: new Date(this.now()).toISOString() }), { actor: "code" });
      if (passed) { this.p.state(q.id, "passed", { actor: "code" }); if (c.phase !== "done") this.p.state(c.id, "done", { actor: "code" }); }
    });
    // a pass at 80 is certified like the house course's (card D), numbered in the same series; the better mark stands
    const certificate = passed && this.o.certify ? this.o.certify.make(l, String(c.fields.subject), mark, this.teacherOf(c).name) : null;
    return { mark, passed, right, unmarked, key: paper.map((x) => (x.kind === "choice" ? x.answer : x.key)), certificate };
  }

  // ---- ASK THE TEACHER, per module (4.4): kept as notes on the Module ------------------------------------------------
  chat(l: Learner, module: unknown) {
    const m = this.mine(l, module, "module");
    return this.p.notes(m.id).map((n) => { try { return JSON.parse(n.text) as ChatLine; } catch { return null; } }).filter((x): x is ChatLine => !!x);
  }
  async say(l: Learner, module: unknown, said: unknown) {
    const m = this.mine(l, module, "module"), c = this.courseOf(m), words = clean(said, 2000);
    if (!words) throw new Refused("Say something to the teacher.");
    if (this.open(c, EXAM)) throw new Refused("The teacher is closed during an exam.", 409);   // DRAFT
    const mods = this.kids(c.id, "module"), lines = this.chat(l, m.id);
    const marks = (t: string) => this.kids(c.id, "quiz").filter((q) => q.title === t && q.fields.marks).map((q) => (JSON.parse(String(q.fields.marks)) as { mark: number }).mark).pop() ?? null;
    const at = papersAt(mods.length);
    const briefing = {
      course: c.fields.subject, module: m.title,
      syllabus: mods.map((x, i) => ({ title: x.title, done: x.phase === "done", mark: i === at.midway ? marks(QUIZ) : i === at.final ? marks(EXAM) : null })),
      lessons: this.kids(m.id, "lesson").map((x) => ({ title: x.title, text: x.fields.body ? bookOf(String(x.fields.body)) : "(not written yet)" })),
      covered: lines.filter((x) => x.who === "learner").map((x) => x.said).slice(-8),
    };
    const history: { said: string; answer: string }[] = [];
    for (let i = 0; i + 1 < lines.length; i++) if (lines[i].who === "learner" && lines[i + 1].who === "teacher") history.push({ said: lines[i].said, answer: lines[i + 1].said });
    const r = await this.ask(c, { ask: "chat", briefing, said: words, history: history.slice(-6) }, 300_000);
    this.p.transaction(() => {
      this.p.note(m.id, JSON.stringify({ who: "learner", said: words }), { actor: l.who });
      this.p.note(m.id, JSON.stringify({ who: "teacher", said: String(r.answer) }), { actor: "teacher" });
      if (typeof r.lesson === "string" && r.lesson.trim()) this.p.proposeMake(c.space, "lesson", { title: clean(r.lesson, 120) }, { parent: m.id, actor: "teacher" });
    });
    return { chat: this.chat(l, m.id), proposed: typeof r.lesson === "string" ? r.lesson : null };
  }
}
/** a written lesson's book and board, as the teacher's source */
function bookOf(body: string): string {
  try {
    const b = JSON.parse(body) as { board?: string[]; book?: string[]; diagram?: Record<string, unknown> | null };
    return [...(b.board ?? []), ...(b.book ?? []), ...(b.diagram ? [diagramWords(b.diagram)] : [])].join(" ");
  } catch { return body; }
}
/** a lesson's diagram in words (the hub's teaching.ts diagramWords), so the teacher can cite it */
function diagramWords(d: Record<string, unknown>): string {
  const list = (v: unknown) => (Array.isArray(v) ? v.map((x) => (Array.isArray(x) ? x.join(" / ") : typeof x === "object" && x ? Object.values(x).join(" ") : String(x))) : []);
  return [d.title, d.whole, ...list(d.steps), ...list(d.parts), ...list(d.sides), ...list(d.rows), ...list(d.links)].filter(Boolean).join(", ");
}
