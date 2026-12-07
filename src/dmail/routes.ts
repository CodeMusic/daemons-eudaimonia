// D-Mail's API, on one path. A lane is known by its own Redmine key, which EUDAIMONIA reads (E-61's company log says which
// lane it is, and everyone's role and Field); the user is an admin signed in to EUDAIMONIA.
//   GET /api/dmail   a lane's mailbox, or the user's
//   POST /api/dmail  a lane: {do: send | reply | forward | fold}      the user: {do: send | read | cap | email | end | ticket}
import { type Account, Unreachable } from "../eudaimonia.ts";
import { type Daemon, type Letters, Refused } from "./letters.ts";
import type { Opens } from "./tickets.ts";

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
    return { you: j.you, daemons: j.daemons.map((d) => ({ lane: d.lane, role: d.role, field: d.field })) };
  };
}

export class DMail {
  readonly letters: Letters;
  private readonly lane: LaneOf;
  /** whether real email is switched on (T-793); the user's to switch */
  readonly email: boolean;
  private readonly opens: Opens | null;
  constructor(letters: Letters, lane: LaneOf, email = false, opens: Opens | null = null) {
    this.opens = opens;
    this.letters = letters; this.lane = lane; this.email = email; letters.switchEmail(email);
  }

  async asLane(key: string, method: string, body: () => Promise<Record<string, unknown>>): Promise<unknown> {
    const org = await this.lane(key);
    if (!org) throw new Refused("That key is no lane's.", 403);
    const m = this.letters, { you, daemons } = org;
    if (method === "GET") return m.mailbox(daemons, you);
    const b = await body();
    switch (b.do) {
      case "send": return { id: m.send(daemons, you, b) };
      case "reply": return { id: m.reply(daemons, you, b.id, b.body, b.all) };
      case "forward": m.forward(daemons, you, b.id, b.note); return { ok: true };
      case "fold": return { id: m.fold(daemons, you, b.ids, b.subject, b.body) };
      default: throw new Refused("A lane may: send, reply, forward, fold.");
    }
  }

  async asUser(me: Account | null, method: string, body: () => Promise<Record<string, unknown>>, lanes: () => Promise<string[]>): Promise<unknown> {
    if (!me) throw new Refused("Sign in to EUDAIMONIA first.", 401);
    if (!me.admin) throw new Refused("D-Mail is the project lead's.", 403);
    const m = this.letters;
    const view = () => ({ ...m.user(), emailOn: this.email, ticketsOn: this.opens !== null });
    if (method === "GET") return view();
    const b = await body();
    switch (b.do) {
      case "send": m.fromUser(b.re === undefined ? await lanes() : [], b); break;
      case "read": m.seen(b.id); break;
      case "cap": m.setCap(b.cap); break;
      case "email":
        if (!this.email) throw new Refused("Real email is switched off.", 409);
        m.email(b.to ? await lanes() : [], b); break;
      case "ticket":
        if (!this.opens) throw new Refused("Fields cannot open tickets here.", 409);
        await m.openTicket(b.id, b.title, this.opens); break;
      case "end": m.end(b.thread); break;
      default: throw new Refused("You may: send, read, cap, email, end, ticket.");
    }
    return view();
  }
}
