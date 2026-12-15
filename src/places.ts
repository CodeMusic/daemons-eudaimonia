// THE MAP (DAEBOOK, the user 2026-12-14: "the map should be the map from the game, or at least based on it"): the game's
// own region map as its layout files lay it out -- a grid of map sections, each named as DAEMONS names it -- read from the
// companion's server/data/regions.json (C-127). No art of the game's: the app draws the grid in its own style. A region
// the game hides until later (THE MARGINS, until the game is cleared) is not shown. Trips go to its towns, and a post's
// place is pinned on it when its words name one. Every word DRAFT.
import { existsSync, readFileSync } from "node:fs";

export type SectionKind = "town" | "route" | "place";
export type Section = { id: string; name: string; kind: SectionKind };
export type Region = { key: string; name: string; maps: (string | null)[][][] };
export type Raw = { regions?: { key: string; name: string; hidden_until: string | null; sections?: Record<string, { name: string; visited_flag: number | null }>;
                         maps: { grid: string[][] }[] }[] };

const kindOf = (name: string, flag: number | null): SectionKind => (/^ROUTE \d/.test(name) ? "route" : flag != null ? "town" : "place");
const plain = (s: string) => s.toUpperCase().replace(/[^A-Z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

export class Places {
  readonly regions: Region[];
  readonly sections: Record<string, Section>;
  constructor(raw: Raw | null) {
    const shown = (raw?.regions ?? []).filter((r) => !r.hidden_until);
    this.sections = {};
    for (const r of shown) for (const [id, s] of Object.entries(r.sections ?? {})) this.sections[id] = { id, name: s.name, kind: kindOf(s.name, s.visited_flag) };
    this.regions = shown.map((r) => ({ key: r.key, name: r.name,
      maps: r.maps.map((m) => m.grid.map((row) => row.map((c) => (this.sections[c] ? c : null)))) }));
  }
  static read(file: string): Places {
    try { return new Places(existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) as Raw : null); } catch { return new Places(null); }
  }
  /** the towns a trip may go to, by name, each once */
  towns(): string[] { return [...new Set(Object.values(this.sections).filter((s) => s.kind === "town").map((s) => s.name))]; }
  /** the section a place's words name: its whole name, or its name without CITY / TOWN / IS. (a town before a route) */
  match(words: string | null | undefined): Section | null {
    if (!words) return null;
    const w = ` ${plain(words)} `;
    const all = Object.values(this.sections).sort((a, b) => (a.kind === "town" ? 0 : 1) - (b.kind === "town" ? 0 : 1) || b.name.length - a.name.length);
    for (const s of all) if (w.includes(` ${plain(s.name)} `)) return s;
    for (const s of all) {
      if (s.kind === "route") continue;
      const core = plain(s.name).replace(/ (CITY|TOWN|IS|ISLAND|PLATEAU)$/, "");
      if (core.length >= 4 && w.includes(` ${core} `)) return s;
    }
    return null;
  }
  /** the map as the app draws it */
  view() { return { regions: this.regions, sections: this.sections }; }
}
