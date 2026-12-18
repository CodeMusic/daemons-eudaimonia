// T-894: GAMEPLAN -- before a cycle each Field's daemons vote an estimate onto the tickets refined into it (DAEMONS'
// tools/gameplan.py, as the ops lane), and an admin may change any of them here. On the cycle's Monday the tool writes the
// estimates into PRAXIS and makes as many tickets Ready as each Field's TEMPO has room for; from then on this is shut.
// The votes and the user's numbers are kept here; what fits is worked out from them the way the tool does. Every word DRAFT.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { Refused } from "./accounts.ts";
import { offered } from "./play.ts";
import { ESTIMATES, LANES, TICKET_ID } from "./redmine.ts";

const CARDS = ESTIMATES;
export type PlanField = { name: string; /** what its TEMPO is counted in */ by: "tickets" | "points"; /** finished a week, in that */ tempo: number;
                          /** what the cycle takes, in that */ room: number;
                          /** what a ticket without an estimate counts as */ typical: number };
export type PlanTicket = { id: string; title: string; field: string; lane: string | null; /** already in hand: it counts first */ held: boolean;
                           /** the estimate it had before the vote */ own: string | null; votes: Record<string, string>;
                           /** T-897: counted elsewhere, so never here: in its Challenge ("T-1"), or in its Waysteps ("steps") */ in?: string; /** the Challenge it is a Waystep of */ of?: string };
type Plan = { cycle: string; long: string; dates: string; start: string; deadline: string; made: string; fields: PlanField[]; tickets: PlanTicket[] };
type Kept = { plan: Plan; picks: Record<string, string>; applied: string | null };

const CYCLE = /^R\d{1,3}(?:C\d{1,2}[FH]|L)$/, MOST = 1000;
const text = (v: unknown, most: number) => String(v ?? "").slice(0, most);
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const lane = (v: unknown) => ((LANES as readonly unknown[]).includes(v) ? String(v) : null);
const card = (v: unknown) => (CARDS.includes(String(v)) ? String(v) : null);

export const estimateOf = (t: PlanTicket, picks: Record<string, string>) => picks[t.id] ?? t.own ?? offered(Object.values(t.votes), CARDS);

const sizeOf = (f: PlanField, t: PlanTicket, picks: Record<string, string>) => (f.by === "points" ? Number(estimateOf(t, picks) ?? f.typical) : 1);
const held = (f: PlanField, its: PlanTicket[], picks: Record<string, string>) => its.filter((t) => t.held && !t.in).reduce((n, t) => n + sizeOf(f, t, picks), 0);

/** What becomes Ready, in order: each ticket that still fits after what is in hand; a Field with nothing in hand gets one
 *  whatever its size. tools/gameplan.py's fits() is the same. */
export function fits(f: PlanField, its: PlanTicket[], picks: Record<string, string>): string[] {
  its = its.filter((t) => !t.in);
  const waits = its.filter((t) => !t.held), got: string[] = [];
  let left = f.room - held(f, its, picks);
  for (const t of waits) if (sizeOf(f, t, picks) <= left) { got.push(t.id); left -= sizeOf(f, t, picks); }
  return got.length || !waits.length || waits.length < its.length ? got : [waits[0].id];
}

/** Everything that becomes Ready: what fits, and what goes with it (T-897): a Waystep with the Challenge it is counted in, a
 *  Challenge with the first of its Waysteps. tools/gameplan.py's ready() is the same. */
export function ready(fields: PlanField[], its: PlanTicket[], picks: Record<string, string>): Set<string> {
  const got = new Set(fields.flatMap((f) => fits(f, its.filter((t) => t.field === f.name), picks))), out = new Set(got);
  for (const t of its) {
    if (!t.in || t.held) continue;
    const kin = its.filter((x) => (t.in === "steps" ? x.of === t.id : x.id === t.in));
    if (!kin.length || kin.some((x) => x.held || got.has(x.id))) out.add(t.id);
  }
  return out;
}

export class GamePlan {
  private readonly file: string | null;
  private readonly now: () => number;
  private kept: Record<string, Kept> = {};
  private broken = false;
  constructor(file: string | null, now: () => number = Date.now) {
    this.file = file; this.now = now;
    if (file) try { this.kept = JSON.parse(readFileSync(file, "utf8")).cycles ?? {}; } catch (e) { if ((e as NodeJS.ErrnoException).code !== "ENOENT") this.broken = true; }
  }
  private of(cycle: string): Kept {
    if (this.broken) throw new Refused("What GAMEPLAN keeps can't be read, so nothing is taken until someone looks at it.", 503);
    if (!CYCLE.test(cycle) || !Object.hasOwn(this.kept, cycle)) throw new Refused("No GAMEPLAN has been held for that cycle.", 404);
    return this.kept[cycle];
  }

