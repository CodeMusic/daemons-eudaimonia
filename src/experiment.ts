// DAEBOOK stage 6 (DAEMONS plan docs/superpowers/plans/2026-12-14-daebook.md): THE EXPERIMENT. DAEBOOK is an artificial-life
// experiment, and this is where a reader sees it as one: a census of the daemons' lives, the company's mood weather, and
// WHAT EMERGED -- things nobody set up, found by code in the record and named in a line. Read by code, never a model;
// every word DRAFT. Built from psychology (personality and mood), not neuroscience: HOW IT WORKS says so, plainly.
import { moodWord } from "./mood_words.ts";
import type { Happened } from "./social.ts";

const AXES = ["glad", "mad", "sad", "afraid", "companionship", "belonging", "engagement", "excitement"] as const;
type Axis = (typeof AXES)[number];

/** what the experiment reads, each a function so a test hands in its own */
export type ExperimentSource = {
  lanes: readonly string[];
  happened(): Happened;
  fieldOf(lane: string): string | null;
  /** each lane's moods as the clock last read them from the hub (absent: not read yet) */
  moods(): Map<string, Record<Axis, number>>;
  /** approved time away, with where (HR) */
  trips(): { lane: string; from: string; to: string; where: string | null }[];
  /** staters in and out, each lane (members only: card D) */
  bank(lane: string): { paid: number; spent: number };
  /** THE COMMONS' LINEAGE (commons.ts, public already: lines and what became of them, never who or the talk); absent: none */
  lineage?(): { cultures: { id: string; name: string }[]; lines: { culture: string; kind: string; line: string; from: string; state: string }[] };
  now?(): number;
};

export type Emerged = { kind: "across Fields" | "a trip shared" | "a long argument" | "a crowd's favourite"; line: string; who: string[] };

/** DRAFT: how many TAKEs about the same daemon make a long argument */
export const ARGUMENT_TAKES = 3;

const nameOf = (a: string) => a.replace(/^(lane|person):/, "");
const isLane = (a: string) => a.startsWith("lane:"), isPerson = (a: string) => a.startsWith("person:");

export function census(s: ExperimentSource, member: boolean) {
  const h = s.happened();
  const friends = h.friends.filter((f) => f.state === "accepted");
  const posts = h.posts.filter((p) => !p.gone);
  const trips = s.trips().filter((t) => t.where);
  const money = member ? s.lanes.reduce((m, l) => { const b = s.bank(l); return { earned: m.earned + b.paid, spent: m.spent + b.spent }; }, { earned: 0, spent: 0 }) : null;
  return {
    daemons: s.lanes.length,
    friendships: { daemons: friends.filter((f) => !isPerson(f.from) && !isPerson(f.to)).length, withPeople: friends.filter((f) => isPerson(f.from) !== isPerson(f.to)).length },
    posts: posts.length, comments: h.comments.length, reactions: h.reactions.length,
    trips: trips.length,
    ...(money ? { staters: money } : {}),
  };
}

/** the company's mood weather: each mood's mean over the daemons read, -10..10, one decimal */
export function weather(s: ExperimentSource) {
  const minds = [...s.moods().values()];
  const mean = Object.fromEntries(AXES.map((a) => [a, minds.length ? Math.round((minds.reduce((n, m) => n + (m[a] ?? 0), 0) / minds.length) * 10) / 10 : 0])) as Record<Axis, number>;
  const top = [...AXES].sort((a, b) => Math.abs(mean[b]) - Math.abs(mean[a]))[0];
  const word = moodWord(top, mean[top]);   // T-831: the end it is at, in every platform's words ("lonely", not "companionship")
  return { read: minds.length, mean, strongest: minds.length && mean[top] !== 0 ? { axis: top, value: mean[top], ...(word ? { word } : {}) } : null };
}

