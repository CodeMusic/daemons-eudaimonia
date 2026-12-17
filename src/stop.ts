// E-58: STOP, from THE DASHBOARD (DAEMONS' FRM/README.md, "STOP"). Two kinds of file, outside any model: ~/.daemons/STOP
// stops everything, ~/.daemons/STOP-<lane> one lane. THE METRONOME reads them before it wakes a lane, and a woken lane
// before every commit and push; a session already running finishes its step and ends. They mean something only on the
// machine THE METRONOME runs on, so a site anywhere else offers no button rather than one that stops nothing.
import { existsSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Refused } from "./accounts.ts";
import { LANES } from "./redmine.ts";

export type Stopped = { all: string | null; lanes: Record<string, string> };   // since when, by lane

export class Stops {
  private dir: string;
  constructor(dir: string) { this.dir = dir; }

  /** whether THE METRONOME runs on this machine */
  get here() { return existsSync(join(this.dir, "metronome")); }

  private file(which: string) {
    if (which === "all") return join(this.dir, "STOP");
    if (!(LANES as readonly string[]).includes(which)) throw new Refused("STOP is for everything (all) or one channel.");
    return join(this.dir, `STOP-${which}`);
  }

  private since(which: string): string | null {
    try { return statSync(this.file(which)).mtime.toISOString(); } catch { return null; }
  }

  view(): Stopped {
    const lanes: Record<string, string> = {};
    for (const l of LANES) { const at = this.since(l); if (at) lanes[l] = at; }
    return { all: this.since("all"), lanes };
  }

  set(which: unknown, on: unknown, who: string): Stopped {
    if (!this.here) throw new Refused("THE METRONOME doesn't run on this machine, so nothing here would stop.", 409);
    if (typeof which !== "string" || typeof on !== "boolean") throw new Refused("Send {which: all or a lane, on: true | false}.");
    const f = this.file(which);
    if (!on) rmSync(f, { force: true });
    else if (!existsSync(f)) writeFileSync(f, `${who}, on THE DASHBOARD\n`);
    return this.view();
  }
}
