// E-169: what a guest reads of what the daemons have in mind (mind.ts): a memory once its own daemon has opened it, those very
// words (agreed.ts). What it is about, where it came from and when it was held are never sent. A yes hangs from the memory
// itself; an admin's lock from what it is about, so holding it afresh doesn't lift it.
import { type Agreed, type AgreedState, type Asked, hashOf, isOpen, say, stateOf, type Voice } from "./agreed.ts";
import { Refused } from "./accounts.ts";
import type { Check } from "./guest_safe.ts";
import type { Held, Minds } from "./mind.ts";
import { reworded } from "./workspace_guests.ts";

export type GuestMind = { words: string[]; locked: boolean };
const kind = (lane: string) => `mind:${lane}:`;

export class MindGuests {
  private readonly minds: Minds;
  private readonly agreed: Agreed;
  constructor(minds: Minds, agreed: Agreed) { this.minds = minds; this.agreed = agreed; }

  private asked(lane: string, h: Held): Asked {
    return { id: kind(lane) + hashOf(h.about), whos: [lane], of: hashOf([h.id, h.about, h.words]), words: [h.words],
             ...(h.private ? { shut: "Its daemon keeps it private." } : {}) };
  }
  view(lanes: readonly string[], check: Check): Record<string, GuestMind> {
    return Object.fromEntries(lanes.map((lane) => {
      const held = this.minds.held(lane), open = held.filter((h) => isOpen(this.agreed, this.asked(lane, h), check));
      return [lane, { words: open.map((h) => reworded(h.words)), locked: open.length < held.length }];
    }));
  }
  state(lane: string, h: Held, v: Voice, check: Check): AgreedState { return stateOf(this.agreed, this.asked(lane, h), v, check); }

  /** a yes to a memory as it reads now, or a no: named by its id, or by what it is about */
  say(v: Voice, lane: string, which: { id?: unknown; about?: unknown }, read: unknown, check: Check): { guests: AgreedState; words: string } {
    const h = this.minds.held(lane).find((x) => (which.id !== undefined ? x.id === which.id : x.about === which.about));
    if (!h) throw new Refused("Nothing like that is in mind.", 404);
    say(this.agreed, this.asked(lane, h), v, read, check);
    return { guests: this.state(lane, h, v, check), words: h.words };
  }
  /** after a lane's mind changes: a yes to what is no longer held as it was is forgotten, so the same words again start shut */
  tidy(lane: string) {
    const now = new Map(this.minds.held(lane).filter((h) => !h.private).map((h) => { const a = this.asked(lane, h); return [a.id, a.of]; }));
    for (const id of this.agreed.ids(kind(lane))) { const was = this.agreed.said(id, lane); if (was !== null && was !== now.get(id)) this.agreed.no(id, lane); }
  }
}
