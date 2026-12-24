// E-167: what a guest reads of FIELDS: a conversation, as far as the person whose it is and every daemon in it have opened it
// (agreed.ts). Each yes is for what was said up to one message; anything said after it stays locked until they open that too.
// Its number, Fields' own notices and an email drafted in it are never sent.
import { Refused } from "./accounts.ts";
import { type Agreed, hashOf, type Voice, wrong } from "./agreed.ts";
import type { CommReader, Said, Talk } from "../fields/src/reader.ts";
import type { Check } from "./guest_safe.ts";
import { LANES } from "./redmine.ts";
import { reworded } from "./workspace_guests.ts";

const KIND = "comm:", MEMBER = "a member", isLane = (v: string) => (LANES as readonly string[]).includes(v);
const NONE = "No such conversation of yours.";
export type GuestChat = { name: string; with: string[]; messages: { from: string; text: string; tickets: string[]; at: string }[]; /** said since, and locked */ more: boolean };
/** what someone in it is told: what a guest reads now, whether they can open more, whether they have a yes to take back, who
 *  is still to agree, and the same in words (DRAFT) */
export type CommState = { read: "all" | "part" | "none"; next: boolean; back: boolean; waits: string[]; line: string };
export type Waiting = { id: string; upto: number; name: string; messages: { from: string; text: string; at: string }[] };

export class CommGuests {
  private readonly from: CommReader;
  private readonly agreed: Agreed;
  /** each talk is read from the file afresh every time, so its hashes are worked out once for all in it */
  private readonly hashes = new WeakMap<Talk, Map<number, string>>();
  /** whether this account is a person who can still say yes or no */
  private readonly asks: (id: string) => boolean;
  constructor(from: CommReader, agreed: Agreed, asks: (id: string) => boolean) { this.from = from; this.agreed = agreed; this.asks = asks; }

  /** its first `n` messages, as a yes to them is kept: the last one's number, and all of it as a hash */
  private of(t: Talk, n: number): string {
    let had = this.hashes.get(t); if (!had) this.hashes.set(t, had = new Map());
    let of = had.get(n); if (of === undefined) had.set(n, of = this.hash(t, n));
    return of;
  }
  private hash(t: Talk, n: number) {
    return `${t.said[n - 1].id}.${hashOf([t.owner, t.kind, t.name, t.members, t.said.slice(0, n).map((m) => [m.id, m.lane, m.person, m.text, m.at, m.cites])])}`;
  }
  private person(t: Talk) { return `person:${t.owner}`; }
  /** everyone who must agree to its first `n` messages */
  private whos(t: Talk, n: number): string[] {
    return [this.person(t), ...new Set([...t.members, ...t.said.slice(0, n).flatMap((m) => m.lane ?? [])])];
  }
  /** how many of its messages this one has opened; none, once any of those has changed */
  private far(t: Talk, who: string): number {
    const was = this.agreed.said(KIND + t.id, who);
    if (was === null) return 0;
    const n = t.said.findIndex((m) => m.id === Number(was.split(".")[0])) + 1;
    return n > 0 && this.of(t, n) === was ? n : 0;
  }
  private why(t: Talk, n: number, check: Check): string | null {
    const said = t.said.slice(0, n);
    if (!this.asks(t.owner) || !this.whos(t, n).slice(1).every(isLane) || said.some((m) => m.lane === null && m.person !== t.owner)) return "Not everyone in it can be asked.";
    if (said.some((m) => m.email)) return "An email to a real person was drafted in it.";
    return wrong([t.name, ...said.map((m) => m.text), ...said.flatMap((m) => m.cites)], check);
  }
  /** how many of its messages a guest reads */
  private open(t: Talk, check: Check): number {
    if (this.agreed.held(KIND + t.id)) return 0;
    const heard = new Set<string>();
    let least = Math.min(...[this.person(t), ...t.members].map((w) => this.far(t, w))), n = 0;
    for (const m of t.said) {   // as far as everyone who has spoken by then agreed
      if (m.lane && !heard.has(m.lane)) { heard.add(m.lane); least = Math.min(least, this.far(t, m.lane)); }
      if (least <= n) break;
      n++;
    }
    return n && !this.why(t, n, check) ? n : 0;
  }
  private shown(m: Said) { return m.lane ?? MEMBER; }

  view(check: Check): { chats: GuestChat[]; locked: boolean } {
    const ids = this.from.all();
    if (!ids) return { chats: [], locked: true };
    const touched = new Set(this.agreed.ids(KIND)), chats: GuestChat[] = [];
    for (const id of ids) {
      const t = touched.has(KIND + id) ? this.from.one(id) : null, n = t ? this.open(t, check) : 0;
      if (t && n) chats.push({ name: reworded(t.name), with: this.whos(t, n).slice(1), more: n < t.said.length,
                               messages: t.said.slice(0, n).map((m) => ({ from: this.shown(m), text: reworded(m.text), tickets: m.cites, at: m.at })) });
    }
    const last = (c: GuestChat) => c.messages.at(-1)!.at;
    return { chats: chats.sort((a, b) => (last(a) < last(b) ? 1 : -1)), locked: chats.length < ids.length };
  }

