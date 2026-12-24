// E-29: THE DASHBOARD's daemons speak (the user, 2026-11-25; DAEMONS FRM/README.md, "The dashboard's daemons speak").
// Play on a lane's daemon asks it to say what it is doing, in its own voice, at the depth it is seen at -- the home
// dashboard about one sentence ("Hi, I am ..."), the modal a paragraph with the detail the sentence left out, the full
// view a few paragraphs with what neither said and the questions waiting on the user. Depth builds, never repeats: each
// is told what the shallower ones said.
//
// The persona and the voice are the companion's, not rewritten here: the hub thinks as the daemon (POST /api/ai/say:
// personaOf from its species, the house's own thinkers only) and speaks it in its own voice (POST /api/ai/speak with
// {voice: "daemon:<species>"}, the same recipe the companion uses), with this site's key. What it is told is only what
// the dashboard already shows -- its tickets, their notes, what waits on the user -- and its WORKING MEMORY only for
// someone signed in. A public page asks it, so what is said is kept while the lane's work stands still (asked again, the
// same words and voice come back at once), and anyone asking for new words is held to a few in ten minutes.
// E-48: it says where it is as THE DASHBOARD draws it -- at its keyboard only on a live heartbeat, else getting a
// coffee, away at the window or asleep, with when it was last seen -- and never says it is working when it is not.
// E-28: and one answers a question about a feature it presents in a demo (frm.ts), by the same thinkers and voice.
// Every word DRAFT.
import { createHash, randomBytes } from "node:crypto";
import type { Hub } from "./downdrift.ts";
import { Refused } from "./accounts.ts";
import type { LaneDetail, Ticket } from "./redmine.ts";
import type { Presence, PresenceState } from "./presence.ts";

export type Depth = "home" | "modal" | "full";
export const DEPTHS: readonly Depth[] = ["home", "modal", "full"];
export type Voice = "making" | "ready" | "none";
export type Spoken = { id: string; text: string; voice: Voice; by: string };

/** what the speaker reads: a lane's page, what waits on the user, a ticket's question, the lane's daemon, its mind */
export type SpeakerOptions = {
  hub: Hub | null;
  lane(name: string): Promise<LaneDetail | null>;
  waiting(): Promise<Ticket[]>;
  question?(id: string): Promise<string | null>;
  daemon(lane: string): { species: number; name: string } | null;
  mind?(lane: string): string[];
  /** E-48: where the lane is now (null or absent: not known here, and the tickets alone are spoken of) */
  presence?(lane: string): Presence | null;
  now?: () => number;
  ask?: (method: string, path: string, body: string, ms: number) => Promise<Response>;   // the hub, for tests
};

// the hub's thinker answers in seconds; a voice read in parts (a few paragraphs, whole) can take minutes
const PLAIN_MS = 35 * 1000, THINK_MS = 60 * 1000, VOICE_MS = 3 * 60 * 1000, VOICE_TEXT_MOST = 2400;
const KEEP_MS = 30 * 60 * 1000, KEPT_MOST = 80, FRESH_MOST = 6, FRESH_WINDOW_MS = 10 * 60 * 1000, VOICE_MOST = 4 * 1024 * 1024;
const ASKED_MOST = 10, ASKED_ALL_MOST = 40, READ_MOST = 40;   // E-28: questions in ten minutes, from one asker and from everyone
const WORDS: Record<Depth, number> = { home: 34, modal: 90, full: 200 };
const TOKENS: Record<Depth, number> = { home: 80, modal: 180, full: 380 };

/** how each depth is to be said, to the hub's thinker (words to a model, never shown) */
export function howTo(depth: Depth, name: string, earlier: string[], state: PresenceState | null = null): string {
  const rules = "Speak aloud, as yourself, to someone looking at the site's dashboard. Plain spoken words only: no lists, no " +
    "markdown, no headings. Name a ticket by what it is about, not by its number. Say only what the facts below say: a " +
    "ticket waiting is not being built, and nothing is done that they do not say is done. Never write the word 'demon'.";
  const said = earlier.length ? ` You have already said: ${earlier.map((e) => `"${e}"`).join(" and ")} -- do not say any of it again.` : "";
  if (depth === "home")
    return `${rules} Say ONE sentence, at most ${WORDS.home} words, that begins "Hi, I am ${name}," and says what you are ` +
      (state && state !== "working"
        ? "says where you are right now, as the facts say (you are not at your keyboard), and what you hold for when you are back."
        : "working on and how far along it is; if you have nothing in hand, say that you are resting and what waits for you.");
  if (depth === "modal")
    return `${rules} Say ONE short paragraph, at most ${WORDS.modal} words, with the detail your greeting left out: what the ` +
      `work in hand is for, what comes next, and what you finished lately. Do not greet again.${said}`;
  return `${rules} Say a few short paragraphs, at most ${WORDS.full} words in all, with what you have not said yet: how ` +
    "your work has gone lately and what it leads to; then, if any question waits on the user, ask it plainly, one at a " +
    `time. Do not greet again.${said}`;
}

