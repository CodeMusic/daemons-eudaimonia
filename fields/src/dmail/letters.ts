// D-MAIL (T-778): the daemons' letters -- background mail, never chat (DAEMONS' FRM/COMPANY.md section 3). In Fields'
// database, in tables of its own: a letter between two lanes belongs to no person, so it is in no comm.
//
// THE CHAIN: an engineer writes UP, to its Field's Resolution Conductor, who answers, forwards it or folds several into
// one; a Conductor, or an engineer whose Field has none, writes to the user. A complaint about its own chain goes past
// the Conductor. THE CAP holds how many reach the user in a week (five, a setting): past it they wait, oldest first. A
// reply to the user's own letter is never counted -- and each letter is answered once, so a reply is no way around it.
//
// REAL EMAIL (T-793): a letter can carry people's addresses too. Only the signed-in user puts an address on one (email());
// a lane's key never does. A daemon the user includes may answer those people, in that thread, until the user ends it --
// one answer to each letter. A person's letter is `from` their address, which no lane can be: a lane has no @.
// Every word DRAFT.
import { randomBytes } from "node:crypto";
import { DatabaseSync } from "node:sqlite";

/** `navigators`: the channels of its band's daemon Navigators (E-147); with none, the user is its Navigator */
export type Daemon = { lane: string; role: string; field: string; navigators?: string[] };
export const KINDS = ["request", "feedback", "complaint", "compliment", "rung-request", "reply"] as const;
export type Kind = (typeof KINDS)[number];
/** held: someone is to deal with it; queued: waiting for the cap; inbox: it reached the user */
export type Status = "held" | "queued" | "inbox" | "answered" | "folded" | "mailed";   // mailed: only people were written to
/** an email to go, or that went. unknown: it may have gone, so it is never sent again by itself */
/** how: "in" when a daemon answers the person who wrote; "start" for everything else (book.ts) */
export type Outgoing = { letter: number; to: string[]; subject: string; body: string; msgid: string; refs: string[]; auto: boolean; how: "in" | "start" };
export type Incoming = { msgid: string; refs: string[]; from: string; subject: string; text: string };
export type Letter = { id: number; thread: number; from: string | null; role: string | null; to: string | null; up: boolean; navigator: boolean; kind: Kind; subject: string;
                       body: string; tickets: string[]; at: string; status: Status; reached: string | null; read: boolean;
                       steps: { by: string; what: string; note: string; at: string }[];
                       email: { to: string[]; status: string; why: string } | null };

export class Refused extends Error { readonly status: number; constructor(m: string, status = 400) { super(m); this.status = status; } }

