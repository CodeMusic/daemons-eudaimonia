// E-131 (the user, 2026-12-17 and 18): who is building a Campaign or a Quest. The whole MANIFOLD as it stands, and each
// Challenge where it rests in it: with a daemon, in a Field, in a band, or not yet in any. web/form.js draws it. Every word DRAFT.
import type { Band, FieldRow } from "./company.ts";
import { isSetAside, isWorking, type Ticket } from "./redmine.ts";
import { placeOf } from "./routing.ts";

export type Seat = { lane: string; name: string; sprite: number | null; role: string };
export type Piece = { id: string; title: string; status: string; state: "done" | "work" | "next"; band: string | null; field: string | null; lane: string | null; closed: string | null };
type Org = { bands: readonly Band[]; fields: readonly FieldRow[] };

/** the Challenges of a Campaign or a Quest, each where it is; the same ones its progress counts */
export const pieces = (its: readonly Ticket[], org: Org): Piece[] =>
  its.filter((t) => !isSetAside(t.status) && t.counts !== false).map((t) => {
    const { band, field, lane } = placeOf(t, org);
    return { id: t.id, title: t.title, status: t.status, state: t.closed ? "done" : isWorking(t.status) ? "work" : "next", band, field, lane, closed: t.closed ?? null };
  });

/** the bands, their Fields, and who sits in each; a Field's Conductor is named, and is one of its seats */
export const seats = (org: Org, conductorOf: (f: FieldRow) => string | null, seat: (lane: string) => Seat) =>
  org.bands.map((b) => ({ id: b.id, name: b.name, icon: b.icon, fields: org.fields.filter((f) => f.band === b.id)
    .map((f) => ({ id: f.id, name: f.name, icon: f.icon, about: f.about, hue: org.fields.indexOf(f), conductor: conductorOf(f), seats: f.lanes.map(seat) })) }));
