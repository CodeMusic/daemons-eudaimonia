// THE DAEMONS LEARN (the daemon apps plan, stage 5.3): off duty, a lane's daemon with openness high and its RESTLESS drive
// low may take CALLOW SCHOOL's house course as a learner of its own ("daemon:<lane>"): it enrols, reads a floor a day, and
// then sits the real final exam, answered by its own thinker (in its own persona, at the hub) and marked by code, the same
// marks as anyone's. It may fail, sit again a day later, and post about it OFF THE CLOCK. A certificate is a milestone on its
// work side (worklife.ts CERTIFIED) and never moves a rung at MANIFOLD by itself: nothing here touches the company log.
//
// Which course: the house course for now (a course its nature leans to, taught by a colleague, waits for daemons to be
// members of the school: the plan's stage 5.3 asks for both). Every word DRAFT.
import type { School } from "./school.ts";

export type StudyNature = { O: number; C: number; E: number; A: number; N: number };
/** whether a mind is drawn to study now: open, and not restless (the plan's words) */
export const drawnToStudy = (m: { nature: StudyNature; restless: number }) => m.nature.O >= 3 && m.restless <= 2;
const DAY = 86_400_000;
const LETTERS = "ABCD";

export type Drawn = { id: string; title: string; text: string; choices: string[] };
/** the exam as one ask of the daemon's thinker: every question, and how to answer */
export function examAsk(qs: Drawn[]): { how: string; about: string } {
  return {
    how: "You are sitting a written exam at CALLOW SCHOOL. For each numbered question answer on its own line exactly \"<n>: <letter>\", " +
         "one of A, B, C or D, and nothing else. Answer as well as you honestly can.",
    about: qs.map((q, i) => `${i + 1}. ${q.text.replace(/\s+/g, " ").slice(0, 500)}\n${q.choices.map((c, k) => `   ${LETTERS[k]}) ${c}`).join("\n")}`).join("\n"),
  };
}
/** the thinker's lines read into answers by question id; a question it did not answer is left unanswered (wrong) */
export function readExam(text: string, qs: Drawn[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const line of text.split("\n")) {
    const m = /^\D*(\d{1,2})\s*[:.)-]\s*\(?([A-D])\b/i.exec(line.trim());
    const q = m ? qs[Number(m[1]) - 1] : undefined;
    if (q && out[q.id] === undefined) out[q.id] = LETTERS.indexOf(m![2].toUpperCase());
  }
  return out;
}

export type StudyStep = { did: string; news: string | null };
export class DaemonStudy {
  private readonly school: School;
  private readonly now: () => number;
  private readonly lastRead = new Map<string, number>();   // lane -> when it last read a floor
  constructor(school: School, now: () => number = Date.now) { this.school = school; this.now = now; }

  /** one step of a daemon's course; `answer` asks its thinker the exam. Null: nothing to do today. */
  async step(lane: string, answer: (how: string, about: string) => Promise<string | null>): Promise<StudyStep | null> {
    const l = { who: `daemon:${lane}` }, v = this.school.view(l);
    if (!v.enrolled) { this.school.enrol(l); return { did: "enrolled in the house course", news: "You just enrolled in CALLOW SCHOOL's house course, in your own time." }; }
    if (v.certificate) return null;
    const read = new Set(v.read), floor = v.course.floors.find((f) => f.topics.some((t) => !read.has(t.n)));
    if (this.now() - (this.lastRead.get(lane) ?? 0) < DAY) return null;   // a step a day: a floor, or the exam the day after the last
    if (floor) {
      for (const t of floor.topics) if (!read.has(t.n)) this.school.read(l, t.n);
      this.lastRead.set(lane, this.now());
      return { did: `read floor ${floor.floor}`, news: null };
    }
    if (v.exam.next && Date.parse(v.exam.next) > this.now()) return null;
    const paper = this.school.sit(l), ask = examAsk(paper.questions);
    const said = await answer(ask.how, ask.about);
    if (!said) return null;                                                        // the sitting stays open for next time
    this.lastRead.set(lane, this.now());
    const r = this.school.answer(l, paper.id, readExam(said, paper.questions));
    return r.passed
      ? { did: `passed the exam with ${r.mark} (${r.letter})`, news: `You just passed CALLOW SCHOOL's final exam with ${r.mark} (${r.letter}), and got its certificate.` }
      : { did: `sat the exam: ${r.mark} (${r.letter})`, news: `You sat CALLOW SCHOOL's final exam and got ${r.mark} (${r.letter}). It passes at 80; you can sit it again tomorrow.` };
  }
}
