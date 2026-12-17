// THE ROUTE (the user, 2026-12-17): a ticket goes to a BAND, whose Navigator gives it to a FIELD, whose Conductor gives
// it to a LANE (a daemon and its work harness): MANIFOLD > band > Field > lane (company.ts). Redmine still holds every
// ticket and its lane until the cut-over (E-11), and the site does not write there: so the route is kept here, beside the
// org, as where a ticket has been SENT. A ticket Redmine already gives a lane is where that lane is, whatever was said
// here; one sent to a lane here waits for that lane's tools to take it in Redmine (GET /api/routing with its key).
// Every word DRAFT.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { Refused } from "./accounts.ts";
import type { Band, FieldRow } from "./company.ts";
import type { Ticket } from "./redmine.ts";

export type Sent = { band: string | null; field: string | null; lane: string | null; by: string; at: string };
export type Stage = "company" | "band" | "field" | "lane";
export type Placed = Ticket & { stage: Stage; band: string | null; field: string | null; to: string | null; taken: boolean; by: string | null };
type Org = { bands: readonly Band[]; fields: readonly FieldRow[] };
const TICKET = /^[A-Z][A-Z0-9]{0,9}-[0-9]{1,6}$/, KEPT_MOST = 5000;
/** how many waiting tickets a page is given at each place */
export const WAITING_MOST = 50;

export class Routing {
  private readonly file: string | null;
  private readonly now: () => number;
  private sent: Record<string, Sent> = {};
  constructor(file: string | null = null, now: () => number = Date.now) {
    this.file = file; this.now = now;
    if (file) try {
      const v = JSON.parse(readFileSync(file, "utf8")) as Record<string, Sent>;
      for (const [id, s] of Object.entries(v ?? {})) if (TICKET.test(id) && s && typeof s.by === "string" && typeof s.at === "string")
        this.sent[id] = { band: typeof s.band === "string" ? s.band : null, field: typeof s.field === "string" ? s.field : null, lane: typeof s.lane === "string" ? s.lane : null, by: s.by, at: s.at };
    } catch { /* nothing sent yet */ }
  }
  private keep() {
    if (!this.file) return;
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(this.file + ".new", JSON.stringify(this.sent), { mode: 0o600 }); renameSync(this.file + ".new", this.file);
  }

  /** where a ticket is in the chain, read against the org as it stands: a band, Field or lane that is gone is not there */
  place(t: Ticket, org: Org): Placed {
    const s = this.sent[t.id], of = (lane: string | null) => (lane ? org.fields.find((f) => f.lanes.includes(lane)) ?? null : null);
    const mine = of(t.lane);
    if (mine) return { ...t, stage: "lane", band: mine.band, field: mine.id, to: t.lane, taken: true, by: s?.lane === t.lane ? s.by : null };
    const toLane = s?.lane ? of(s.lane) : null;
    if (toLane) return { ...t, stage: "lane", band: toLane.band, field: toLane.id, to: s!.lane, taken: false, by: s!.by };
    const f = s?.field ? org.fields.find((x) => x.id === s.field) : null;
    if (f) return { ...t, stage: "field", band: f.band, field: f.id, to: null, taken: false, by: s!.by };
    const b = s?.band ? org.bands.find((x) => x.id === s.band) : null;
    if (b) return { ...t, stage: "band", band: b.id, field: null, to: null, taken: false, by: s!.by };
    return { ...t, stage: "company", band: null, field: null, to: null, taken: false, by: null };
  }