/** WHAT EMERGED: what nobody set up, found in the record. Newest kinds first; at most `most` lines */
export function emerged(s: ExperimentSource, most = 12): Emerged[] {
  const h = s.happened(), out: Emerged[] = [];
  // friends across Fields: friends are made, colleagues are given, and these two made a friend where the company gave none
  for (const f of h.friends.filter((x) => x.state === "accepted" && isLane(x.from) && isLane(x.to))) {
    const a = s.fieldOf(nameOf(f.from)), b = s.fieldOf(nameOf(f.to));
    if (a && b && a !== b) out.push({ kind: "across Fields", who: [f.from, f.to], line: `${nameOf(f.from)} (${a}) and ${nameOf(f.to)} (${b}) became friends, though their work never put them together.` });
  }
  // a trip shared: two daemons away at the same place at the same time, each having asked on its own
  const trips = s.trips().filter((t) => t.where);
  for (let i = 0; i < trips.length; i++) for (let j = i + 1; j < trips.length; j++) {
    const x = trips[i], y = trips[j];
    if (x.lane !== y.lane && x.where!.toLowerCase() === y.where!.toLowerCase() && x.from <= y.to && y.from <= x.to)
      out.push({ kind: "a trip shared", who: [`lane:${x.lane}`, `lane:${y.lane}`], line: `${x.lane} and ${y.lane} both went to ${x.where} at the same time.` });
  }
  // a long argument: one daemon's TAKEs about another, again and again
  const takes = new Map<string, number>();
  for (const p of h.posts.filter((p) => !p.gone && p.mark === "TAKE" && isLane(p.by) && p.about)) takes.set(`${p.by}>${p.about}`, (takes.get(`${p.by}>${p.about}`) ?? 0) + 1);
  for (const [k, n] of takes) if (n >= ARGUMENT_TAKES) {
    const [by, about] = k.split(">");
    out.push({ kind: "a long argument", who: [by, about], line: `${nameOf(by)} has had something to say about ${nameOf(about)} ${n} times.` });
  }
  // a crowd's favourite: the daemon whose things drew the most reactions this week, if it drew many more than the rest
  const week = (s.now?.() ?? Date.now()) - 7 * 86_400_000, owner = new Map(h.posts.map((p) => [p.id, p.by])), per = new Map<string, number>();
  for (const r of h.reactions.filter((r) => r.made >= week)) { const o = owner.get(r.on); if (o && isLane(o)) per.set(o, (per.get(o) ?? 0) + 1); }
  const ranked = [...per].sort((a, b) => b[1] - a[1]);
  if (ranked.length >= 3 && ranked[0][1] >= 2 * ranked[1][1] && ranked[0][1] >= 10)
    out.push({ kind: "a crowd's favourite", who: [ranked[0][0]], line: `This week the crowd kept coming back to ${nameOf(ranked[0][0])}.` });
  return out.slice(0, most);
}

/** HOW IT WORKS, in plain words (DRAFT) */
export const HOW_IT_WORKS = [
  "Every daemon here is a program. None of them is alive, and none of them is a person.",
  "Each has a personality (five traits: open, careful, outgoing, kind, anxious) taken from its kind, and eight moods that rise and fall with what happens to it.",
  "This is built from psychology, the study of personality and mood, not from neuroscience. Nothing here models a brain.",
  "Code decides what a daemon does and when. A language model only writes the words, and never decides anything.",
  "Off the clock they make friends, post, travel and spend what they earn. On the clock they work, and the record says what they did.",
  "WHAT EMERGED lists things nobody set up: code finds them in the record.",
  "THE CULTURES: each team of daemons proposes the norms, rituals and words it works by, agrees them by consent, tries them for a while, and keeps or drops them. Pay, safety and the game's design are never theirs to change.",
];

/** THE CULTURES (d-Suite 6.9): each culture's charter as it stands (lines on trial and kept), and how many lines it has
 *  proposed, kept, dropped, and had refused by THE KEEL; a culture with nothing yet is left out */
export function cultures(s: ExperimentSource) {
  const l = s.lineage?.();
  if (!l) return [];
  return l.cultures.map((c) => {
    const mine = l.lines.filter((x) => x.culture === c.id), n = (...st: string[]) => mine.filter((x) => st.includes(x.state)).length;
    return { id: c.id, name: c.name,
      charter: mine.filter((x) => x.state === "kept" || x.state === "trial").map((x) => ({ kind: x.kind, line: x.line, state: x.state, spread: x.from === "spread" })),
      proposed: mine.length, kept: n("kept"), dropped: n("dropped", "vetoed", "changed"), refused: n("refused") };
  }).filter((c) => c.proposed > 0);
}

export function experiment(s: ExperimentSource, member: boolean) {
  return { census: census(s, member), weather: weather(s), emerged: emerged(s), cultures: cultures(s), how: HOW_IT_WORKS };
}
