// E-166: what a guest reads of a 1:1: its words and its voice, once both its channels, and the person in a live one, have
// opened it (agreed.ts). Never its briefs, nor what was carried over from the last one.
import { type Agreed, type AgreedState, type Asked, hashOf, isOpen, stateOf, type Voice, say } from "./agreed.ts";
import type { OneOne } from "./ceremonies.ts";
import { unpriced } from "./daebook.ts";
import type { Check } from "./guest_safe.ts";
import type { Said } from "./oneones.ts";
import { LANES } from "./redmine.ts";

const PERSON = "navigator", MEMBER = "a member";
const isLane = (v: unknown) => (LANES as readonly unknown[]).includes(v);
type Spoken = OneOne["lines"][number];
export type GuestOneOne = Pick<OneOne, "cycle" | "long" | "week" | "day" | "date" | "manager" | "report" | "group" | "live" | "lines" | "about" | "commitments" | "audio"> & { withPerson: boolean };

export class OneOneGuests {
  private readonly agreed: Agreed;
  private readonly lead: () => string | null;
  constructor(agreed: Agreed, lead: () => string | null) { this.agreed = agreed; this.lead = lead; }

  /** all that was said: a live one's opener, then its talk */
  private lines(o: OneOne, talk: readonly Said[]): Spoken[] {
    return [...(o.lines ?? []).map((l) => ({ speaker: l.speaker, text: l.text, face: l.face, start: l.start, end: l.end })),
            ...talk.flatMap((t) => [{ speaker: PERSON, text: t.said }, { speaker: o.report, text: t.answer }])];
  }
  private asked(id: string, o: OneOne, talk: readonly Said[]): Asked {
    const pair = [...new Set([o.manager, o.report])], lead = this.lead(), lines = this.lines(o, talk), rest = [String(o.about ?? ""), ...(o.commitments ?? []).map(String)];
    const known = pair.length === 2 && pair.every((w) => isLane(w) || (w === PERSON && !!lead)) && lines.every((l) => pair.includes(l.speaker));
    return { id, whos: known ? pair.map((w) => (w === PERSON ? lead! : w)) : null, of: hashOf([o.manager, o.report, lines, rest]), words: [...lines.map((l) => String(l.text)), ...rest, String(o.group ?? "")],
             ...(known ? {} : { shut: "Someone speaks in it who isn't one of its two." }) };
  }
  view(id: string, o: OneOne, talk: readonly Said[], check: Check): GuestOneOne | null {
    if (!isOpen(this.agreed, this.asked(id, o, talk), check)) return null;
    const as = (w: string) => (w === PERSON ? MEMBER : w), lines = this.lines(o, talk), withPerson = [o.manager, o.report].includes(PERSON);
    const priced = lines.some((l) => unpriced(l.text) !== l.text);
    return { cycle: o.cycle, long: o.long, week: o.week, day: o.day, date: o.date, manager: as(o.manager), report: as(o.report), group: o.group, live: false, withPerson,
             lines: lines.map((l) => ({ ...l, speaker: as(l.speaker), text: unpriced(l.text) })), about: unpriced(String(o.about ?? "")), commitments: (o.commitments ?? []).map((c) => unpriced(String(c))),
             ...(withPerson || priced ? {} : { audio: o.audio }) };   // a voice says the sum aloud
  }
  state(id: string, o: OneOne, talk: readonly Said[], v: Voice, check: Check): AgreedState { return stateOf(this.agreed, this.asked(id, o, talk), v, check); }
  say(id: string, o: OneOne, talk: readonly Said[], v: Voice, read: unknown, check: Check): AgreedState { say(this.agreed, this.asked(id, o, talk), v, read, check); return this.state(id, o, talk, v, check); }
}