/** E-48: how long ago, said aloud: "a moment", "12 minutes", "3 hours", "2 days" */
export function agoSaid(iso: string | null, now: number): string | null {
  if (!iso) return null;
  const m = Math.max(0, (now - new Date(iso).getTime()) / 60_000);
  return m < 2 ? "a moment" : m < 90 ? `${Math.round(m)} minutes` : m < 36 * 60 ? `${Math.round(m / 60)} hours` : `${Math.round(m / 1440)} days`;
}

/** E-48: where the daemon is, in a line to its thinker (words to a model, never shown) */
export function whereFacts(p: Presence | null, now: number): string | null {
  if (!p) return null;
  const seen = agoSaid(p.seen, now), last = seen ? `you were last seen at work ${seen} ago` : "you have not been seen at work here yet";
  if (p.state === "working") return "Right now you are at your keyboard, working: a session of your lane was seen at work just now.";
  const where = p.state === "idle" ? "you have stepped away from your keyboard for a coffee"
    : p.state === "away" ? "you are away from your keyboard, looking out of the window" : "you are offline, asleep";
  return `Right now ${where}; ${last}. You are NOT working right now: never say you are, and speak of the work in hand as held for when you are back.`;
}

const line = (t: Ticket) => `${t.title.replace(/\s+/g, " ").slice(0, 160)} (${t.status})`;

/** what the daemon knows at a depth: only what the dashboard shows at it, deeper adding more */
export function factsFor(depth: Depth, l: LaneDetail, waiting: { t: Ticket; question: string | null }[], mind: string[],
                         p: Presence | null = null, now = Date.now()): string {
  const out = [`You are the daemon of the ${l.lane} lane of the DAEMONS project.`];
  const where = whereFacts(p, now);
  if (where) out.push(where);
  const away = !!p && p.state !== "working";
  out.push(l.working.length ? `${away ? "Held in progress, waiting for you" : "In hand now"}: ${l.working.map(line).join("; ")}.` : "Nothing is in hand now.");
  const lately = l.history.slice(0, depth === "home" ? 2 : 6).map((h) => `on ${h.title.slice(0, 80)}: ${h.text.replace(/\s+/g, " ").slice(0, 200)}`);
  if (lately.length) out.push(`Your latest notes: ${lately.join(" | ")}.`);
  out.push(l.next.length ? `Waiting for you to start: ${l.next.length} ticket${l.next.length === 1 ? "" : "s"}` +
    (depth === "home" ? "." : `, first ${l.next.slice(0, 4).map(line).join("; ")}.`) : "Nothing waits for you to start.");
  if (depth !== "home" && l.done.length) out.push(`Finished lately: ${l.done.slice(0, 5).map((t) => t.title.slice(0, 120)).join("; ")}.`);
  if (depth === "full") {
    out.push(`Your ARETE: ${l.arete.total} in all, ${l.arete.week} this week, for ${l.arete.tickets} tickets finished.`);
    out.push(waiting.length ? `Waiting on the user from your lane: ${waiting.map((w) => `${w.t.title.slice(0, 120)}${w.question ? ` -- the question: ${w.question.replace(/\s+/g, " ").slice(0, 300)}` : ""}`).join(" | ")}.`
      : "Nothing from your lane waits on the user.");
  }
  if (depth !== "home" && mind.length) out.push(`What you have in mind: ${mind.slice(0, 7).join("; ")}.`);
  return out.join("\n");
}

