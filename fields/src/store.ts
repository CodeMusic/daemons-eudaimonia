// Every comm (one conversation) and every message, in one SQLite file. Messages carry a mode, so D-Mail's letters can
// share the store. Nothing else in Fields touches SQL.
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";

export type Kind = "direct" | "group" | "unified";
/** `members` are lanes: a lane's daemon is looked up when it is shown, so a new daemon in Redmine is the one that answers */
export type Comm = { id: string; owner: string; name: string; kind: Kind; members: string[]; entangled: boolean; band: string; via: string; made: string };
export type From = { kind: "person" | "daemon" | "notice"; id: string; name: string; species: number | null };
export type Message = { id: number; comm: string; from: From; text: string; at: string; mode: "fields" | "dmail"; cites: string[]; draft?: Draft };
/** an email a daemon drafted (T-793): open until its owner sends or drops it. Its people come from the owner's own message. */
export type Draft = { emails: string[]; subject: string; body: string; status: "open" | "sent" | "dropped" };

export class Store {
  private readonly db: DatabaseSync;
  private readonly now: () => number;
  constructor(file: string, now: () => number = Date.now) {
    this.now = now;
    this.db = new DatabaseSync(file);
    this.db.exec(`PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS comms (id TEXT PRIMARY KEY, owner TEXT NOT NULL, name TEXT NOT NULL, kind TEXT NOT NULL,
        members TEXT NOT NULL, entangled INTEGER NOT NULL, band TEXT NOT NULL DEFAULT 'engineering', via TEXT NOT NULL DEFAULT 'web', made TEXT NOT NULL);
      CREATE UNIQUE INDEX IF NOT EXISTS one_unified ON comms (owner) WHERE kind = 'unified';
      CREATE UNIQUE INDEX IF NOT EXISTS one_direct ON comms (owner, members) WHERE kind = 'direct';
      CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY AUTOINCREMENT, comm TEXT NOT NULL REFERENCES comms(id),
        sender TEXT NOT NULL, text TEXT NOT NULL, at TEXT NOT NULL, mode TEXT NOT NULL DEFAULT 'fields', cites TEXT NOT NULL DEFAULT '[]');
      CREATE TABLE IF NOT EXISTS drafts (message INTEGER PRIMARY KEY REFERENCES messages(id), emails TEXT NOT NULL, subject TEXT NOT NULL, body TEXT NOT NULL, status TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS summaries (comm TEXT PRIMARY KEY REFERENCES comms(id), upto INTEGER NOT NULL, text TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS by_comm ON messages (comm, id);`);
  }
  close() { this.db.close(); }

  private comm(r: Record<string, any>): Comm {
    return { id: r.id, owner: r.owner, name: r.name, kind: r.kind, members: JSON.parse(r.members), entangled: !!r.entangled, band: r.band, via: r.via, made: r.made };
  }
  private message(r: Record<string, any>): Message {
    const d = this.db.prepare("SELECT emails, subject, body, status FROM drafts WHERE message = ?").get(r.id) as Record<string, any> | undefined;
    return { id: r.id, comm: r.comm, from: JSON.parse(r.sender), text: r.text, at: r.at, mode: r.mode, cites: JSON.parse(r.cites),
             ...(d ? { draft: { emails: JSON.parse(d.emails), subject: d.subject, body: d.body, status: d.status } } : {}) };
  }

