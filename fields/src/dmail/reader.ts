// E-166: D-Mail's letters as EUDAIMONIA reads them, to show a guest the ones everyone in them opened (src/letter_guests.ts).
import { Peek } from "../peek.ts";

export type Written = { id: number; thread: number; from: string | null; to: string | null; up: boolean; kind: string; subject: string; body: string; tickets: string[]; at: string;
                        /** the user wrote it, or it is with them */ lead: boolean; /** a real person's address is on its thread */ email: boolean };

export class LetterReader extends Peek {
  /** E-184: the daemons' letters that reached the user and are not read yet, never a person's email */
  unread(): { id: number; from: string; subject: string; at: string }[] | null {
    return this.peek((db) => db.prepare("SELECT id, sender AS \"from\", subject, reached AS at FROM dmail_letters WHERE status = 'inbox' AND seen = 0 AND sender IS NOT NULL AND instr(sender, '@') = 0 AND reached IS NOT NULL ORDER BY id")
      .all().map((r) => ({ ...r })) as { id: number; from: string; subject: string; at: string }[]);
  }
  /** every letter, oldest first; null when they can't be read */
  all(): Written[] | null {
    return this.peek((db) => db.prepare(`SELECT l.*, l.thread IN (SELECT thread FROM dmail_threads) OR l.id IN (SELECT letter FROM dmail_out) OR l.id IN (SELECT letter FROM dmail_in) AS email
        FROM dmail_letters l ORDER BY l.id`).all().map((r: Record<string, any>) => ({ id: r.id, thread: r.thread, from: r.sender, to: r.addressee, up: !!r.up, kind: r.kind, subject: r.subject, body: r.body,
          tickets: JSON.parse(r.tickets), at: r.at, lead: r.sender === null || !!r.reached || ["queued", "inbox"].includes(r.status) || (r.addressee === null && !r.up),
          email: !!r.email || r.status === "mailed" || [r.sender, r.addressee].some((x) => String(x ?? "").includes("@")) })));
  }
}
