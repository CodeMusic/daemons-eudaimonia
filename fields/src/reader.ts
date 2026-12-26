// E-167: the comms as EUDAIMONIA reads them, to show a guest the ones everyone in them opened (src/comm_guests.ts).
import { Peek } from "./peek.ts";

/** something said: `lane` null when a person said it; `email`: a draft to a real person hangs from it */
export type Said = { id: number; lane: string | null; person: string | null; text: string; at: string; cites: string[]; email: boolean };
export type Talk = { id: string; owner: string; name: string; kind: string; members: string[]; said: Said[] };

const SPOKEN = "mode = 'fields' AND CASE WHEN json_valid(sender) THEN COALESCE(json_extract(sender, '$.kind'), '') ELSE '' END != 'notice'";
const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === "string");

// E-179: a chat with somebody from the contacts is no part of this: the site never learns that there is one
export class CommReader extends Peek {
  /** every comm in which something was said; null when they can't be read */
  all(): string[] | null {
    return this.peek((db) => db.prepare(`SELECT id FROM comms WHERE kind != 'people' AND id IN (SELECT comm FROM messages WHERE ${SPOKEN}) ORDER BY made`).all().map((r) => String(r.id)));
  }
  /** one of them with all that was said, oldest first, without Fields' own notices; null when there is none, or it is not as it should be */
  one(id: string): Talk | null {
    return this.peek((db) => {
      const c = db.prepare("SELECT id, owner, name, kind, members FROM comms WHERE id = ? AND kind != 'people'").get(id) as Record<string, any> | undefined;
      if (!c) return null;
      try {
        const members = JSON.parse(c.members), rows = db.prepare(`SELECT m.*, m.id IN (SELECT message FROM drafts) AS email FROM messages m WHERE comm = ? AND ${SPOKEN} ORDER BY id`).all(id) as Record<string, any>[];
        const said = rows.map((r): Said => {
          const from = JSON.parse(r.sender), cites = JSON.parse(r.cites);
          if (!["person", "daemon"].includes(from.kind) || typeof from.id !== "string" || !strings(cites)) throw new Error("not a message");
          return { id: r.id, lane: from.kind === "daemon" ? from.id : null, person: from.kind === "person" ? from.id : null, text: r.text, at: r.at, cites, email: !!r.email };
        });
        return strings(members) && said.length ? { id: c.id, owner: c.owner, name: c.name, kind: c.kind, members, said } : null;
      } catch { return null; }
    });
  }
}
