// THE ROUTE (E-119; the user, 2026-12-17: "the tickets should have fields where we assign the band, the field, the
// employed daemon (lane)"): a ticket goes to a BAND, whose Navigator gives it to a FIELD, whose Conductor gives it to a
// LANE: MANIFOLD > band > Field > lane (company.ts). The ticket itself says where it is, in PRAXIS: its lane, and its Band
// and Field by their ids, so a rename loses nothing. A lane is in one Field of one band, so a ticket with a lane is
// where the org has that lane now. This file works out where a ticket is and where a send puts it; Sends writes it
// through the door (door.ts). Every word DRAFT.
import { Refused } from "./accounts.ts";
import { type Call, doorCall } from "./answers.ts";
import type { Band, FieldRow, Retired } from "./company.ts";
import { isWorking, PROJECTS, TICKET_ID, type Ticket } from "./redmine.ts";

export type Stage = "company" | "band" | "field" | "lane";
export type Place = { band: string | null; field: string | null; lane: string | null };
/** `held`: the channel the ticket itself still names, when that is one that was retired (E-149) */
export type Placed = Ticket & Place & { stage: Stage; held?: string };
export type Org = { bands: readonly Band[]; fields: readonly FieldRow[]; retired?: readonly Retired[] };
/** what an asker may do: everything (the Navigator: an admin), or give its own Field's tickets to its own lanes (a Conductor) */
export type May = { all: boolean; field: string | null };
/** how many waiting tickets a page is given at each place */
export const WAITING_MOST = 50;

/** where a ticket is, read against the org as it stands: a band or Field that is gone is no place */
export function placeOf(t: Ticket, org: Org): Placed {
  const home = t.lane ? org.fields.find((f) => f.lanes.includes(t.lane!)) : undefined;
  if (home) return { ...t, stage: "lane", band: home.band, field: home.id };
  // E-149: a retired channel's tickets wait at the Field it left, and are its own again if it comes back
  const gone = t.lane ? org.retired?.find((r) => r.lane === t.lane) : undefined, left = gone && org.fields.find((x) => x.id === gone.field);
  if (left) return { ...t, stage: "field", band: left.band, field: left.id, lane: null, held: gone.lane };
  const f = org.fields.find((x) => x.id === t.field);
  if (f) return { ...t, stage: "field", band: f.band, field: f.id, lane: null };
  const b = org.bands.find((x) => x.id === t.band);
  return { ...t, stage: b ? "band" : "company", band: b?.id ?? null, field: null, lane: null };
}

/** where a send puts a ticket: {lane} | {field} | {band}, each "" to take it off that one and leave it where that one
 *  was, or {back: true}, one step up. What is still true is kept: a ticket given to its own lane's Field stays the lane's.
 *  Work in hand is not moved off its lane unless the asker is `sure`. */
export function sendTo(at: Placed, to: Record<string, unknown>, org: Org, may: May): Place {
  const was: Place = { band: at.band, field: at.field, lane: at.lane };
  const none = (v: unknown) => v === "" || v === null;
  let next: Place;
  if (to.back === true) next = at.lane ? { ...was, lane: null } : at.field ? { ...was, field: null } : { band: null, field: null, lane: null };
  else if (to.lane !== undefined) {
    const f = none(to.lane) ? null : org.fields.find((x) => x.lanes.includes(String(to.lane)));
    if (f === undefined) throw new Refused("No such channel with a harness.", 404);
    next = f ? { band: f.band, field: f.id, lane: String(to.lane) } : { ...was, lane: null };
  } else if (to.field !== undefined) {
    const f = none(to.field) ? null : org.fields.find((x) => x.id === to.field);
    if (f === undefined) throw new Refused("No such Field.", 404);
    next = f ? { band: f.band, field: f.id, lane: f.id === at.field ? at.lane : null } : { band: at.band, field: null, lane: null };
  } else if (to.band !== undefined) {
    const b = none(to.band) ? null : org.bands.find((x) => x.id === to.band);
    if (b === undefined) throw new Refused("No such band.", 404);
    next = b ? (b.id === at.band ? was : { band: b.id, field: null, lane: null }) : { band: null, field: null, lane: null };
  } else throw new Refused("Send {ticket, band | field | lane | back}.");
  if (!may.all && (!may.field || at.field !== may.field || next.field !== may.field))
    throw new Refused("A Conductor gives its own Field's tickets to its own Field's channels.", 403);
  if (next.lane !== at.lane) inHand(at.id, at.status, at.lane, to.sure === true);
  return next;
}
/** work in hand is not taken off its lane unless the asker is sure: a 409, which a page asks about */
function inHand(id: string, status: string, lane: string | null, sure: boolean) {
  if (lane && isWorking(status) && !sure) throw new Refused(`${id} is ${status} with the ${lane} channel. Moving it takes work in hand away from that channel.`, 409);
}

