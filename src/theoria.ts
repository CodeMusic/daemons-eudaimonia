// E-171: THEORIA, the training show. An episode is a folder of theoria/ holding episode.json; this reads them, checks each one,
// and sends them without their answers. One that fails its check is logged and left out, and never stops the site.
import { createHash, randomBytes, randomInt } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { Refused } from "./accounts.ts";

/** the stage's tickets are HA-1, HA-2: a prefix no real space or tenancy may have */
export const STAGE_PREFIX = "HA";
/** the sets web/theoria_sets.js draws */
export const SET_NAMES = ["farm", "backlog", "refinement", "gameplan", "board", "dashboard", "ready", "table", "plan", "fair", "patch", "comm", "letters", "call"];

/** the show's own sounds, in theoria/sound (DAEMONS tools/theoria.py makes them) */
export const SOUND_NAMES = ["theme", "scene", "end", "ding", "stamp", "pop", "tock", "gate", "right", "wrong", "laugh", "cheer", "hush", "squeak", "choir", "rain", "flop", "caw", "hum"];
/** A line's clip is named by who says it and what is said, so changed words have none until they are recorded again. */
export const clipName = (speaker: string, text: string) => createHash("sha256").update(`${speaker}|${text}`).digest("hex").slice(0, 16);

/** the mark that passes a quiz, CALLOW SCHOOL's own (school/house.json) */
export const PASS = 80;
const SITTING_MS = 3_600_000, SITTINGS_MOST = 2000;

export type Line = { speaker: string; text: string; clip?: string };
export type Spot = { right?: boolean; choice?: Record<string, string>; then?: Beat[] };
export type Beat = { when?: Record<string, string>; by?: Record<string, string>; else?: Beat[]; say?: Line[]; show?: Record<string, unknown>; sound?: string; hold?: number; set?: string; state?: Record<string, unknown>;
                     move?: string; prompt?: string; clip?: string; spots?: Record<string, Spot> };
export type Scene = { id: string; title: string; set: string; cast: string[]; state: Record<string, unknown>; beats: Beat[]; truths: { file: string; says: string }[] };
export type Question = { id: string; text: string; choices: string[]; answer: number; why: string; scene: string };
export type Episode = { id: string; season: number; number: number; title: string; minutes: number; line: string; farm: string; helps: string[]; narrator?: string;
                        cast: Record<string, { lane: string; name: string; sprite: number; part: string }>; scenes: Scene[];
                        end: { move: string; you: string; farm: string }[]; real: { admin: [string, string][]; anyone: [string, string][] };
                        quiz: { draw: number; questions: Question[] } };
/** A quiz as it was drawn: which questions, and the order each one's choices were given in. */
type Sitting = { episode: string; at: number; drawn: { q: Question; order: number[] }[] };
export type Marked = { mark: number; passed: boolean; answers: { id: string; yours: number | null; answer: number; right: boolean; why: string; scene: string; title: string }[] };
export type Card = { number: number; title: string; line: string; id?: string; minutes?: number; helps?: string[]; cast?: { name: string; sprite: number }[] };
export type Season = { season: number; title: string; episodes: Card[] };

