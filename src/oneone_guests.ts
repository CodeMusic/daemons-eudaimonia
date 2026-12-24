// E-166: what a guest reads of a 1:1: its words and its voice, once both its channels, and the person in a live one, have
// opened it (agreed.ts). Never its briefs, nor what was carried over from the last one.
import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { Refused } from "./accounts.ts";
import { type Agreed, type AgreedState, type Asked, hashOf, isOpen, type Lead, stateOf, type Voice, say } from "./agreed.ts";
import type { OneOne } from "./ceremonies.ts";
import type { Check } from "./guest_safe.ts";
import type { Said } from "./oneones.ts";
import { LANES } from "./redmine.ts";
import { reworded } from "./workspace_guests.ts";

const PERSON = "navigator", MEMBER = "a member";
export const NO_SUCH = "No such ceremony, or not one a guest could read.";
export const NOT_THEIRS = "It holds what was said as the project lead when that may have been somebody else, and only whoever said it could open it.";
const isLane = (v: unknown) => (LANES as readonly unknown[]).includes(v);
type Spoken = OneOne["lines"][number];
/** a 1:1 as it stands: its file, what was said live, and its recording's bytes, as a hash */
export type Told = { one: unknown; talk: readonly Said[]; voice: string | null };
export type GuestOneOne = Pick<OneOne, "cycle" | "long" | "week" | "day" | "date" | "manager" | "report" | "group" | "live" | "lines" | "about" | "commitments" | "audio"> & { withPerson: boolean; /** the recording agreed to; for the server alone */ voice?: string };

export const bytesOf = (b: Buffer) => createHash("sha256").update(b).digest("base64url");
const heard = new Map<string, { as: string; of: string }>();
/** a recording's bytes as a hash, read again only once the file has changed */
export function recording(p: string | null): string | null {
  if (!p) return null;
  try {
    const s = statSync(p, { bigint: true }), as = `${s.ino} ${s.size} ${s.mtimeNs} ${s.ctimeNs}`, was = heard.get(p);
    if (was?.as === as) return was.of;
    const of = bytesOf(readFileSync(p));
    heard.set(p, { as, of });
    return of;
  } catch { return null; }
}

const str = (v: unknown) => typeof v === "string", none = (v: unknown, is: (v: unknown) => boolean) => v === undefined || is(v), num = Number.isFinite;
const all = (v: unknown, is: (x: any) => boolean) => Array.isArray(v) && v.every((x) => x && is(x));
/** the file as tools/oneone.py writes it, or null: one that is odd anywhere is shut, never half read */
const sound = (v: unknown, id: string): OneOne | null => {
  const o = v as OneOne;
  return o && [o.cycle, o.long, o.date, o.manager, o.report].every(str) && [o.week, o.day].every(num) && [o.group, o.about, o.audio].every((x) => none(x, str)) && id === `oneones:${o.cycle}-${o.manager}-${o.report}`
    && all(o.lines, (l) => str(l.speaker) && str(l.text) && none(l.face, str) && none(l.start, num) && none(l.end, num)) && none(o.commitments, (c) => all(c, str)) ? o : null;
};

export class OneOneGuests {
  private readonly agreed: Agreed;
  private readonly lead: () => Lead | null;
  constructor(agreed: Agreed, lead: () => Lead | null) { this.agreed = agreed; this.lead = lead; }

  /** all a guest could be given of it, as it was said */
  private whole(o: OneOne, t: Told) {
    const lines: Spoken[] = [...o.lines.map((l) => ({ speaker: l.speaker, text: l.text, face: l.face, start: l.start, end: l.end })),
                             ...t.talk.flatMap((x) => [{ speaker: PERSON, text: x.said }, { speaker: o.report, text: x.answer }])];
    const about = o.about ?? "", commitments = o.commitments ?? [], group = o.group ?? "", withPerson = [o.manager, o.report].includes(PERSON);
    // the recording says a sum and a number aloud, so there is none where a guest's words leave one out; nor of a person
    const audio = o.audio && t.voice && o.audio === `${o.manager}-${o.report}.mp3` && !withPerson && lines.every((l) => reworded(l.text) === l.text) ? o.audio : undefined;
    return { cycle: o.cycle, long: o.long, week: o.week, day: o.day, date: o.date, manager: o.manager, report: o.report, group, lines, about, commitments, audio, voice: audio && t.voice!, withPerson };
  }
  private asked(id: string, t: Told): Asked {
    const o = sound(t.one, id), lead = this.lead();
    if (!o || !all(t.talk, (x) => str(x.said) && str(x.answer))) return { id, whos: null, of: "", shut: "Its file isn't as it should be.", words: [] };
    const w = this.whole(o, t), pair = [...new Set([o.manager, o.report])];
    const known = pair.length === 2 && pair.every((x) => isLane(x) || (x === PERSON && !!lead)) && w.lines.every((l) => pair.includes(l.speaker));
    const shut = !known ? "Someone speaks in it who isn't one of its two." : t.talk.every((x) => (x.by ? `person:${x.by}` === lead?.who : !!lead && this.agreed.theirs(lead, x.at))) ? undefined : NOT_THEIRS;
    return { id, whos: known ? pair.map((x) => (x === PERSON ? lead!.who : x)) : null, of: hashOf(w), words: [...w.lines.map((l) => l.text), w.about, ...w.commitments, w.group, w.long, w.date, w.cycle, ...w.lines.map((l) => l.face ?? "")], ...(shut ? { shut } : {}) };
  }
  view(id: string, t: Told, check: Check): GuestOneOne | null {
    if (!isOpen(this.agreed, this.asked(id, t), check)) return null;
    const w = this.whole(t.one as OneOne, t), as = (x: string) => (x === PERSON ? MEMBER : x);
    return { ...w, manager: as(w.manager), report: as(w.report), live: false, lines: w.lines.map((l) => ({ ...l, speaker: as(l.speaker), text: reworded(l.text) })), about: reworded(w.about), commitments: w.commitments.map(reworded) };
  }
  state(id: string, t: Told, v: Voice, check: Check): AgreedState { return stateOf(this.agreed, this.asked(id, t), v, check); }
  say(id: string, t: Told, v: Voice, read: unknown, check: Check): AgreedState {
    const a = this.asked(id, t);
    if (!v.admin && !a.whos?.includes(v.who)) throw new Refused(NO_SUCH, 404);
    say(this.agreed, a, v, read, check);
    return this.state(id, t, v, check);
  }
}
