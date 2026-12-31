// T-782: PAYDAY (DAEMONS' FRM/COMPANY.md, section 7) -- at a cycle's end each lane's daemon is paid, in staters, its role's
// weekly salary (HR's SETTINGS) times the cycle's weeks. Code and never a model, and nobody can ask for it: the site looks
// every hour, and a cycle once paid is never paid again. The cycles are DAEMONS' tools/company.py's. Not yet paid, having
// nowhere to be written yet: overtime (T-780) and a feat's bonus.
import { execFile } from "node:child_process";
import type { CompanyLog } from "./company_log.ts";
import type { HrSettings } from "./hr.ts";
import { retiredNow } from "./company.ts";
import { LANES } from "./redmine.ts";

export type Cycle = { name: string; weeks: number; end: string };
/** the first cycle that is paid (the user, 2026-12-21, T-782); null pays nobody */
export const PAID_FROM: string | null = "R1C2F";

export function ended(daemons: string, from: string): Promise<Cycle[]> {
  return new Promise((done, no) => execFile("python3", ["tools/company.py", "ended", from], { cwd: daemons, timeout: 30_000 }, (e, out) => {
    try { if (e) throw e; done(JSON.parse(out)); } catch (x) { no(x); }
  }));
}

/** pays what is owed for these cycles; how many were paid now. `joined`: when a channel's daemon came, or null while it has
 *  none: a new channel is not paid for the cycles that ended before it. */
export function payday(log: CompanyLog, settings: HrSettings, cycles: Cycle[], joined: (lane: string) => string | null): number {
  const { salaries } = settings.view();
  let n = 0;
  for (const c of cycles) for (const l of LANES) if ((joined(l) ?? "9999").slice(0, 10) <= c.end && !log.temp(l) && !retiredNow(l) && log.pay(l, salaries[log.paidAs(l)] * c.weeks, `salary ${c.name}`)) n++;
  return n;
}
