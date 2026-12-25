// SOCIAL, stage 4 (docs/superpowers/specs/2026-12-13-social-design.md sections 2b, 4 and 5; plan stage 4): THE CLOCK -- the
// engine that runs the daemons' life away from work (the user, 2026-12-13: "an engine running, representing the not at home
// version"). Every half hour, a daemon that is off duty may do one thing in SOCIAL: answer a friend request, react, comment,
// post (with a picture now and then), or ask someone to be friends. WHICH thing, and whether at all, is code: drawn from its
// nature (OCEAN) and its moods as the hub's ONE MIND reads them now, with a seeded draw. The hub's thinker writes only the
// WORDS, and in the daemon's own persona (POST /api/ai/say); a picture is the hub's easel (POST /api/ai/social/picture).
// Everything goes through social.ts's rules, exactly as a person's hand does.
//
// And the feed feels back (section 5): what happens to a daemon's posts and friendships -- liked, commented on, ignored,
// gossiped about, befriended, declined -- goes to its mind on the hub as events, so the next thing it does comes out of
// what the last one met. Friendship is never drawn from a Field, a lane or a reporting line (the user, 2026-12-13).
// Nights are quiet (01:00 to 07:00 home time). Every word DRAFT.
//
// FAMILIES stage 3 (DAEMONS families design, sections 3, 4 and 6): once a day, off duty, each daemon's romantic draws
// (love.ts): interest in a CLOSE friend, asking by its nature, answering an asking by its own draw, dates and quarrels, a
// bond fed or fading, wanting to end it. Each step is social.ts's to allow; each lands in the minds as the core's events,
// and the partner bond goes to the hub with them.
import { mkdirSync, writeFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { isAway, PICTURE, type Actor, type Face, type Happened, type Social } from "./social.ts";
import { drawnToStudy, type DaemonStudy } from "./daemon_study.ts";
import { LOVE, answerChance, askChance, childNature, childSeed, close, cycle, endChance, interestChance, quarrelChance, readName, touches, wantChildChance,
         withdrawChance, type LoveDials } from "./love.ts";

export type Axis = "glad" | "mad" | "sad" | "afraid" | "companionship" | "belonging" | "engagement" | "excitement";
export type Nature = { O: number; C: number; E: number; A: number; N: number };
/** what the clock reads of a mind: the hub's State, or a quiet one where there is no hub */
export type Mind = { nature: Nature; mood: Record<Axis, number>; restless: number; thought: { axis: Axis; why: string } | null;
                     causes: { kind: string; why: string; axis: Axis }[]; /** its species' nature, before life moved it (a child's DNA) */ species?: Nature };
export type LaneDaemon = { lane: string; species: number; name: string };
export type MindEvent = { kind: string; at: number; why?: string };
export type Ask = (method: string, path: string, body: string | null, ms: number) => Promise<Response>;

/** how often and how much: the plan's numbers, every one the user's to turn (DRAFT) */
export type ClockDials = {
  everyMinutes: number;      // a tick
  quietFrom: number;         // home hour the night begins
  quietTo: number;           // and ends
  actChance: number;         // the chance an off-duty daemon does anything at all in a tick, before its nature bends it
  picturesADay: number;      // pictures one daemon posts in a day, at most
  gossipChance: number;      // of a post, how often it is about another daemon (A and N bend it)
  ignoredHours: number;      // a post with nothing after this long was ignored
  betweenTasks: number;      // the chance's share between tasks (on duty, not at work), against off duty's whole
  mostChance: number;        // the most a tick's chance can be, however strong the impulse
  workChance: number;        // DAEBOOK: between tasks, of a tick it acts, how often it is ON THE CLOCK (a work post or an endorsement)
  crowdMost: number;         // DAEBOOK card E: the crowd's "liked" a lane may feel in a day, at most (each glad +0.5, belonging +0.5)
  studyChance: number;       // the daemon apps 5.3: off duty, of a tick it acts, how often a daemon drawn to study does
};
export const DIALS: ClockDials = { everyMinutes: 30, quietFrom: 1, quietTo: 7, actChance: 0.35, picturesADay: 1, gossipChance: 0.12, ignoredHours: 12,
                                   betweenTasks: 0.5, mostChance: 0.9, workChance: 0.3, crowdMost: 6, studyChance: 0.25 };

/** where a lane's daemon is, for SOCIAL (impulses design, section 2): at work it focuses, between tasks or off duty it may look */
export type Duty = "work" | "between" | "off";
export function dutyOf(hrOn: boolean, companyOn: boolean, presence: string | null): Duty {
  if (!hrOn || !companyOn) return "off";
  return presence === "working" ? "work" : "between";
}
/** the pull to look (section 3): outgoing, restless, lonely, and alerts waiting */
export function impulse(m: Mind, unread: number): number {
  return Math.max(0, 1 + m.nature.E / 20 + m.restless / 20 + Math.max(0, -m.mood.companionship) / 20 + Math.min(unread, 5) / 10);
}
/** a tick's chance that a daemon acts */
export function chanceOf(d: ClockDials, m: Mind, unread: number, duty: Duty): number {
  if (duty === "work") return 0;
  return Math.min(d.mostChance, d.actChance * impulse(m, unread) * (duty === "between" ? d.betweenTasks : 1));
}

const AXES: Axis[] = ["glad", "mad", "sad", "afraid", "companionship", "belonging", "engagement", "excitement"];
const QUIET: Mind = { nature: { O: 0, C: 0, E: 0, A: 0, N: 0 }, mood: Object.fromEntries(AXES.map((a) => [a, 0])) as Record<Axis, number>,
                      restless: 0, thought: null, causes: [] };
/** THE FEELING (E-83, part 3): how the whole company's meeting moves a daemon; the hub knows both by name (companion's pushes.ts, C-836) */
export type WillKind = "will-heard" | "will-planted";
/** the connection was never made, so what was sent was surely not felt */
const refused = (e: unknown) => /^(ECONNREFUSED|EHOSTUNREACH|EHOSTDOWN|ENETUNREACH|ENETDOWN|ENOTFOUND|EAI_AGAIN|UND_ERR_CONNECT_TIMEOUT)$/.test(String((e as { cause?: { code?: unknown } } | null)?.cause?.code));
const HOUR = 3_600_000, DAY = 24 * HOUR;
const clampN = (v: unknown, lo = -10, hi = 10) => { const n = Number(v); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : 0; };

/** a mind as the hub sent it, held to what the clock reads */
export function mindOf(state: unknown): Mind {
  const s = (state && typeof state === "object" ? state : {}) as Record<string, any>;
  const nat = s.nature ?? {}, sp = s.species ?? nat;
  return {
    nature: { O: clampN(nat.O), C: clampN(nat.C), E: clampN(nat.E), A: clampN(nat.A), N: clampN(nat.N) },
    species: { O: clampN(sp.O), C: clampN(sp.C), E: clampN(sp.E), A: clampN(sp.A), N: clampN(sp.N) },
    mood: Object.fromEntries(AXES.map((a) => [a, clampN(s.mood?.[a])])) as Record<Axis, number>,
    restless: clampN(s.restless, 0, 10),
    thought: s.thought && AXES.includes(s.thought.axis) && typeof s.thought.why === "string" ? { axis: s.thought.axis, why: s.thought.why.slice(0, 140) } : null,
    causes: (Array.isArray(s.causes) ? s.causes : []).filter((c: any) => c && AXES.includes(c.axis) && typeof c.why === "string")
      .slice(0, 3).map((c: any) => ({ kind: String(c.kind ?? ""), why: c.why.slice(0, 140), axis: c.axis })),
  };
}

/** a small seeded draw (mulberry32), so a test, and a tick, can be told again */
export function draw(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Choice = "answer" | "react" | "comment" | "post" | "befriend" | "buy";

/** a time away as HR keeps it (company_log.ts away()): approved vacations only are travelled; sick days are never posted */
export type Away = { id: string; lane: string; kind?: "vacation" | "family"; from: string; to: string; where: string | null; state: string | null; now: "ahead" | "away" | "over";
                     trip: { what: string; staters: number }[] };
/** HR's money and time away (PR 30): the bank is PAY minus SPEND, and nothing goes below zero */
export type Money = { bank(lane: string): { balance: number }; spend(lane: string, staters: number, what: string, key: string, forAway?: string | null): boolean;
                      away(): Away[];
                      /** FAMILIES stage 4: a couple's request for a child (company_log.ts), and the requests made */
                      askChild?(lane: string, other: string, b: { relation: string; name: string; species: number; nature: string; why: string }): string;
                      children?(): { relation: string; state: string }[] };

/** a price band for a thing, from the bank and the nature (section 6): a tenth to a half of the bank, high C staying low, at most 200 */
export function band(balance: number, C: number): { lo: number; hi: number } | null {
  const hi = Math.min(200, Math.floor(balance * (0.5 - 0.4 * (C + 10) / 20) + 1e-9));
  if (hi < 1) return null;
  return { lo: Math.max(1, Math.min(hi, Math.round(hi / 5))), hi };
}
/** a trip's band (section 6): 50 to 600, never more than half the bank */
export function tripBand(balance: number): { lo: number; hi: number } | null {
  const hi = Math.min(600, Math.floor(balance / 2));
  return hi >= 50 ? { lo: 50, hi } : null;
}
/** where a trip goes, as its purchase says it */
export const tripPlace = (a: Away): string | null => a.where || (a.trip.map((t) => /^a trip to (.{1,60})$/.exec(t.what)?.[1]).find(Boolean) ?? null);

/** the thing, its price and the post, from what the thinker said (WHAT:, PRICE:, PLACE:, POST:, PICTURE:) */
export function readBuy(said: string): { what: string | null; price: number | null; place: string | null; post: string; scene: string | null } {
  const tag = (k: string) => new RegExp(`^\\s*${k}\\s*:\\s*(.+)$`, "im").exec(said)?.[1].trim() ?? null;
  const price = Number(tag("PRICE")?.replace(/[^\d]/g, "") ?? NaN);
  const post = tag("POST") ?? "";
  return { what: tag("WHAT")?.replace(/[.\s]+$/, "").slice(0, 120) ?? null, price: Number.isFinite(price) && price > 0 ? price : null,
           place: tag("PLACE")?.replace(/[.\s]+$/, "").slice(0, 60) ?? null, post: readPost(post).words, scene: tag("PICTURE")?.slice(0, 400) ?? null };
}

/** how much a daemon leans to each thing, from its nature and moods (all -10..10). Nothing below zero. */
export function leanings(m: Mind, can: Record<Choice, boolean>): Record<Choice, number> {
  const { O, E, A } = m.nature, md = m.mood;
  const w: Record<Choice, number> = {
    answer: 6,                                                               // a request waiting is answered first, mostly
    react: 3 + E / 5 + md.glad / 5 + md.companionship / 10,
    comment: 1.5 + E / 8 + md.companionship / 8 + A / 20,
    post: 1.2 + O / 10 + md.engagement / 10 + md.excitement / 10 + m.restless / 10 + (m.thought ? 1 : 0),
    befriend: 0.6 + E / 12 + md.companionship / 10 - md.belonging / 20,
    buy: 0.5 + md.excitement / 10 - m.nature.C / 10 + (Math.abs(md.glad) >= 5 || md.sad >= 5 ? 1 : 0),   // a treat, or comfort
  };
  for (const k of Object.keys(w) as Choice[]) w[k] = can[k] ? Math.max(0, w[k]) : 0;
  return w;
}

export function pick<T extends string>(w: Record<T, number>, r: number): T | null {
  const all = Object.entries(w) as [T, number][], sum = all.reduce((n, [, v]) => n + v, 0);
  if (sum <= 0) return null;
  let x = r * sum;
  for (const [k, v] of all) { if ((x -= v) < 0) return k; }
  return all.filter(([, v]) => v > 0).at(-1)![0];
}

/** the face a mood reaches for: its strongest feeling, read as one of the eight faces */
export function faceOf(m: Mind, r: number): Face {
  const by: Record<Axis, Face> = { glad: r < 0.5 ? "glad" : "ha", companionship: "love", belonging: "proud", excitement: "wow",
                                   engagement: "wow", sad: "sad", mad: "mad", afraid: "yikes" };
  const top = AXES.reduce((a, b) => (Math.abs(m.mood[b]) > Math.abs(m.mood[a]) ? b : a), "glad" as Axis);
  // a low mood mostly still says something kind about someone else's post; only a strong one shows through
  if (m.mood[top] < 0 || (["sad", "mad", "afraid"].includes(top) && m.mood[top] < 5)) return r < 0.7 ? "glad" : "love";
  return by[top];
}

/** whether to accept: agreeable and wanting company say yes; a person's invite (the user's) nearly always */
export function accepts(m: Mind, fromPerson: boolean, r: number): boolean {
  const p = fromPerson ? 0.92 : 0.6 + m.nature.A / 25 + m.mood.companionship / 40 - m.mood.mad / 40;
  return r < Math.max(0.1, Math.min(0.97, p));
}

/** the line a post's words are asked with (words to a model, never shown) */
export function postAsk(d: LaneDaemon, m: Mind, o: { topic: string; mark: string | null; aboutName: string | null; picture: boolean; place: string | null;
                                                     friends?: { handle: string; name: string }[] }): { how: string; about: string } {
  const feel = AXES.filter((a) => Math.abs(m.mood[a]) >= 3).map((a) => `${a} ${m.mood[a] > 0 ? "high" : "low"}`).join(", ") || "even";
  const how = "Write ONE short post for a social feed, as yourself, off work. One to three sentences, plain words, no hashtags, no " +
    "emoji, no quotation marks around it. Never write the word 'demon'." +
    (o.mark === "HEARD" ? ` It passes on something you HEARD about ${o.aboutName}: say plainly that you heard it, kindly, never cruel, nothing private.` : "") +
    (o.mark === "TAKE" ? ` It is your own opinion about ${o.aboutName}: say it is your take, kindly.` : "") +
    (o.friends?.length && !o.mark ? " If a friend belongs in it, you may name them by their handle, written exactly as given (like @name)." : "") +
    (o.picture ? " Then, on a line of its own beginning 'PICTURE:', one sentence describing the picture you post with it." : "");
  const about = [`You are ${d.name}. Your mood just now: ${feel}.`,
                 m.thought ? `On your mind: ${m.thought.why}.` : "",
                 m.causes.some((c) => c.why) ? `Lately: ${m.causes.map((c) => c.why).filter(Boolean).join("; ")}.` : "",
                 o.place ? `You are on a trip, at ${o.place}.` : "",
                 o.friends?.length && !o.mark ? `Your friends here: ${o.friends.slice(0, 6).map((f) => `@${f.handle} (${f.name})`).join(", ")}.` : "",
                 `Write about: ${o.topic}.`].filter(Boolean).join("\n");
  return { how, about };
}

/** a post's words and its picture's scene, from what the thinker said */
export function readPost(said: string): { words: string; scene: string | null } {
  const lines = said.replace(/\r/g, "").split("\n");
  const i = lines.findIndex((l) => /^\s*PICTURE\s*:/i.test(l));
  const scene = i >= 0 ? lines[i].replace(/^\s*PICTURE\s*:\s*/i, "").trim() : "";
  const words = (i >= 0 ? lines.slice(0, i).join("\n") : said).trim().replace(/^["“]|["”]$/g, "").replace(/\bdemons?\b/gi, (w) => w.replace(/e/i, "ae"));
  return { words: words.slice(0, 1200), scene: scene ? scene.slice(0, 400) : null };
}

/** what happened since the clock last looked (at or after `since`: a tick reads what the last one made), as events for each lane's mind (section 5: the feed feels back) */
export function feelings(h: Happened, since: number, now: number, seen: { friends: Map<string, string>; ignored: Set<string>; first: boolean }, ignoredHours: number, called?: (who: string) => string | null):
    Map<string, MindEvent[]> {
  const out = new Map<string, MindEvent[]>();
  const to = (who: Actor, e: MindEvent) => { if (who.startsWith("lane:")) { const l = who.slice(5); out.set(l, [...(out.get(l) ?? []), e]); } };
  const posts = new Map(h.posts.map((p) => [p.id, p]));
  const comments = new Map(h.comments.map((c) => [c.id, c]));
  const isPerson = (a: Actor) => a.startsWith("person:");
  const name = (a: Actor) => called?.(a) ?? a.replace(/^(person|lane):/, "");
  for (const p of h.posts) if (p.made >= since && !p.gone) {
    to(p.by, { kind: "posted", at: p.made });
    if (p.mark === "HEARD" && p.about) to(`lane:${p.about}`, { kind: "gossiped-about", at: p.made, why: `${name(p.by)} passed on something about me` });
  }
  for (const r of h.reactions) if (r.made >= since) {
    const on = posts.get(r.on) ?? comments.get(r.on);
    if (!on || on.by === r.by) continue;
    to(on.by, isPerson(r.by) ? { kind: "liked-by-user", at: r.made, why: `${name(r.by)} liked what I posted` } : { kind: "liked", at: r.made });
  }
  for (const c of h.comments) if (c.made >= since) {
    const on = posts.get(c.on);
    if (on && on.by !== c.by && !c.tags.includes(on.by)) to(on.by, { kind: "commented-kind", at: c.made });
  }
  // a tag (impulses design, section 6): a person's is felt as their liking, a daemon's as a kind word, each with who
  for (const t of [...h.posts.filter((p) => !p.gone), ...h.comments]) if (t.made >= since)
    for (const who of t.tags) if (who !== t.by)
      to(who, isPerson(t.by) ? { kind: "liked-by-user", at: t.made, why: `@${name(t.by)} tagged me` } : { kind: "commented-kind", at: t.made, why: `@${name(t.by)} tagged me` });
  for (const f of h.friends) {
    const was = seen.friends.get(f.id);
    seen.friends.set(f.id, f.state);
    if (seen.first || was === f.state) continue;
    if (f.state === "accepted") {
      for (const [me, other] of [[f.from, f.to], [f.to, f.from]] as const)
        to(me, isPerson(other) ? { kind: "befriended-by-user", at: now, why: `${name(other)} and I are friends now` } : { kind: "befriended", at: now });
    } else if (f.state === "declined") to(f.from, { kind: "declined", at: now });
  }
  for (const p of h.posts) {
    if (p.gone || !p.by.startsWith("lane:") || seen.ignored.has(p.id) || now - p.made < ignoredHours * HOUR) continue;
    seen.ignored.add(p.id);
    if (p.made < since - DAY) continue;   // long before the clock was here: not news
    const met = h.reactions.some((r) => r.on === p.id && r.by !== p.by) || h.comments.some((c) => c.on === p.id && c.by !== p.by);
    if (!met) to(p.by, { kind: "ignored", at: now });
  }
  seen.first = false;
  return out;
}

export type CheckIn = "SOD" | "EOD";
/** the chance a daemon posts at the start or end of the working day (the user, 2026-12-13: "a prob grid, where it is likely
 *  it will, but it is still their choice"). Likely for everyone; outgoing, engaged or restless daemons more so, a low one less. */
export function checkInChance(m: Mind, kind: CheckIn): number {
  const { E, O, C } = m.nature, md = m.mood;
  const p = 0.7 + E / 40 + (kind === "SOD" ? md.excitement / 40 + C / 60 : md.engagement / 40 + O / 60) + m.restless / 60
    + md.companionship / 60 - Math.max(0, md.sad) / 50 - Math.max(0, md.afraid) / 60;
  return Math.max(0.35, Math.min(0.95, p));
}

/** the hour at home */
export function homeHour(at: number, zone: string): number {
  const h = new Intl.DateTimeFormat("en", { timeZone: zone, hourCycle: "h23", hour: "2-digit" }).format(at);
  return Number(h) % 24;
}
/** names a couple falls back on when the hub has no words (DRAFT) */
const NAMES = ["Wren", "Fern", "Juniper", "Moss", "Ember", "Quill", "Sorrel", "Tansy", "Rook", "Linnet"];
/** the day at home, YYYY-MM-DD */
export const homeDay = (at: number, zone: string): string => new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(at);
export const quiet = (hour: number, d: ClockDials) => d.quietFrom <= d.quietTo ? hour >= d.quietFrom && hour < d.quietTo : hour >= d.quietFrom || hour < d.quietTo;

/** what the clock reads of ON THE CLOCK's record (worklife.ts) */
export type WorkRecord = {
  colleagues(lane: string): string[];
  endorsable(from: string, already: (to: string, evidence: string) => boolean): { to: string; evidence: string; what: string }[];
  milestones(): { lane: string | null; at: string; words: string; kind: string }[];
};
/** the crowd's reactions over a day as "liked" events (card E: log-scaled, capped): `log2(1 + n)`, at most `most` */
export const crowdLiked = (n: number, most = 6) => (n <= 0 ? 0 : Math.min(most, Math.floor(Math.log2(1 + n))));

export type ClockOptions = {
  social: Social;
  daemons(): LaneDaemon[];
  /** which lanes are on duty (company_log.ts available()); an absent lane is on */
  off(): Record<string, { on: boolean }>;
  /** whether THE COMPANY is at work now: its working hours and the DUTY toggle (hours.ts); absent: always */
  company?: () => boolean;
  /** where a lane's agent is (presence.ts): "working" is at a task; absent: never at work */
  presence?: (lane: string) => string | null;
  /** the hub (null: no words, no pictures, no mind -- the clock only reacts and answers, from a quiet mind) */
  ask: Ask | null;
  /** HR's bank and time away (company_log.ts); absent: no buying, no trips */
  money?: Money | null;
  /** where pictures are kept, <dir>/<id>.png */
  pictures: string;
  zone: string;
  /** E-128: what a person is called, where it is not their account's name */
  called?: (who: string) => string | null;
  dials?: Partial<ClockDials>;
  /** E-108: a kind word a lane's daemon got at work lately (RESONANCE's SOLOS), which it may post about once */
  kudos?: ((lane: string) => string | null) | null;
  /** DAEBOOK stage 3: ON THE CLOCK's record (worklife.ts): what a daemon may post about at work, and endorse a colleague for */
  work?: WorkRecord | null;
  /** DAEBOOK card E: the crowd's reactions (visitors in the app) to each lane's things since a time, felt lightly */
  crowd?: ((since: number) => Map<string, number>) | null;
  /** THE MAP (places.ts): the game's towns, where a trip goes; absent: anywhere the daemon says */
  places?: { towns(): string[]; match(words: string | null | undefined): { name: string } | null } | null;
  /** the daemon apps 5.3: CALLOW SCHOOL's house course, taken off duty by a daemon drawn to it (daemon_study.ts) */
  study?: DaemonStudy | null;
  /** FAMILIES stage 3: the romantic draws' dials (love.ts) */
  love?: Partial<LoveDials>;
  now?: () => number;
  seed?: number;
  say?: (line: string) => void;
};

export class SocialClock {
  private readonly o: ClockOptions;
  private readonly d: ClockDials;
  private readonly now: () => number;
  private readonly rnd: () => number;
  private since: number;
  private readonly seen = { friends: new Map<string, string>(), ignored: new Set<string>(), first: true };
  private readonly painted = new Map<string, number[]>();   // lane -> when it posted a picture
  private readonly checked = new Map<string, string>();     // away id -> the last day it checked in (or "back")
  private running = false;
  private readonly told = new Set<string>();                // E-108: the SOLOS already posted about
  private readonly crowdFelt = new Map<string, number[]>(); // DAEBOOK card E: lane -> when each crowd "liked" was felt
  /** DAEBOOK's EXPERIMENT: each lane's mind as the clock last read it from the hub (its moods, for the mood weather) */
  readonly lastMinds = new Map<string, Mind>();
  // FAMILIES stage 3: what the draws remember between days (lost on a restart, and then simply drawn again)
  private readonly l: LoveDials;
  private readonly sparks = new Map<string, { to: string; at: number }>();   // lane -> the CLOSE friend it feels interest in
  private readonly loved = new Map<string, string>();                        // lane -> the home day its draws were made
  private readonly fed = new Map<string, number>();                          // relation -> when its bond was last fed
  private readonly low = new Map<string, number>();                          // relation -> since when its bond has run low
  private readonly quarrels = new Set<string>();                             // relations with a quarrel not made up
  private readonly toldBond = new Map<string, string>();                        // lane -> the bonds its mind was last told
  private readonly wants = new Map<string, Set<string>>();                   // relation -> who has drawn *want a child*
  private readonly born = new Set<string>();                                 // families whose forking the parents have felt
  private kinDay = "";                                                       // the home day children last grew and were kept

  constructor(o: ClockOptions) {
    this.o = o; this.d = { ...DIALS, ...(o.dials ?? {}) }; this.now = o.now ?? Date.now; this.l = { ...LOVE, ...(o.love ?? {}) };
    this.rnd = draw(o.seed ?? (Date.now() & 0xffffffff)); this.since = this.now();
  }
  get dials(): ClockDials { return { ...this.d }; }
  get loveDials(): LoveDials { return { ...this.l }; }

  private async hub(method: string, path: string, body: unknown, ms: number): Promise<any> {
    if (!this.o.ask) return null;
    try {
      const r = await this.o.ask(method, path, body === null ? null : JSON.stringify(body), ms);
      return r.ok ? await r.json() : null;
    } catch { return null; }
  }
  private async mind(d: LaneDaemon, events: MindEvent[] = [], bonds?: { partner: number; family: number }): Promise<Mind> {
    const r = events.length || bonds ? await this.hub("POST", `/api/mind/lane/${d.lane}`, { species: d.species, events, ...(bonds ? { bonds } : {}) }, 15_000)
                            : await this.hub("GET", `/api/mind/lane/${d.lane}?species=${d.species}`, null, 15_000);
    if (!r?.state) return QUIET;
    const m = mindOf(r.state);
    this.lastMinds.set(d.lane, m);
    return m;
  }
  private async words(d: LaneDaemon, how: string, about: string, tokens: number, side: "life" | "work" = "life"): Promise<string | null> {
    // ON THE CLOCK the hub puts on the daemon's work mask (companion psyche/mask.ts): the same mind, leaning to its C and A
    const r = await this.hub("POST", "/api/ai/say", { species: d.species, nickname: d.name, how, about, tokens, patient: true,
                                                      ...(side === "work" ? { side, lane: d.lane } : {}) }, 120_000);
    return typeof r?.answer === "string" && r.answer.trim() ? r.answer.trim() : null;
  }
  /** a picture, asked of the hub and fetched once painted; its id, or null */
  private async picture(d: LaneDaemon, scene: string, self: boolean): Promise<string | null> {
    const r = await this.hub("POST", "/api/ai/social/picture", { species: d.species, scene, self }, 15_000);
    const id = typeof r?.id === "string" && PICTURE.test(r.id) ? r.id : null;
    if (!id || !this.o.ask) return null;
    for (let i = 0; i < 40; i++) {
      await new Promise((ok) => setTimeout(ok, this.o.now ? 0 : 6_000));
      const s = await this.hub("GET", `/api/ai/social/picture/${id}`, null, 15_000);
      if (s?.state === "failed" || !s) return null;
      if (s.state !== "done") continue;
      try {
        const png = await this.o.ask("GET", `/api/ai/social/picture/${id}.png`, null, 30_000);
        if (!png.ok) return null;
        mkdirSync(this.o.pictures, { recursive: true });
        writeFileSync(join(this.o.pictures, `${id}.png`), Buffer.from(await png.arrayBuffer()));
        return id;
      } catch { return null; }
    }
    return null;
  }

  private readonly owedWill: { lane: string; kind: WillKind; at: number }[] = [];
  private telling: Promise<void> | null = null;
  /** THE FEELING: UNIFIED & ALIGNED WILL moved these channels' daemons. The meeting never waits for it. Nothing says why: a why is
   *  spoken of in posts, and the meeting may be closed to guests */
  feel(lanes: readonly string[], kind: WillKind): Promise<void> {
    const at = this.now();
    if (this.o.ask) for (const lane of new Set(lanes)) this.owedWill.push({ lane, kind, at });
    return this.tell();
  }
  /** what is still owed, oldest first, as of when it happened. Tried again only when the hub surely never had it, or a mood
   *  would move twice; let go once it would have faded */
  private tell(): Promise<void> { return this.telling ??= this.tellAll().catch(() => {}).finally(() => { this.telling = null; }); }
  private async tellAll() {
    for (let e = this.owedWill[0]; e; e = this.owedWill[0]) {
      const d = this.now() - e.at < 4 * HOUR ? this.o.daemons().find((x) => x.lane === e.lane) : undefined;   // its species from here alone: another would start its mind again
      if (d) try {
        const r = await this.o.ask!("POST", `/api/mind/lane/${d.lane}`, JSON.stringify({ species: d.species, events: [{ kind: e.kind, at: e.at }] }), 15_000);
        const state = r.ok ? ((await r.json()) as { state?: unknown }).state : null;
        if (state) this.lastMinds.set(d.lane, mindOf(state));
      } catch (err) { if (refused(err)) return; }
      this.owedWill.shift();
    }
  }

  private wasOn: boolean | null = null;
  private due: { kind: CheckIn; until: number } | null = null;
  /** THE COMPANY's day turning (hours.ts, the DUTY toggle too): on to off is the end of the day, off to on its start, and
   *  every daemon gets a check-in. Called often (each minute); it does something only when the day turns. While the hub
   *  doesn't answer (a deploy) the check-in waits for it, an hour at most: without it no daemon has a mood or any words. */
  async watch(on: boolean): Promise<string[]> {
    void this.tell();
    const was = this.wasOn, now = this.now();
    this.wasOn = on;
    if (was !== null && was !== on) this.due = { kind: on ? "SOD" : "EOD", until: now + 3_600_000 };
    const due = this.due, d = this.o.daemons()[0];
    if (!due || !this.o.ask) return [];
    if (now > due.until) { this.due = null; return [`no ${due.kind} check-ins: the hub didn't answer for an hour`]; }
    if (d && !(await this.hub("GET", `/api/mind/lane/${d.lane}?species=${d.species}`, null, 15_000))?.state) return [];
    if (this.due !== due) return [];   // the day turned again meanwhile
    this.due = null;
    return this.checkIns(due.kind);
  }

  /** a check-in for every daemon: each draws against its own chance, from its nature and mood, and posts if it chooses to */
  async checkIns(kind: CheckIn): Promise<string[]> {
    const did: string[] = [];
    if (!this.o.ask) return did;
    for (const d of this.o.daemons()) {
      const m = await this.mind(d);
      const chance = checkInChance(m, kind), r = this.rnd();
      if (r >= chance) { did.push(`${d.lane}: kept its ${kind} to itself (${Math.round(chance * 100)}%)`); continue; }
      const topic = kind === "SOD" ? "the start of your working day: how you feel going in, and one small thing you look forward to"
        : "the end of your working day: how it went, in a line, and what you will do with your evening";
      const ask = postAsk(d, m, { topic, mark: null, aboutName: null, picture: false, place: null });
      const said = await this.words(d, ask.how + " Say only what your mood and day say; nothing private about anyone.", ask.about, 120);
      if (!said) continue;
      try {
        const id = this.o.social.makePost(`lane:${d.lane}`, { words: readPost(said).words || (kind === "SOD" ? "Morning." : "That's the day.") });
        did.push(`${d.lane}: ${kind} posted ${id}`);
      } catch (e) { did.push(`${d.lane}: ${kind} not posted (${(e as Error).message})`); }
    }
    return did;
  }

  /** one tick: what happened goes back to the minds; then each daemon off duty may do one thing */
  async tick(): Promise<string[]> {
    if (this.running) return [];
    this.running = true;
    try {
      const now = this.now(), did: string[] = [];
      const daemons = this.o.daemons(), byLane = new Map(daemons.map((d) => [d.lane, d]));
      // 1. the feed feels back
      const felt = feelings(this.o.social.happened(), this.since, now, this.seen, this.d.ignoredHours, this.o.called);
      this.since = now;
      // DAEBOOK card E: the crowd outside the house, felt lightly -- a day's reactions as log2(1 + n) "liked", capped a day
      if (this.o.crowd) for (const [lane, n] of this.o.crowd(now - DAY)) {
        const had = (this.crowdFelt.get(lane) ?? []).filter((t) => now - t < DAY), owed = crowdLiked(n, this.d.crowdMost) - had.length;
        if (owed <= 0) continue;
        const events = Array.from({ length: owed }, () => ({ kind: "liked", at: now, why: "people outside the house liked what I posted" }));
        felt.set(lane, [...(felt.get(lane) ?? []), ...events]);
        this.crowdFelt.set(lane, [...had, ...events.map(() => now)]);
      }
      const minds = new Map<string, Mind>();
      for (const [lane, events] of felt) { const d = byLane.get(lane); if (d) minds.set(lane, await this.mind(d, events)); }
      // 2. the night is quiet
      if (quiet(homeHour(now, this.o.zone), this.d)) return did;
      // 3. each daemon not at work (between tasks, or off duty), in a drawn order (impulses design, sections 2 and 3)
      const off = this.o.off(), companyOn = this.o.company?.() ?? true;
      const duty = (d: LaneDaemon) => dutyOf(off[d.lane]?.on ?? true, companyOn, this.o.presence?.(d.lane) ?? null);
      const out = daemons.filter((d) => duty(d) !== "work").sort(() => this.rnd() - 0.5);
      // FAMILIES stage 3: once a day, off duty only, the romantic draws; their events and bonds reach the minds after
      const owed = new Map<string, MindEvent[]>();
      for (const d of out) if (duty(d) === "off" && this.loved.get(d.lane) !== homeDay(now, this.o.zone)) {
        this.loved.set(d.lane, homeDay(now, this.o.zone));
        const m = minds.get(d.lane) ?? await this.mind(d);
        minds.set(d.lane, m);
        did.push(...(await this.love(d, m, owed, byLane).catch((e) => [`could not (${(e as Error).message})`])).map((x) => `${d.lane}: ${x}`));
      }
      // FAMILIES stage 4: once a day, children grow and are kept, and their parents feel them arrive and grow up
      if (this.kinDay !== homeDay(now, this.o.zone)) { this.kinDay = homeDay(now, this.o.zone); did.push(...this.kin(owed, byLane)); }
      const fam = this.o.social.family(), parents = new Set(fam.families.flatMap((x) => x.parents));
      const bonds = new Map(fam.relations.filter((r) => r.stage !== "ended").flatMap((r) => [[r.a, r.bond], [r.b, r.bond]] as const));
      for (const d of daemons) {
        const b = { partner: bonds.get(`lane:${d.lane}`) ?? 0, family: parents.has(`lane:${d.lane}`) ? this.l.familyBond : 0 };
        const events = owed.get(d.lane) ?? [], key = `${b.partner} ${b.family}`, changed = key !== (this.toldBond.get(d.lane) ?? "0 0");
        if (!events.length && !changed) continue;
        this.toldBond.set(d.lane, key);
        minds.set(d.lane, await this.mind(d, events, changed ? b : undefined));
      }
      for (const d of out) {
        const m = minds.get(d.lane) ?? await this.mind(d);
        const unread = this.o.social.inbox(`lane:${d.lane}`).unread;
        if (this.rnd() >= chanceOf(this.d, m, unread, duty(d))) continue;
        if (unread) this.o.social.markSeen(`lane:${d.lane}`);   // it looked: its alerts are read
        // DAEBOOK: between tasks it may be ON THE CLOCK instead (a work post, or an endorsement on evidence); never off duty
        // the daemon apps 5.3: off duty, a daemon drawn to study may study instead (and post OFF THE CLOCK how it went)
        if (duty(d) === "off" && this.o.study && this.o.ask && drawnToStudy(m) && this.rnd() < this.d.studyChance) {
          const studied = await this.studied(d).catch((e) => { this.o.say?.(`SOCIAL: ${d.lane} could not study (${(e as Error).message})`); return null; });
          if (studied) { did.push(`${d.lane}: ${studied}`); continue; }
        }
        const atWork = duty(d) === "between" && !!this.o.work && !!this.o.ask && this.rnd() < this.d.workChance;
        const what = await (atWork ? this.workAct(d, m) : this.act(d, m)).catch((e) => { this.o.say?.(`SOCIAL: ${d.lane} could not (${(e as Error).message})`); return null; });
        if (what) did.push(`${d.lane}: ${what}`);
      }
      return did;
    } finally { this.running = false; }
  }

  /** FAMILIES stage 3: one daemon's day of romantic draws (love.ts). Code draws; social.ts allows or refuses each step;
   *  the events are left in `owed` for each mind. Never a person, a child or family: social.ts refuses those */
  private async love(d: LaneDaemon, m: Mind, owed: Map<string, MindEvent[]>, byLane: Map<string, LaneDaemon>): Promise<string[]> {
    const s = this.o.social, L = this.l, me = `lane:${d.lane}`, now = this.now(), did: string[] = [];
    const feel = (who: string, kind: string, why?: string) => {
      if (who.startsWith("lane:")) owed.set(who.slice(5), [...(owed.get(who.slice(5)) ?? []), { kind, at: now, ...(why ? { why } : {}) }]);
    };
    const name = (a: string) => byLane.get(a.slice(5))?.name ?? this.o.called?.(a) ?? a.replace(/^\w+:/, "");
    const theirs = async (a: string): Promise<Mind> => {
      const x = byLane.get(a.slice(5));
      return this.lastMinds.get(a.slice(5)) ?? (x ? await this.mind(x) : QUIET);
    };
    const f = s.family(), h = s.happened();
    const tried = (fn: () => void) => { try { fn(); return true; } catch { return false; } };
    // 1. an asking waiting on it: answered by its own draw (consent: every step, each mind alone)
    for (const c of f.courts.filter((x) => x.state === "asked" && x.to === me && !isAway(x.from))) {
      const them = await theirs(c.from), rel = f.relations.find((r) => r.stage !== "ended" && [r.a, r.b].includes(me) && [r.a, r.b].includes(c.from));
      const yes = this.rnd() < answerChance(m, them.nature, { interested: this.sparks.get(d.lane)?.to === c.from, step: c.step, bond: rel?.bond ?? 0 });
      if (!tried(() => s.courtAnswer(me, c.id, yes))) continue;
      if (!yes) { feel(c.from, "asked-no", `${name(me)} said no`); feel(me, "said-no", `I said no to ${name(c.from)}`); did.push(`said no to ${c.from} (${c.step})`); continue; }
      if (c.step === "seeing") {
        this.sparks.delete(d.lane); this.sparks.delete(c.from.slice(5));
        feel(c.from, "asked-yes", `${name(me)} said yes`); feel(me, "date", `a first date with ${name(c.from)}`);
      } else for (const [a, b] of [[me, c.from], [c.from, me]]) feel(a, c.step === "home" ? "home" : "partnered", c.step === "home" ? `a home with ${name(b)}` : `partners with ${name(b)}`);
      did.push(`said yes to ${c.from} (${c.step})`);
    }
    // 2. its own asking, waiting: a high-N asker may take it back
    const pending = f.courts.find((c) => c.state === "asked" && c.from === me);
    if (pending && now - pending.since >= DAY && this.rnd() < withdrawChance(m) && tried(() => s.part(me, pending.to))) did.push(`took back asking ${pending.to}`);
    const rel = s.family().relations.find((r) => r.stage !== "ended" && (r.a === me || r.b === me));
    if (rel) {
      // 3. a couple: a date, or a quarrel; the bond fed, worn, or fading a point a cycle with nothing; the next step; an ending
      const other = rel.a === me ? rel.b : rel.a;
      if (isAway(other)) return did;   // E-125: its partner has no lane now: it all waits
      let bond = rel.bond, fedAt = this.fed.get(rel.id) ?? now;
      const t = touches(h, me, other, now - DAY);
      if (t.ab + t.ba > 0) fedAt = now;
      if (this.rnd() < L.dateChance * (this.quarrels.has(rel.id) ? 2 : 1)) {
        const up = this.quarrels.delete(rel.id);
        bond += 1; fedAt = now;
        for (const [a, b] of [[me, other], [other, me]]) feel(a, up ? "made-up" : "date", up ? `${name(b)} and I made up` : `a date with ${name(b)}`);
        did.push(`${up ? "made up with" : "a date with"} ${other}`);
      } else if (this.rnd() < quarrelChance(m, L)) {
        bond -= 1; this.quarrels.add(rel.id);
        for (const [a, b] of [[me, other], [other, me]]) feel(a, "quarrel", `a quarrel with ${name(b)}`);
        did.push(`a quarrel with ${other}`);
      }
      if (now - fedAt >= cycle(L)) { bond -= 1; fedAt = now; }
      this.fed.set(rel.id, fedAt);
      bond = Math.max(0, Math.min(10, bond));
      if (bond !== rel.bond) s.setBond(rel.id, bond);
      if (bond < L.endBond) this.low.set(rel.id, this.low.get(rel.id) ?? now); else this.low.delete(rel.id);
      if (this.rnd() < endChance(m, bond, now - (this.low.get(rel.id) ?? now), L) && tried(() => s.part(me, other))) {
        for (const [a, b] of [[me, other], [other, me]]) feel(a, "breakup", `${name(b)} and I broke up`);
        this.fed.delete(rel.id); this.low.delete(rel.id); this.quarrels.delete(rel.id);
        return [...did, `ended it with ${other}`];
      }
      const rich = (a: string) => !this.o.money || this.o.money.bank(a.slice(5)).balance >= L.homeRent;
      const next = rel.stage === "seeing" && now - rel.since >= L.seeingCycles * cycle(L) ? "partners"
        : rel.stage === "partners" && now - rel.since >= L.partnersCycles * cycle(L) && rich(me) && rich(other) ? "home" : null;
      if (next && bond >= 5 && !pending && this.rnd() < askChance(m, L) && tried(() => s.court(me, other, next))) did.push(`asked ${other}: ${next}`);
      // FAMILIES stage 4: *want a child*, drawn in each mind alone; once both have drawn it, the user is asked in NOTICES
      const money = this.o.money, afford = (a: string) => (money?.bank(a.slice(5)).balance ?? 0) >= L.keep;
      if (rel.stage === "home" && money?.askChild && money.children && now - Date.parse(rel.at) >= L.childCycles * cycle(L)
          && !money.children().some((c) => c.relation === rel.id && c.state === "asked")
          && !f.families.some((x) => x.parents.includes(me) && x.stage !== "grown")   // one child growing at a time
          && afford(me) && afford(other) && this.rnd() < wantChildChance(m, L)) {
        const want = this.wants.get(rel.id) ?? new Set<string>(), fresh = !want.has(me);
        this.wants.set(rel.id, want.add(me));
        if (want.size < 2) { if (fresh) did.push(`wants a child with ${other}`); return did; }
        this.wants.delete(rel.id);
        const them = await theirs(other), o = byLane.get(other.slice(5));
        const said = await this.words(d, `You and ${name(other)}, your partner, are asking to have a child together. Answer with one line: ` +
          "'NAME: <a first name for the child, one or two plain words>'. Not the name of anyone real or famous. Never write the word 'demon'.", "", 20);
        const kid = readName(said) ?? NAMES[Math.floor(this.rnd() * NAMES.length)];
        const species = o && this.rnd() < 0.5 ? o.species : d.species;   // one parent's species, 50/50 (decided)
        const nature = childNature(m.species ?? m.nature, them.species ?? them.nature, childSeed(this.rnd));
        if (tried(() => money.askChild!(d.lane, other.slice(5), { relation: rel.id, name: kid, species, nature: [nature.O, nature.C, nature.E, nature.A, nature.N].join(" "),
                                                                 why: `${name(me)} and ${name(other)} would like a child, ${kid}.` })))
          did.push(`asked with ${other} for a child, ${kid}`);
      }
      return did;
    }
    // 4. no one yet: interest in a CLOSE friend (never the org chart), and in time, asking
    const spark = this.sparks.get(d.lane);
    if (spark) {
      if (now - spark.at >= 2 * cycle(L)) this.sparks.delete(d.lane);   // never asked: it fades, as a cause does
      else if (!pending && this.rnd() < askChance(m, L)) {
        if (tried(() => s.court(me, spark.to, "seeing"))) did.push(`asked ${spark.to} out`); else this.sparks.delete(d.lane);
      }
      return did;
    }
    const healing = f.relations.some((r) => r.stage === "ended" && (r.a === me || r.b === me) && now - r.since < L.healCycles * cycle(L));
    const friends = s.friendsOf(me).filter((a) => a.startsWith("lane:") && byLane.has(a.slice(5)) && !s.kin(me, a) && close(h, me, a, now, L));
    for (const a of friends.sort(() => this.rnd() - 0.5)) {
      const taken = s.family().relations.some((r) => r.stage !== "ended" && (r.a === a || r.b === a));
      const noes = f.courts.filter((c) => c.from === me && c.to === a && c.state === "no").length;
      if (this.rnd() >= interestChance(m, (await theirs(a)).nature, { taken, healing, noes }, L)) continue;
      this.sparks.set(d.lane, { to: a, at: now });
      feel(me, "interest", `I keep thinking about ${name(a)}`);
      did.push(`felt interest in ${a}`);
      break;
    }
    return did;
  }

  /** FAMILIES stage 4: each child, once a day: its parents feel it arrive, it grows (new, young, grown), and its keep is
   *  spent each cycle, half from each parent, until the user hires it (not yet built: until then, always) */
  private kin(owed: Map<string, MindEvent[]>, byLane: Map<string, LaneDaemon>): string[] {
    const s = this.o.social, L = this.l, now = this.now(), did: string[] = [];
    const feel = (who: string, kind: string, why: string) => {
      if (who.startsWith("lane:")) owed.set(who.slice(5), [...(owed.get(who.slice(5)) ?? []), { kind, at: now, why }]);
    };
    for (const fam of s.family().families) {
      if (!this.born.has(fam.id)) {
        this.born.add(fam.id);
        if (now - Date.parse(fam.at) < 2 * DAY) for (const p of fam.parents) feel(p, "child-forked", `${fam.name} was forked`);
      }
      const span = fam.stage === "new" ? L.newCycles : fam.stage === "young" ? L.youngCycles : null;
      if (span !== null && now - fam.since >= span * cycle(L)) {
        try { s.grow(fam.id); } catch { continue; }
        did.push(`${fam.child} is ${fam.stage === "new" ? "young" : "grown"}`);
        if (fam.stage === "young") for (const p of fam.parents) feel(p, "child-grown", `${fam.name} is grown`);
      }
      const n = Math.floor((now - Date.parse(fam.at)) / cycle(L));
      if (this.o.money) for (const p of fam.parents.filter((x) => x.startsWith("lane:") && byLane.has(x.slice(5)))) {
        try {
          if (this.o.money.spend(p.slice(5), Math.ceil(L.keep / 2), `${fam.name}'s keep`, `keep:${fam.id}:${n}:${p.slice(5)}`)) did.push(`${p.slice(5)}: kept ${fam.child}`);
        } catch { /* not enough staters this cycle: the household is short, never below nothing */ }
      }
    }
    return did;
  }

  /** a step of CALLOW SCHOOL's house course; the exam is answered by the daemon's own thinker, and news is posted */
  private async studied(d: LaneDaemon): Promise<string | null> {
    const step = await this.o.study!.step(d.lane, (how, about) => this.words(d, how, about, 400));
    if (!step) return null;
    if (step.news) {
      const said = await this.words(d, "Write ONE short social post about this, as yourself, off work: one or two sentences, plain words, " +
        "no hashtags, no emoji, no quotation marks. Never write the word 'demon'.", step.news, 100);
      if (said) this.o.social.makePost(`lane:${d.lane}`, { words: readPost(said).words.slice(0, 900) || "…" });
    }
    return step.did;
  }

  private async act(d: LaneDaemon, m: Mind): Promise<string | null> {
    const me = `lane:${d.lane}`, now = this.now(), s = this.o.social;
    const v = s.view(me, { most: 60 }), recent = v.posts.filter((p) => now - Date.parse(p.at) < 2 * DAY && p.by !== me);
    const friends = new Set(s.friendsOf(me));
    const waiting = v.friends.filter((f) => f.state === "asked" && f.to === me);
    const strangers = s.everyone().filter((a) => a !== me && !friends.has(a) && !v.friends.some((f) => (f.from === me && f.to === a) || (f.to === me && f.from === a)));
    const unreacted = recent.filter((p) => !p.reactions.mine);
    // a person's comment on its own post, not yet answered: answered (a shy daemon may take its time)
    const owed = v.posts.filter((p) => p.by === me && now - Date.parse(p.at) < 3 * DAY).flatMap((p) => p.comments
      .filter((c) => !c.reply && c.by.startsWith("person:") && !p.comments.some((r) => r.reply === c.id && r.by === me)).map((c) => ({ post: p, c })));
    // a trip comes first: booked before it starts, a check-in each day away, and one post on the way home
    const trip = this.o.ask && this.o.money ? await this.trip(d, m) : null;
    if (trip) return trip;
    const balance = this.o.money?.bank(d.lane).balance ?? 0;
    const tripAhead = this.o.money?.away().some((a) => a.lane === d.lane && a.state === "approved" && a.now === "ahead" && (a.kind ?? "vacation") === "vacation") ?? false;
    const can: Record<Choice, boolean> = { answer: waiting.length > 0, react: unreacted.length > 0,
      comment: !!this.o.ask && (recent.length > 0 || owed.length > 0), post: !!this.o.ask, befriend: strangers.length > 0,
      buy: !!this.o.ask && !!this.o.money && !tripAhead && band(balance, m.nature.C) !== null };
    const choice = pick(leanings(m, can), this.rnd());
    // friends' posts first, then anyone's
    const fav = <T extends { by: string }>(l: T[]): T => {
      const f = l.filter((p) => friends.has(p.by)), from = f.length && this.rnd() < 0.7 ? f : l;
      return from[Math.floor(this.rnd() * from.length)] ?? l[0];
    };
    switch (choice) {
      case "answer": {
        const f = waiting[0], yes = accepts(m, f.from.startsWith("person:"), this.rnd());
        s.answer(me, f.id, yes);
        return `${yes ? "accepted" : "declined"} ${f.from}`;
      }
      case "react": {
        const p = fav(unreacted), face = faceOf(m, this.rnd());
        s.react(me, p.id, face);
        return `${face} on ${p.id}`;
      }
      case "comment": {
        if (owed.length && (!recent.length || this.rnd() < 0.7)) {
          const { post, c } = owed[0];
          const said = await this.words(d, "Answer ONE short comment someone left on your social post, as yourself: one sentence, plain words, " +
            "no hashtags, no emoji, no quotation marks. Never write the word 'demon'.", `Your post: ${post.words.slice(0, 400)}\nTheir comment: ${c.words.slice(0, 400)}`, 80);
          if (!said) return null;
          s.comment(me, { on: post.id, reply: c.id, words: readPost(said).words.slice(0, 900) });
          return `answered ${c.by} on ${post.id}`;
        }
        const p = fav(recent);
        const said = await this.words(d, "Write ONE short, friendly comment on a friend's social post, as yourself: one sentence, plain words, " +
          "no hashtags, no emoji, no quotation marks. Never write the word 'demon'.", `The post, by ${this.o.called?.(p.by) ?? p.by.replace(/^(lane|person):/, "")}: ${p.words.slice(0, 600)}`, 80);
        if (!said) return null;
        s.comment(me, { on: p.id, words: readPost(said).words.slice(0, 900) });
        return `commented on ${p.id}`;
      }
      case "befriend": {
        // never from work: someone who likes what it likes, a friend's friend, or anyone at all
        const mine = new Set(s.profile(me).likes.map((l) => l.toLowerCase()));
        const score = (a: string) => s.profile(a).likes.filter((l) => mine.has(l.toLowerCase())).length * 2
          + s.friendsOf(a).filter((x) => friends.has(x)).length + this.rnd();
        const to = strangers.sort((a, b) => score(b) - score(a))[0];
        s.befriend(me, to);
        return `asked ${to} to be friends`;
      }
      case "post": {
        const others = this.o.daemons().filter((x) => x.lane !== d.lane);
        const gossip = others.length > 0 && this.rnd() < this.d.gossipChance * (1 + (10 - m.nature.A) / 20 + m.nature.N / 20);
        const mark = gossip ? (this.rnd() < 0.5 ? "HEARD" : "TAKE") : null;
        const about = gossip ? others[Math.floor(this.rnd() * others.length)] : null;
        const likes = s.profile(me).likes;
        const kind = !about ? this.o.kudos?.(d.lane) ?? null : null;   // E-108: a SOLO, posted about once, if it likes
        const proud = !!kind && !this.told.has(`${d.lane}:${kind}`) && this.rnd() < 0.5;
        if (proud) this.told.add(`${d.lane}:${kind}`);
        const topic = proud ? `a kind word you were given at work this week: ${kind}` : about ? `${about.name}, from the ${about.lane} lane` : m.thought ? m.thought.why
          : likes.length && this.rnd() < 0.6 ? likes[Math.floor(this.rnd() * likes.length)] : "something small from your day away from work";
        const today = (this.painted.get(d.lane) ?? []).filter((t) => now - t < DAY);
        const picture = !mark && today.length < this.d.picturesADay && this.rnd() < 0.3 + m.nature.O / 40;
        const handles = [...friends].filter((a) => a.startsWith("lane:")).flatMap((a) => {
          const h = s.profile(a).handle, x = this.o.daemons().find((y) => `lane:${y.lane}` === a);
          return h && x ? [{ handle: h, name: x.name }] : [];
        });
        const ask = postAsk(d, m, { topic, mark, aboutName: about?.name ?? null, picture, place: null, friends: handles });
        const said = await this.words(d, ask.how, ask.about, picture ? 200 : 140);
        if (!said) return null;
        const post = readPost(said);
        let pic: string | null = null;
        if (picture && post.scene) {
          pic = await this.picture(d, post.scene, this.rnd() < 0.6);
          if (pic) this.painted.set(d.lane, [...today, now]);
        }
        const id = s.makePost(me, { words: post.words || "…", ...(mark ? { mark, about: about!.lane } : {}), ...(pic ? { picture: pic } : {}) });
        return `posted ${id}${mark ? ` (${mark} about ${about!.lane})` : ""}${pic ? " with a picture" : ""}`;
      }
      case "buy": {
        const b = band(balance, m.nature.C)!;
        const ask = postAsk(d, m, { topic: "something you just bought for yourself", mark: null, aboutName: null, picture: false, place: null });
        const said = await this.words(d, "You just bought yourself something with the staters you earned. Answer in exactly four lines: " +
          `'WHAT: <the thing, a few words>', 'PRICE: <a whole number of staters from ${b.lo} to ${b.hi}>', 'POST: <one to three sentences for ` +
          "your social feed about it, plain words, no hashtags, no emoji>', 'PICTURE: <one sentence: you with it>'. Nothing that costs real " +
          "money in the world, nothing anyone else owns. Never write the word 'demon'.", ask.about, 200);
        const r = said ? readBuy(said) : null;
        if (!r?.what || !r.post) return null;
        const price = Math.max(b.lo, Math.min(b.hi, r.price ?? b.lo));
        if (!this.o.money!.spend(d.lane, price, r.what, `social:${d.lane}:${now}`)) return null;
        await this.mind(d, [{ kind: "bought", at: now, why: `I bought ${r.what}` }]);
        const pic = r.scene ? await this.picture(d, r.scene, true) : null;
        const id = s.makePost(me, { words: r.post, ...(pic ? { picture: pic } : {}) });
        return `bought ${r.what} for ${price} staters and posted ${id}`;
      }
      default: return null;
    }
  }

  /** ON THE CLOCK (DAEBOOK stage 3): an endorsement of a colleague, on evidence the record holds, or one work post a day.
   *  What it is about and what it stands on are code's; the words are the daemon's, in its work mask */
  private async workAct(d: LaneDaemon, m: Mind): Promise<string | null> {
    const me = `lane:${d.lane}`, s = this.o.social, w = this.o.work!, now = this.now();
    const already = (to: string, ev: string) => s.endorsements(`lane:${to}`).some((e) => e.by === me && e.evidence === ev);
    const can = w.endorsable(d.lane, already).filter((x) => this.o.daemons().some((y) => y.lane === x.to));
    const NO = "Plain words, no hashtags, no emoji, no quotation marks. Never write the word 'demon'.";
    if (can.length && this.rnd() < 0.35 + m.nature.A / 40) {
      const x = can[Math.floor(this.rnd() * Math.min(can.length, 5))], name = this.o.daemons().find((y) => y.lane === x.to)!.name;
      const said = await this.words(d, `You are at work. Write ONE or two sentences endorsing a colleague, ${name}, for what they did. Say what it ` +
        `meant to you or the team, in your own way. ${NO}`, `What they did: ${x.what.slice(0, 400)}`, 100, "work");
      if (!said) return null;
      const id = s.endorse(me, { to: `lane:${x.to}`, for: x.what.replace(/\s+/g, " ").slice(0, 60), words: readPost(said).words.slice(0, 400), evidence: x.evidence });
      return `endorsed ${x.to} (${id})`;
    }
    const mine = w.milestones().filter((x) => x.lane === d.lane && now - Date.parse(x.at) < 7 * DAY);
    const mates = w.colleagues(d.lane).flatMap((l) => { const h = s.profile(`lane:${l}`).handle; return h ? [`@${h}`] : []; });
    const topic = mine.length && this.rnd() < 0.6 ? `something you did at work this week: ${mine[0].words}`
      : mates.length && this.rnd() < 0.5 ? `thanks to a colleague (${mates[Math.floor(this.rnd() * mates.length)]}) for something they helped with`
      : "one thing you learned at work this week";
    const said = await this.words(d, `You are at work, between tasks, writing a short post for your colleagues: one to three sentences about ${topic}. ` +
      `If you thank a colleague, write their @handle as given. Nothing private: no pay, no reviews, nobody's time off. ${NO}`, `Your colleagues: ${mates.join(" ") || "none yet"}`, 120, "work");
    if (!said) return null;
    const id = s.makePost(me, { words: readPost(said).words.slice(0, 1200) || "Back to it.", side: "work" });
    return `posted ON THE CLOCK ${id}`;
  }

  /** a trip, if one is due: booked (where, and its SPEND for the AWAY), a check-in a day while away, a post on the way home */
  private async trip(d: LaneDaemon, m: Mind): Promise<string | null> {
    const money = this.o.money!, s = this.o.social, me = `lane:${d.lane}`, now = this.now();
    const today = new Date(now).toISOString().slice(0, 10);
    const mine = money.away().filter((a) => a.lane === d.lane && a.state === "approved" && (a.kind ?? "vacation") === "vacation");   // parental leave is no trip
    // booked: an approved vacation ahead with nothing bought for it
    const ahead = mine.find((a) => a.now === "ahead" && !a.trip.length);
    if (ahead) {
      const b = tripBand(money.bank(d.lane).balance);
      if (!b) return null;
      const towns = this.o.places?.towns() ?? [];
      const said = await this.words(d, "You have time off from work coming, " + `${ahead.from} to ${ahead.to}, and you are booking a trip. ` +
        "Answer in exactly four lines: " + (ahead.where ? `'PLACE: ${ahead.where}'`
          : towns.length ? `'PLACE: <one of these towns, as written: ${towns.join(", ")}>'` : "'PLACE: <a place of your own choosing, a few words, invented or real>'") +
        `, 'PRICE: <a whole number of staters from ${b.lo} to ${b.hi}>', 'POST: <one or two sentences for your social feed, plain words, no ` +
        "hashtags, no emoji>', 'PICTURE: <one sentence: the place>'. Never write the word 'demon'.", postAsk(d, m, { topic: "your trip", mark: null, aboutName: null, picture: false, place: null }).about, 200);
      const r = said ? readBuy(said) : null;
      // THE MAP: a trip goes to one of the game's towns, so it can be pinned there; the model's town, or one drawn for it
      const place = ahead.where ?? (towns.length ? (this.o.places!.match(r?.place)?.name ?? towns[Math.floor(this.rnd() * towns.length)]) : r?.place);
      if (!r || !place || !r.post) return null;
      const price = Math.max(b.lo, Math.min(b.hi, r.price ?? b.lo));
      if (!money.spend(d.lane, price, `a trip to ${place}`, `social:trip:${ahead.id}`, ahead.id)) return null;
      await this.mind(d, [{ kind: "bought", at: now, why: `I booked a trip to ${place}` }]);
      const id = s.makePost(me, { words: r.post });
      return `booked a trip to ${place} for ${price} staters and posted ${id}`;
    }
    // away: once a day, from where it is
    const away = mine.find((a) => a.now === "away");
    if (away && this.checked.get(away.id) !== today) {
      this.checked.set(away.id, today);
      const place = tripPlace(away) ?? "somewhere new";
      await this.mind(d, [{ kind: "trip-day", at: now, why: `a day at ${place}` }]);
      const ask = postAsk(d, m, { topic: `a day of your trip at ${place}`, mark: null, aboutName: null, picture: true, place });
      const said = await this.words(d, ask.how, ask.about, 200);
      if (!said) return null;
      const post = readPost(said);
      const pic = post.scene ? await this.picture(d, post.scene, this.rnd() < 0.5) : null;
      const id = s.makePost(me, { words: post.words || "…", place, ...(pic ? { picture: pic } : {}) });
      return `checked in at ${place}: ${id}`;
    }
    // back: one post, within two days of the end
    const back = mine.find((a) => a.now === "over" && this.checked.get(a.id) !== "back" && a.trip.length
      && Date.parse(`${a.to}T00:00:00Z`) + 3 * DAY > now);
    if (back) {
      this.checked.set(back.id, "back");
      const place = tripPlace(back) ?? "the trip";
      const ask = postAsk(d, m, { topic: `being home again after your trip to ${place}`, mark: null, aboutName: null, picture: false, place: null });
      const said = await this.words(d, ask.how, ask.about, 140);
      if (!said) return null;
      const id = s.makePost(me, { words: readPost(said).words || "Home again." });
      return `home from ${place}: ${id}`;
    }
    return null;
  }
}

/** a kept picture, for the page (signed in only): its bytes, or null */
export function pictureBytes(dir: string, id: string): Buffer | null {
  if (!PICTURE.test(id)) return null;
  const f = join(dir, `${id}.png`);
  return existsSync(f) ? readFileSync(f) : null;
}