  /** the cycles planned, newest first, and one of them whole, with what would become Ready */
  view(cycle?: string | null) {
    if (this.broken) this.of("");
    const cycles = Object.values(this.kept).map((k) => k.plan).sort((a, b) => b.start.localeCompare(a.start)).map(({ cycle, long, dates, start }) => ({ cycle, long, dates, start }));
    const which = cycle || cycles[0]?.cycle, k = which ? this.of(which) : null, goes = k && ready(k.plan.fields, k.plan.tickets, k.picks);
    return { cycles, cards: CARDS, plan: k && { ...k.plan, applied: k.applied, fields: k.plan.fields.map((f) => { const its = k.plan.tickets.filter((t) => t.field === f.name); return { ...f, held: held(f, its, k.picks), ready: its.filter((t) => goes!.has(t.id)).map((t) => t.id) }; }),
      tickets: k.plan.tickets.map((t) => ({ ...t, offered: offered(Object.values(t.votes), CARDS), pick: k.picks[t.id] ?? null, estimate: estimateOf(t, k.picks) })) } };
  }
  /** what the tool reads back: its own votes, and the user's numbers */
  tool(cycle: string) { return CYCLE.test(cycle) && !this.broken && !Object.hasOwn(this.kept, cycle) ? { plan: null, picks: {}, applied: null } : this.of(cycle); }

  /** the tool's votes, whole: the user's numbers stay */
  voted(b: Record<string, unknown>): void {
    const cycle = text(b.cycle, 8), fields = b.fields, tickets = b.tickets;
    if (!CYCLE.test(cycle) || !Array.isArray(fields) || !Array.isArray(tickets) || tickets.length > MOST || fields.length > 50 || !/^\d{4}-\d\d-\d\d$/.test(text(b.start, 10))) throw new Refused("That is no GAMEPLAN.");
    const was = Object.hasOwn(this.kept, cycle) || this.broken ? this.of(cycle) : null;
    if (was?.applied) throw new Refused("That cycle's estimates have gone into PRAXIS.", 409);
    const plan: Plan = {
      cycle, long: text(b.long, 80), dates: text(b.dates, 80), start: text(b.start, 10), deadline: text(b.deadline, 20), made: this.iso(),
      fields: fields.map((f) => ({ name: text(f?.name, 60), by: f?.by === "points" ? "points" : "tickets", tempo: num(f?.tempo), room: num(f?.room), typical: num(f?.typical) || 1 })),
      tickets: tickets.filter((t) => TICKET_ID.test(text(t?.id, 12))).map((t) => ({ id: text(t.id, 12), title: text(t.title, 300), field: text(t.field, 60), lane: lane(t.lane), held: t.held === true, own: card(t.own), ...(t.in === "steps" || TICKET_ID.test(text(t.in, 12)) ? { in: String(t.in) } : {}), ...(TICKET_ID.test(text(t.of, 12)) ? { of: String(t.of) } : {}),
        votes: Object.fromEntries(Object.entries((t.votes ?? {}) as Record<string, unknown>).filter(([l, v]) => lane(l) && card(v)).map(([l, v]) => [l, String(v)])) })),
    };
    this.keep(cycle, { plan, picks: was?.picks ?? {}, applied: null });
  }
  /** the user's number for a ticket; null goes back to the vote */
  pick(cycle: string, ticket: unknown, estimate: unknown): void {
    const k = structuredClone(this.of(cycle)), t = k.plan.tickets.find((x) => x.id === ticket);
    if (k.applied) throw new Refused("These estimates have gone into PRAXIS. Change one on its ticket's page now.", 409);
    if (!t) throw new Refused("That ticket is not in this GAMEPLAN.", 404);
    if (t.in) throw new Refused(`${t.id} is counted in ${t.in === "steps" ? "its Waysteps" : t.in}.`, 409);
    if (estimate !== null && !card(estimate)) throw new Refused(`An estimate is one of ${CARDS.join(", ")}.`);
    delete k.picks[t.id];
    if (estimate !== null) k.picks[t.id] = String(estimate);
    this.keep(cycle, k);
  }
  /** the ops lane put them into PRAXIS */
  applied(cycle: string): void { this.keep(cycle, { ...this.of(cycle), applied: this.iso() }); }

  private iso() { return new Date(this.now()).toISOString(); }
  private keep(cycle: string, k: Kept) {
    const next = { ...this.kept, [cycle]: k };
    if (this.file) {
      mkdirSync(dirname(this.file), { recursive: true, mode: 0o700 });
      writeFileSync(this.file + ".new", JSON.stringify({ cycles: next }, null, 1), { mode: 0o600 });
      renameSync(this.file + ".new", this.file);
    }
    this.kept = next;
  }
}
