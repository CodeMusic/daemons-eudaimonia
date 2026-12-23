// E-164: what a guest reads of the ceremonies (docs/superpowers/specs/2026-12-22-guest-safe-design.md). The daemons' words
// are open until their daemon locks them; what a person said, and all that answers it, is locked until that person opens it.
// Each view is built here field by field, and whatever fails the check (guest_safe.ts) is left out with its voice.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { Refused } from "./accounts.ts";
import { type AdHoc, type Hand, type Line, type Parallax, type Seat, type SyncUp } from "./ceremonies.ts";
import type { Check } from "./guest_safe.ts";
import { LANES } from "./redmine.ts";

const ADMIN = "admin:", MEMBER = "A member";
const isLane = (v: unknown) => (LANES as readonly unknown[]).includes(v);
type Kept = { locks: Record<string, Record<string, string>>; opens: Record<string, { by: string; at: string; of: string }> };

/** every word in a value, however deep */
function* wordsIn(v: unknown): Generator<string> {
  if (typeof v === "string") yield v;
  else if (v && typeof v === "object") for (const x of Object.values(v)) yield* wordsIn(x);
}
const wrong = (v: unknown, check: Check): string | null => { for (const w of wordsIn(v)) { const why = check(w); if (why) return why; } return null; };
const ofWords = (v: unknown) => createHash("sha256").update(JSON.stringify(v)).digest("base64url");

const lines = (l: Line[] | undefined) => (l ?? []).map((x) => ({ speaker: x.speaker, text: x.text, start: x.start, end: x.end }));
const work = (l: { id: string; title: string; on?: string }[] | undefined) => (l ?? []).map((t) => ({ id: t.id, title: t.title, ...(t.on === undefined ? {} : { on: t.on }) }));
const seatFor = (s: Seat) => ({ lane: s.lane, daemon: s.daemon, conductor: s.conductor, lines: lines(s.lines), audio: s.audio, duration: s.duration,
                                working: work(s.working), finished: work(s.finished), blocked: work(s.blocked) as Seat["blocked"] });
const handFor = (h: Hand & { caller?: boolean }, by: string) => ({ presenter: h.presenter, by, kind: h.kind, about: h.about, at: h.at, why: h.why, parked: h.parked, audio: h.audio, consult: h.consult, caller: h.caller,
  rounds: h.rounds.map((r) => lines(r).map((l) => ({ ...l, speaker: l.speaker === h.by ? by : l.speaker }))) });

export type GuestSyncUp = SyncUp & { locked: boolean };
export type GuestMeeting = AdHoc & { locked: boolean };

export class CeremonyGuests {
  private readonly file: string | null;
  private v: Kept = { locks: {}, opens: {} };
  /** marks that can't be read: a guest is given no ceremony at all, and nothing is written over them */
  readonly broken: boolean = false;
  constructor(file: string | null) {
    this.file = file;
    if (!file || !existsSync(file)) return;
    try {
      const d = JSON.parse(readFileSync(file, "utf8"));
      if (!d || typeof d.locks !== "object" || !d.locks || typeof d.opens !== "object" || !d.opens) throw new Error("not marks");
      this.v = d;
    } catch { this.broken = true; }
  }
  private save() {
    if (this.broken) throw new Refused("What guests may read of the ceremonies can't be read here, so it can't be changed.", 503);
    if (!this.file) return;
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(this.file + ".new", JSON.stringify(this.v), { mode: 0o600 }); renameSync(this.file + ".new", this.file);
  }
  private set(id: string, who: string, on: boolean) {
    const l = { ...(this.v.locks[id] ?? {}) };
    if (on) l[who] ??= new Date().toISOString(); else delete l[who];
    if (Object.keys(l).length) this.v.locks[id] = l; else delete this.v.locks[id];
    this.save();
  }
  private has(id: string, who: string) { return this.broken || !!this.v.locks[id]?.[who]; }

  /** a daemon's own part: its seat, its Parallax, a ShowCase it is in */
  lock(id: string, lane: string, on: boolean) { this.set(id, lane, on); }
  lockAll(id: string, on: boolean) { this.set(id, ADMIN, on); }
  lockedAll(id: string) { return this.has(id, ADMIN); }
  /** a cycle page is one thing: any daemon in it, or an admin, locks it */
  pageLocked(id: string) { return this.broken || !!this.v.locks[id]; }

