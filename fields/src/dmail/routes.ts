// D-Mail's API, on one path. A lane is known by its own Redmine key, which EUDAIMONIA reads (E-61's company log says which
// lane it is, and everyone's role and Field); the user is an admin signed in to EUDAIMONIA.
//   GET /api/dmail   a lane's mailbox, or the user's
//   POST /api/dmail  a lane: {do: send | reply | forward | fold}      the user: {do: send | read | cap | email | end}
//   GET /api/dmail/people   the user's: whom an email can be started to, from the contacts, numbers and emails masked (E-178)
import { type Account, Unreachable } from "../eudaimonia.ts";
import { type Book, mayAll, NOBODY } from "./book.ts";
import { type Daemon, type Letters, Refused } from "./letters.ts";

export type Org = { you: string; daemons: Daemon[] };
/** which lane a key is, and the company as it stands; null when the key is no lane's */
export type LaneOf = (key: string) => Promise<Org | null>;

export function laneOf(url: string, f: typeof fetch = fetch): LaneOf {
  return async (key) => {
    const r = await f(url.replace(/\/+$/, "") + "/api/company/log", { headers: { "X-Redmine-Key": key }, signal: AbortSignal.timeout(15_000) })
      .catch(() => { throw new Unreachable("EUDAIMONIA isn't answering, so no lane can be told by its key."); });
    if (r.status === 403) return null;
    const j = r.ok ? ((await r.json()) as Partial<Org>) : {};
    if (typeof j.you !== "string" || !Array.isArray(j.daemons)) throw new Unreachable("EUDAIMONIA keeps no company log yet (E-61).");
    return { you: j.you, daemons: j.daemons.map((d) => ({ lane: d.lane, role: d.role, field: d.field, navigators: Array.isArray(d.navigators) ? d.navigators : [] })) };
  };
}

export class DMail {
  readonly letters: Letters;
  private readonly lane: LaneOf;
  /** whether real email is switched on (T-793); the user's to switch */
  readonly email: boolean;
  /** who may be written to (E-178): with none given, nobody */
  readonly book: Book;
  constructor(letters: Letters, lane: LaneOf, email = false, book: Book = NOBODY) { this.letters = letters; this.lane = lane; this.email = email; this.book = book; letters.switchEmail(email); }

  /** the user's own email, to addresses and to cards picked by id. The one way in, for D-MAIL and for a draft in FIELDS. */
  async write(lanes: string[], b: Record<string, unknown>): Promise<number> {
    if (!this.email) throw new Refused("Real email is switched off.", 409);
    const typed = Array.isArray(b.emails) ? b.emails.map((x) => String(x).trim().toLowerCase()) : [], cards = Array.isArray(b.cards) ? b.cards.map(String) : [];
    const emails = [...new Set([...typed, ...(cards.length ? await this.book.emails(cards) : [])])], all = { ...b, emails };
    this.letters.canEmail(lanes, all);          // its words and addresses first: they need nobody asked
    await mayAll(this.book, emails, "start");
    return this.letters.email(lanes, all);
  }
  async people(me: Account | null) {
    if (!me) throw new Refused("Sign in to EUDAIMONIA first.", 401);
    if (!me.admin) throw new Refused("D-Mail is the project lead's.", 403);
    if (!this.email) throw new Refused("Real email is switched off.", 409);
    return this.book.picks();
  }

  async asLane(key: string, method: string, body: () => Promise<Record<string, unknown>>): Promise<unknown> {
    const org = await this.lane(key);
    if (!org) throw new Refused("That key is no channel's.", 403);
    const m = this.letters, { you, daemons } = org;
    if (method === "GET") return m.mailbox(daemons, you);
    const b = await body();
    switch (b.do) {
      case "send": return { id: m.send(daemons, you, b) };
      case "reply": if (this.email) await mayAll(this.book, m.mayReply(daemons, you, b.id) ? m.wouldEmail(b.id, b.all === true) : [], b.all === true ? "start" : "in");
        return { id: m.reply(daemons, you, b.id, b.body, b.all) };
      case "forward": m.forward(daemons, you, b.id, b.note); return { ok: true };
      case "fold": return { id: m.fold(daemons, you, b.ids, b.subject, b.body) };
      default: throw new Refused("A channel may: send, reply, forward, fold.");
    }
  }

  async asUser(me: Account | null, method: string, body: () => Promise<Record<string, unknown>>, lanes: () => Promise<string[]>): Promise<unknown> {
    if (!me) throw new Refused("Sign in to EUDAIMONIA first.", 401);
    if (!me.admin) throw new Refused("D-Mail is the project lead's.", 403);
    const m = this.letters;
    const view = () => ({ ...m.user(), emailOn: this.email });
    if (method === "GET") return view();
    const b = await body();
    switch (b.do) {
      case "send":
        if (this.email && b.re !== undefined && b.people === true) await mayAll(this.book, m.wouldEmail(b.re, true), "start");
        m.fromUser(b.re === undefined ? await lanes() : [], b); break;
      case "read": m.seen(b.id); break;
      case "cap": m.setCap(b.cap); break;
      case "email":
        await this.write(b.to ? await lanes() : [], b); break;
      case "end": m.end(b.thread); break;
      default: throw new Refused("You may: send, read, cap, email, end.");
    }
    return view();
  }
}
