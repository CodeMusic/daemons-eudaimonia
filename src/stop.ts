// E-58: STOP, from THE DASHBOARD (DAEMONS' FRM/README.md, "STOP"). Two kinds of file, outside any model: ~/.daemons/STOP
// stops everything, ~/.daemons/STOP-<lane> one lane. THE METRONOME reads them before it wakes a lane, and a woken lane
// before every commit and push; a session already running finishes its step and ends. They mean something only on the
// machine THE METRONOME runs on, so a site anywhere else offers no button rather than one that stops nothing.
// E-38: the site reads them too, before an agent acts in a tenancy, with one more kind that means something wherever the
// site runs: ~/.daemons/STOP-tenancy-<PREFIX> stops every agent in that tenancy.
import { existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Refused } from "./accounts.ts";
import { LANES } from "./redmine.ts";

export type Stopped = { all: string | null; lanes: Record<string, string>; tenancies: Record<string, string> };   // since when
const TENANCY = /^[A-Z][A-Z0-9]{0,9}$/;

export class Stops {
  private dir: string;
  constructor(dir: string) { this.dir = dir; }

  /** whether THE METRONOME runs on this machine */
  get here() { return existsSync(join(this.dir, "metronome")); }

  private file(which: string) {
    if (which === "all") return join(this.dir, "STOP");
    if (which.startsWith("tenancy:")) {
      const p = which.slice(8);
      if (!TENANCY.test(p)) throw new Refused("A tenancy's STOP names its prefix.");
      return join(this.dir, `STOP-tenancy-${p}`);
    }
    if (!(LANES as readonly string[]).includes(which)) throw new Refused("STOP is for everything (all) or one channel.");
    return join(this.dir, `STOP-${which}`);
  }

  private since(which: string): string | null {
    try { return statSync(this.file(which)).mtime.toISOString(); } catch { return null; }
  }

  view(): Stopped {
    const lanes: Record<string, string> = {};
    for (const l of LANES) { const at = this.since(l); if (at) lanes[l] = at; }
    const tenancies: Record<string, string> = {};
    try {
      for (const f of readdirSync(this.dir)) if (f.startsWith("STOP-tenancy-")) { const p = f.slice(13); const at = TENANCY.test(p) && this.since(`tenancy:${p}`); if (at) tenancies[p] = at; }
    } catch { /* no folder: nothing stopped */ }
    return { all: this.since("all"), lanes, tenancies };
  }

  /** E-38: why this actor may not act in this tenancy now, or null: STOP for the site, for its lane, or for the tenancy */
  halted(actor: string, tenancy: string): string | null {
    if (this.since("all")) return "STOP is on for everything.";   // DRAFT
    const lane = actor.startsWith("agent:") ? actor.slice(6) : "";
    if ((LANES as readonly string[]).includes(lane) && this.since(lane)) return `STOP is on for ${lane}.`;
    if (TENANCY.test(tenancy) && this.since(`tenancy:${tenancy}`)) return `STOP is on for ${tenancy}-.`;
    return null;
  }

  set(which: unknown, on: unknown, who: string): Stopped {
    if (typeof which !== "string" || typeof on !== "boolean") throw new Refused("Send {which: all, a lane or tenancy:PREFIX, on: true | false}.");
    // a tenancy's STOP is read by this site wherever it runs; the others mean something only where THE METRONOME does
    if (!which.startsWith("tenancy:") && !this.here) throw new Refused("THE METRONOME doesn't run on this machine, so nothing here would stop.", 409);
    if (which.startsWith("tenancy:")) mkdirSync(this.dir, { recursive: true });
    const f = this.file(which);
    if (!on) rmSync(f, { force: true });
    else if (!existsSync(f)) writeFileSync(f, `${who}, on THE DASHBOARD\n`);
    return this.view();
  }
}
