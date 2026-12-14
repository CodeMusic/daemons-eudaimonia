// HEAR IT (DAEMONS docs/superpowers/specs/2026-12-14-hear-it-design.md; the user, 2026-12-14: "for any daemon post u can
// click to hear them speak it?, like wise with comments, or the whole set"): a post or comment said aloud, in its speaker's
// own voice, kept here beside the pictures. A lane's daemon is heard in its species' voice, shaded by its lane mind and
// composed ON THE CLOCK (card C); a person in the house narrator's voice (card B), never as a daemon. The hub says it
// (POST /api/ai/speak, which runs every line through sayable()); this file only asks, keeps and finds.
//
// Made ahead and on a tap (card A): `ahead()` voices the newest words in the background, a few a round; a tap on one not
// made yet makes it then. Only a final voice (the Tiiny's) is kept; a fallback is played once and not kept, so the real
// one is made next time. A file is named by its item and its words, so changed words (or a visitor's priceless reading
// of them, daebook.ts) are a voice of their own. The newest VOICES_MOST are kept; an older one is made again if asked.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Ask, LaneDaemon } from "./social_clock.ts";
import type { Side } from "./social.ts";

export const VOICES_MOST = 3000;
/** at most this many voices made ahead in one round */
export const AHEAD_A_ROUND = 6;
const ID = /^[A-Za-z0-9_:-]{1,80}$/;

/** what is said, and by whom: a post or a comment as a reader sees it */
export type Said = { id: string; by: string; words: string; side: Side };
/** who says it, to the hub: a lane's daemon in its voice, a person in the narrator's; null: no one we voice */
export type Speaker = { voice: string; species?: number; side?: "work" };

export function speakerOf(by: string, side: Side, daemons: LaneDaemon[]): Speaker | null {
  if (by.startsWith("person:")) return { voice: "index" };
  if (!by.startsWith("lane:")) return null;
  const d = daemons.find((x) => `lane:${x.lane}` === by);
  return d ? { voice: by, species: d.species, ...(side === "work" ? { side: "work" as const } : {}) } : null;
}

/** HEAR ALL: a post, then its comments oldest first, each reply straight after the comment it answers */
export function setOrder<C extends { id: string; at: string; reply: string | null }>(post: { id: string }, comments: C[]): string[] {
  const byTime = [...comments].sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id));
  const ids = new Set(byTime.map((c) => c.id)), out = [post.id];
  const under = (id: string) => byTime.filter((c) => c.reply === id);
  const walk = (c: C) => { out.push(c.id); for (const r of under(c.id)) walk(r); };
  for (const c of byTime) if (!c.reply || !ids.has(c.reply)) walk(c);
  return out;
}

export type VoiceOptions = { dir: string; ask: Ask | null; daemons: () => LaneDaemon[]; say?: (line: string) => void };

export class SocialVoices {
  private busy = false;
  private readonly o: VoiceOptions;
  constructor(o: VoiceOptions) { this.o = o; }

  private file(s: Said): string | null {
    if (!ID.test(s.id)) return null;
    const h = createHash("sha1").update(`${s.side}\n${s.words}`).digest("hex").slice(0, 12);
    return join(this.o.dir, `${s.id.replace(/:/g, "_")}-${h}.mp3`);
  }
  has(s: Said): boolean { const f = this.file(s); return !!f && existsSync(f); }
  kept(s: Said): Buffer | null {
    const f = this.file(s);
    try { return f && existsSync(f) ? readFileSync(f) : null; } catch { return null; }
  }

  /** its voice: kept, or made now. `final` false: a fallback, played and not kept. null: nothing in the house could say it */
  async voice(s: Said): Promise<{ mp3: Buffer; final: boolean } | null> {
    const kept = this.kept(s);
    if (kept) return { mp3: kept, final: true };
    const who = speakerOf(s.by, s.side, this.o.daemons()), f = this.file(s), words = s.words.replace(/\s+/g, " ").trim().slice(0, 600);
    if (!who || !f || !words || !this.o.ask) return null;
    try {
      const r = await this.o.ask("POST", "/api/ai/speak", JSON.stringify({ text: words, ...who }), 120_000);
      if (!r.ok) return null;
      const j = await r.json() as { audioBase64?: string; audioMime?: string; final?: boolean };
      if (typeof j.audioBase64 !== "string" || !j.audioBase64 || (j.audioMime && j.audioMime !== "audio/mpeg")) return null;
      const mp3 = Buffer.from(j.audioBase64, "base64"), final = j.final === true;
      if (final) { mkdirSync(this.o.dir, { recursive: true }); writeFileSync(f, mp3); this.trim(); }
      return { mp3, final };
    } catch { return null; }
  }

  /** voice the newest words not voiced yet, a few a round; it stops at the first the house cannot say well */
  async ahead(newest: Said[]): Promise<number> {
    if (this.busy || !this.o.ask) return 0;
    this.busy = true;
    let made = 0;
    try {
      for (const s of newest) {
        if (made >= AHEAD_A_ROUND) break;
        if (this.has(s) || !speakerOf(s.by, s.side, this.o.daemons())) continue;
        const v = await this.voice(s);
        if (!v?.final) break;                                   // no Tiiny now: the next round
        made++;
      }
    } finally { this.busy = false; }
    if (made) this.o.say?.(`HEAR IT: ${made} voiced ahead`);
    return made;
  }

  private trim() {
    try {
      const all = readdirSync(this.o.dir).filter((n) => n.endsWith(".mp3"));
      if (all.length <= VOICES_MOST) return;
      const by = all.map((n) => ({ n, t: statSync(join(this.o.dir, n)).mtimeMs })).sort((a, b) => a.t - b.t);
      for (const x of by.slice(0, all.length - VOICES_MOST)) rmSync(join(this.o.dir, x.n), { force: true });
    } catch { /* kept as it is */ }
  }
}

/** every post and comment in a run of feed pages, newest posts first, as Said; `find` stops at one id */
export function saidIn(pages: Iterable<{ posts: { id: string; by: string; words: string; side: Side; comments: { id: string; by: string; words: string }[] }[] }>,
                       find?: string): Said[] {
  const out: Said[] = [];
  for (const page of pages) for (const p of page.posts) {
    const all = [{ id: p.id, by: p.by, words: p.words, side: p.side }, ...p.comments.map((c) => ({ id: c.id, by: c.by, words: c.words, side: p.side }))];
    for (const s of all) {
      if (!s.words.trim()) continue;
      if (find === undefined) out.push(s);
      else if (s.id === find) return [s];
    }
  }
  return find === undefined ? out : [];
}