/** the words as said: no markdown, never the frightening word, cut at the depth's length on a whole sentence */
export function cleaned(text: string, depth: Depth): string {
  let t = text.replace(/\r/g, "").replace(/[*_`#>]+/g, "").replace(/^\s*[-•]\s+/gm, "").replace(/[ \t]+/g, " ")
    .replace(/\bdemons\b/gi, "daemons").replace(/\bdemon\b/gi, "daemon").replace(/\n{3,}/g, "\n\n").trim();
  const words = t.split(/\s+/);
  if (words.length > WORDS[depth] * 1.4) {
    t = words.slice(0, Math.round(WORDS[depth] * 1.4)).join(" ");
    const end = Math.max(t.lastIndexOf("."), t.lastIndexOf("!"), t.lastIndexOf("?"));
    if (end > t.length / 2) t = t.slice(0, end + 1);
  }
  return depth === "full" ? t : t.replace(/\s*\n+\s*/g, " ");
}

/** what is handed to a voice: DAEMONS is said DAY-mons, so every daemon is respelled before it is spoken */
export const sayable = (text: string) => text.replace(/\bdaemons\b/gi, "daymons").replace(/\bdaemon\b/gi, "daymon");

/** the words as handed to the voice: respelled, on one line, whole sentences up to what one reading takes */
export function forVoice(text: string): string {
  let t = sayable(text).replace(/\s*\n+\s*/g, " ").trim();
  if (t.length > VOICE_TEXT_MOST) {
    t = t.slice(0, VOICE_TEXT_MOST);
    const end = Math.max(t.lastIndexOf(". "), t.lastIndexOf("? "), t.lastIndexOf("! "));
    if (end > VOICE_TEXT_MOST / 2) t = t.slice(0, end + 1);
  }
  return t;
}

/** said without the hub: the dashboard's own facts in a sentence, so a play never says nothing */
export function plainly(depth: Depth, name: string, l: LaneDetail, waiting: Ticket[], p: Presence | null = null, now = Date.now()): string {
  const doing = l.working[0];
  if (depth === "home" && p && p.state !== "working") {
    const seen = agoSaid(p.seen, now);
    const where = p.state === "idle" ? "I've stepped away for a coffee" : p.state === "away" ? "I'm away from my keyboard, looking out of the window"
      : "I'm offline just now";
    return `Hi, I am ${name}; ${where}${seen ? `, last seen at work ${seen} ago` : ""}` +
      (doing ? `, with ${doing.title} held for when I'm back.` : `, with ${l.next.length} tickets waiting for me.`);
  }
  if (depth === "home")
    return doing ? `Hi, I am ${name}, and I am working on ${doing.title}.` : `Hi, I am ${name}; I am resting, with ${l.next.length} tickets waiting for me.`;
  if (depth === "modal")
    return [l.next[0] ? `Next I take up ${l.next[0].title}.` : "Nothing waits for me to start.",
            l.done[0] ? `Lately I finished ${l.done[0].title}.` : ""].filter(Boolean).join(" ");
  return [`My ARETE stands at ${l.arete.total}, ${l.arete.week} of it this week.`,
          waiting.length ? `Waiting on you: ${waiting.map((t) => t.title).join("; ")}.` : "Nothing from my lane waits on you."].join("\n\n");
}

type Kept = { id: string; key: string; text: string; voice: Voice; audio: Buffer | null; mime: string; by: string; at: number };

export class Speaker {
  private readonly o: SpeakerOptions;
  private readonly now: () => number;
  private readonly ask: (method: string, path: string, body: string, ms: number) => Promise<Response>;
  private readonly kept = new Map<string, Kept>();          // by key: lane, depth, signed in or not, and the lane's state
  private readonly byId = new Map<string, Kept>();
  private readonly asked = new Map<string, number[]>();     // who asked for new words, when
  private readonly pending = new Map<string, Promise<Kept>>();

  constructor(o: SpeakerOptions) {
    this.o = o; this.now = o.now ?? (() => Date.now());
    this.ask = o.ask ?? ((m, p, b, ms) => (o.hub ? fetch(o.hub.url + p, { method: m, body: b, signal: AbortSignal.timeout(ms),
      headers: { authorization: `Bearer ${o.hub.key}`, "content-type": "application/json" } }) : Promise.reject(new Error("no hub"))));
  }

  private forget() {
    const now = this.now();
    for (const [k, v] of this.kept) if (now - v.at > KEEP_MS) { this.kept.delete(k); this.byId.delete(v.id); }
    while (this.kept.size > KEPT_MOST) { const [k, v] = this.kept.entries().next().value!; this.kept.delete(k); this.byId.delete(v.id); }
  }

  /** a few new things said for each asker in ten minutes; what is kept is free */
  private allowed(client: string, most = FRESH_MOST) {
    const now = this.now();
    if (this.asked.size > 500) for (const [k, v] of this.asked) if (now - v[v.length - 1] >= FRESH_WINDOW_MS) this.asked.delete(k);
    const times = (this.asked.get(client) ?? []).filter((t) => now - t < FRESH_WINDOW_MS);
    if (times.length >= most) return false;
    this.asked.set(client, [...times, now]);
    return true;
  }

  /** E-28: a daemon answers a question, from what it is told; never kept for anyone else, and never said plainly instead. */
  async answer(q: { daemon: { species: number; name: string }; how: string; about: string | (() => Promise<{ about: string; plain: string }>); ask: string;
                    history: { said: string; answer: string }[]; voice: boolean; client: string; /** E-83: a meeting only an admin holds has a count of its own */ most?: number }): Promise<Spoken> {
    const name = q.daemon.name.toUpperCase();
    if (!this.o.hub && this.o.ask === undefined) throw new Refused("The daemons can't answer here: this site has no hub.", 503);
    if (!this.allowed(`ask|${q.client}`, q.most ?? ASKED_MOST)) throw new Refused("You have asked a lot just now. Wait a few minutes and ask again.", 429);
    if (!q.most && !this.allowed("ask", ASKED_ALL_MOST)) throw new Refused("The daemons are being asked a lot just now. Wait a few minutes and ask again.", 429);
    let text = "", by = "the hub";
    const { about, plain } = typeof q.about === "string" ? { about: q.about, plain: "" } : await q.about();   // E-81: looked up only once it may be asked
    try {
      const r = await this.ask("POST", "/api/ai/say", JSON.stringify({ species: q.daemon.species, nickname: q.daemon.name, tokens: TOKENS.modal,
        how: q.how, about: about.slice(0, 8000), ask: q.ask, history: q.history }), plain ? PLAIN_MS : THINK_MS);
      const j = (await r.json().catch(() => ({}))) as { answer?: string; provider?: string };
      if (r.ok && typeof j.answer === "string") { text = cleaned(j.answer, "modal"); by = j.provider ?? by; }
    } catch { /* refused, below */ }
    if (!text && plain) { text = cleaned(plain, "modal"); by = "the code"; }   // E-81: what it read, if it can't be put in its own words
    if (!text) throw new Refused(`${name} can't be reached to answer just now.`, 503);
    this.forget();
    const id = randomBytes(12).toString("hex");
    const k: Kept = { id, key: `ask|${id}`, text, voice: q.voice ? "making" : "none", audio: null, mime: "audio/mpeg", by, at: this.now() };
    this.kept.set(k.key, k); this.byId.set(id, k);
    if (q.voice) void this.voice(k, q.daemon.species);
    return this.shown(k);
  }

  /** E-83: a voice for words already written and kept elsewhere, made once for everyone who plays them */
  read(q: { species: number; text: string; client: string }): Spoken {
    this.forget();
    const key = `read|${q.species}|${createHash("sha256").update(q.text).digest("hex")}`, hit = this.kept.get(key);
    if (hit && hit.voice !== "none") return this.shown(hit);
    if (!this.o.hub && this.o.ask === undefined) return { id: "", text: q.text, voice: "none", by: "the site" };
    if (!this.allowed(`read|${q.client}`, READ_MOST)) throw new Refused("You have played a lot just now. Wait a few minutes.", 429);
    if (hit) this.byId.delete(hit.id);
    const k: Kept = { id: randomBytes(12).toString("hex"), key, text: q.text, voice: "making", audio: null, mime: "audio/mpeg", by: "the site", at: this.now() };
    this.kept.set(key, k); this.byId.set(k.id, k); void this.voice(k, q.species);
    return this.shown(k);
  }

  /** what the lane's daemon says at a depth: kept words while its work stands still, else new ones */
  async speak(laneName: string, depth: Depth, o: { inside: boolean; client: string }): Promise<Spoken> {
    const d = this.o.daemon(laneName);
    if (!d) throw new Refused(`The ${laneName} channel has no daemon to speak yet.`, 409);
    const l = await this.o.lane(laneName);
    if (!l) throw new Refused(`No channel ${laneName} here.`, 404);
    const mine = (await this.o.waiting()).filter((t) => t.lane === laneName);
    const mind = o.inside ? this.o.mind?.(laneName) ?? [] : [];
    const where = this.o.presence?.(laneName) ?? null;   // E-48: its words change when where it is changes
    const state = createHash("sha256").update(JSON.stringify([d, where?.state ?? null, l.working.map((t) => [t.id, t.status, t.updated]), l.next.map((t) => t.id),
      l.done.slice(0, 5).map((t) => t.id), l.history.slice(0, 6).map((h) => h.at), mine.map((t) => [t.id, t.updated]), mind])).digest("hex").slice(0, 16);
    this.forget();
    const keyOf = (dp: Depth) => `${laneName}|${dp}|${o.inside ? "in" : "out"}|${state}`;
    const hit = this.kept.get(keyOf(depth));
    if (hit && hit.voice === "none" && (this.o.hub || this.o.ask !== undefined)) { hit.voice = "making"; void this.voice(hit, d.species); }   // its voice tried again
    if (hit) return this.shown(hit);
    const going = this.pending.get(keyOf(depth));
    if (going) return this.shown(await going);
    if (!this.allowed(o.client)) throw new Refused("The daemons have said a lot to you just now. Wait a few minutes and ask again.", 429);
    const earlier = DEPTHS.slice(0, DEPTHS.indexOf(depth)).map((dp) => this.kept.get(keyOf(dp))?.text).filter((t): t is string => !!t);
    const work = this.compose(keyOf(depth), depth, d, l, mine, mind, earlier, where);
    this.pending.set(keyOf(depth), work);
    try { return this.shown(await work); } finally { this.pending.delete(keyOf(depth)); }
  }

  private shown(k: Kept): Spoken { return { id: k.id, text: k.text, voice: k.voice, by: k.by }; }

  private async compose(key: string, depth: Depth, d: { species: number; name: string }, l: LaneDetail, mine: Ticket[],
                        mind: string[], earlier: string[], where: Presence | null): Promise<Kept> {
    const waiting = depth === "full"
      ? await Promise.all(mine.slice(0, 3).map(async (t) => ({ t, question: await this.o.question?.(t.id).catch(() => null) ?? null })))
      : [];
    let text = "", by = "the dashboard";
    if (this.o.hub || this.o.ask !== undefined) {
      try {
        const r = await this.ask("POST", "/api/ai/say", JSON.stringify({ species: d.species, nickname: d.name, tokens: TOKENS[depth],
          how: howTo(depth, d.name, earlier, where?.state ?? null), about: factsFor(depth, l, waiting, mind, where, this.now()) }), THINK_MS);
        const j = (await r.json().catch(() => ({}))) as { answer?: string; provider?: string };
        if (r.ok && typeof j.answer === "string" && j.answer.trim()) { text = cleaned(j.answer, depth); by = j.provider ?? "the hub"; }
      } catch { /* said plainly, below */ }
    }
    if (!text) text = plainly(depth, d.name, l, mine, where, this.now());
    const k: Kept = { id: randomBytes(12).toString("hex"), key, text, voice: this.o.hub || this.o.ask !== undefined ? "making" : "none",
                      audio: null, mime: "audio/mpeg", by, at: this.now() };
    this.kept.set(key, k); this.byId.set(k.id, k);
    if (k.voice === "making") void this.voice(k, d.species);
    return k;
  }

  /** its voice, made after the words are shown: the hub's /api/ai/speak, in the daemon's own recipe */
  private async voice(k: Kept, species: number) {
    try {
      const text = forVoice(k.text);
      const r = await this.ask("POST", "/api/ai/speak", JSON.stringify({ text, voice: `daemon:${species}`, ...(text.length > 600 ? { whole: true } : {}) }), VOICE_MS);
      const j = (await r.json().catch(() => ({}))) as { audioBase64?: string; audioMime?: string };
      const audio = r.ok && typeof j.audioBase64 === "string" && j.audioBase64 ? Buffer.from(j.audioBase64, "base64") : null;
      if (audio && audio.length <= VOICE_MOST) { k.audio = audio; k.mime = j.audioMime || "audio/mpeg"; k.voice = "ready"; }
      else k.voice = "none";
    } catch { k.voice = "none"; }
  }

  /** a voice by the id its words came with: making, ready (and its bytes) or none */
  voiceOf(id: string): { voice: Voice; audio?: Buffer; mime?: string } | null {
    const k = this.byId.get(id);
    if (!k) return null;
    return k.voice === "ready" && k.audio ? { voice: "ready", audio: k.audio, mime: k.mime } : { voice: k.voice };
  }
}