  /** send a ticket one way down the chain (or back up it): {band} | {field} | {lane} | {back: true}. `may` says what the
   *  asker may do: everything (an admin, the Navigator), or only give its own Field's tickets to its own lanes (a Conductor). */
  send(by: string, id: unknown, to: Record<string, unknown>, org: Org, may: { all: boolean; field: string | null }, at: Placed | null): Sent {
    if (typeof id !== "string" || !TICKET.test(id)) throw new Refused("Send {ticket: T-1, band | field | lane | back}.");
    if (!at) throw new Refused("No such open ticket.", 404);
    if (at.taken && !to.back) throw new Refused(`${id} is already the ${at.to} lane's in Redmine: it moves there, with tickets.py.`, 409);
    const was = this.sent[id], stamp = { by, at: new Date(this.now()).toISOString() };
    let next: Sent;
    if (to.lane !== undefined) {
      const f = org.fields.find((x) => x.lanes.includes(String(to.lane)));
      if (!f) throw new Refused("No such lane with a harness.", 404);
      if (!may.all && (may.field !== f.id || at.field !== f.id)) throw new Refused("A Conductor gives its own Field's tickets to its own Field's lanes.", 403);
      if (at.field && at.field !== f.id && !may.all) throw new Refused("That ticket is another Field's.", 403);
      next = { band: f.band, field: f.id, lane: String(to.lane), ...stamp };
    } else if (to.field !== undefined) {
      if (!may.all) throw new Refused("A band's Navigator gives a ticket to a Field.", 403);
      const f = org.fields.find((x) => x.id === to.field);
      if (!f) throw new Refused("No such Field.", 404);
      next = { band: f.band, field: f.id, lane: null, ...stamp };
    } else if (to.band !== undefined) {
      if (!may.all) throw new Refused("Only the Navigator gives a ticket to a band.", 403);
      const b = org.bands.find((x) => x.id === to.band);
      if (!b) throw new Refused("No such band.", 404);
      next = { band: b.id, field: null, lane: null, ...stamp };
    } else if (to.back === true) {
      if (!may.all && !(may.field && at.field === may.field && at.stage === "lane" && !at.taken)) throw new Refused("Only the Navigator sends a ticket back up.", 403);
      if (at.taken) throw new Refused(`${id} is already the ${at.to} lane's in Redmine.`, 409);
      next = at.stage === "lane" ? { band: at.band, field: at.field, lane: null, ...stamp } : at.stage === "field" ? { band: at.band, field: null, lane: null, ...stamp } : { band: null, field: null, lane: null, ...stamp };
    } else throw new Refused("Send {ticket, band | field | lane | back}.");
    if (!was && Object.keys(this.sent).length >= KEPT_MOST) throw new Refused("Too many tickets are in flight here.", 409);
    if (!next.band) delete this.sent[id]; else this.sent[id] = next;
    this.keep();
    return next;
  }

  /** forget what was said of tickets that are closed or gone, so the file does not grow for ever */
  prune(open: ReadonlySet<string>) {
    let cut = false;
    for (const id of Object.keys(this.sent)) if (!open.has(id)) { delete this.sent[id]; cut = true; }
    if (cut) this.keep();
  }

  /** the whole chain: what waits at the company, at each band, at each Field, and what each lane was sent and has not taken */
  view(open: readonly Ticket[], org: Org, conductorOf: (field: FieldRow) => string | null = () => null) {
    const placed = open.map((t) => this.place(t, org));
    const list = (ts: Placed[]) => ({ count: ts.length, tickets: ts.slice(0, WAITING_MOST) });
    return {
      company: list(placed.filter((p) => p.stage === "company")),
      bands: org.bands.map((b) => ({ id: b.id, name: b.name, waiting: list(placed.filter((p) => p.stage === "band" && p.band === b.id)),
        fields: org.fields.filter((f) => f.band === b.id).map((f) => ({ id: f.id, name: f.name, conductor: conductorOf(f),
          waiting: list(placed.filter((p) => p.stage === "field" && p.field === f.id)),
          lanes: f.lanes.map((l) => ({ lane: l, has: placed.filter((p) => p.stage === "lane" && p.to === l && p.taken).length,
                                       sent: list(placed.filter((p) => p.stage === "lane" && p.to === l && !p.taken)) })) })) })),
    };
  }
}