  private seated(id: string, s: SyncUp, check: Check, open: boolean): GuestSyncUp | null {
    if (this.lockedAll(id)) return null;
    const lanes = new Set(s.seats.map((x) => x.lane)), daemon = (w: string) => isLane(w) || lanes.has(w);
    const seats = s.seats.filter((x) => !this.has(id, x.lane) && x.lines.every((l) => daemon(l.speaker))).map(seatFor).filter((x) => !wrong(x, check));
    const heard = new Set(seats.map((x) => x.lane));
    const hands = (s.hands ?? []).filter((h) => {
      const said = h.rounds.flat().every((l) => daemon(l.speaker) || (open && l.speaker === h.by));
      return heard.has(h.presenter) && said && (daemon(h.by) ? !this.has(id, h.by) : open);
    }).map((h) => handFor(h, daemon(h.by) ? h.by : MEMBER)).filter((h) => !wrong(h, check));
    const head = { field: s.field, cycle: s.cycle, long: s.long, week: s.week, day: s.day, date: s.date, since: s.since };
    return seats.length && !wrong(head, check) ? { ...head, seats, hands, locked: seats.length < s.seats.length || hands.length < (s.hands ?? []).length } : null;
  }
  syncup(id: string, s: SyncUp, check: Check) { return this.seated(id, s, check, false); }

  /** a channel's name is never a person's (accounts.ts), so any other caller is a person */
  private opened(id: string, m: AdHoc) { return isLane(m.by) || (!this.broken && this.v.opens[id]?.of === ofWords(m)); }
  meeting(id: string, m: AdHoc, check: Check, open = this.opened(id, m)): GuestMeeting | null {
    const s = open ? this.seated(id, m, check, open) : null;
    if (!s) return null;
    const about = { topic: m.topic, ticket: m.ticket, ticketTitle: m.ticketTitle, by: isLane(m.by) ? m.by : MEMBER, invited: m.invited, question: m.question };
    return wrong(about, check) ? null : { ...s, ...about };
  }
  parallax(id: string, p: Parallax, check: Check): Omit<Parallax, "briefs"> | null {
    if (p.live || !isLane(p.a) || !isLane(p.b) || this.lockedAll(id) || this.has(id, p.a) || this.has(id, p.b)) return null;
    const v = { cycle: p.cycle, long: p.long, week: p.week, day: p.day, date: p.date, a: p.a, b: p.b, group: p.group, live: false, questions: p.questions,
                lines: p.lines.map((l) => ({ speaker: l.speaker, text: l.text, face: l.face, start: l.start, end: l.end })), about: p.about,
                carry: (p.carry ?? []).map((c) => ({ who: c.who, text: c.text })), sparked: p.sparked, audio: p.audio };
    return [...v.lines.map((l) => l.speaker), ...v.carry.map((c) => c.who)].some((w) => w !== p.a && w !== p.b) || wrong(v, check) ? null : v;
  }

  /** the caller's say over their own meeting; a yes holds for these words only */
  open(id: string, m: AdHoc, by: string, read: boolean, check: Check) {
    if (!read) { delete this.v.opens[id]; this.save(); return; }
    if (this.lockedAll(id)) throw new Refused("An admin keeps this members only.", 403);
    const why = wrong({ topic: m.topic, question: m.question, ticketTitle: m.ticketTitle, invited: m.invited }, check);
    if (why) throw new Refused(`Guests can't be let in to this. ${why}`, 409);
    this.v.opens[id] = { by, at: new Date().toISOString(), of: ofWords(m) };
    this.save();
  }
}

/** a cycle page's words, as someone reading it meets them */
export const pageWords = (html: string): string => {
  const bare = html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " "), said = [...bare.matchAll(/\s(?:alt|title|aria-label|placeholder|content)\s*=\s*("[^"]*"|'[^']*')/gi)].map((m) => m[1].slice(1, -1));
  return [bare.replace(/<[^>]+>/g, " "), ...said].join("\n").replace(/&#x([0-9a-f]{1,6});|&#(\d{1,7});/gi, (m, h, d) => { try { return String.fromCodePoint(h ? parseInt(h, 16) : Number(d)); } catch { return m; } })
    .replace(/&(amp|quot|apos|lt|gt|nbsp|middot);/g, (_, n) => ({ amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " ", middot: "." })[n as "amp"]);
};
