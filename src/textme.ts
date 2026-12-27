// E-184 (the user, 2026-12-26): TEXTS TO ME. What waits on the user -- a daemon's letter that reached them, a ticket's question -- is
// told to RoverByte, who texts them about it if they turned that on (daemons-hermes, notices.py, C-847). This says only what waits:
// whether, when and where to is Hermes's to hold to, with the user's own settings, and it tells each once. A letter's text is who and its
// subject, never its words. Nothing here is logged but that RoverByte can't be told. Every word DRAFT.
import type { LetterReader } from "../fields/src/dmail/reader.ts";
import { ticketChoices, ticketQuestion } from "./answers.ts";
import type { People, Waits } from "./people.ts";

const MOST = 200, WORDS = 300;
type Note = { at: string; text: string };
export type Sources = {
  letters: Pick<LetterReader, "unread">;
  /** the tickets that wait on the user, and one with its newest notes first */
  waiting: () => Promise<{ id: string; lane: string | null }[]>;
  ticket: (id: string) => Promise<{ description: string; notes: Note[] } | null>;
  /** the daemon who holds a lane */
  name: (lane: string) => string | null;
};

export class TextMe {
  private readonly door: Pick<People, "tell">;
  private readonly from: Sources;
  private readonly log: (l: string) => void;
  private busy = false;
  private away = false;
  constructor(door: Pick<People, "tell">, from: Sources, log: (l: string) => void = () => {}) { this.door = door; this.from = from; this.log = log; }

  /** all that waits on the user now, the oldest first */
  async waits(): Promise<Waits[]> {
    const out: Waits[] = [], name = (lane: string) => this.from.name(lane) ?? lane;
    for (const l of this.from.letters.unread() ?? []) out.push({ key: `letter:${l.id}`, kind: "letters", lane: l.from, name: name(l.from), words: l.subject.slice(0, WORDS), at: Date.parse(l.at) });
    for (const t of await this.from.waiting()) {
      const d = t.lane ? await this.from.ticket(t.id) : null;
      const n = d?.notes.find((x) => ticketQuestion({ notes: [x] }) !== null);   // none: it is blocked on them, and asks nothing
      if (!d || !n) continue;
      out.push({ key: `question:${t.id}:${n.at}`, kind: "questions", lane: t.lane!, name: name(t.lane!), ticket: t.id, words: ticketQuestion({ notes: [n] })!.slice(0, WORDS),
                 choices: ticketChoices({ description: d.description, notes: [n] }).map((c) => c.slice(0, 100)), at: Date.parse(n.at) });
    }
    return out.filter((x) => Number.isFinite(x.at)).sort((a, b) => a.at - b.at).slice(-MOST);
  }

  async tick(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try { await this.door.tell(await this.waits()); this.away = false; } catch (e) {
      if (!this.away) this.log(`TEXTS TO ME: RoverByte can't be told what waits: ${(e as Error).message}`);
      this.away = true;
    } finally { this.busy = false; }
  }
}
