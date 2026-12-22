// WHO HOLDS WHICH DAEMON (E-155; the user, 2026-12-21: "a conductor is also an individual contributor"). A daemon works in one
// channel and holds one place at most: a Conductor's, of its channel's Field, or a Navigator's, of its channel's band. The
// Cadence Conductor is the one place with no channel (T-777). Every picker greys a daemon held anywhere else and says where
// when the pointer rests on it; the server refuses the same pick. Plain, with no page in it: the page and the server both read
// it. `org` is THE ORG as /api/company gives it. DRAFT

/** every daemon held, and where: { lane: { lane, band, field, where, temp, gone } | null, places: [{ kind, band, field, name }] } */
/** @param {any} org @returns {Map<number, any>} */
export function holdings(org) {
  const out = new Map(), at = (d) => { if (!out.has(d)) out.set(d, { lane: null, places: [] }); return out.get(d); };
  for (const b of org?.bands ?? []) {
    for (const h of b.navigators?.holders ?? []) if (h.daemon != null) at(h.daemon).places.push({ kind: "navigator", band: b.id, name: b.name });
    for (const f of b.fields) {
      for (const h of f.conductors?.holders ?? []) if (h.daemon != null) at(h.daemon).places.push({ kind: "conductor", band: b.id, field: f.id, name: f.name });
      for (const l of f.lanes) if (l.daemon != null) at(l.daemon).lane = { lane: l.lane, band: b.id, field: f.id, where: `${b.name} > ${f.name}`, temp: !!l.temp, gone: false };
    }
  }
  // a removed channel keeps its daemon, so that bringing it back brings it whole
  for (const r of org?.retired ?? []) if (r.daemon != null && !out.get(r.daemon)?.lane) at(r.daemon).lane = { lane: r.lane, band: null, field: r.field, where: "", temp: false, gone: true };
  if (org?.cadence != null) at(org.cadence).places.push({ kind: "cadence", name: "" });
  return out;
}

/** where a daemon is, as it follows its name: "in the art channel (Design > Worlds), and Conductor of Worlds" */
export function where(h) {
  const l = h.lane;
  return [l && (l.gone ? `kept by the ${l.lane} channel, which was removed` : `${l.temp ? "standing in, in" : "in"} the ${l.lane} channel (${l.where})`),
    ...h.places.map((p) => (p.kind === "navigator" ? `Navigator of ${p.name}` : p.kind === "conductor" ? `Conductor of ${p.name}` : "the Cadence Conductor"))].filter(Boolean).join(", and ");
}
/** the same, begun as a sentence, for a hover */
export const said = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const laneAt = (org, lane) => {
  for (const b of org?.bands ?? []) for (const f of b.fields) if (f.lanes.some((l) => l.lane === lane)) return { band: b.id, field: f.id };
  return null;
};

/** a channel's picker: every daemon that may not go in it, and why. Its own daemon may, and so may one whose only place is a
 *  Conductor's of its Field or a Navigator's of its band (that place then works from this channel) */
/** @param {any} org @param {string} lane @returns {Map<number, string>} */
export function forChannel(org, lane) {
  const mine = laneAt(org, lane), out = new Map();
  const reach = (p) => !!mine && ((p.kind === "conductor" && p.field === mine.field) || (p.kind === "navigator" && p.band === mine.band));
  for (const [d, h] of holdings(org)) {
    if (h.lane?.lane === lane && !h.lane.gone) continue;
    if (h.lane || !h.places.every(reach)) out.set(d, where(h));
  }
  return out;
}

/** a Navigator's picker (`band`) or a Conductor's (`field`); `was`: who holds that place now. `blocked`: every daemon that may not
 *  hold it, and why. `needs(d)`: it has no channel yet, so one is planned for it, in that Field or a Field of that band. `mine`:
 *  the daemons of its own channels that may hold it, shown first */
/** @param {any} org @param {{ band?: string | null, field?: string | null, was?: any }} at
 *  @returns {{ blocked: Map<number, string>, needs: (d: number) => boolean, mine: number[] }} */
export function forPlace(org, { band = null, field = null, was = null }) {
  const all = holdings(org), out = new Map(), reach = (l) => !l.gone && (field ? l.field === field : l.band === band);
  for (const [d, h] of all) {
    if (d === was) continue;
    if (h.places.length || (h.lane && !reach(h.lane))) out.set(d, where(h));
  }
  const mine = [...all].filter(([d, h]) => !out.has(d) && h.lane && reach(h.lane)).map(([d]) => d);
  return { blocked: out, needs: (d) => { const l = all.get(d)?.lane; return !l || l.gone; }, mine };
}

/** the Cadence Conductor's picker: it has no channel, so a daemon in one, or in any other place, may not hold it */
/** @param {any} org @returns {Map<number, string>} */
export function forCadence(org) {
  const out = new Map();
  for (const [d, h] of holdings(org)) if (d !== org?.cadence && (h.lane || h.places.some((p) => p.kind !== "cadence"))) out.set(d, where(h));
  return out;
}