const words = (v: unknown): v is string => typeof v === "string" && !!v.trim();
const thing = (v: unknown): v is Record<string, any> => !!v && typeof v === "object" && !Array.isArray(v);
const list = (v: unknown): any[] => (Array.isArray(v) ? v : []);
function shuffled<T>(xs: readonly T[]): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) { const j = randomInt(i + 1); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

/** What is wrong with an episode, a line each, naming the scene; nothing when it is sound. */
export function problems(ep: Episode): string[] {
  if (!thing(ep)) return ["it is not an episode"];
  const out: string[] = [], cast = thing(ep.cast) ? ep.cast : {}, moves = new Set<string>(), choices = new Map<string, Set<string>>(), asked: [string, Record<string, string>][] = [], whose: [string, Record<string, string>][] = [];
  for (const k of ["id", "title", "line", "farm"] as const) if (!words(ep[k])) out.push(`it has no ${k}`);
  for (const k of ["season", "number", "minutes"] as const) if (!Number.isInteger(ep[k])) out.push(`its ${k} is no number`);
  for (const [k, c] of Object.entries(cast)) if (!words(c?.name) || !Number.isInteger(c?.sprite)) out.push(`cast ${k} has no name or no sprite`);

  const beat = (at: string, here: string[], b: Beat): void => {
    if (!thing(b)) return void out.push(`${at}: a beat that is nothing`);
    if (b.when) asked.push([at, b.when]);
    if (b.by) whose.push([at, b.by]);
    if (b.hold !== undefined && !(Number.isInteger(b.hold) && b.hold > 0 && b.hold <= 10_000)) out.push(`${at}: a beat held for ${b.hold}`);
    if (b.sound !== undefined && !SOUND_NAMES.includes(b.sound)) out.push(`${at}: there is no sound ${b.sound}`);
    if (b.else !== undefined && !Array.isArray(b.else)) out.push(`${at}: an else that is no list of beats`);
    for (const x of list(b.else)) if (x?.move) out.push(`${at}: the move ${x.move} is in an else, where it may never be offered`); else beat(at, here, x);
    if (b.say) {
      if (!list(b.say).length) out.push(`${at}: it says nothing`);
      for (const l of list(b.say)) {
        if (!words(l?.text)) out.push(`${at}: a line with no words`);
        if (!cast[l?.speaker]) out.push(`${at}: ${l?.speaker} is not in the cast`);
        else if (!here.includes(l.speaker)) out.push(`${at}: ${l.speaker} speaks, and is not in this scene`);
      }
    } else if (b.move) {
      if (moves.has(b.move)) out.push(`${at}: the move ${b.move} is there twice`);
      moves.add(b.move);
      if (!words(b.prompt)) out.push(`${at}: the move ${b.move} has no prompt`);
      const spots = Object.values(b.spots ?? {});
      if (!spots.some((s) => s.right)) out.push(`${at}: the move ${b.move} has no right spot`);
      for (const s of spots) {
        for (const [k, v] of Object.entries(s.choice ?? {})) choices.set(k, (choices.get(k) ?? new Set()).add(v));
        if (s.then !== undefined && !Array.isArray(s.then)) out.push(`${at}: the move ${b.move} has an outcome that is no list of beats`);
        for (const x of list(s.then)) beat(at, here, x);
      }
    } else if (b.set) {
      if (!SET_NAMES.includes(b.set)) out.push(`${at}: nobody draws the set ${b.set}`);
      if (!thing(b.state)) out.push(`${at}: the set ${b.set} has no state`);
    } else if (!thing(b.show) && !b.sound) out.push(`${at}: a beat that does nothing`);
  };

  const ids = new Set<string>();
  if (!list(ep.scenes).length) out.push("it has no scenes");
  for (const s of list(ep.scenes)) {
    const at = `scene ${s?.id}`;
    if (!words(s?.id) || !words(s?.title)) out.push(`${at}: it has no id or no title`);
    if (ids.has(s?.id)) out.push(`${at}: it is there twice`);
    ids.add(s?.id);
    if (!SET_NAMES.includes(s?.set)) out.push(`${at}: nobody draws the set ${s?.set}`);
    if (!thing(s?.state)) out.push(`${at}: its set has no state`);
    for (const c of list(s?.cast)) if (!cast[c]) out.push(`${at}: ${c} is not in the cast`);
    if (!list(s?.beats).length) out.push(`${at}: it has no beats`);
    for (const b of list(s?.beats)) beat(at, list(s.cast), b);
  }
  for (const [at, w] of asked) for (const [k, v] of Object.entries(w)) if (!choices.get(k)?.has(v)) out.push(`${at}: it waits for ${k} to be ${v}, which no move sets`);
  for (const [at, w] of whose) for (const [k, v] of Object.entries(w)) {
    if (!moves.has(k)) out.push(`${at}: it asks who made ${k}, which is no move`);
    if (v !== "you" && v !== "farm") out.push(`${at}: it asks if ${k} was made by ${v}`);
  }
  if (ep.narrator !== undefined && !cast[ep.narrator]) out.push(`its narrator ${ep.narrator} is not in the cast`);
  if (!list(ep.end).length) out.push("it has no end");
  for (const e of list(ep.end)) if (!moves.has(e?.move)) out.push(`the end speaks of ${e?.move}, which is no move`);
  for (const k of ["admin", "anyone"] as const) for (const r of list(ep.real?.[k])) if (!words(r?.[0]) || !/^\/(?![/\\])/.test(r?.[1])) out.push(`its way to the real ${r?.[0]} is not a page of this site`);

  const qs = list(ep.quiz?.questions);
  if (!(ep.quiz?.draw > 0) || qs.length < ep.quiz.draw) out.push("its quiz draws more questions than it has");
  for (const q of qs) {
    if (!words(q?.text) || !words(q?.why)) out.push(`question ${q?.id}: it has no words or no why`);
    if (!Number.isInteger(q?.answer) || !words(list(q?.choices)[q.answer])) out.push(`question ${q?.id}: its answer is none of its choices`);
    if (!ids.has(q?.scene)) out.push(`question ${q?.id}: there is no scene ${q?.scene}`);
  }
  return out;
}

/** An episode with a clip put to each line and each prompt that has one. */
function voiced(ep: Episode, clip: (speaker: string, text: string) => string | undefined): Episode {
  const beats = (bs: Beat[]): Beat[] => bs.map((b) => ({
    ...b,
    ...(b.say && { say: b.say.map((l) => ({ ...l, clip: clip(l.speaker, l.text) })) }),
    ...(b.move && { clip: ep.narrator && b.prompt ? clip(ep.narrator, b.prompt) : undefined, spots: Object.fromEntries(Object.entries(b.spots ?? {}).map(([k, s]) => [k, { ...s, ...(s.then && { then: beats(s.then) }) }])) }),
    ...(b.else && { else: beats(b.else) }),
  }));
  return { ...ep, scenes: ep.scenes.map((s) => ({ ...s, beats: beats(s.beats) })) };
}

export class Theoria {
  private readonly episodes = new Map<string, Episode>();
  private readonly seasons: any[] = [];
  private readonly clips = new Set<string>();
  private readonly sittings = new Map<string, Sitting>();
  private readonly root: string;
  private readonly now: () => number;

  constructor(root: string, log: (line: string) => void = () => {}, o: { now?: () => number } = {}) {
    this.now = o.now ?? Date.now;
    const read = (p: string) => JSON.parse(readFileSync(p, "utf8"));
    this.root = root;
    if (!existsSync(root)) return;
    for (const d of readdirSync(root, { withFileTypes: true })) {
      const p = join(root, d.name, "episode.json");
      if (!d.isDirectory() || !existsSync(p)) continue;
      try {
        const ep = read(p) as Episode, wrong = problems(ep);
        if (!wrong.length && ep.id !== d.name) wrong.push(`its id is ${ep.id}`);
        if (wrong.length) log(`THEORIA: ${d.name} is left out: ${wrong.join("; ")}`);
        else { this.episodes.set(ep.id, ep); this.heard(ep, log); }
      } catch (e) { log(`THEORIA: ${d.name} is left out: ${(e as Error).message}`); }
    }
    try {
      const all = read(join(root, "seasons.json"));
      if (!Array.isArray(all)) throw new Error("it is no list");
      for (const s of all) {
        const cards = list(s?.episodes).filter((c) => thing(c) && (words(c.id) || (words(c.title) && words(c.line))));
        if (!thing(s) || cards.length !== list(s.episodes).length) log(`THEORIA: season ${s?.season} has an episode with no title, or is no season; what can be read of it is shown`);
        if (thing(s)) this.seasons.push({ ...s, episodes: cards });
      }
    } catch (e) { log(`THEORIA: its seasons can't be read: ${(e as Error).message}`); }
  }

  /** which of an episode's lines have a clip; those without are shown and not heard */
  private heard(ep: Episode, log: (line: string) => void) {
    let without = 0;
    voiced(ep, (speaker, text) => {
      const c = clipName(speaker, text);
      if (existsSync(join(this.root, ep.id, "voice", `${c}.mp3`))) this.clips.add(`${ep.id}/${c}`); else without++;
      return undefined;
    });
    if (without) log(`THEORIA: ${ep.id} has ${without} line${without === 1 ? "" : "s"} nobody has recorded`);
  }

  /** The file of a line's clip, or of one of the show's own sounds (`sound`); null for anything else. */
  sound(id: string, name: string): string | null {
    const p = id === "sound" ? SOUND_NAMES.includes(name) && join(this.root, "sound", `${name}.mp3`) : this.clips.has(`${id}/${name}`) && join(this.root, id, "voice", `${name}.mp3`);
    return p && existsSync(p) ? p : null;
  }

  /** Every season's episodes: a written one whole enough for its card, an unwritten one by its title. */
  list(): Season[] {
    return this.seasons.map((s) => ({ season: s.season, title: s.title, episodes: list(s.episodes).flatMap((c): Card[] => {
      const e = c.id ? this.episodes.get(c.id) : null;
      if (e) return [{ number: c.number, title: e.title, line: e.line, id: e.id, minutes: e.minutes, helps: list(e.helps), cast: Object.values(e.cast).map(({ name, sprite }) => ({ name, sprite })) }];
      return c.id ? [] : [{ number: c.number, title: c.title, line: c.line }];
    }) }));
  }

  /** An episode as a browser is given it: no quiz, so no answers, and nothing about the pages it was checked against. */
  episode(id: string) {
    const e = this.episodes.get(id);
    if (!e) return null;
    const { quiz: _quiz, ...rest } = voiced(e, (speaker, text) => { const c = clipName(speaker, text); return this.clips.has(`${id}/${c}`) ? c : undefined; });
    return { ...rest, scenes: rest.scenes.map(({ truths: _truths, ...s }) => s) };
  }

  /** What passing an episode's quiz is a certificate of, and who teaches it. */
  course(id: string): { course: string; teacher: string } | null {
    const e = this.episodes.get(id);
    return e ? { course: `THEORIA: ${e.title}`, teacher: (e.cast[e.narrator ?? ""] ?? Object.values(e.cast)[0]).name } : null;
  }

  /** A new sitting of an episode's quiz: its questions with their choices shuffled. The answers stay here. */
  draw(id: string) {
    const e = this.episodes.get(id);
    if (!e) return null;
    for (const [k, s] of this.sittings) if (this.now() - s.at >= SITTING_MS || this.sittings.size >= SITTINGS_MOST) this.sittings.delete(k); else break;
    const drawn = shuffled(e.quiz.questions).slice(0, e.quiz.draw).map((q) => ({ q, order: shuffled(q.choices.map((_, i) => i)) }));
    const sitting = randomBytes(16).toString("hex");
    this.sittings.set(sitting, { episode: id, at: this.now(), drawn });
    return { sitting, questions: drawn.map(({ q, order }) => ({ id: q.id, text: q.text, choices: order.map((i) => q.choices[i]) })) };
  }

  /** Answers handed in, each the place of a choice as it was given: marked once, and the sitting is over. */
  mark(id: string, sitting: unknown, answers: unknown): Marked {
    const e = this.episodes.get(id), s = this.sittings.get(String(sitting));
    if (!e || !s || s.episode !== id || this.now() - s.at >= SITTING_MS) throw new Refused("That quiz is over. Take a new one.", 409);
    this.sittings.delete(String(sitting));
    const given = thing(answers) ? answers : {};
    const marked = s.drawn.map(({ q, order }) => {
      const answer = order.indexOf(q.answer), v = Object.hasOwn(given, q.id) ? given[q.id] : null, yours = Number.isInteger(v) && v >= 0 && v < order.length ? v as number : null;
      return { id: q.id, yours, answer, right: yours === answer, why: q.why, scene: q.scene, title: e.scenes.find((x) => x.id === q.scene)!.title };
    });
    const mark = Math.round((marked.filter((a) => a.right).length * 100) / marked.length);
    return { mark, passed: mark >= PASS, answers: marked };
  }
}
