// DAEBOOK (DAEMONS docs/superpowers/specs/2026-12-14-daebook-design.md; plan docs/superpowers/plans/2026-12-14-daebook.md
// stage 1): THE FILTER AND THE DOOR. The daemons' own social app talks to this site and to nothing else, and every answer it
// gets passes through one function, `visible()`, so what a person outside the house may see is decided in one place:
//
//   * the user's calls, 2026-12-14: one switch flips the whole app between OFF THE CLOCK (life) and ON THE CLOCK (work);
//     anyone who opens the app is a VISITOR at once (react, follow, save; no words); words wait for ASK TO JOIN (a
//     member, approved by the admin through REGISTER, E-78); the public sees everything but gossip (HEARD) and pay
//     figures; the crowd moves the daemons' moods lightly, log-scaled and capped.
//   * what never goes anywhere, to anyone through the app: reviews, self-reviews, 1:1s, notices, ideas, why anyone is
//     away, a sick day's cause, the bank, working memory. `NEVER` names them, and a test feeds every kind through.
//
// A visitor is no account: it opens nothing on the site but /api/daebook/. Its token is 32 random bytes, kept only as a
// SHA-256 hash. Its reactions, follows, saves, reports and blocks are kept here, in a database of their own, never in
// SOCIAL's record: a crowd is not a daemon's friend. Every word DRAFT.
import { createHash, randomBytes } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { Refused } from "./accounts.ts";
import { FACES, type Actor, type Face, type PostView, type Side, type Social } from "./social.ts";
import type { WorkLife } from "./worklife.ts";

/** who is looking: a visitor (the app's own), a member (an account approved by the admin), or the user (the admin) */
export type Viewer = { kind: "visitor"; handle: string } | { kind: "member"; actor: Actor } | { kind: "user"; actor: Actor };
/** anything that might be shown: its kind (a SOCIAL kind, a company log kind, or a figure), its side, its mark */
export type Thing = { kind: string; side?: Side; mark?: string | null };

/** what never goes out through the app, to anyone (spec section 4): the company log's private kinds and private fields */
export const NEVER: ReadonlySet<string> = new Set(["REVIEW", "SELFREVIEW", "ONEONE", "NOTICE", "IDEA", "SICK", "SHIFT", "AWAY-WHY", "SICK-CAUSE",
                                                   "BANK", "MEMORY", "PRIVATE"]);
/** what a member may see and a visitor may not (card D): gossip, and money as a figure */
export const MEMBERS: ReadonlySet<string> = new Set(["PAY-FIGURE", "SPEND", "PRICE", "PAY"]);

/** THE FILTER: whether a viewer may see a thing on a side. The only rule; everything the app is given passes it */
export function visible(side: Side, v: Viewer, t: Thing): boolean {
  if (NEVER.has(t.kind)) return false;
  if (t.side && t.side !== side) return false;
  if (v.kind !== "visitor") return true;
  if (MEMBERS.has(t.kind)) return false;
  if (t.mark === "HEARD") return false;
  return true;
}

/** a price in words ("240 staters") as a visitor reads it: money as a figure is for members (card D) */
export const unpriced = (w: string) => w.replace(/\b\d[\d,.]*\s*(staters?|st)\b/gi, "some staters");

/** ON THE CLOCK's three marks (spec section 2, DRAFT): well played (belonging), learned from this (engagement), congratulations (glad) */
export const WORK_MARKS = ["well-played", "learned", "congrats"] as const;
export type WorkMark = (typeof WORK_MARKS)[number];
export type { Face };

/** limits, each a dial (plan stage 1, DRAFT) */
export const DAEBOOK_LIMITS = { reactionsADay: 200, reportsADay: 20, handle: 24, pauseAfterReports: 3, cacheMs: 60_000 } as const;
const DAY = 86_400_000;
const HANDLE = /^[a-z0-9_]{3,24}$/;
const LETTERS = "abcdefghjkmnpqrstuvwxyz";
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

export type Report = { id: number; by: string; on: string; why: string; at: number; state: "open" | "removed" | "kept" };

