// T-661: THE TIINY IN REDMINE, whose work lives here rather than in Redmine (the user, 2026-11-30, by multiple choice:
// EUDAIMONIA is the core Redmine moves into, so the Redmine plugin is only a button and a panel that call this, and it
// all moves across at the cut-over unchanged). Two things the house's model does for a ticket's reader:
//
//   FLESH OUT  a ticket: a fuller description, what would show it done, and the questions it leaves open -- a DRAFT the
//              reader accepts (or not) before anything is written; this site writes nothing.
//   ASK THE PROJECT  a question, answered from a project's tickets and their notes as PRAXIS holds them, naming the
//              tickets it read from.
//
// The model is the house's: LiteLLM on roverbyteseer, `seer-talk` (the Tiiny's big thinker, with LiteLLM's own fallback).
// Who may ask is proved by the asker's Redmine key, asked of Redmine (as E-12's lanes are), never stored or logged.
import { readFileSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { tame } from "./review_main.ts";
import { randomBytes } from "node:crypto";
import type { Detail } from "./redmine.ts";

/** one ticket as a project's corpus holds it: enough to answer from, never a whole history */
export type Corpus = { id: string; title: string; status: string; closed: boolean; description: string; notes: string[] }[];
/** what the plugin may send for an item that is in no mirrored project (its own words, as Redmine shows them) */
export type Inline = { title: string; description?: string; notes?: string[] };
export type Draft = { summary: string; description: string; acceptance: string[]; questions: string[]; note: string; model: string };
export type Answer = { answer: string; cited: string[]; read: number; of: number; model: string };
/** ENHANCE's answer: each block asked for, rewritten (a DRAFT), and the model that wrote it */
export type Enhanced = { blocks: Record<string, string>; model: string };
/** what a block may be called, how many a form may send, and how much of each is read */
const ENHANCE_BLOCK = /^[a-z][a-z_]{0,30}$/, ENHANCE_MOST = 12, ENHANCE_CHARS = 6000;

/** room to think and then answer: the Tiiny's big thinker reasons first (about 1300 tokens on a short ticket) */
export const FLESH_TOKENS = 12_000, ASK_TOKENS = 10_000;
export const ASK_MOST = 600, CORPUS_CHARS = 28_000, PICK_MOST = 30, TEXT_MOST = 1_500, NOTE_MOST = 400;
const TICKET = /\b[TCEB]-\d{1,5}\b/g;

/** the model's door: an OpenAI-shaped chat at `url`, keyed */
export type Model = { url: string; key: string; name: string; timeoutMs?: number };

/** the house's model, from the environment or roverbyteseer's own ~/.litellm.env (null when neither says) */
export function houseModel(env = process.env, file = join(homedir(), ".litellm.env")): Model | null {
  let key = env.LITELLM_KEY ?? "";
  if (!key && existsSync(file)) key = /^LITELLM_MASTER_KEY=(.*)$/m.exec(readFileSync(file, "utf8"))?.[1]?.trim().replace(/^["']|["']$/g, "") ?? "";
  if (!key) return null;
  return { url: (env.EUDAIMONIA_MODEL_URL || "http://127.0.0.1:4000/v1").replace(/\/+$/, ""), key,
           name: env.EUDAIMONIA_MODEL || "seer-talk", timeoutMs: Number(env.EUDAIMONIA_MODEL_TIMEOUT_MS) || 5 * 60_000 };
}

/** any active user of the house's Redmine, by their own key (cached ten minutes): the plugin sends the reader's */
export function redmineUsers(url: string, o: { fetch?: typeof fetch; ttl?: number; now?: () => number } = {}) {
  const f = o.fetch ?? fetch, ttl = o.ttl ?? 10 * 60_000, now = o.now ?? Date.now;
  const known = new Map<string, { login: string | null; at: number }>();
  return async (key: string): Promise<string | null> => {
    if (!/^[A-Za-z0-9]{20,64}$/.test(key)) return null;
    const had = known.get(key);
    if (had && now() - had.at < ttl) return had.login;
    let login: string | null = null;
    try {
      const r = await f(url.replace(/\/+$/, "") + "/users/current.json", { headers: { "X-Redmine-API-Key": key }, signal: AbortSignal.timeout(10_000) });
      if (r.ok) login = String(((await r.json()) as { user?: { login?: string } }).user?.login ?? "") || null;
      known.set(key, { login, at: now() });
    } catch { /* Redmine away: not known, asked again next time */ }
    return login;
  };
}

// a word as a question and a title both say it: "COPILOT's" and "copilot" are one word
const words = (s: string) => (s.toLowerCase().replace(/['\u2019]s\b/g, "").match(/[a-z0-9][a-z0-9-]{2,}/g) ?? []).filter((w) => !STOP.has(w));
const STOP = new Set("the and for with that this from what which when where who how why are was were has have had not but all any can its our you your about into than then there their they them will would should could does did been being more most some such only also just like over under each very".split(" "));
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n) + " [...]" : s);

/** the tickets a question is most about: a word in the title counts three, in the words or notes one; its own id ten */
export function pick(corpus: Corpus, question: string, most = PICK_MOST): Corpus {
  const asked = new Set(words(question)), named = new Set(question.toUpperCase().match(TICKET) ?? []);
  const scored = corpus.map((t, i) => {
    let s = named.has(t.id) ? 10 : 0;
    for (const w of words(t.title)) if (asked.has(w)) s += 3;
    for (const w of new Set(words(t.description + " " + t.notes.join(" ")))) if (asked.has(w)) s += 1;
    return { t, s, i };
  });
  const hits = scored.filter((x) => x.s > 0).sort((a, b) => b.s - a.s || a.i - b.i);
  // nothing matched (a question about the whole project): the open tickets first, as the corpus orders them
  const chosen = hits.length ? hits : scored.sort((a, b) => Number(a.t.closed) - Number(b.t.closed) || a.i - b.i);
  return chosen.slice(0, most).map((x) => x.t);
}

/** the model's JSON, wherever it put it (the review agent's rule) */
function jsonIn(text: string): Record<string, unknown> | null {
  const m = /\{[\s\S]*\}/.exec(text.replace(/^```(json)?|```$/gm, ""));
  try { return m ? (JSON.parse(m[0]) as Record<string, unknown>) : null; } catch { return null; }
}
const list = (v: unknown, most: number) => (Array.isArray(v) ? v.map((x) => tame(String(x)).trim()).filter(Boolean).slice(0, most) : []);

export class Tiiny {
  private readonly model: Model;
  private readonly f: typeof fetch;
  constructor(model: Model, o: { fetch?: typeof fetch } = {}) { this.model = model; this.f = o.fetch ?? fetch; }

  private async chat(system: string, user: string, maxTokens: number): Promise<string> {
    const r = await this.f(`${this.model.url}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${this.model.key}` },
      body: JSON.stringify({ model: this.model.name, temperature: 0.3, max_tokens: maxTokens,
                             messages: [{ role: "system", content: system }, { role: "user", content: user }] }),
      signal: AbortSignal.timeout(this.model.timeoutMs ?? 5 * 60_000),
    });
    if (!r.ok) throw new Error(`the model said ${r.status}`);
    const v = (await r.json()) as { choices?: { finish_reason?: string; message?: { content?: string } }[] };
    // a thinking model's reasoning stays out of the reader's way; one that thought until it ran out of room said nothing
    const said = (v.choices?.[0]?.message?.content ?? "").replace(/<think>[\s\S]*?<\/think>/g, "").trim();
    if (!said) throw new Error(v.choices?.[0]?.finish_reason === "length" ? "it thought until it ran out of room" : "it said nothing");
    return said;
  }

  /** E-42: one question to the house model, its words back (drafted.ts) */
  think(system: string, user: string, maxTokens: number): Promise<string> { return this.chat(system, user, maxTokens); }

  /** FLESH OUT: a DRAFT for the reader to accept; `note` is the text the plugin adds as a note if they do */
  async fleshOut(t: Detail | (Inline & { id?: string })): Promise<Draft> {
    const id = "id" in t && t.id ? t.id : null;
    const notes = "notes" in t && Array.isArray(t.notes)
      ? t.notes.map((n) => (typeof n === "string" ? n : `${n.by}: ${n.text}`)) : [];
    const system = [
      "You help a small team write clear tickets. You are given one ticket: its title, its words so far and its newest notes.",
      "Flesh it out WITHOUT inventing decisions: where the ticket does not say, ask instead of assuming.",
      "Keep the team's own names and terms exactly as written. Plain, short sentences.",
      "Answer with JSON only, in this shape:",
      '{"summary": "one sentence: what this ticket is for",',
      ' "description": "a fuller description, a few short paragraphs at most",',
      ' "acceptance": ["what would show it is done, one testable thing each"],',
      ' "questions": ["what is still undecided, each one a question someone can answer"]}',
    ].join("\n");
    const user = [
      `TICKET${id ? " " + id : ""}: ${t.title}`,
      `\nITS WORDS:\n${clip(t.description ?? "", 6000) || "(none yet)"}`,
      notes.length ? `\nITS NEWEST NOTES:\n${notes.map((n) => "- " + clip(n, 1200)).join("\n")}` : "",
    ].join("\n");
    const said = await this.chat(system, user, FLESH_TOKENS), v = jsonIn(said);
    const draft = {
      summary: tame(String(v?.summary ?? "")).trim(),
      description: tame(String(v?.description ?? (v ? "" : said))).trim(),
      acceptance: list(v?.acceptance, 12), questions: list(v?.questions, 10),
    };
    return { ...draft, note: noteOf(draft, this.model.name), model: this.model.name };
  }

  /** ENHANCE (INITIATIVES, the user 2026-12-13): the blocks of a form, each rewritten clearer, as a DRAFT the writer
   *  compares with their own and takes or leaves; nothing is written here. `only` names the one block asked for (its
   *  sparkle), the rest given as context; without it, every block that has words. */
  async enhance(what: string, blocks: Record<string, string>, only?: string): Promise<Enhanced> {
    const named = Object.keys(blocks).filter((k) => ENHANCE_BLOCK.test(k)).slice(0, ENHANCE_MOST);
    const asked = only ? named.filter((k) => k === only) : named.filter((k) => blocks[k].trim());
    if (!asked.length) throw new Error("nothing to enhance: write something first");
    const system = [
      `You help a small team write a clear ${what}. You are given its blocks, each a key and the words written so far.`,
      "Rewrite the blocks you are asked for so each says what its writer meant, more clearly and completely.",
      "Never invent a decision, a number, a date, a name or a promise the words do not hold. Keep the team's own names and terms exactly as written.",
      "Plain, short sentences. A title stays a title: short, no full stop. Keep a list a list, one line each.",
      "Answer with JSON only: an object with exactly the keys you were asked for, each a string.",
    ].join("\n");
    const user = [
      `ASKED FOR: ${asked.join(", ")}`, "",
      ...named.map((k) => `[${k}]\n${clip(String(blocks[k] ?? ""), ENHANCE_CHARS) || "(empty)"}\n`),
    ].join("\n");
    const said = await this.chat(system, user, FLESH_TOKENS), v = jsonIn(said);
    const out: Record<string, string> = {};
    for (const k of asked) {
      const t = typeof v?.[k] === "string" ? tame(String(v[k])).trim() : "";
      if (t) out[k] = k === "title" ? t.replace(/\s+/g, " ").replace(/\.$/, "").slice(0, 200) : t;
    }
    if (!Object.keys(out).length) throw new Error("it gave back nothing to use");
    return { blocks: out, model: this.model.name };
  }

  /** ASK THE PROJECT: an answer from the tickets most about the question, naming those it used */
  async ask(project: string, corpus: Corpus, question: string): Promise<Answer> {
    const q = question.trim().slice(0, ASK_MOST);
    const chosen = pick(corpus, q);
    let used = 0;
    const blocks: string[] = [];
    for (const t of chosen) {
      const b = [`${t.id} [${t.status}] ${t.title}`, clip(t.description, TEXT_MOST),
                 ...t.notes.slice(-3).map((n) => "note: " + clip(n, NOTE_MOST))].filter(Boolean).join("\n");
      if (used + b.length > CORPUS_CHARS) break;
      blocks.push(b); used += b.length;
    }
    const system = [
      `You answer questions about the project ${project} from its tickets, which are given to you below.`,
      "Use only what the tickets say. Name the tickets you used by their ids (like T-12) where you use them.",
      "If the tickets do not answer it, say so plainly and say which tickets come closest. Short, plain answers.",
    ].join("\n");
    const said = await this.chat(system, `THE TICKETS (${blocks.length} of ${corpus.length}):\n\n${blocks.join("\n\n")}\n\nTHE QUESTION: ${q}`, ASK_TOKENS);
    const answer = tame(said).trim() || "The model gave no answer.";
    const ids = new Set(blocks.map((b) => b.split(" ")[0]));
    const cited = [...new Set(answer.match(TICKET) ?? [])].filter((x) => ids.has(x));
    return { answer, cited, read: blocks.length, of: corpus.length, model: this.model.name };
  }
}

/** the note as it is added when the reader accepts it: marked as the Tiiny's DRAFT */
export function noteOf(d: { summary: string; description: string; acceptance: string[]; questions: string[] }, model: string): string {
  return [
    `**The Tiiny's draft** (DRAFT, ${model}; accepted by the reader, who may change it)`,
    d.summary ? `\n${d.summary}` : "",
    d.description ? `\n${d.description}` : "",
    d.acceptance.length ? `\n**Done when**\n${d.acceptance.map((a) => `* ${a}`).join("\n")}` : "",
    d.questions.length ? `\n**Still to decide**\n${d.questions.map((a) => `* ${a}`).join("\n")}` : "",
  ].filter(Boolean).join("\n");
}

/** the Tiiny thinks for minutes, longer than a proxy waits: an asking starts a JOB, and the asker comes back for it.
 *  A job is the asker's alone (by their Redmine login), kept half an hour after it ends, then let go. */
export type Job = { state: "thinking" | "done" | "failed"; result?: unknown; error?: string };
export class Jobs {
  private readonly jobs = new Map<string, Job & { login: string; at: number }>();
  private readonly keep: number;
  private readonly now: () => number;
  constructor(o: { keepMs?: number; now?: () => number } = {}) { this.keep = o.keepMs ?? 30 * 60_000; this.now = o.now ?? Date.now; }

  start(login: string, work: () => Promise<unknown>): string {
    this.sweep();
    const id = randomBytes(12).toString("hex"), job = { state: "thinking" as Job["state"], login, at: this.now() } as Job & { login: string; at: number };
    this.jobs.set(id, job);
    work().then((r) => { job.state = "done"; job.result = r; job.at = this.now(); },
                (e) => { job.state = "failed"; job.error = `The Tiiny did not answer (${(e as Error).message}). Try again in a minute.`; job.at = this.now(); });
    return id;
  }
  get(login: string, id: string): Job | null {
    this.sweep();
    const j = this.jobs.get(id);
    return j && j.login === login ? { state: j.state, result: j.result, error: j.error } : null;
  }
  private sweep() { for (const [id, j] of this.jobs) if (j.state !== "thinking" && this.now() - j.at > this.keep) this.jobs.delete(id); }
}
