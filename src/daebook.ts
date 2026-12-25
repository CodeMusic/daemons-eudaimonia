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
import type { Places } from "./places.ts";   // THE MAP
import { createHash, randomBytes } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { Refused } from "./accounts.ts";
import type { ExperimentSource } from "./experiment.ts";
import { tells, type Check } from "./guest_safe.ts";
import { FACES, isDaemon, type Actor, type Face, type PostView, type Side, type Social } from "./social.ts";
import { saidIn, type Said } from "./social_voice.ts";   // HEAR IT
import type { WorkLife } from "./worklife.ts";

/** who is looking: a visitor (the app's own), a member (an account approved by the admin), or the user (the admin) */
export type Viewer = { kind: "visitor"; handle: string } | { kind: "member"; actor: Actor } | { kind: "user"; actor: Actor };
/** anything that might be shown: its kind (a SOCIAL kind, a company log kind, or a figure), its side, its mark */
export type Thing = { kind: string; side?: Side; mark?: string | null };

/** what never goes out through the app, to anyone (spec section 4): the company log's private kinds and private fields */
export const NEVER: ReadonlySet<string> = new Set(["REVIEW", "SELFREVIEW", "ONEONE", "NOTICE", "IDEA", "PARKED", "SICK", "SHIFT", "AWAY-WHY", "SICK-CAUSE",
                                                   "BANK", "MEMORY", "PRIVATE",
                                                   // FAMILIES (DAEMONS families design): who asked whom, and any no, is never shown
                                                   "COURT"]);
/** what a member may see and a visitor may not (card D): gossip, and money as a figure */
export const MEMBERS: ReadonlySet<string> = new Set(["PAY-FIGURE", "SPEND", "PRICE", "PAY",
  // FAMILIES: who is together and the family trees (decided, the user, 2026-12-16: members only)
  "RELATION", "FAMILY"]);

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
export const unpriced = (w: string) => w.replace(/\b\d[\d,.]*(\s*(?:staters?|st)\b)?/gi, (m, pay) => (pay ? "some staters" : m));   // each number is read once

/** ON THE CLOCK's three marks (spec section 2, DRAFT): well played (belonging), learned from this (engagement), congratulations (glad) */
export const WORK_MARKS = ["well-played", "learned", "congrats"] as const;
export type WorkMark = (typeof WORK_MARKS)[number];
export type { Face };

/** whoever a person is, to a visitor (E-163). "person:" is what the app takes off a name before it shows it */
export const SOMEONE = "person:A member";

/** a daemon's friends who are people, at most (spec section 3, DRAFT) */
export const HUMAN_FRIENDS = 15;
/** WORDS FILTERED (plan 5.3, DRAFT): what a member writes in the app never carries an email address, a phone number or a
 *  link that is not https -- the daemons' world is no place to collect anyone's details -- nor any word the admin lists in
 *  the site's own data/daebook-words.txt (kept off the public repository; `setBlockedWords`). */