export const CAP = 5, CAP_MOST = 100;
const SUBJECT_MOST = 140, BODY_MOST = 8000, TICKETS_MOST = 10, PAGE = 200;
const PEOPLE_MOST = 5, ADDRESS = /^[a-z0-9._%+'-]{1,64}@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/;
const CONDUCTOR = "resolution-conductor";

const words = (v: unknown, what: string, most: number) => {
  const t = typeof v === "string" ? v.trim() : "";
  if (!t) throw new Refused(`${what} needs words.`);
  if (t.length > most) throw new Refused(`${what} is too long: ${most} characters at most.`, 413);
  return t;
};
const ticketsOf = (v: unknown) => {
  const t = Array.isArray(v) ? v.map(String) : [];
  if (t.length > TICKETS_MOST || t.some((x) => !/^[A-Z]-\d{1,6}$/.test(x))) throw new Refused("Tickets are ids like T-581, ten at most.");
  return t;
};

type New = { thread?: number; from: string | null; role: string | null; to: string | null; up?: 0 | 1 | 2; kind: Kind; subject: string; body: string; tickets?: string[]; status: Status };

export class Letters {
  private readonly db: DatabaseSync;
  private readonly now: () => number;
  constructor(file: string, now: () => number = Date.now) {
    this.now = now;
    this.db = new DatabaseSync(file);
    this.db.exec(`PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;
      CREATE TABLE IF NOT EXISTS dmail_letters (id INTEGER PRIMARY KEY AUTOINCREMENT, thread INTEGER NOT NULL DEFAULT 0, sender TEXT, role TEXT, addressee TEXT,
        up INTEGER NOT NULL DEFAULT 0, kind TEXT NOT NULL, subject TEXT NOT NULL, body TEXT NOT NULL, tickets TEXT NOT NULL DEFAULT '[]', at TEXT NOT NULL,
        status TEXT NOT NULL, queued TEXT, reached TEXT, counted INTEGER NOT NULL DEFAULT 0, seen INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE IF NOT EXISTS dmail_steps (letter INTEGER NOT NULL REFERENCES dmail_letters(id), who TEXT NOT NULL, what TEXT NOT NULL, note TEXT NOT NULL, at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS dmail_settings (name TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS dmail_threads (thread INTEGER PRIMARY KEY, lane TEXT, people TEXT NOT NULL, ended INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE IF NOT EXISTS dmail_out (letter INTEGER PRIMARY KEY, people TEXT NOT NULL, msgid TEXT NOT NULL UNIQUE, status TEXT NOT NULL, why TEXT NOT NULL DEFAULT '');
      CREATE TABLE IF NOT EXISTS dmail_in (msgid TEXT PRIMARY KEY, letter INTEGER NOT NULL);`);
    // what was being sent when Fields stopped may have gone
    this.db.exec("UPDATE dmail_out SET status = 'unknown', why = 'Fields stopped while sending it' WHERE status = 'sending'");
  }
  close() { this.db.close(); }

  private iso() { return new Date(this.now()).toISOString(); }
  private tx<T>(f: () => T): T {
    this.db.exec("BEGIN IMMEDIATE");
    try { const v = f(); this.db.exec("COMMIT"); return v; } catch (e) { this.db.exec("ROLLBACK"); throw e; }
  }
  private letter(r: Record<string, any>): Letter {
    return { id: r.id, thread: r.thread, from: r.sender, role: r.role, to: r.addressee, up: !!r.up, navigator: r.up === 2, kind: r.kind, subject: r.subject, body: r.body,
             tickets: JSON.parse(r.tickets), at: r.at, status: r.status, reached: r.reached, read: !!r.seen,
             steps: this.db.prepare("SELECT who AS \"by\", what, note, at FROM dmail_steps WHERE letter = ? ORDER BY rowid").all(r.id).map((s) => ({ ...s })) as Letter["steps"],
             email: this.out(r.id) };
  }
  private where(sql: string, ...args: (string | number)[]): Letter[] {
    return this.db.prepare(`SELECT * FROM dmail_letters WHERE ${sql} ORDER BY COALESCE(reached, at) DESC, id DESC LIMIT ${PAGE}`).all(...args).map((r) => this.letter(r));
  }
  private out(id: number): Letter["email"] {
    const r = this.db.prepare("SELECT people, status, why FROM dmail_out WHERE letter = ?").get(id) as Record<string, string> | undefined;
    return r ? { to: JSON.parse(r.people), status: r.status, why: r.why } : null;
  }
  private one(id: unknown): Letter {
    const r = typeof id === "number" && Number.isInteger(id) ? this.db.prepare("SELECT * FROM dmail_letters WHERE id = ?").get(id) : undefined;
    if (!r) throw new Refused("No such letter.", 404);
    return this.letter(r);
  }
  private write(l: New): number {
    const { id } = this.db.prepare(`INSERT INTO dmail_letters (sender, role, addressee, up, kind, subject, body, tickets, at, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`)
      .get(l.from, l.role, l.to, l.up ?? 0, l.kind, l.subject, l.body, JSON.stringify(l.tickets ?? []), this.iso(), l.status) as { id: number };
    this.db.prepare("UPDATE dmail_letters SET thread = ? WHERE id = ?").run(l.thread ?? id, id);
    return id;
  }
  private step(id: number, by: string, what: string, note = "") { this.db.prepare("INSERT INTO dmail_steps VALUES (?, ?, ?, ?, ?)").run(id, by, what, note, this.iso()); }
  private status(id: number, s: Status) { this.db.prepare("UPDATE dmail_letters SET status = ? WHERE id = ?").run(s, id); }

  // ---- the cap -----------------------------------------------------------------------------------------------------------
  cap(): number { return Number((this.db.prepare("SELECT value FROM dmail_settings WHERE name = 'cap'").get() as { value?: string } | undefined)?.value ?? CAP); }
  setCap(n: unknown) {
    if (typeof n !== "number" || !Number.isInteger(n) || n < 0 || n > CAP_MOST) throw new Refused(`A cap is a whole number, 0 to ${CAP_MOST}.`);
    this.db.prepare("INSERT INTO dmail_settings VALUES ('cap', ?) ON CONFLICT (name) DO UPDATE SET value = excluded.value").run(String(n));
    this.settle();
  }
  /** when this week began: Monday's midnight, here */
  private week(): string {
    const d = new Date(this.now());
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return d.toISOString();
  }
  /** how many may still reach the user this week, those already waiting taken off */
  left(): number { this.settle(); return Math.max(0, this.cap() - this.reachedThisWeek()); }
  private reachedThisWeek() { return (this.db.prepare("SELECT COUNT(*) AS n FROM dmail_letters WHERE counted = 1 AND reached >= ?").get(this.week()) as { n: number }).n; }
  /** let through what the cap allows, the longest waiting first */
  private settle() {
    const room = this.cap() - this.reachedThisWeek();
    if (room > 0) this.db.prepare(`UPDATE dmail_letters SET status = 'inbox', counted = 1, reached = ? WHERE id IN
      (SELECT id FROM dmail_letters WHERE status = 'queued' ORDER BY queued, id LIMIT ?)`).run(this.iso(), room);
  }
  private toUser(id: number) { this.db.prepare("UPDATE dmail_letters SET status = 'queued', queued = ? WHERE id = ?").run(this.iso(), id); this.settle(); }

  // ---- a lane ------------------------------------------------------------------------------------------------------------
  private conductors(org: Daemon[], field: string) { return org.filter((d) => d.field === field && d.role === CONDUCTOR).map((d) => d.lane); }
  /** where a letter from `d`'s Field goes when `lane` sends it up: 1, its Conductors; 2, its band's Navigators (E-147); 0, the user */
  private above(org: Daemon[], d: Daemon | undefined, lane: string, passed = false): 0 | 1 | 2 {
    const c = d ? this.conductors(org, d.field) : [], n = d?.navigators ?? [];
    return n.includes(lane) ? 0 : !passed && c.length && !c.includes(lane) ? 1 : n.length ? 2 : 0;
  }
  private me(org: Daemon[], lane: string): Daemon {
    const d = org.find((x) => x.lane === lane);
    if (!d) throw new Refused("No such channel.", 403);
    return d;
  }
  /** may this lane deal with a letter: it is written to it, or it came up to it as its Field's Conductor, or
   *  its band's Navigator; a band that has none any more leaves it with the Conductors */
  private mine(org: Daemon[], lane: string, l: Letter) {
    if (l.status !== "held") return false;
    if (l.up) {
      const d = org.find((x) => x.lane === l.from), n = d?.navigators ?? [];
      return !!d && (l.navigator && n.length ? n : this.conductors(org, d.field)).includes(lane);
    }
    return l.to === lane;
  }
  private held(org: Daemon[], lane: string, id: unknown): Letter {
    const l = this.one(id);
    if (!this.mine(org, lane, l)) throw new Refused("That letter isn't yours to deal with.", 403);
    return l;
  }
  /** what waits on a lane, what it wrote, and how many more may reach the user this week */
  mailbox(org: Daemon[], lane: string) {
    return { waiting: this.where("status = 'held'").filter((l) => this.mine(org, lane, l)), sent: this.where("sender = ?", lane), left: this.left() };
  }

  send(org: Daemon[], lane: string, b: Record<string, unknown>): number {
    const d = this.me(org, lane), kind = KINDS.find((k) => k === b.kind && k !== "reply");
    if (!kind) throw new Refused(`A letter is a ${KINDS.filter((k) => k !== "reply").join(", ")}.`);
    const l = { from: lane, role: d.role, kind, subject: words(b.subject, "A subject", SUBJECT_MOST), body: words(b.body, "A letter", BODY_MOST), tickets: ticketsOf(b.tickets) };
    if (b.to !== undefined && b.to !== "up") {
      if (!org.some((x) => x.lane === b.to) || b.to === lane) throw new Refused("No such channel to write to.");
      if (kind === "rung-request") throw new Refused("A rung is asked for up the chain: only the user grants one.");
      const to = String(b.to);
      return this.tx(() => this.write({ ...l, to, status: "held" }));
    }
    const past = kind === "complaint" && b.chain === true, up = past ? 0 : this.above(org, d, lane);
    return this.tx(() => {
      const id = this.write({ ...l, to: null, up, status: "held" });
      if (!up) this.toUser(id);
      return id;
    });
  }
  reply(org: Daemon[], lane: string, id: unknown, body: unknown, all: unknown = false): number {
    const d = this.me(org, lane), l = this.held(org, lane, id), text = words(body, "A reply", BODY_MOST);
    if (all === true || l.from?.includes("@")) return this.mailBack(l, d, text, all === true);
    return this.tx(() => {
      this.status(l.id, "answered"); this.step(l.id, lane, "answered");
      const n = this.write({ thread: l.thread, from: lane, role: d.role, to: l.from, kind: "reply", subject: l.subject, body: text, status: l.from === null ? "inbox" : "held" });
      if (l.from === null) this.db.prepare("UPDATE dmail_letters SET reached = ? WHERE id = ?").run(this.iso(), n);   // the user asked: not counted
      return n;
    });
  }
  private upTo(org: Daemon[], lane: string, id: unknown): Letter {
    const l = this.held(org, lane, id);
    if (!l.up) throw new Refused("Only a letter sent up is sent on.", 409);
    return l;
  }
  /** a Conductor sends an engineer's letter on, to its Navigator or the user, with a word of its own if it likes */
  forward(org: Daemon[], lane: string, id: unknown, note: unknown) {
    const l = this.upTo(org, lane, id), n = typeof note === "string" ? note.trim().slice(0, BODY_MOST) : "";
    this.tx(() => { this.step(l.id, lane, "forwarded", n); this.rise(l.id, l.navigator ? 0 : this.above(org, org.find((d) => d.lane === l.from), lane, true)); });
  }
  private rise(id: number, up: 0 | 1 | 2) {
    if (up) this.db.prepare("UPDATE dmail_letters SET up = ? WHERE id = ?").run(up, id); else this.toUser(id);
  }
  /** a Conductor writes several letters up as one of its own */
  fold(org: Daemon[], lane: string, ids: unknown, subject: unknown, body: unknown): number {
    const ls = (Array.isArray(ids) ? [...new Set(ids)] : []).map((i) => this.upTo(org, lane, i));
    if (ls.length < 2) throw new Refused("Fold two letters or more.");
    const s = words(subject, "A subject", SUBJECT_MOST), t = words(body, "A letter", BODY_MOST), me = this.me(org, lane), role = me.role, up = ls.some((l) => l.navigator) ? 0 : this.above(org, me, lane, true);
    return this.tx(() => {
      const id = this.write({ from: lane, role, to: null, kind: "request", subject: s, body: t, status: "held", up,
                              tickets: [...new Set(ls.flatMap((l) => l.tickets))].slice(0, TICKETS_MOST) });
      for (const l of ls) { this.status(l.id, "folded"); this.step(l.id, lane, "folded", `into letter ${id}`); }
      if (!up) this.toUser(id);
      return id;
    });
  }

  // ---- the user ------------------------------------------------------------------------------------------------------------
  /** the inbox; IN THE COMPANY, what was not sent up; and what the user wrote. What waits for the cap is only a count. */
  user() {
    this.settle();
    const n = (w: string) => (this.db.prepare(`SELECT COUNT(*) AS n FROM dmail_letters WHERE ${w}`).get() as { n: number }).n;
    return { inbox: this.where("status = 'inbox'"), company: this.where("sender IS NOT NULL AND status IN ('held', 'answered', 'folded') AND thread NOT IN (SELECT thread FROM dmail_threads)"),
             email: this.where("thread IN (SELECT thread FROM dmail_threads)"),
             threads: this.db.prepare("SELECT thread, lane, people, ended FROM dmail_threads").all().map((r) => ({ ...r, people: JSON.parse(String(r.people)), ended: !!r.ended })),
             sent: this.where("sender IS NULL"), unread: n("status = 'inbox' AND seen = 0"), waiting: n("status = 'queued'"), cap: this.cap() };
  }
  seen(id: unknown) { this.db.prepare("UPDATE dmail_letters SET seen = 1 WHERE id = ? AND status = 'inbox'").run(this.one(id).id); }
  /** E-185: a daemon's letter that reached the user, to be read to them by text; never a person's email */
  reached(id: unknown): Letter {
    const l = this.one(id);
    if (l.status !== "inbox" || !l.from || l.from.includes("@")) throw new Refused("That letter isn't in your inbox now.", 404);
    return l;
  }
  /** the user writes to a lane, or answers a letter that reached them */
  fromUser(lanes: string[], b: Record<string, unknown>): number {
    const body = words(b.body, "A letter", BODY_MOST);
    if (b.re !== undefined) {
      const l = this.one(b.re);
      if (this.thread(l.thread)) {
        if (b.people === true) return this.emailAgain(l, body);
        // to its daemon alone, unless the user says to email the people
        if (!l.from || l.from.includes("@")) throw new Refused("Say that it is to be emailed.", 409);
        const to = l.from;
        return this.tx(() => { if (l.status === "inbox") this.seen(l.id); return this.write({ thread: l.thread, from: null, role: null, to, kind: "reply", subject: l.subject, body, status: "held" }); });
      }
      if (l.status !== "inbox" || !l.from) throw new Refused("Answer a letter from your inbox.", 409);
      const to = l.from;
      return this.tx(() => { this.seen(l.id); return this.write({ thread: l.thread, from: null, role: null, to, kind: "reply", subject: l.subject, body, status: "held" }); });
    }
    if (!lanes.includes(String(b.to))) throw new Refused("No daemon holds that channel.");
    return this.tx(() => this.write({ from: null, role: null, to: String(b.to), kind: "request", subject: words(b.subject, "A subject", SUBJECT_MOST), body, status: "held" }));
  }

  // ---- real email (T-793) ----------------------------------------------------------------------------------------------------
  private thread(t: number): { lane: string | null; people: string[]; ended: boolean } | null {
    const r = this.db.prepare("SELECT lane, people, ended FROM dmail_threads WHERE thread = ?").get(t) as Record<string, any> | undefined;
    return r ? { lane: r.lane, people: JSON.parse(r.people), ended: !!r.ended } : null;
  }
  private emailOn = true;
  /** real email on or off. Off: nothing can be made to wait for it, and what was waiting is let go, never sent when it comes back on */
  switchEmail(on: boolean) {
    this.emailOn = on;
    if (!on) this.db.exec("UPDATE dmail_out SET status = 'failed', why = 'email was switched off' WHERE status = 'queued'");
  }
  private going(letter: number, people: string[]) {
    if (!this.emailOn) throw new Refused("Real email is switched off.", 409);   // inside a transaction: no letter is left behind
    this.db.prepare("INSERT INTO dmail_out (letter, people, msgid, status) VALUES (?, ?, ?, 'queued')")
      .run(letter, JSON.stringify(people), `<dmail.${letter}.${randomBytes(12).toString("hex")}@dmail.local>`);
  }
  private opened(t: number) {
    const th = this.thread(t);
    if (!th) throw new Refused("No real person is on that letter.", 403);
    if (th.ended) throw new Refused("The user has ended that correspondence.", 403);
    return th;
  }
  /** what an email from the user must be, said before anyone is asked whether it may go */
  canEmail(lanes: string[], b: Record<string, unknown>) {
    const people = [...new Set((Array.isArray(b.emails) ? b.emails : []).map((x) => String(x).trim().toLowerCase()))];
    if (!people.length || people.length > PEOPLE_MOST || people.some((p) => !ADDRESS.test(p) || p.length > 254)) throw new Refused(`Email one to ${PEOPLE_MOST} people, by their addresses.`);
    const lane = b.to ? String(b.to) : null;
    if (lane !== null && !lanes.includes(lane)) throw new Refused("No daemon holds that channel.");
    return { people, lane, subject: words(b.subject, "A subject", SUBJECT_MOST).replace(/[\x00-\x1f\x7f]+/g, " "), body: words(b.body, "A letter", BODY_MOST) };
  }
  /** THE ONE WAY an address gets onto a letter: the signed-in user's own request, naming the people and the words. DMail.write()
   *  has asked whether they may be written to, and the postman asks again as it goes. */
  email(lanes: string[], b: Record<string, unknown>): number {
    const { people, lane, subject, body } = this.canEmail(lanes, b);
    return this.tx(() => {
      const id = this.write({ from: null, role: null, to: lane, kind: "request", subject, body, status: lane ? "held" : "mailed" });
      this.db.prepare("INSERT INTO dmail_threads (thread, lane, people) VALUES (?, ?, ?)").run(id, lane, JSON.stringify(people));
      this.going(id, people);
      return id;
    });
  }
  /** the user writes again, to everyone in it */
  private emailAgain(l: Letter, body: string): number {
    const th = this.opened(l.thread);
    return this.tx(() => {
      if (l.status === "inbox") this.seen(l.id);
      const id = this.write({ thread: l.thread, from: null, role: null, to: th.lane, kind: "reply", subject: l.subject, body, status: th.lane ? "held" : "mailed" });
      this.going(id, th.people);
      return id;
    });
  }
  /** an included daemon answers: the person who wrote, or with `all` everyone in it. The addresses are the thread's, never the lane's to give. */
  private mailBack(l: Letter, d: Daemon, text: string, all: boolean): number {
    const th = this.opened(l.thread);
    if (th.lane !== d.lane) throw new Refused("The user has not put you on that correspondence.", 403);
    if (l.from === null && !l.email) throw new Refused("The user wrote that to you alone: answer only them.", 403);
    const person = l.from !== null && th.people.includes(l.from) ? l.from : null;
    if (!all && !person) throw new Refused("That person is not on the letter.", 403);
    return this.tx(() => {
      this.status(l.id, "answered"); this.step(l.id, d.lane, "answered");
      const id = this.write({ thread: l.thread, from: d.lane, role: d.role, to: all ? null : person, kind: "reply", subject: l.subject, body: text, status: l.from === null ? "inbox" : "mailed" });
      if (l.from === null) this.db.prepare("UPDATE dmail_letters SET reached = ? WHERE id = ?").run(this.iso(), id);
      this.going(id, all ? th.people : [person!]);
      return id;
    });
  }
  /** may this lane answer this letter? So that one that isn't its own is refused as that, and nobody is asked about */
  mayReply(org: Daemon[], lane: string, id: unknown): boolean { return this.mine(org, lane, this.one(id)); }
  /** whom an answer to this letter would be emailed to, before it is written: nobody, when it is no email */
  wouldEmail(id: unknown, all: boolean): string[] {
    const l = this.one(id), th = this.thread(l.thread);
    return !th || th.ended ? [] : all ? th.people : l.from?.includes("@") ? [l.from] : [];
  }
  /** the user ends a correspondence: nothing more goes out or is taken in, what had not gone yet included */
  end(t: unknown) {
    if (typeof t !== "number" || !this.thread(t)) throw new Refused("No such correspondence.", 404);
    this.tx(() => {
      this.db.prepare("UPDATE dmail_threads SET ended = 1 WHERE thread = ?").run(t);
      this.db.prepare("UPDATE dmail_out SET status = 'failed', why = 'you ended it first' WHERE status = 'queued' AND letter IN (SELECT id FROM dmail_letters WHERE thread = ?)").run(t);
      this.db.prepare("UPDATE dmail_letters SET status = 'answered' WHERE thread = ? AND status = 'held'").run(t);
    });
  }
  /** the next email to go, marked as going before it goes, so it can never go twice */
  nextOut(): Outgoing | null {
    return this.tx(() => {
      const r = this.db.prepare("SELECT letter, people, msgid FROM dmail_out WHERE status = 'queued' ORDER BY letter LIMIT 1").get() as Record<string, any> | undefined;
      if (!r) return null;
      this.db.prepare("UPDATE dmail_out SET status = 'sending' WHERE letter = ?").run(r.letter);
      const l = this.one(r.letter);
      const refs = (this.db.prepare(`SELECT msgid FROM (SELECT o.msgid, o.letter FROM dmail_out o JOIN dmail_letters x ON x.id = o.letter WHERE x.thread = ?1 AND o.status = 'sent'
        UNION SELECT i.msgid, i.letter FROM dmail_in i JOIN dmail_letters x ON x.id = i.letter WHERE x.thread = ?1) ORDER BY letter DESC LIMIT 20`).all(l.thread) as { msgid: string }[]).map((x) => x.msgid).reverse();
      const body = l.from === null ? l.body : `${l.body}\n\n-- \nWritten by the ${l.from} daemon, an AI.`;   // DRAFT
      return { letter: r.letter, to: JSON.parse(r.people), subject: l.id === l.thread ? l.subject : `Re: ${l.subject}`, body, msgid: r.msgid, refs, auto: l.from !== null, how: l.from !== null && l.to !== null ? "in" : "start" };
    });
  }
  wentOut(letter: number, status: "sent" | "failed" | "unknown", why = "") { this.db.prepare("UPDATE dmail_out SET status = ?, why = ? WHERE letter = ? AND status = 'sending'").run(status, why.slice(0, 200), letter); }
  /** what an answer may be an answer to, and from whom: all the postman ever opens */
  awaited(): { ids: string[]; people: string[] } {
    const ids = (this.db.prepare(`SELECT o.msgid FROM dmail_out o JOIN dmail_letters l ON l.id = o.letter JOIN dmail_threads t ON t.thread = l.thread
      WHERE t.ended = 0 AND o.status IN ('sent', 'unknown')`).all() as { msgid: string }[]).map((r) => r.msgid);
    const people = (this.db.prepare("SELECT people FROM dmail_threads WHERE ended = 0").all() as { people: string }[]).flatMap((r) => JSON.parse(r.people) as string[]);
    return { ids, people: [...new Set(people)] };
  }
  /** a person's answer, its sender already proved by the postman. False when it is in no correspondence of theirs. */
  cameIn(m: Incoming): boolean {
    if (this.db.prepare("SELECT 1 FROM dmail_in WHERE msgid = ?").get(m.msgid)) return false;
    for (const ref of [...m.refs].reverse()) {
      const r = this.db.prepare("SELECT l.thread, l.subject FROM dmail_out o JOIN dmail_letters l ON l.id = o.letter WHERE o.msgid = ? AND o.status IN ('sent', 'unknown')").get(ref) as { thread: number; subject: string } | undefined;
      const th = r && this.thread(r.thread);
      if (!r || !th || th.ended || !th.people.includes(m.from)) continue;
      this.tx(() => {
        const id = this.write({ thread: r.thread, from: m.from, role: null, to: th.lane, kind: "reply", subject: r.subject, body: m.text.slice(0, BODY_MOST) || "(no words)", status: th.lane ? "held" : "inbox" });
        if (!th.lane) this.db.prepare("UPDATE dmail_letters SET reached = ? WHERE id = ?").run(this.iso(), id);
        this.db.prepare("INSERT INTO dmail_in VALUES (?, ?)").run(m.msgid, id);
      });
      return true;
    }
    return false;
  }
  marks(): Record<string, unknown> { return JSON.parse((this.db.prepare("SELECT value FROM dmail_settings WHERE name = 'marks'").get() as { value?: string } | undefined)?.value ?? "{}"); }
  setMarks(m: unknown) { this.db.prepare("INSERT INTO dmail_settings VALUES ('marks', ?) ON CONFLICT (name) DO UPDATE SET value = excluded.value").run(JSON.stringify(m)); }
}
