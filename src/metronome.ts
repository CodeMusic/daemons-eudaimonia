// E-57: THE METRONOME's two choices (DAEMONS' FRM/README.md, "Settings"), an admin's, kept here and read by DAEMONS'
// tools/metronome.py as a lane: which lanes are woken with nobody watching, and what happens after a merge. Nothing acts on
// the second yet (T-768, T-769): the choice is kept for when it does. A file that can't be read wakes the fewest -- only
// tickets opted in, and none are.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { Refused } from "./accounts.ts";
import { TICKET_ID } from "./redmine.ts";

export const WOKEN = ["desk", "every", "manual"] as const;
export const AFTER = ["ops-builds", "by-hand", "ops-all", "earned"] as const;
/** T-896: who merges what is ready: the user, or DAEMONS' tools/reviews.py */
export const MERGE = ["me", "auto"] as const;
export type Choices = { lanes: (typeof WOKEN)[number]; after: (typeof AFTER)[number]; merge: (typeof MERGE)[number]; tickets: string[] };
const TICKETS_MOST = 200;

export class MetronomeChoices {
  private file: string;
  constructor(file: string) { this.file = file; }

  view(): Choices {
    if (!existsSync(this.file)) return { lanes: "desk", after: "ops-builds", merge: "me", tickets: [] };
    let v: Partial<Choices> = {};
    try { v = JSON.parse(readFileSync(this.file, "utf8")) ?? {}; } catch { /* the fewest, below */ }
    return { lanes: WOKEN.includes(v.lanes!) ? v.lanes! : "manual", after: AFTER.includes(v.after!) ? v.after! : "by-hand",
             merge: v.merge === "auto" ? "auto" : "me",
             tickets: Array.isArray(v.tickets) ? v.tickets.filter((t) => TICKET_ID.test(String(t))) : [] };
  }

  set(b: Record<string, unknown>): Choices {
    const v = this.view();
    if (b.lanes !== undefined) {
      if (!WOKEN.includes(b.lanes as never)) throw new Refused("The channels woken are desk, every or manual.");
      v.lanes = b.lanes as Choices["lanes"];
    }
    if (b.after !== undefined) {
      if (!AFTER.includes(b.after as never)) throw new Refused(`After a merge is one of ${AFTER.join(", ")}.`);
      v.after = b.after as Choices["after"];
    }
    if (b.merge !== undefined) {
      if (!MERGE.includes(b.merge as never)) throw new Refused("Who merges is me or auto.");
      v.merge = b.merge as Choices["merge"];
    }
    if (b.ticket !== undefined) {
      if (!TICKET_ID.test(String(b.ticket)) || typeof b.on !== "boolean") throw new Refused("Send {ticket, on: true | false}.");
      v.tickets = v.tickets.filter((t) => t !== b.ticket);
      if (b.on) v.tickets.push(String(b.ticket));
      if (v.tickets.length > TICKETS_MOST) throw new Refused("That is a lot of tickets opted in: let some go first.");
    }
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(this.file + ".new", JSON.stringify(v), { mode: 0o600 });
    renameSync(this.file + ".new", this.file);
    return v;
  }
}
