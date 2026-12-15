// THE WORLD (the user, 2026-12-15: "use the map from the games"): the daemons travel in their own game's world. Their trips
// go to the towns of GAMUT, the mainland as the game's region map lays it out (daemons-companion server/data/regions.json,
// C-127), and DAEBOOK draws that map with each daemon where it is now. Only the mainland: THE MARGINS stay hidden until
// the game is cleared, there as here. A grid of map sections and their names only: no picture of the game's.
// Code picks a trip's town; a model only writes the words about it.
import { readFileSync } from "node:fs";

type Regions = { regions: { key: string; name: string; hidden_until: string | null; maps: { grid: string[][] }[];
                            sections: Record<string, { name: string; visited_flag: number | null }> }[] };

/** the mainland as DAEBOOK draws it: rows of cells, each a section id or null; each section's name, and whether it is a town */
export type WorldMap = { name: string; grid: (string | null)[][]; sections: Record<string, { name: string; town: boolean }> };

export function readWorld(json: unknown): WorldMap | null {
  const r = (json as Regions)?.regions?.find((x) => x.hidden_until === null && x.maps?.length === 1);
  if (!r) return null;
  const sections = Object.fromEntries(Object.entries(r.sections).map(([k, v]) => [k, { name: v.name, town: v.visited_flag !== null }]));
  const grid = r.maps[0].grid.map((row) => row.map((c) => (c in sections ? c : null)));
  return { name: r.name, grid, sections };
}
export function loadWorld(file: string): WorldMap | null {
  try { return readWorld(JSON.parse(readFileSync(file, "utf8"))); } catch { return null; }
}

/** the towns a daemon may travel to, in a steady order: places with a record in the save, never a route (two routes keep
 *  one, for the rest stop on them) */
export const towns = (w: WorldMap) => [...new Set(Object.values(w.sections).filter((s) => s.town && !/^ROUTE \d/.test(s.name)).map((s) => s.name))].sort();

/** a town for a trip, drawn by code (`rnd` in 0..1) */
export const pickTown = (w: WorldMap, rnd: () => number): string | null => {
  const t = towns(w);
  return t.length ? t[Math.min(t.length - 1, Math.floor(rnd() * t.length))] : null;
};

/** the section a place's name is, if it is on the map (a place a daemon invented before the map is not) */
export function sectionOf(w: WorldMap, place: string | null | undefined): string | null {
  const p = (place ?? "").trim().toUpperCase().replace(/\s+/g, " ");
  if (!p) return null;
  const hit = Object.entries(w.sections).find(([, s]) => s.name === p);
  return hit ? hit[0] : null;
}

type Trip = { lane: string; from: string; to: string; where: string | null; now?: "ahead" | "away" | "over" };

/** THE WORLD for DAEBOOK: the map, who is away where now, and how many trips each town has had. Dates for members only
 *  (time off is HR's: the public sees the place, as the posts already say it). */
export function worldView(w: WorldMap, trips: Trip[], member: boolean) {
  const here = trips.filter((t) => t.now === "away" && t.where).map((t) => ({
    lane: t.lane, place: t.where as string, section: sectionOf(w, t.where), ...(member ? { from: t.from, to: t.to } : {}),
  }));
  const visits: Record<string, number> = {};
  for (const t of trips) { const s = sectionOf(w, t.where); if (s && t.now !== "ahead") visits[s] = (visits[s] ?? 0) + 1; }
  return { name: w.name, grid: w.grid, sections: w.sections, here, visits };
}