/** a place in words: Engineering > Platform > ops */
export const placeSaid = (p: Place, org: Org) =>
  [org.bands.find((b) => b.id === p.band)?.name, org.fields.find((f) => f.id === p.field)?.name, p.lane].filter(Boolean).join(" > ") || "MANIFOLD, in no band yet";

/** the whole chain: what waits at the company, at each band and at each Field, and how much each lane has */
export function chain(open: readonly Ticket[], org: Org, conductorOf: (field: FieldRow) => string | null = () => null) {
  const placed = open.map((t) => placeOf(t, org));
  const list = (ts: Placed[]) => ({ count: ts.length, tickets: ts.slice(0, WAITING_MOST) });
  return {
    company: list(placed.filter((p) => p.stage === "company")),
    bands: org.bands.map((b) => ({ id: b.id, name: b.name, waiting: list(placed.filter((p) => p.stage === "band" && p.band === b.id)),
      fields: org.fields.filter((f) => f.band === b.id).map((f) => ({ id: f.id, name: f.name, conductor: conductorOf(f),
        waiting: list(placed.filter((p) => p.stage === "field" && p.field === f.id)),
        lanes: f.lanes.map((l) => ({ lane: l, has: placed.filter((p) => p.lane === l).length })) })) })),
  };
}

type Issue = { id: number; status?: { name: string }; assigned_to?: { name: string } | null; custom_fields?: { id: number; name: string; value: string | null }[] };
/** A ticket's place written on the ticket, through the door, with a note that says who sent it where. */
export class Sends {
  private readonly call: Call;
  constructor(url: string, key: string, o: { as?: string | null; fetch?: typeof fetch } = {}) { this.call = doorCall(url, key, o); }

  async put(id: string, was: Place & { held?: string }, p: Place, note: string, sure = false): Promise<void> {
    const project = PROJECTS.find((x) => x.prefix === id.split("-")[0]);
    if (!TICKET_ID.test(id) || !project) throw new Refused("No such ticket.", 404);
    const { issues } = await this.call<{ issues: Issue[] }>("GET", `/issues.json?project_id=${project.ident}&status_id=open&cf_1=${encodeURIComponent(id)}&limit=5`);
    const found = issues.find((i) => i.custom_fields?.find((f) => f.name === "Ticket")?.value === id);
    if (!found) throw new Refused(`No open ticket ${id} here.`, 404);
    // the site's copy can be a minute old: the door says whose it is now
    const now = /^Lane (.+)$/.exec(found.assigned_to?.name ?? "")?.[1] ?? null;
    if (now !== (was.held ?? was.lane)) throw new Refused(`${id} has just gone to ${now ? `the ${now} channel` : "no channel"}: look again.`, 409);
    if (p.lane !== now && !was.held) inHand(id, found.status?.name ?? "", now, sure);
    const custom = (name: string) => found.custom_fields?.find((f) => f.name === name)?.id;
    const band = custom("Band"), field = custom("Field");
    if (band === undefined || field === undefined) throw new Refused("PRAXIS's tickets have no Band and Field yet: its replica needs this site's version (E-119).", 503);
    let user: number | "" = "";
    if (p.lane) {
      const { memberships } = await this.call<{ memberships: { user?: { id: number; name: string } }[] }>("GET", `/projects/${project.ident}/memberships.json?limit=100`);
      const u = memberships.find((m) => m.user?.name === `Lane ${p.lane}`)?.user;
      if (!u) throw new Refused(`The ${p.lane} channel takes no ${project.name} tickets.`, 409);
      user = u.id;
    }
    await this.call("PUT", `/issues/${found.id}.json`, { issue: { assigned_to_id: user, notes: note,
      custom_fields: [{ id: band, value: p.band ?? "" }, { id: field, value: p.field ?? "" }] } });
  }
}
