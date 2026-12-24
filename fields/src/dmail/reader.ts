// E-166: D-Mail's letters as EUDAIMONIA reads them, to show a guest the ones everyone in them opened (src/letter_guests.ts).
// It opens the file to read only, and Fields stays the only one that writes it.
import { existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

export type Written = { id: number; thread: number; from: string | null; to: string | null; up: boolean; kind: string; subject: string; body: string; tickets: string[]; at: string;
                        /** the user wrote it, or it is with them */ lead: boolean; /** a real person's address is on its thread */ email: boolean };

export class LetterReader {
  private readonly file: string;
  private db: DatabaseSync | null = null;
  constructor(file: string) { this.file = file; }
  /** every letter, oldest first; null when they can't be read */
  all(): Written[] | null {
    try {
      if (!this.db) {
        if (!existsSync(this.file)) return null;
        this.db = new DatabaseSync(this.file, { readOnly: true });
        this.db.exec("PRAGMA busy_timeout = 2000");
      }
      return this.db.prepare(`SELECT l.*, l.thread IN (SELECT thread FROM dmail_threads) OR l.id IN (SELECT letter FROM dmail_out) OR l.id IN (SELECT letter FROM dmail_in) AS email
        FROM dmail_letters l ORDER BY l.id`).all().map((r: Record<string, any>) => ({ id: r.id, thread: r.thread, from: r.sender, to: r.addressee, up: !!r.up, kind: r.kind, subject: r.subject, body: r.body,
          tickets: JSON.parse(r.tickets), at: r.at, lead: r.sender === null || !!r.reached || ["queued", "inbox"].includes(r.status) || (r.addressee === null && !r.up),
          email: !!r.email || r.status === "mailed" || [r.sender, r.addressee].some((x) => String(x ?? "").includes("@")) }));
    } catch {
      try { this.db?.close(); } catch { /* it was not open */ }
      this.db = null;
      return null;
    }
  }
}
