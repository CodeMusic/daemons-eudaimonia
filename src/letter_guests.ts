// E-166: what a guest reads of D-MAIL: a letter once whoever wrote it and whoever it is to have opened it (agreed.ts), and
// the project lead too when it is theirs or has reached them. An answer hangs from what it answers. Its number, its steps
// and their notes are never sent, nor any letter with a real person's address on it.
import { type Agreed, type AgreedState, type Asked, hashOf, type Lead, isOpen, stateOf, type Voice, say } from "./agreed.ts";
import { NOT_THEIRS } from "./oneone_guests.ts";
import { Refused } from "./accounts.ts";
import type { LetterReader, Written } from "../fields/src/dmail/reader.ts";
import type { Check } from "./guest_safe.ts";
import { LANES } from "./redmine.ts";
import { reworded } from "./workspace_guests.ts";

const MEMBER = "a member", isLane = (v: string) => (LANES as readonly string[]).includes(v);
export type GuestLetter = { from: string; to: string | null; kind: string; body: string; tickets: string[]; at: string };
export type GuestThread = { subject: string; locked: boolean; letters: GuestLetter[] };

export class LetterGuests {
  private readonly from: LetterReader;
  private readonly agreed: Agreed;
  /** null when there is none */
  private readonly lead: () => Lead | null;
  constructor(from: LetterReader, agreed: Agreed, lead: () => Lead | null) { this.from = from; this.agreed = agreed; this.lead = lead; }

  private asked(l: Written): Asked {
    const lead = this.lead(), lanes = [...new Set([l.from, l.to].filter((x): x is string => x !== null))], known = lanes.every(isLane) && (!l.lead || !!lead);
    const mine = l.from !== null || (!!lead && this.agreed.theirs(lead, l.at));
    const shut = l.email ? "There is a real person's address on it." : !known ? "Not everyone in it can be asked." : l.kind === "rung-request" ? "It asks for a rung, which is kept to the company." : mine ? undefined : NOT_THEIRS;
    return { id: `letter:${l.id}`, whos: known ? [...lanes, ...(l.lead ? [lead!.who] : [])] : null, of: hashOf([l.from, l.to, l.kind, l.subject, l.body, l.tickets, l.at]), words: [l.subject, l.body, ...l.tickets], ...(shut ? { shut } : {}) };
  }
  /** the letters a guest gets: one whose thread is open as far as it */
  private open(all: Written[], check: Check): Set<number> {
    const shut = new Set<number>(), open = new Set<number>();
    for (const l of all) if (!shut.has(l.thread) && isOpen(this.agreed, this.asked(l), check)) open.add(l.id); else shut.add(l.thread);
    return open;
  }
  view(check: Check): { threads: GuestThread[]; locked: boolean } {
    const all = this.from.all();
    if (!all) return { threads: [], locked: true };
    const open = this.open(all, check), threads = new Map<number, GuestThread>();
    for (const l of all) {
      const t = threads.get(l.thread);
      if (!open.has(l.id)) { if (t) t.locked = true; continue; }
      const letter = { from: l.from ?? MEMBER, to: l.to ?? (l.lead ? MEMBER : null), kind: l.kind, body: reworded(l.body), tickets: l.tickets, at: l.at };
      if (t) t.letters.push(letter); else threads.set(l.thread, { subject: reworded(l.subject), locked: false, letters: [letter] });
    }
    return { threads: [...threads.values()].reverse(), locked: open.size < all.length };
  }

  /** what the project lead, or an admin, is told of every letter */
  states(v: Voice, check: Check): Record<string, AgreedState> {
    const all = this.from.all() ?? [], open = this.open(all, check);
    return Object.fromEntries(all.map((l) => [l.id, stateOf(this.agreed, this.asked(l), v, check, open.has(l.id))]));
  }
  say(v: Voice, id: unknown, read: unknown, check: Check): AgreedState {
    const all = this.from.all();
    if (!all) throw new Refused("The letters can't be read now.", 503);
    const l = typeof id === "number" ? all.find((x) => x.id === id) : undefined;
    if (!l || (!v.admin && !this.asked(l).whos?.includes(v.who))) throw new Refused("No such letter of yours.", 404);
    say(this.agreed, this.asked(l), v, read, check);
    return stateOf(this.agreed, this.asked(l), v, check, this.open(all, check).has(l.id));
  }
}
