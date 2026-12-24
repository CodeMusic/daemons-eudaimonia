// THE d-SUITE (the user, 2026-12-14): the launcher's tiles, worked out from apps.json for one viewer on one site. Pure: no
// page, no fetch, so the site's tests run it as it is (test/suite.test.ts). The panel is suite.js; DAEMONS' spec
// docs/superpowers/specs/2026-12-14-manifold-workspace-design.md, sections 0 and 7.

const RANK = { anyone: 0, member: 1, admin: 2 };

/** how far a viewer reaches: 0 anyone, 1 a member (signed in, not limited), 2 the admin */
export function rankOf(me) {
  const a = me?.account;
  if (!a || me.limited || a.level === "guest") return 0;   // E-127
  return a.admin ? 2 : 1;
}

/** where a row goes, from this site: its own path on the site it is from, else the whole address; null when it has none */
export function hrefOf(data, row, here) {
  if (!row.site || row.path == null) return null;
  if (row.site === here) return row.path;
  const base = data.sites?.[row.site];
  return base ? base + row.path : null;
}

/** a daemon's picture on this site: the site's own sprite door, or the front door's copy of the art */
export const faceOf = (face, here) => (here === "eudaimonia" ? `/sprite/${face.id}.png` : `/img/daemons/${face.img}.png`);

/**
 * The tiles, in the panel's order: the orb (PRAXIS) in the middle of the grid, the others around it in the file's order.
 * A tile the viewer may not open is locked: it leads to the sign-in instead, never to an error.
 */
export function tiles(data, me, here) {
  const rank = rankOf(me), signIn = here === "eudaimonia" ? "/" : (data.sites?.eudaimonia ?? "") + "/";
  const all = (data.apps ?? []).map((row) => {
    const locked = !row.soon && (RANK[row.who] ?? 0) > rank && !me?.guest?.includes(row.id);   // E-165: an area an admin opened
    const href = row.soon ? null : locked ? signIn : hrefOf(data, row, here);
    return { id: row.id, name: row.name, line: locked ? "sign in" : row.soon ? "soon" : row.line, face: faceOf(row.face, here),
             href, locked, soon: !!row.soon, orb: !!row.orb };
  });
  const orb = all.find((t) => t.orb), rest = all.filter((t) => !t.orb);
  if (!orb) return rest;
  const mid = Math.floor(rest.length / 2);
  return [...rest.slice(0, mid), orb, ...rest.slice(mid)];
}

/** the footer's links */
export const more = (data, here) => (data.more ?? []).map((m) => ({ name: m.name, href: hrefOf(data, m, here) })).filter((m) => m.href);