  /** each is told of the part they may read: its person all of it, a daemon in it as far as it was offered, an admin outside it nothing */
  private told(t: Talk, v: Voice, check: Check): CommState {
    const all = t.said.length, n = this.open(t, check), mine = this.far(t, v.who), held = this.agreed.held(KIND + t.id), inIt = this.whos(t, all).includes(v.who);
    const part = v.who === this.person(t) ? all : inIt ? this.far(t, this.person(t)) : 0, why = part ? this.why(t, part, check) : null;
    const waits = !part || why ? [] : this.whos(t, part).filter((w) => this.far(t, w) < part).map((w) => (w === v.who ? "you" : w.startsWith("person:") ? "the person in it" : w));
    const read = n === all ? "all" : n ? "part" : "none", left = waits.filter((w) => w !== "you");
    const rest = why ? `members only. ${why}` : `members only${part && mine >= part && left.length ? `, until ${left.join(" and ")} agree${left.length === 1 ? "s" : ""}` : ""}.`;
    const line = held ? "Members only: an admin keeps it so." : read === "all" ? "Guests can read this." : read === "part" ? `Guests can read the first part.${inIt ? ` The rest is ${rest}` : ""}` : `M${rest.slice(1)}`;
    return { read, next: held ? v.admin : inIt && !why && mine < part, back: inIt && !held && this.agreed.said(KIND + t.id, v.who) !== null, waits, line };
  }
  /** a person's own conversation */
  state(v: Voice, id: unknown, check: Check): CommState {
    const t = typeof id === "string" ? this.from.one(id) : null;
    if (!t || v.who !== this.person(t)) throw new Refused(NONE, 404);
    return this.told(t, v, check);
  }
  /** for an admin: what guests read now of other people's, and what an admin keeps */
  others(v: Voice, check: Check): { id: string; name: string; held: boolean }[] {
    return this.agreed.ids(KIND).flatMap((k) => {
      const t = this.from.one(k.slice(KIND.length)), held = this.agreed.held(k);
      return t && v.who !== this.person(t) && (held || this.open(t, check)) ? [{ id: t.id, name: held ? "One an admin keeps" : reworded(t.name), held }] : [];
    });
  }
  /** for a daemon: the conversations it is in that their person opened further than it has */
  waiting(lane: string, check: Check): Waiting[] {
    return this.agreed.ids(KIND).flatMap((k) => {
      const t = this.agreed.held(k) ? null : this.from.one(k.slice(KIND.length)), n = t ? this.far(t, this.person(t)) : 0;
      if (!t || !n || !this.whos(t, n).includes(lane) || this.far(t, lane) >= n || this.why(t, n, check)) return [];
      return [{ id: t.id, upto: t.said[n - 1].id, name: t.name, messages: t.said.slice(0, n).map((m) => ({ from: this.shown(m), text: m.text, at: m.at })) }];
    });
  }

  /** a yes to all that was said up to message `upto`, or a no. An admin shuts what guests read, and lifts only that */
  say(v: Voice, id: unknown, read: unknown, upto: unknown, check: Check): CommState {
    const t = typeof id === "string" ? this.from.one(id) : null, key = KIND + (t?.id ?? ""), person = !!t && v.who === this.person(t);
    const offered = t && !person ? this.far(t, this.person(t)) : 0;
    const inIt = !!t && (person || (!v.admin && ((offered > 0 && this.whos(t, offered).includes(v.who)) || this.agreed.said(key, v.who) !== null)));
    if (!t || (!inIt && !(v.admin && (this.agreed.held(key) || this.open(t, check))))) throw new Refused(NONE, 404);
    if (typeof read !== "boolean") throw new Refused("read is true or false.");
    const held = this.agreed.held(key);
    if (!read) { if (inIt) this.agreed.no(key, v.who); else this.agreed.hold(key, true); return this.told(t, v, check); }
    if (held && !v.admin) throw new Refused("An admin keeps this members only.", 403);
    if (!inIt) {
      if (!held) throw new Refused("Only the person and the daemons in it open it to guests.", 403);
      this.agreed.hold(key, false); return this.told(t, v, check);
    }
    if (!Number.isInteger(upto) || (upto as number) < 1) throw new Refused("Say how far: upto is the number of the last message you read.");
    const n = t.said.filter((m) => m.id <= (upto as number)).length;
    if (!n || (!person && n > offered)) throw new Refused("The person in it hasn't opened it that far.", 409);
    const why = this.why(t, n, check);
    if (why) throw new Refused(`${why} It stays members only.`, 409);
    if (held) this.agreed.hold(key, false);
    this.agreed.yes(key, v.who, this.of(t, n));
    return this.told(t, v, check);
  }
}
