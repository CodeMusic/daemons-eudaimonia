// E-59: how the company is set up -- its Fields (the user, 2026-12-06: named for their essence, not a repo) and how many
// Navigators there are (one, the user, for now). An admin renames a Field and says what it works on; a Field's id and its
// lanes stay, so a rename breaks nothing. Every word DRAFT.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { type Accounts, Refused } from "./accounts.ts";
import { LANES } from "./redmine.ts";

type Lane = (typeof LANES)[number];
export const FIELDS: readonly { id: string; name: string; about: string; lanes: readonly Lane[] }[] = [
  { id: "field-1", name: "Worlds", about: "What people enter and play", lanes: ["game", "story", "audio", "art"] },
  { id: "field-2", name: "Companions", about: "What lives alongside people", lanes: ["app", "esp32", "pi-zero", "body"] },
  { id: "field-3", name: "Platform", about: "What everything else runs on", lanes: ["hub", "playground", "docs", "ops"] },
];

const NAME_MOST = 40, ABOUT_MOST = 400;
/** the Fields as an admin has named them, kept in a file beside the accounts; with none, as first named */
export class Fields {
  private readonly file: string | null;
  private said: Record<string, { name: string; about: string }> = {};
  constructor(file: string | null = null) {
    this.file = file;
    if (file) try {
      const v = JSON.parse(readFileSync(file, "utf8"));
      for (const { id } of FIELDS) if (typeof v?.[id]?.name === "string" && typeof v[id].about === "string") this.said[id] = { name: v[id].name, about: v[id].about };
    } catch { /* none renamed yet */ }
  }
  view() { return FIELDS.map((f) => ({ ...f, ...this.said[f.id] })); }
  set(b: Record<string, unknown>) {
    const line = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : ""), name = line(b.name), about = line(b.about);
    const all = this.view(), f = all.find((x) => x.id === b.field);
    if (!f) throw new Refused("No such Field.", 404);
    if (!name || name.length > NAME_MOST) throw new Refused(`A Field's name is 1 to ${NAME_MOST} letters.`);
    if (about.length > ABOUT_MOST) throw new Refused(`What it works on is ${ABOUT_MOST} letters at most.`);
    if (all.some((x) => x !== f && x.name.toLowerCase() === name.toLowerCase())) throw new Refused("Another Field has that name.", 409);
    const said = { ...this.said, [f.id]: { name, about } };
    if (this.file) {
      mkdirSync(dirname(this.file), { recursive: true });
      writeFileSync(this.file + ".new", JSON.stringify(said), { mode: 0o600 }); renameSync(this.file + ".new", this.file);
    }
    this.said = said;
    return this.view();
  }
}

/** how many Navigators: one for the whole company now; the others may come as more is automated and Bands are added */
export const NAVIGATOR_SCOPES = [
  { id: "one", name: "One for everything", ready: true },
  { id: "field", name: "One per Field", ready: false },
  { id: "band", name: "One per Band", ready: false },
] as const;

/** the company as it stands. The Navigator is the site's first open admin (the house's own person). */
export function company(accounts: Accounts, fields: Fields = new Fields()) {
  const holder = accounts.list().find((a) => a.kind === "person" && a.admin && !a.disabled) ?? null;
  return { fields: fields.view(),
           navigator: { scope: "one", scopes: NAVIGATOR_SCOPES, holder: holder && { id: holder.id, name: holder.name } } };
}

// E-95 (CEREMONIES, docs/superpowers/specs/2026-12-13-ceremonies-design.md section 7): who reports to whom, for the 1:1s.
// An engineer reports to its Field's Resolution Conductor, or to the Navigator: which, an admin says on THE COMPANY page.
// Until a Field has a Conductor its engineers report to the Navigator. A Conductor reports to the Navigator; the Navigator
// to the CEO, an empty step while one person is both (the user, now).
export const REPORTING = ["conductor", "navigator"] as const;
export type ReportTo = (typeof REPORTING)[number];
export class Reporting {
  private readonly file: string | null;
  private now: ReportTo = "conductor";
  constructor(file: string | null = null) {
    this.file = file;
    if (file) try { if (JSON.parse(readFileSync(file, "utf8"))?.engineers === "navigator") this.now = "navigator"; } catch { /* to the Conductor */ }
  }
  get engineers() { return this.now; }
  set(to: unknown): ReportTo {
    if (!(REPORTING as readonly unknown[]).includes(to)) throw new Refused("Send {reporting: conductor | navigator}.");
    if (this.file) {
      mkdirSync(dirname(this.file), { recursive: true });
      writeFileSync(this.file + ".new", JSON.stringify({ engineers: to }), { mode: 0o600 }); renameSync(this.file + ".new", this.file);
    }
    return (this.now = to as ReportTo);
  }
}

/** a reporting line: its report and manager (a lane, "navigator", "cadence" or "ceo"), and the 1:1s list's group for it */
export type Line = { report: string; manager: string; group: "CONDUCTORS" | "NAVIGATORS" | "CEO" };
/** every reporting line, as the roles stand and the setting says */
export function lines(roleOf: (lane: string) => string, engineers: ReportTo, cadence: number | null): Line[] {
  const out: Line[] = [];
  for (const f of FIELDS) {
    const conductor = f.lanes.find((l) => roleOf(l) === "resolution-conductor") ?? null;
    for (const l of f.lanes) {
      if (l === conductor) out.push({ report: l, manager: "navigator", group: "NAVIGATORS" });
      else if (engineers === "conductor" && conductor) out.push({ report: l, manager: conductor, group: "CONDUCTORS" });
      else out.push({ report: l, manager: "navigator", group: "NAVIGATORS" });
    }
  }
  if (cadence != null) out.push({ report: "cadence", manager: "navigator", group: "NAVIGATORS" });
  return out;   // the Navigator's line to the CEO is empty while one person is both
}