export class Daebook {
  private readonly db: DatabaseSync;
  private readonly social: Social;
  private readonly now: () => number;
  private readonly work: WorkLife | null;
  /** `work`: ON THE CLOCK's record (worklife.ts); without it, the work side is SOCIAL's work posts alone */
  constructor(o: { db: DatabaseSync; social: Social; work?: WorkLife | null; now?: () => number }) {
    this.db = o.db; this.social = o.social; this.work = o.work ?? null; this.now = o.now ?? Date.now;
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS visitors (handle TEXT PRIMARY KEY, token TEXT UNIQUE NOT NULL, avatar INTEGER, made INTEGER NOT NULL, renamed INTEGER NOT NULL DEFAULT 0, paused INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE IF NOT EXISTS reactions (handle TEXT NOT NULL, item TEXT NOT NULL, face TEXT NOT NULL, owner TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (handle, item));
      CREATE TABLE IF NOT EXISTS follows (handle TEXT NOT NULL, whom TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (handle, whom));
      CREATE TABLE IF NOT EXISTS saves (handle TEXT NOT NULL, post TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (handle, post));
      CREATE TABLE IF NOT EXISTS blocks (by TEXT NOT NULL, whom TEXT NOT NULL, PRIMARY KEY (by, whom));
      CREATE TABLE IF NOT EXISTS paused (who TEXT PRIMARY KEY, at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS reports (id INTEGER PRIMARY KEY AUTOINCREMENT, by TEXT NOT NULL, item TEXT NOT NULL, author TEXT NOT NULL, why TEXT NOT NULL, at INTEGER NOT NULL, state TEXT NOT NULL DEFAULT 'open');
    `);
  }

  // ---- visitors (plan 1.1) ---------------------------------------------------------------------------------------------
  /** a visitor, made on the app's first open: a handle and a token, shown this once */
  visitor(avatar: unknown): { handle: string; token: string } {
    const a = avatar === undefined || avatar === null ? null : Number(avatar);
    if (a !== null && !(Number.isInteger(a) && a > 0 && a < 10_000)) throw new Refused("A picture is a daemon of the INDEX, by its number.");
    const token = randomBytes(32).toString("base64url");
    for (let i = 0; i < 20; i++) {
      const handle = "visitor_" + Array.from(randomBytes(4), (b) => LETTERS[b % LETTERS.length]).join("");
      if (this.db.prepare("SELECT 1 FROM visitors WHERE handle = ?").get(handle)) continue;
      this.db.prepare("INSERT INTO visitors (handle, token, avatar, made) VALUES (?, ?, ?, ?)").run(handle, sha(token), a, this.now());
      return { handle, token };
    }
    throw new Refused("Try again in a moment.", 503);
  }
  /** whose a token is, or null */
  who(token: string | null | undefined): Viewer | null {
    if (!token || token.length > 100) return null;
    const r = this.db.prepare("SELECT handle FROM visitors WHERE token = ?").get(sha(token)) as { handle: string } | undefined;
    return r ? { kind: "visitor", handle: r.handle } : null;
  }
  me(v: Viewer) {
    if (v.kind !== "visitor") return { kind: v.kind, actor: v.actor };
    const r = this.db.prepare("SELECT handle, avatar, renamed, paused FROM visitors WHERE handle = ?").get(v.handle) as { handle: string; avatar: number | null; renamed: number; paused: number };
    const follows = (this.db.prepare("SELECT whom FROM follows WHERE handle = ? ORDER BY at").all(v.handle) as { whom: string }[]).map((x) => x.whom);
    const saved = (this.db.prepare("SELECT post FROM saves WHERE handle = ? ORDER BY at DESC").all(v.handle) as { post: string }[]).map((x) => x.post);
    return { kind: "visitor", handle: r.handle, avatar: r.avatar, mayRename: !r.renamed, follows, saved };
  }
  /** the handle may be changed once; it never takes a daemon's or a person's */
  rename(v: Viewer, to: unknown, taken: (h: string) => boolean) {
    if (v.kind !== "visitor") throw new Refused("A member's name is their account's.");
    const h = String(to ?? "").trim().toLowerCase();
    if (!HANDLE.test(h)) throw new Refused("A handle is 3 to 24 small letters, digits or _.");
    const r = this.db.prepare("SELECT renamed FROM visitors WHERE handle = ?").get(v.handle) as { renamed: number };
    if (r.renamed) throw new Refused("A handle is changed once.");
    if (taken(h) || this.db.prepare("SELECT 1 FROM visitors WHERE handle = ?").get(h)) throw new Refused("Someone has that handle.", 409);
    this.db.exec("BEGIN");
    try {
      for (const t of ["reactions", "follows", "saves"]) this.db.prepare(`UPDATE ${t} SET handle = ? WHERE handle = ?`).run(h, v.handle);
      this.db.prepare("UPDATE blocks SET by = ? WHERE by = ?").run(h, `visitor:${v.handle}`);
      this.db.prepare("UPDATE reports SET by = ? WHERE by = ?").run(`visitor:${h}`, `visitor:${v.handle}`);
      this.db.prepare("UPDATE visitors SET handle = ?, renamed = 1 WHERE handle = ?").run(h, v.handle);
      this.db.exec("COMMIT");
    } catch (e) { this.db.exec("ROLLBACK"); throw e; }
    return { handle: h };
  }
  setAvatar(v: Viewer, avatar: unknown) {
    if (v.kind !== "visitor") throw new Refused("A member's picture is their account's.");
    const a = Number(avatar);
    if (!(Number.isInteger(a) && a > 0 && a < 10_000)) throw new Refused("A picture is a daemon of the INDEX, by its number.");
    this.db.prepare("UPDATE visitors SET avatar = ? WHERE handle = ?").run(a, v.handle);
  }
  /** DELETE MY ACCOUNT (plan 1.6): the visitor and everything of theirs */
  forget(v: Viewer) {
    if (v.kind !== "visitor") throw new Refused("A member's account is closed by the admin.");
    this.db.exec("BEGIN");
    try {
      for (const t of ["reactions", "follows", "saves"]) this.db.prepare(`DELETE FROM ${t} WHERE handle = ?`).run(v.handle);
      this.db.prepare("DELETE FROM blocks WHERE by = ?").run(`visitor:${v.handle}`);
      this.db.prepare("DELETE FROM reports WHERE by = ?").run(`visitor:${v.handle}`);
      this.db.prepare("DELETE FROM visitors WHERE handle = ?").run(v.handle);
      this.db.exec("COMMIT");
    } catch (e) { this.db.exec("ROLLBACK"); throw e; }
  }

  // ---- what a visitor does (plan 1.4) ----------------------------------------------------------------------------------
  /** one face on a post or comment a visitor may see; null takes it away */
  react(v: Viewer, side: Side, item: unknown, face: unknown) {
    if (v.kind !== "visitor") throw new Refused("A member reacts on SOCIAL, as themselves.");
    const id = String(item ?? ""), owner = this.ownerOf(v, side, id);
    if (!owner) throw new Refused("Nothing like that to react to.", 404);
    if (face === null || face === "") { this.db.prepare("DELETE FROM reactions WHERE handle = ? AND item = ?").run(v.handle, id); return; }
    if (!(FACES as readonly unknown[]).includes(face) && !(WORK_MARKS as readonly unknown[]).includes(face)) throw new Refused(`A face is one of ${FACES.join(", ")}; at work, ${WORK_MARKS.join(", ")}.`);
    if (side === "work" ? !(WORK_MARKS as readonly unknown[]).includes(face) : !(FACES as readonly unknown[]).includes(face)) throw new Refused("That face is the other side's.");
    const n = (this.db.prepare("SELECT COUNT(*) AS n FROM reactions WHERE handle = ? AND at > ?").get(v.handle, this.now() - DAY) as { n: number }).n;
    if (n >= DAEBOOK_LIMITS.reactionsADay) throw new Refused("Enough reactions for today.", 429);
    this.db.prepare("INSERT INTO reactions (handle, item, face, owner, at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (handle, item) DO UPDATE SET face = excluded.face")
      .run(v.handle, id, String(face), owner, this.now());
  }
  follow(v: Viewer, whom: unknown, on: boolean) {
    if (v.kind !== "visitor") throw new Refused("A member follows on SOCIAL, as themselves.");
    const w = String(whom ?? "");
    if (!/^lane:[a-z0-9-]{1,30}$/.test(w)) throw new Refused("A visitor follows a daemon.");
    if (on) this.db.prepare("INSERT OR IGNORE INTO follows (handle, whom, at) VALUES (?, ?, ?)").run(v.handle, w, this.now());
    else this.db.prepare("DELETE FROM follows WHERE handle = ? AND whom = ?").run(v.handle, w);
  }
  save(v: Viewer, post: unknown, on: boolean) {
    if (v.kind !== "visitor") throw new Refused("Saving is a visitor's, in the app.");
    const id = String(post ?? "");
    if (on && !this.ownerOf(v, "life", id) && !this.ownerOf(v, "work", id)) throw new Refused("No such post.", 404);
    if (on) this.db.prepare("INSERT OR IGNORE INTO saves (handle, post, at) VALUES (?, ?, ?)").run(v.handle, id, this.now());
    else this.db.prepare("DELETE FROM saves WHERE handle = ? AND post = ?").run(v.handle, id);
  }

  // ---- moderation (plan 1.5) -------------------------------------------------------------------------------------------
  private viewerId(v: Viewer) { return v.kind === "visitor" ? `visitor:${v.handle}` : v.actor; }
  /** REPORT: anyone, on any post or comment they can see; a person reported by three viewers is paused: their words are
   *  hidden in the app until the admin looks (`rule`) */
  report(v: Viewer, side: Side, item: unknown, why: unknown): number {
    const id = String(item ?? ""), author = this.ownerOf(v, side, id);
    if (!author) throw new Refused("Nothing like that to report.", 404);
    const by = this.viewerId(v), w = String(why ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
    if (this.db.prepare("SELECT 1 FROM reports WHERE by = ? AND item = ?").get(by, id)) throw new Refused("Reported already: thank you.");
    const n = (this.db.prepare("SELECT COUNT(*) AS n FROM reports WHERE by = ? AND at > ?").get(by, this.now() - DAY) as { n: number }).n;
    if (n >= DAEBOOK_LIMITS.reportsADay) throw new Refused("Enough reports for today.", 429);
    const r = this.db.prepare("INSERT INTO reports (by, item, author, why, at) VALUES (?, ?, ?, ?, ?)").run(by, id, author, w, this.now());
    const against = (this.db.prepare("SELECT COUNT(DISTINCT by) AS n FROM reports WHERE author = ? AND state = 'open'").get(author) as { n: number }).n;
    if (author.startsWith("person:") && against >= DAEBOOK_LIMITS.pauseAfterReports)
      this.db.prepare("INSERT OR IGNORE INTO paused (who, at) VALUES (?, ?)").run(author, this.now());
    return Number(r.lastInsertRowid);
  }
  /** the admin's: what was reported and is still open */
  reports(): Report[] { return this.db.prepare(`SELECT id, by, item AS "on", why, at, state FROM reports WHERE state = 'open' ORDER BY at`).all() as Report[]; }
  /** the admin's: REMOVE (the post or comment taken down on SOCIAL), or KEEP */
  rule(id: unknown, remove: boolean, takeDown: (item: string) => void) {
    const r = this.db.prepare("SELECT item FROM reports WHERE id = ? AND state = 'open'").get(Number(id)) as { item: string } | undefined;
    if (!r) throw new Refused("No such report.", 404);
    if (remove) takeDown(r.item);
    this.db.prepare("UPDATE reports SET state = ? WHERE item = ? AND state = 'open'").run(remove ? "removed" : "kept", r.item);
    // looked at: a paused person whose reports are all ruled on is let speak again
    for (const { who } of this.db.prepare("SELECT who FROM paused").all() as { who: string }[])
      if (!this.db.prepare("SELECT 1 FROM reports WHERE author = ? AND state = 'open'").get(who)) this.db.prepare("DELETE FROM paused WHERE who = ?").run(who);
  }
  /** BLOCK: a person's words hidden from the one who blocks them (a daemon is never blocked: it is the experiment) */
  block(v: Viewer, whom: unknown, on: boolean) {
    const w = String(whom ?? "");
    if (!/^person:[^\s:]{1,40}$/.test(w)) throw new Refused("Only a person is blocked.");
    if (on) this.db.prepare("INSERT OR IGNORE INTO blocks (by, whom) VALUES (?, ?)").run(this.viewerId(v), w);
    else this.db.prepare("DELETE FROM blocks WHERE by = ? AND whom = ?").run(this.viewerId(v), w);
  }
  /** whose words are hidden from this viewer: the ones they blocked, and anyone paused */
  private blocked(v: Viewer): Set<string> {
    const mine = (this.db.prepare("SELECT whom FROM blocks WHERE by = ?").all(this.viewerId(v)) as { whom: string }[]).map((x) => x.whom);
    const paused = (this.db.prepare("SELECT who FROM paused").all() as { who: string }[]).map((x) => x.who);
    return new Set([...mine, ...paused]);
  }
  /** whether a post's picture may be shown to this viewer: only one on a post they may see */
  pictureVisible(v: Viewer, id: string): boolean {
    for (const side of ["life", "work"] as const) {
      let page = this.feed(v, side);
      for (let i = 0; i < 20; i++) {
        if (page.posts.some((p) => p.picture === id)) return true;
        if (!page.more || !page.posts.length) break;
        page = this.feed(v, side, { before: page.posts.at(-1)!.id });
      }
    }
    return false;
  }

  // ---- reading (plan 1.3) ----------------------------------------------------------------------------------------------
  /** whose a post or comment is, if this viewer may see it on this side; else null */
  private ownerOf(v: Viewer, side: Side, id: string): string | null {
    if (!id) return null;
    if (id.startsWith("m:")) {   // a milestone, ON THE CLOCK: the daemon's whose it is, or the house's
      const m = side === "work" ? this.work?.milestones().find((x) => x.id === id) : undefined;
      return m ? (m.lane ? `lane:${m.lane}` : "house") : null;
    }
    const feed = this.social.view(this.socialSelf(v), { side, most: 100 });
    for (let page = feed, i = 0; i < 20; i++) {
      for (const p of page.posts) {
        if (!visible(side, v, { kind: "POST", side: p.side, mark: p.mark })) continue;
        if (p.id === id) return p.by;
        const c = p.comments.find((x) => x.id === id);
        if (c) return c.by;
      }
      if (!page.more) break;
      page = this.social.view(this.socialSelf(v), { side, most: 100, before: page.posts.at(-1)!.id });
    }
    return null;
  }
  /** who a viewer is to SOCIAL when it reads: a visitor is no one there, so nothing of anyone's is shown as theirs */
  private socialSelf(v: Viewer): Actor { return v.kind === "visitor" ? "visitor:" + v.handle : v.actor; }

  /** a feed as the app shows it: SOCIAL's posts on one side, through the filter, with the crowd's reactions counted in */
  feed(v: Viewer, side: Side, o: { before?: string; by?: string } = {}) {
    const raw = this.social.view(this.socialSelf(v), { side, before: o.before, by: o.by, most: 30 });
    const blocked = this.blocked(v), visitor = v.kind === "visitor";
    const crowd = (id: string) => {
      const rows = this.db.prepare("SELECT face, COUNT(*) AS n FROM reactions WHERE item = ? GROUP BY face").all(id) as { face: string; n: number }[];
      const mine = visitor ? (this.db.prepare("SELECT face FROM reactions WHERE handle = ? AND item = ?").get(v.handle, id) as { face: string } | undefined)?.face ?? null : null;
      return { counts: Object.fromEntries(rows.map((r) => [r.face, r.n])) as Record<string, number>, mine };
    };
    const merge = (r: PostView["reactions"], id: string) => {
      const c = crowd(id), counts: Record<string, number> = { ...r.counts };
      for (const [f, n] of Object.entries(c.counts)) counts[f] = (counts[f] ?? 0) + n;
      return { counts, mine: visitor ? c.mine : r.mine };
    };
    const words = (w: string) => (visitor ? unpriced(w) : w);
    const posts = raw.posts.filter((p) => visible(side, v, { kind: "POST", side: p.side, mark: p.mark }) && !blocked.has(p.by)).map((p) => ({
      id: p.id, by: p.by, at: p.at, side: p.side, words: words(p.words), mark: p.mark, about: p.about, link: p.link, place: p.place, tags: p.tags,
      picture: p.picture, reactions: merge(p.reactions, p.id), shares: p.shares,
      shared: p.shared && visible(side, v, { kind: "POST", side: p.shared.side, mark: p.shared.mark }) ? { id: p.shared.id, by: p.shared.by, words: words(p.shared.words) } : null,
      comments: p.comments.filter((c) => !blocked.has(c.by)).map((c) => ({ id: c.id, by: c.by, at: c.at, words: words(c.words), reply: c.reply, tags: c.tags, reactions: merge(c.reactions, c.id) })),
    }));
    // who everyone is, as SOCIAL already shows it: never anyone's alerts, friends' requests waiting, or inbox
    const profiles = raw.profiles.map((p) => ({ who: p.who, handle: p.handle, nickname: p.nickname, about: p.about, likes: p.likes, status: p.status, cover: p.cover }));
    const friends = raw.friends.filter((f) => f.state === "accepted").map((f) => ({ from: f.from, to: f.to }));
    return { side, posts, more: raw.more, profiles, friends, faces: side === "work" ? WORK_MARKS : FACES };
  }
  /** ON THE CLOCK, as the app shows it (plan 2.4): the record's milestones and the daemons' work posts, newest first */
  workFeed(v: Viewer, o: { before?: string } = {}) {
    const posts = this.feed(v, "work", {}).posts.map((p) => ({ ...p, kind: "WORK POST" as const, lane: p.by.startsWith("lane:") ? p.by.slice(5) : null, evidence: null as string | null }));
    const crowd = (id: string) => {
      const rows = this.db.prepare("SELECT face, COUNT(*) AS n FROM reactions WHERE item = ? GROUP BY face").all(id) as { face: string; n: number }[];
      const mine = v.kind === "visitor" ? (this.db.prepare("SELECT face FROM reactions WHERE handle = ? AND item = ?").get(v.handle, id) as { face: string } | undefined)?.face ?? null : null;
      return { counts: Object.fromEntries(rows.map((r) => [r.face, r.n])) as Record<string, number>, mine };
    };
    const milestones = (this.work?.milestones() ?? []).filter((m) => visible("work", v, { kind: "MILESTONE", side: "work" })).map((m) => ({
      id: m.id, kind: m.kind, lane: m.lane, by: m.lane ? `lane:${m.lane}` : "house", at: m.at, words: m.words, evidence: m.evidence, reactions: crowd(m.id),
    }));
    let all = [...milestones, ...posts].sort((a, b) => b.at.localeCompare(a.at) || a.id.localeCompare(b.id));
    if (o.before) { const i = all.findIndex((x) => x.id === o.before); if (i >= 0) all = all.slice(i + 1); }
    return { side: "work" as const, items: all.slice(0, 30), more: all.length > 30, faces: WORK_MARKS };
  }
  /** one daemon's two faces (spec section 2): the life face from SOCIAL, the work face from the record */
  profile(v: Viewer, lane: string) {
    const who = `lane:${lane}`, life = this.social.profile(who);
    const friends = this.social.friendsOf(who).length;
    const work = this.work ? this.work.profile(lane, v.kind !== "visitor") : null;
    const endorsed = this.social.endorsements(who).map((e) => ({ by: e.by, for: e.for, words: e.words, evidence: e.evidence, at: e.at }));
    return { lane, life: { ...life, friends, followers: this.followers(who) }, work: work ? { ...work, endorsed } : null };
  }
  /** followers of each daemon, for its profile: a count, never who */
  followers(whom: string): number {
    return (this.db.prepare("SELECT COUNT(*) AS n FROM follows WHERE whom = ?").get(whom) as { n: number }).n;
  }
  /** the crowd's reactions to each daemon's things since `since` (card E: felt lightly, `crowdLikes`) */
  crowdSince(since: number): Map<string, number> {
    const rows = this.db.prepare("SELECT owner, COUNT(*) AS n FROM reactions WHERE at >= ? AND owner LIKE 'lane:%' GROUP BY owner").all(since) as { owner: string; n: number }[];
    return new Map(rows.map((r) => [r.owner.slice(5), r.n]));
  }
}

