// Opening a ticket a letter proposed (C-763), on the user's click alone: DAEMONS' tools/tickets.py, as the daemon's own lane.
// $FIELDS_TICKETS says where that is, or ~/Projects/DAEMONS/tools/tickets.py.
import { execFile } from "node:child_process";
import { Refused } from "./letters.ts";

/** open one: a lane, a title, and today -> its id */
export type Opens = (lane: string, title: string) => Promise<string>;

const PROJECT: Record<string, string> = { app: "companion", hub: "companion", esp32: "companion", "pi-zero": "companion", playground: "eudaimonia", body: "embodied" };

export function argsOf(lane: string, title: string, day: string): string[] {
  return ["new", `--lane=${lane}`, `--project=${PROJECT[lane] ?? "daemons"}`, `--title=${title.replace(/\s+/g, " ").replaceAll("|", "/").trim()}`, `--from=the user, ${day}, by D-Mail`];
}

export function opener(script: string, python = "python3"): Opens {
  return (lane, title) => new Promise((yes, no) => execFile(python, [script, ...argsOf(lane, title, new Date().toLocaleDateString("en-CA"))], { timeout: 60_000 }, (err, out) => {
    const id = /^([TCEB]-\d+): opened/m.exec(out)?.[1];
    if (id) yes(id); else no(new Refused(err && !err.killed ? "The ticket could not be opened." : "Opening the ticket took too long: look in Redmine before trying again.", 502));
  }));
}