  /** a new comm; a direct or unified one that the owner already has is given back instead */
  make(c: { owner: string; name: string; kind: Kind; members: string[]; entangled: boolean; via?: string }): Comm {
    const members = JSON.stringify(c.members);
    const had = c.kind === "unified" ? this.db.prepare("SELECT * FROM comms WHERE owner = ? AND kind = 'unified'").get(c.owner)
      : c.kind === "direct" ? this.db.prepare("SELECT * FROM comms WHERE owner = ? AND kind = 'direct' AND members = ?").get(c.owner, members) : undefined;
    if (had) return this.comm(had);
    const id = randomUUID();
    this.db.prepare("INSERT INTO comms (id, owner, name, kind, members, entangled, via, made) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .run(id, c.owner, c.name, c.kind, members, c.entangled ? 1 : 0, c.via ?? "web", new Date(this.now()).toISOString());
    return this.of(id, c.owner)!;
  }

  /** a comm, only for the account it belongs to */
  of(id: string, owner: string): Comm | null {
    const r = this.db.prepare("SELECT * FROM comms WHERE id = ? AND owner = ?").get(id, owner);
    return r ? this.comm(r) : null;
  }

  /** an account's comms: the unified Field first, then the one last spoken in */
  list(owner: string): Comm[] {
    return this.db.prepare(`SELECT c.* FROM comms c WHERE owner = ? ORDER BY kind = 'unified' DESC,
      COALESCE((SELECT MAX(at) FROM messages m WHERE m.comm = c.id), c.made) DESC`).all(owner).map((r) => this.comm(r));
  }

  add(comm: string, from: From, text: string, cites: string[] = []): Message {
    const r = this.db.prepare("INSERT INTO messages (comm, sender, text, at, cites) VALUES (?, ?, ?, ?, ?) RETURNING *")
      .get(comm, JSON.stringify(from), text, new Date(this.now()).toISOString(), JSON.stringify(cites));
    return this.message(r!);
  }

  addDraft(comm: string, from: From, text: string, d: { emails: string[]; subject: string; body: string }): Message {
    const m = this.add(comm, from, text);
    this.db.prepare("INSERT INTO drafts VALUES (?, ?, ?, ?, 'open')").run(m.id, JSON.stringify(d.emails), d.subject, d.body);
    return this.one(comm, m.id)!;
  }
  one(comm: string, id: number): Message | null {
    const r = this.db.prepare("SELECT * FROM messages WHERE id = ? AND comm = ?").get(id, comm);
    return r ? this.message(r) : null;
  }
  /** move a draft from one state to another; false when it was not in the first, so it can never be sent twice */
  turnDraft(message: number, was: Draft["status"], now: Draft["status"], words?: { subject: string; body: string }): boolean {
    const n = this.db.prepare("UPDATE drafts SET status = ?, subject = COALESCE(?, subject), body = COALESCE(?, body) WHERE message = ? AND status = ?")
      .run(now, words?.subject ?? null, words?.body ?? null, message, was).changes;
    return Number(n) === 1;
  }

  /** what a comm's older talk came to, up to a message */
  summary(comm: string): { upto: number; text: string } {
    return (this.db.prepare("SELECT upto, text FROM summaries WHERE comm = ?").get(comm) as { upto: number; text: string } | undefined) ?? { upto: 0, text: "" };
  }
  summarise(comm: string, upto: number, text: string) {
    this.db.prepare("INSERT INTO summaries VALUES (?, ?, ?) ON CONFLICT (comm) DO UPDATE SET upto = excluded.upto, text = excluded.text").run(comm, upto, text);
  }
  /** the oldest `most` of a comm's messages after an id, leaving out its newest `keep` */
  older(comm: string, after: number, keep: number, most: number): Message[] {
    return this.db.prepare(`SELECT * FROM messages WHERE comm = ?1 AND id > ?2 AND mode = 'fields' AND id NOT IN
      (SELECT id FROM messages WHERE comm = ?1 AND mode = 'fields' ORDER BY id DESC LIMIT ?3) ORDER BY id LIMIT ?4`).all(comm, after, keep, most).map((r) => this.message(r));
  }

  /** the newest `most` of a comm's messages after an id, oldest first */
  read(comm: string, after = 0, most = 200): Message[] {
    return this.db.prepare("SELECT * FROM messages WHERE comm = ? AND id > ? AND mode = 'fields' ORDER BY id DESC LIMIT ?").all(comm, after, most)
      .map((r) => this.message(r)).reverse();
  }
}