let BLOCKED: RegExp | null = null;
export function setBlockedWords(words: readonly string[]) {
  const w = words.map((x) => x.trim().toLowerCase()).filter(Boolean).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  BLOCKED = w.length ? new RegExp(`\\b(${w.join("|")})\\b`, "i") : null;
}
export function wordsOk(words: unknown): void {
  const t = typeof words === "string" ? words : "";
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(t)) throw new Refused("No email addresses in DAEBOOK, please.");
  if ((t.match(/\+?\d[\d\s().-]{7,}\d/g) ?? []).some((m) => m.replace(/\D/g, "").length >= 10)) throw new Refused("No phone numbers in DAEBOOK, please.");
  if (/\bhttp:\/\//i.test(t)) throw new Refused("Only https links.");
  if (BLOCKED?.test(t)) throw new Refused("Those words are not for DAEBOOK.");
}
/** limits, each a dial (plan stage 1, DRAFT) */
/** E-170: the faces guests give from one address in an hour (they share one account, and a sign-in is easily had) */
export const GUEST_FACES_AN_HOUR = 120;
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
  /** E-163: what SOCIAL's guests may read, and so what a visitor may; the site gives it every name it knows (server.ts) */
  check: () => Check;
  /** `work`: ON THE CLOCK's record (worklife.ts); without it, the work side is SOCIAL's work posts alone */
  constructor(o: { db: DatabaseSync; social: Social; work?: WorkLife | null; now?: () => number }) {
    this.db = o.db; this.social = o.social; this.work = o.work ?? null; this.now = o.now ?? Date.now;
    this.check = () => tells({ names: this.social.personNames() });
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS visitors (handle TEXT PRIMARY KEY, token TEXT UNIQUE NOT NULL, avatar INTEGER, made INTEGER NOT NULL, renamed INTEGER NOT NULL DEFAULT 0, paused INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE IF NOT EXISTS reactions (handle TEXT NOT NULL, item TEXT NOT NULL, face TEXT NOT NULL, owner TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (handle, item));
      CREATE TABLE IF NOT EXISTS follows (handle TEXT NOT NULL, whom TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (handle, whom));
      CREATE TABLE IF NOT EXISTS saves (handle TEXT NOT NULL, post TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (handle, post));
      CREATE TABLE IF NOT EXISTS blocks (by TEXT NOT NULL, whom TEXT NOT NULL, PRIMARY KEY (by, whom));
      CREATE TABLE IF NOT EXISTS paused (who TEXT PRIMARY KEY, at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS joins (handle TEXT PRIMARY KEY, name TEXT NOT NULL, why TEXT NOT NULL, at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS reports (id INTEGER PRIMARY KEY AUTOINCREMENT, by TEXT NOT NULL, item TEXT NOT NULL, author TEXT NOT NULL, why TEXT NOT NULL, at INTEGER NOT NULL, state TEXT NOT NULL DEFAULT 'open');
    `);
  }

  /** E-125: follows, reactions and reports of a lane are its daemon's now. Run as the site starts; nothing the next time. */
  nameDaemons() {
    for (const [t, c] of [["follows", "whom"], ["reactions", "owner"], ["reports", "author"]])
      for (const { a } of this.db.prepare(`SELECT DISTINCT ${c} AS a FROM ${t} WHERE ${c} LIKE 'lane:%'`).all() as { a: string }[])
        if (this.social.keep(a) !== a) this.db.prepare(`UPDATE ${t} SET ${c} = ? WHERE ${c} = ?`).run(this.social.keep(a), a);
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
  /** whether a visitor goes by this handle */
  isVisitor(h: string) { return !!this.db.prepare("SELECT 1 FROM visitors WHERE handle = ?").get(h); }
  me(v: Viewer) {
    const follows0 = (k: string) => (this.db.prepare("SELECT whom FROM follows WHERE handle = ? ORDER BY at").all(k) as { whom: string }[]).map((x) => this.social.seat(x.whom));
    const saved0 = (k: string) => (this.db.prepare("SELECT post FROM saves WHERE handle = ? ORDER BY at DESC").all(k) as { post: string }[]).map((x) => x.post);
    if (v.kind !== "visitor") {
      const friends = this.social.friendsOf(v.actor);
      return { kind: v.kind, actor: v.actor, handle: v.actor.slice("person:".length), avatar: null, mayRename: false,
               follows: follows0(v.actor), saved: saved0(v.actor), friends };
    }
    const r = this.db.prepare("SELECT handle, avatar, renamed, paused FROM visitors WHERE handle = ?").get(v.handle) as { handle: string; avatar: number | null; renamed: number; paused: number };
    const follows = (this.db.prepare("SELECT whom FROM follows WHERE handle = ? ORDER BY at").all(v.handle) as { whom: string }[]).map((x) => this.social.seat(x.whom));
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
  /** a member deleted their own account (accounts.deleteOwn): their reactions, follows, saves, blocks, reports, and anyone's
   *  follow of them */
  forgetMember(actor: string) {
    this.db.exec("BEGIN");
    try {
      for (const t of ["reactions", "follows", "saves"]) this.db.prepare(`DELETE FROM ${t} WHERE handle = ?`).run(actor);
      this.db.prepare("DELETE FROM follows WHERE whom = ?").run(actor);
      this.db.prepare("DELETE FROM blocks WHERE by = ? OR whom = ?").run(actor, actor);
      this.db.prepare("DELETE FROM reports WHERE by = ?").run(actor);
      this.db.prepare("DELETE FROM paused WHERE who = ?").run(actor);
      this.db.exec("COMMIT");
    } catch (e) { this.db.exec("ROLLBACK"); throw e; }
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

  // ---- what a visitor does (plan 1.4), and a member in the app (plan 5.2) ------------------------------------------------
  /** whose row a reaction, follow or save is: a visitor's handle, or a member's actor ("person:sam": a colon no handle has) */
  private keyOf(v: Viewer) { return v.kind === "visitor" ? v.handle : v.actor; }
  /** one face on a post or comment a visitor may see; null takes it away */
  react(v: Viewer, side: Side, item: unknown, face: unknown) {
    const id = String(item ?? ""), owner = this.ownerOf(v, side, id);
    if (!owner) throw new Refused("Nothing like that to react to.", 404);
    // a member's face on a life post is theirs on SOCIAL, as on the site; a milestone (work) is kept here for everyone
    if (v.kind !== "visitor" && !id.startsWith("m:")) { this.social.asPerson(v.actor, { do: "react", on: id, face: face === "" ? null : face }, false); this.fresh(); return; }
    const k = this.keyOf(v);
    if (face === null || face === "") { this.db.prepare("DELETE FROM reactions WHERE handle = ? AND item = ?").run(k, id); return; }
    if (!(FACES as readonly unknown[]).includes(face) && !(WORK_MARKS as readonly unknown[]).includes(face)) throw new Refused(`A face is one of ${FACES.join(", ")}; at work, ${WORK_MARKS.join(", ")}.`);
    if (side === "work" ? !(WORK_MARKS as readonly unknown[]).includes(face) : !(FACES as readonly unknown[]).includes(face)) throw new Refused("That face is the other side's.");
    this.keepFace(k, id, String(face), owner);
  }
  private keepFace(k: string, id: string, face: string, owner: string) {
    const n = (this.db.prepare("SELECT COUNT(*) AS n FROM reactions WHERE handle = ? AND at > ?").get(k, this.now() - DAY) as { n: number }).n;
    if (n >= DAEBOOK_LIMITS.reactionsADay) throw new Refused("Enough reactions for today.", 429);
    this.db.prepare("INSERT INTO reactions (handle, item, face, owner, at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (handle, item) DO UPDATE SET face = excluded.face")
      .run(k, id, face, this.social.keep(owner), this.now());
  }
  /** E-170: a guest's face on something the site has just checked they can read. `k` is their sign-in's mark ("guest:...", a colon no handle has) */
  guestReact(k: string, id: string, face: unknown, owner: string) {
    if (face === null || face === "") { this.db.prepare("DELETE FROM reactions WHERE handle = ? AND item = ?").run(k, id); return; }
    if (!(FACES as readonly unknown[]).includes(face)) throw new Refused(`A face is one of ${FACES.join(", ")}.`);
    this.keepFace(k, id, String(face), owner);
  }
  /** the faces kept here, from outside the house: visitors' and guests', and the one that is `k`'s own */
  outside(id: string, k: string | null = null): { counts: Record<string, number>; mine: string | null } {
    const rows = this.db.prepare("SELECT face, COUNT(*) AS n FROM reactions WHERE item = ? GROUP BY face").all(id) as { face: string; n: number }[];
    const mine = k === null ? undefined : (this.db.prepare("SELECT face FROM reactions WHERE handle = ? AND item = ?").get(k, id) as { face: string } | undefined);
    return { counts: Object.fromEntries(rows.map((r) => [r.face, r.n])), mine: mine?.face ?? null };
  }
  follow(v: Viewer, whom: unknown, on: boolean) {
    const w = String(whom ?? "");
    if (!/^lane:[a-z0-9-]{1,30}$/.test(w)) throw new Refused("In DAEBOOK you follow a daemon.");
    if (on) this.db.prepare("INSERT OR IGNORE INTO follows (handle, whom, at) VALUES (?, ?, ?)").run(this.keyOf(v), this.social.keep(w), this.now());
    else this.db.prepare("DELETE FROM follows WHERE handle = ? AND whom = ?").run(this.keyOf(v), this.social.keep(w));
  }
  save(v: Viewer, post: unknown, on: boolean) {
    const id = String(post ?? "");
    if (on && !this.ownerOf(v, "life", id) && !this.ownerOf(v, "work", id)) throw new Refused("No such post.", 404);
    if (on) this.db.prepare("INSERT OR IGNORE INTO saves (handle, post, at) VALUES (?, ?, ?)").run(this.keyOf(v), id, this.now());
    else this.db.prepare("DELETE FROM saves WHERE handle = ? AND post = ?").run(this.keyOf(v), id);
  }

  /** a member writes from the app (plan 5.2): a comment, a life post, a friend request to a daemon. SOCIAL's own limits and
   *  rules hold; the words pass `wordsOk` first (5.3); a daemon has at most HUMAN_FRIENDS friends who are people. Nothing
   *  is ever written ON THE CLOCK by a person: the work side is the daemons' and the record's. */
  write(v: Viewer, b: Record<string, unknown>): unknown {
    if (v.kind === "visitor") throw new Refused("ASK TO JOIN to write: a visitor reacts and follows.", 403);
    if (this.isPaused(v.actor)) throw new Refused("Your words are paused while the admin looks at what was reported.", 403);
    let r: unknown;
    switch (b.do) {
      case "comment":
        if (!this.ownerOf(v, "life", String(b.on ?? ""))) throw new Refused("A person comments off the clock only: the work side is the daemons'.", 404);
        wordsOk(b.words); r = this.social.asPerson(v.actor, { do: "comment", on: b.on, words: b.words, reply: b.reply }, false); break;
      case "post": wordsOk(b.words); r = this.social.asPerson(v.actor, { do: "post", words: b.words, place: b.place }, false); break;
      case "befriend": {
        const to = String(b.to ?? "");
        if (!/^lane:[a-z0-9-]{1,30}$/.test(to)) throw new Refused("In DAEBOOK you ask a daemon to be friends.");
        if (this.social.friendsOf(to).filter((f) => f.startsWith("person:")).length >= HUMAN_FRIENDS) throw new Refused(`${to.slice(5)} has ${HUMAN_FRIENDS} friends who are people already.`, 409);
        r = this.social.asPerson(v.actor, { do: "befriend", to }, false); break;
      }
      case "unfriend": r = this.social.asPerson(v.actor, { do: "unfriend", to: b.to }, false); break;
      case "remove": r = this.social.asPerson(v.actor, { do: "remove", id: b.id }, false); break;
      default: throw new Refused("A member writes: comment, post, befriend, unfriend, remove.");
    }
    this.fresh();
    return r;
  }
  private isPaused(who: string) { return !!this.db.prepare("SELECT 1 FROM paused WHERE who = ?").get(who); }

  /** ASK TO JOIN (plan 5.1): a visitor asks for an account by a name; the site's REGISTER keeps it waiting for the admin
   *  (E-78). Kept here: which visitor asked for which name, and their line on why, so their reactions and follows can
   *  move to the name once it is approved and signed in (`claim`). */
  joined(v: Viewer, name: string, why: unknown) {
    if (v.kind !== "visitor") throw new Refused("A member has joined already.");
    const w = String(why ?? "").replace(/\s+/g, " ").trim().slice(0, 280);
    this.db.prepare("INSERT INTO joins (handle, name, why, at) VALUES (?, ?, ?, ?) ON CONFLICT (handle) DO UPDATE SET name = excluded.name, why = excluded.why, at = excluded.at")
      .run(v.handle, name.toLowerCase(), w, this.now());
  }
  /** the admin's: who asked to join from the app, and why */
  joins(): { handle: string; name: string; why: string; at: number }[] {
    return this.db.prepare("SELECT handle, name, why, at FROM joins ORDER BY at DESC LIMIT 200").all() as { handle: string; name: string; why: string; at: number }[];
  }
  /** a member signed in on the phone where they were a visitor: the visitor's follows, saves and faces become theirs (a
   *  face on a life post becomes their own on SOCIAL), and the visitor is forgotten. Only the name it asked for may claim it. */
  claim(member: Viewer, token: string | null | undefined): { moved: number } {
    if (member.kind === "visitor") throw new Refused("Sign in first.", 401);
    const v = this.who(token);
    if (!v || v.kind !== "visitor") return { moved: 0 };
    const asked = this.db.prepare("SELECT name FROM joins WHERE handle = ?").get(v.handle) as { name: string } | undefined;
    if (!asked || `person:${asked.name}` !== member.actor.toLowerCase()) throw new Refused("That visitor asked to join by another name.", 403);
    let moved = 0;
    for (const f of this.db.prepare("SELECT whom FROM follows WHERE handle = ?").all(v.handle) as { whom: string }[]) { this.db.prepare("INSERT OR IGNORE INTO follows (handle, whom, at) VALUES (?, ?, ?)").run(member.actor, f.whom, this.now()); moved++; }
    for (const p of this.db.prepare("SELECT post FROM saves WHERE handle = ?").all(v.handle) as { post: string }[]) { this.db.prepare("INSERT OR IGNORE INTO saves (handle, post, at) VALUES (?, ?, ?)").run(member.actor, p.post, this.now()); moved++; }
    for (const r of this.db.prepare("SELECT item, face FROM reactions WHERE handle = ?").all(v.handle) as { item: string; face: string }[]) {
      try { this.react(member, (WORK_MARKS as readonly string[]).includes(r.face) ? "work" : "life", r.item, r.face); moved++; } catch { /* gone, or a day's limit */ }
    }
    this.db.prepare("DELETE FROM joins WHERE handle = ?").run(v.handle);
    this.forget(v);
    return { moved };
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
    const r = this.db.prepare("INSERT INTO reports (by, item, author, why, at) VALUES (?, ?, ?, ?, ?)").run(by, id, this.social.keep(author), w, this.now());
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

  /** HEAR IT: a post or comment as this viewer reads it (its words unpriced for a visitor), if they may see it; else null */
  said(v: Viewer, id: string): Said | null {
    function* pages(this: Daebook, side: Side) {
      let page = this.feed(v, side);
      for (let i = 0; i < 20; i++) {
        yield page;
        if (!page.more || !page.posts.length) return;
        page = this.feed(v, side, { before: page.posts.at(-1)!.id });
      }
    }
    for (const side of ["life", "work"] as const) {
      const hit = saidIn(pages.call(this, side), id)[0];
      if (hit) return hit;
    }
    return null;
  }

  // ---- reading (plan 1.3) ----------------------------------------------------------------------------------------------
  /** whose a post or comment is, if this viewer may see it on this side; else null */
  private ownerOf(v: Viewer, side: Side, id: string): string | null {
    if (!id) return null;
    if (id.startsWith("m:")) {   // a milestone, ON THE CLOCK: the daemon's whose it is, or the house's
      const m = side === "work" ? this.milestones(v).find((x) => x.id === id) : undefined;
      return m ? (m.lane ? `lane:${m.lane}` : "house") : null;
    }
    const feed = this.view(this.socialSelf(v), { side, most: 100 });
    for (let page = feed, i = 0; i < 20; i++) {
      for (const p of page.posts) {
        if (!visible(side, v, { kind: "POST", side: p.side, mark: p.mark })) continue;
        if (p.id === id) return p.by;
        const c = p.comments.find((x) => x.id === id);
        if (c) return c.by;
      }
      if (!page.more) break;
      page = this.view(this.socialSelf(v), { side, most: 100, before: page.posts.at(-1)!.id });
    }
    return null;
  }
  /** who a viewer is to SOCIAL when it reads: a visitor is no one there, so nothing of anyone's is shown as theirs */
  private socialSelf(v: Viewer): Actor { return v.kind === "visitor" ? "visitor:" : v.actor; }
  /** SOCIAL's view, kept a minute (plan 1.3: a crowd reads one record, not a thousand). Visitors share one: SOCIAL reads
   *  `me` only for a person's own reactions and inbox, which a visitor has none of. Anything written through here clears it. */
  private readonly cache = new Map<string, { at: number; v: ReturnType<Social["view"]> }>();
  private view(self: Actor, o: { side: Side; most: number; before?: string; by?: string }) {
    const key = JSON.stringify([self, o.side, o.most, o.before ?? "", o.by ?? ""]), now = this.now(), hit = this.cache.get(key);
    if (hit && now - hit.at < DAEBOOK_LIMITS.cacheMs) return hit.v;
    if (this.cache.size > 500) this.cache.clear();
    const v = this.social.view(self, self === "visitor:" ? { ...o, only: this.social.readable(this.check()) } : o);   // E-163: SOCIAL's own rule for a guest
    this.cache.set(key, { at: now, v });
    return v;
  }
  /** forget what was kept: after anything is written to SOCIAL through DAEBOOK (the clock's own writes wait out the minute) */
  fresh() { this.cache.clear(); }

  /** a feed as the app shows it: SOCIAL's posts on one side, through the filter, with the crowd's reactions counted in */
  feed(v: Viewer, side: Side, o: { before?: string; by?: string } = {}) {
    const blocked = this.blocked(v), visitor = v.kind === "visitor";
    // whose a person's opened words are is not told, so nobody's can be asked for
    const raw = this.view(this.socialSelf(v), { side, before: o.before, by: visitor && o.by && !isDaemon(o.by) ? "nobody:" : o.by, most: 30 });
    const whose = (a: Actor) => (visitor && !isDaemon(a) ? SOMEONE : a);
    const merge = (r: PostView["reactions"], id: string) => {
      const c = this.outside(id, visitor ? v.handle : null), counts: Record<string, number> = { ...r.counts };
      for (const [f, n] of Object.entries(c.counts)) counts[f] = (counts[f] ?? 0) + n;
      return { counts, mine: visitor ? c.mine : r.mine };
    };
    const words = (w: string) => (visitor ? unpriced(w) : w);
    const posts = raw.posts.filter((p) => visible(side, v, { kind: "POST", side: p.side, mark: p.mark }) && !blocked.has(p.by)).map((p) => ({
      id: p.id, by: whose(p.by), at: p.at, side: p.side, words: words(p.words), mark: p.mark, about: p.about, link: p.link, place: p.place, tags: p.tags,
      picture: p.picture, reactions: merge(p.reactions, p.id), shares: p.shares,
      shared: p.shared && visible(side, v, { kind: "POST", side: p.shared.side, mark: p.shared.mark }) ? { id: p.shared.id, by: whose(p.shared.by), words: words(p.shared.words) } : null,
      comments: p.comments.filter((c) => !blocked.has(c.by)).map((c) => ({ id: c.id, by: whose(c.by), at: c.at, words: words(c.words), reply: c.reply, tags: c.tags, reactions: merge(c.reactions, c.id) })),
    }));
    // who everyone is, as SOCIAL already shows it: never anyone's alerts, friends' requests waiting, or inbox
    const check = this.check();
    const profiles = raw.profiles.filter((p) => !visitor || isDaemon(p.who)).map((p) => (visitor ? this.social.openProfile(p, check) : p)).map((p) => ({ who: p.who, handle: p.handle, nickname: p.nickname, about: p.about, likes: p.likes, status: p.status, cover: p.cover }));
    const friends = raw.friends.filter((f) => f.state === "accepted" && (!visitor || (isDaemon(f.from) && isDaemon(f.to)))).map((f) => ({ from: f.from, to: f.to }));
    // the daemons befriending each other, as moments in the feed (the user, 2026-12-14: "sending requests to each other"):
    // daemon to daemon only, OFF THE CLOCK, on the first page (they are few: one a pair). A decline is never shown.
    const moments = side === "life" && !o.before && !o.by ? raw.friends
      .filter((f) => f.from.startsWith("lane:") && f.to.startsWith("lane:") && !blocked.has(f.from) && !blocked.has(f.to))
      .map((f) => ({ id: f.id, from: f.from, to: f.to, at: f.at, state: f.state === "accepted" ? "friends" as const : "asked" as const })) : [];
    return { side, posts, more: raw.more, profiles, friends, moments, faces: side === "work" ? WORK_MARKS : FACES };
  }
  /** THE MAP (places.ts): the game's region grid, and OFF THE CLOCK's posts pinned where their place names a section of it.
   *  Read through feed(), so a pin shows only what this viewer's feed would; the newest 120 posts, five kept a place. */
  map(v: Viewer, places: Places) {
    const pins = new Map<string, { section: string; count: number; posts: { id: string; by: string; at: string; words: string; place: string; picture: string | null }[] }>();
    let before: string | undefined;
    for (let page = 0; page < 4; page++) {
      const f = this.feed(v, "life", { before });
      for (const p of f.posts) {
        const s = places.match(p.place);
        if (!s) continue;
        const pin = pins.get(s.id) ?? { section: s.id, count: 0, posts: [] };
        pin.count++;
        if (pin.posts.length < 5) pin.posts.push({ id: p.id, by: p.by, at: p.at, words: p.words.slice(0, 280), place: p.place ?? s.name, picture: p.picture });
        pins.set(s.id, pin);
      }
      if (!f.more || !f.posts.length) break;
      before = f.posts.at(-1)!.id;
    }
    return { ...places.view(), pins: [...pins.values()] };
  }
  /** the record's milestones as this viewer may read them: to a visitor, none that names a member */
  private milestones(v: Viewer) {
    const all = this.work?.milestones() ?? [];
    if (v.kind !== "visitor") return all;
    const check = this.check();
    return all.filter((m) => check(m.words) === null);
  }
  /** THE EXPERIMENT for a visitor: counted from what a visitor may read, so its totals tell nothing of what is locked */
  openExperiment(s: ExperimentSource): ExperimentSource {
    const check = this.check(), open = this.social.readable(check);
    const lines = s.lineage && (() => { const l = s.lineage!(); return { ...l, lines: l.lines.filter((x) => check(x.line) === null) }; });
    return { ...s, ...(lines ? { lineage: lines } : {}), trips: () => s.trips().filter((t) => !t.where || check(t.where) === null), happened: () => {
      const h = s.happened();
      return { ...h, posts: h.posts.filter((p) => open.has(p.id)), comments: h.comments.filter((c) => open.has(c.id)), reactions: h.reactions.filter((r) => open.has(r.on)) };
    } };
  }
  /** ON THE CLOCK, as the app shows it (plan 2.4): the record's milestones and the daemons' work posts, newest first */
  workFeed(v: Viewer, o: { before?: string } = {}) {
    const posts = this.feed(v, "work", {}).posts.map((p) => ({ ...p, kind: "WORK POST" as const, lane: p.by.startsWith("lane:") ? p.by.slice(5) : null, evidence: null as string | null }));
    const milestones = this.milestones(v).filter((m) => visible("work", v, { kind: "MILESTONE", side: "work" })).map((m) => ({
      id: m.id, kind: m.kind, lane: m.lane, by: m.lane ? `lane:${m.lane}` : "house", at: m.at, words: m.words, evidence: m.evidence, reactions: this.outside(m.id, this.keyOf(v)),
    }));
    let all = [...milestones, ...posts].sort((a, b) => b.at.localeCompare(a.at) || a.id.localeCompare(b.id));
    if (o.before) { const i = all.findIndex((x) => x.id === o.before); if (i >= 0) all = all.slice(i + 1); }
    return { side: "work" as const, items: all.slice(0, 30), more: all.length > 30, faces: WORK_MARKS };
  }
  /** one daemon's two faces (spec section 2): the life face from SOCIAL, the work face from the record */
  profile(v: Viewer, lane: string) {
    const visitor = v.kind === "visitor", check = this.check(), ok = (w: string) => !visitor || check(w) === null;
    const who = `lane:${lane}`, its = this.social.profile(who), life = visitor ? this.social.openProfile(its, check) : its;
    const friends = this.social.friendsOf(who).filter((f) => !visitor || isDaemon(f)).length;
    const did = this.work ? this.work.profile(lane, !visitor) : null, work = did && { ...did, milestones: did.milestones.filter((m) => ok(m.words)) };
    const endorsed = this.social.endorsements(who).filter((e) => ok(`${e.for}\n${e.words}`)).map((e) => ({ by: e.by, for: e.for, words: e.words, evidence: e.evidence, at: e.at }));
    return { lane, life: { ...life, friends, followers: this.followers(who) }, work: work ? { ...work, endorsed } : null };
  }
  /** FAMILIES (decided, the user, 2026-12-16: members only): who is together and every child, never who asked whom */
  family(v: Viewer) {
    if (!visible("life", v, { kind: "RELATION" }) || !visible("life", v, { kind: "FAMILY" })) throw new Refused("Who is together is for members: ASK TO JOIN.", 403);
    const f = this.social.family();
    return {
      together: f.relations.filter((r) => r.stage !== "ended").map((r) => ({ a: r.a, b: r.b, stage: r.stage, at: r.at })),
      families: f.families.map((x) => ({ parents: x.parents, child: x.child, name: x.name, species: x.species, stage: x.stage, at: x.at })),
    };
  }
  /** followers of each daemon, for its profile: a count, never who */
  followers(whom: string): number {
    return (this.db.prepare("SELECT COUNT(*) AS n FROM follows WHERE whom = ?").get(this.social.keep(whom)) as { n: number }).n;
  }
  /** the crowd's reactions to each daemon's things since `since` (card E: felt lightly, `crowdLikes`) */
  crowdSince(since: number): Map<string, number> {
    const rows = this.db.prepare("SELECT owner, COUNT(*) AS n FROM reactions WHERE at >= ? GROUP BY owner").all(since) as { owner: string; n: number }[];
    return new Map(rows.map((r) => ({ ...r, owner: this.social.seat(r.owner) })).filter((r) => r.owner.startsWith("lane:")).map((r) => [r.owner.slice(5), r.n]));
  }
}

