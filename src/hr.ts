// E-65: HR (DAEMONS' FRM/COMPANY.md, section 8) -- the company of daemons as people read it: PEOPLE, a profile for each
// daemon; FIELDS, the org; FEED, what was accomplished; and an admin's SETTINGS. Read off the company log and the
// releases, and kept nowhere but its settings. Profiles, the org and the feed are for anyone: what is private in the log
// (pay, reviews, 1:1s, time off, a rung's rulings and reasons) goes to a signed-in admin alone. Nothing acts on the
// settings yet: payday (T-782), the reviews (T-783) and the letters' cap will read them. Every word DRAFT.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { Refused } from "./accounts.ts";
import { Fields } from "./company.ts";
import type { CompanyLog, Entry } from "./company_log.ts";

export const SALARIED = ["engineer", "resolution-conductor", "cadence-conductor", "navigator"] as const;
export type Settings = { year: number; letters: number; raise: number; salaries: Record<(typeof SALARIED)[number], number> };
const FIRST: Settings = { year: 4, letters: 5, raise: 5, salaries: { engineer: 50, "resolution-conductor": 65, "cadence-conductor": 65, navigator: 80 } };
/** each dial's least and most: Revolutions in a daemon's year, letters a week to the user, a raise's step in per cent, staters a week */
export const DIALS = { year: [1, 12], letters: [0, 50], raise: [5, 10], salary: [0, 1000] } as const;
const whole = (v: unknown, [least, most]: readonly [number, number]) => typeof v === "number" && Number.isInteger(v) && v >= least && v <= most;

export class HrSettings {
  private readonly file: string;
  constructor(file: string) { this.file = file; }
  view(): Settings {
    let v: Partial<Settings> = {};
    try { v = JSON.parse(readFileSync(this.file, "utf8")) ?? {}; } catch { /* the first ones */ }
    const dial = (k: "year" | "letters" | "raise") => (whole(v[k], DIALS[k]) ? v[k]! : FIRST[k]);
    return { year: dial("year"), letters: dial("letters"), raise: dial("raise"),
             salaries: Object.fromEntries(SALARIED.map((r) => [r, whole(v.salaries?.[r], DIALS.salary) ? v.salaries![r] : FIRST.salaries[r]])) as Settings["salaries"] };
  }
  /** one dial, {dial: year | letters | raise | salary, role?, to} */
  set(b: Record<string, unknown>): Settings {
    const v = this.view(), d = b.dial as keyof typeof DIALS;
    if (typeof d !== "string" || !Object.hasOwn(DIALS, d)) throw new Refused("A dial is year, letters, raise or salary.");
    if (!whole(b.to, DIALS[d])) throw new Refused(`That goes from ${DIALS[d][0]} to ${DIALS[d][1]}.`);
    if (d === "salary") {
      const r = SALARIED.find((x) => x === b.role);
      if (!r) throw new Refused("No such role.");
      v.salaries[r] = b.to as number;
    } else v[d] = b.to as number;
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(this.file + ".new", JSON.stringify(v), { mode: 0o600 }); renameSync(this.file + ".new", this.file);
    return v;
  }
}

export type Feed = { at: string; lane: string | null; what: string };
const str = (v: unknown) => (typeof v === "string" ? v : "");
const FEED_MOST = 60;

/** what anyone may read of one entry, or null: good news only. A rung refused, suspended or taken back is between the daemon and the user. */
function told(e: Entry): Feed[] {
  const lane = str(e.fields.lane), when = (to: string) => e.history.filter((h) => h.to === to).map((h) => h.at);
  if (e.kind === "RUNG") {
    // granted as it was made has no step of its own
    const at = when("granted")[0] ?? (["granted", "used", "kept"].includes(e.state ?? "") ? e.at : null);
    return at && ["granted", "used", "kept"].includes(e.state ?? "") ? [{ at, lane, what: `earned a rung: ${str(e.fields.rung).replace(/-/g, " ")}` }] : [];
  }
  if (e.kind === "FEAT" && e.state === "confirmed") return [{ at: when("confirmed").at(-1) ?? e.at, lane, what: `did a feat: ${e.title}` }];
  return [];
}

export class Hr {
  private readonly o: { log: CompanyLog; settings: HrSettings; fields?: Fields; releases: () => { name: string; date: string | null; sealed: boolean }[] };
  constructor(o: { log: CompanyLog; settings: HrSettings; fields?: Fields; releases: () => { name: string; date: string | null; sealed: boolean }[] }) { this.o = o; }
  get settings() { return this.o.settings; }

  view(admin: boolean) {
    const v = this.o.log.view("user"), of = (lane: string, kind: string) => v.entries.filter((e) => e.kind === kind && e.fields.lane === lane);
    const words = (es: Entry[]) => es.map((e) => ({ at: e.at, words: str(e.fields.words), state: e.state })).sort((a, b) => b.at.localeCompare(a.at));
    const people = v.daemons.map((d) => ({
      lane: d.lane, role: d.role, field: d.field, shift: d.shift,
      rungs: d.rungs.filter((r) => r.held).map((r) => r.rung),
      feats: of(d.lane, "FEAT").filter((e) => e.state === "confirmed").map((e) => e.title),
      private: !admin ? null : {
        reviews: words(of(d.lane, "REVIEW")), selfReviews: words(of(d.lane, "SELFREVIEW")),
        oneOnOnes: v.entries.filter((e) => e.kind === "ONEONE" && (e.fields.lane === d.lane || e.fields.with === d.lane))
          .map((e) => ({ at: e.at, with: e.fields.lane === d.lane ? str(e.fields.with) : str(e.fields.lane), words: str(e.fields.words) })),
        // what it has: paid in, less what it spent (PR 30)
        staters: of(d.lane, "PAY").reduce((n, e) => n + (Number(e.fields.staters) || 0), 0) - of(d.lane, "SPEND").reduce((n, e) => n + (Number(e.fields.staters) || 0), 0),
      },
    }));
    const fields = (this.o.fields ?? new Fields()).view().map((f) => ({ ...f, conductor: people.find((p) => p.field === f.id && p.role === "resolution-conductor")?.lane ?? null }));
    const released = this.o.releases().filter((r) => r.date && !r.sealed).map((r): Feed => ({ at: r.date!, lane: null, what: `${r.name} was released` }));
    const feed = [...v.entries.flatMap(told), ...released].sort((a, b) => b.at.localeCompare(a.at)).slice(0, FEED_MOST);
    return { people, fields, cadence: v.cadence, feed, settings: admin ? this.o.settings.view() : null, dials: admin ? DIALS : null };
  }
}
