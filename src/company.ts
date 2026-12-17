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

// THE ORG (the user, 2026-12-17): MANIFOLD (the company) > BAND (a division) > FIELD (a long-standing team within one
// band) > LANE (a daemon and its work harness). Bands and Fields are added, renamed, described and removed here; a lane
// is moved between Fields, described, and linked to its session. A lane with a harness (LANES: a Redmine user and key)
// is never removed here and is always in exactly one Field; a lane PLANNED has a name and no harness yet. Every word DRAFT.
export const BANDS: readonly { id: string; name: string; about: string }[] = [
  { id: "band-1", name: "Engineering", about: "What is built and kept running" },
  { id: "band-2", name: "Design", about: "How it looks, sounds and reads" },
  { id: "band-3", name: "Product", about: "Specs taken from the user and turned into tickets" },
];
export type Band = { id: string; name: string; about: string };
export type Planned = { lane: string; about: string };
export type FieldRow = { id: string; name: string; about: string; band: string; lanes: string[]; planned: Planned[] };
export type LaneNote = { about: string; session: string };
type State = { bands: Band[]; fields: FieldRow[]; notes: Record<string, LaneNote> };

const NAME_MOST = 40, ABOUT_MOST = 400, BANDS_MOST = 12, FIELDS_MOST = 40, PLANNED_MOST = 40;
/** a session's page on claude.ai, and nothing else: the link a lane's card opens */
export const SESSION_LINK = /^https:\/\/claude\.ai\/code\/[A-Za-z0-9_\-/]{1,160}$/;
const line = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");
const seed = (): State => ({ bands: BANDS.map((b) => ({ ...b })), fields: FIELDS.map((f) => ({ id: f.id, name: f.name, about: f.about, band: "band-1", lanes: [...f.lanes], planned: [] })), notes: {} });
const nextId = (kind: "band" | "field", ids: string[]) => `${kind}-${Math.max(0, ...ids.map((x) => Number(/-(\d+)$/.exec(x)?.[1] ?? 0))) + 1}`;

/** what was kept, made whole: every harnessed lane in exactly one Field, every Field in a band that is there */
function whole(v: unknown): State {
  const s = seed(), o = (v ?? {}) as Record<string, unknown>;
  if (o.v !== 2) {   // E-59's file: { "field-1": { name, about } }
    for (const f of s.fields) { const k = (o as Record<string, { name?: unknown; about?: unknown }>)[f.id]; if (Object.hasOwn(o, f.id) && typeof k?.name === "string" && typeof k.about === "string") { f.name = k.name; f.about = k.about; } }
    return s;
  }
  const bands: Band[] = [], fields: FieldRow[] = [], seen = new Set<string>(), known = new Set<string>(LANES);
  for (const b of Array.isArray(o.bands) ? o.bands as Band[] : []) if (/^band-\d{1,4}$/.test(b?.id) && line(b.name) && !bands.some((x) => x.id === b.id)) bands.push({ id: b.id, name: line(b.name).slice(0, NAME_MOST), about: line(b.about).slice(0, ABOUT_MOST) });
  if (!bands.length) bands.push({ ...BANDS[0] });
  for (const f of Array.isArray(o.fields) ? o.fields as FieldRow[] : []) {
    if (!/^field-\d{1,4}$/.test(f?.id) || !line(f.name) || fields.some((x) => x.id === f.id)) continue;
    const lanes = (Array.isArray(f.lanes) ? f.lanes : []).filter((l) => known.has(l) && !seen.has(l) && (seen.add(l), true));
    const planned = (Array.isArray(f.planned) ? f.planned : []).filter((p) => /^[a-z][a-z0-9-]{0,19}$/.test(p?.lane) && !known.has(p.lane)).map((p) => ({ lane: p.lane, about: line(p.about).slice(0, ABOUT_MOST) }));
    fields.push({ id: f.id, name: line(f.name).slice(0, NAME_MOST), about: line(f.about).slice(0, ABOUT_MOST), band: bands.some((b) => b.id === f.band) ? f.band : bands[0].id, lanes, planned });
  }
  // a harnessed lane the file lost goes back where it was first, or to the first Field: it is never in none
  for (const l of LANES) if (!seen.has(l)) {
    const home = FIELDS.find((f) => (f.lanes as readonly string[]).includes(l))!;
    let f = fields.find((x) => x.id === home.id) ?? fields[0];
    if (!f) { f = { id: home.id, name: home.name, about: home.about, band: bands[0].id, lanes: [], planned: [] }; fields.push(f); }
    f.lanes.push(l);
  }
  const notes: Record<string, LaneNote> = {};
  for (const [l, n] of Object.entries((o.notes ?? {}) as Record<string, LaneNote>)) if (/^[a-z][a-z0-9-]{0,19}$/.test(l) && n) notes[l] = { about: line(n.about).slice(0, ABOUT_MOST), session: SESSION_LINK.test(String(n.session)) ? String(n.session) : "" };
  return { bands, fields, notes };
}

/** THE ORG, kept in a file beside the accounts; with none, as first named. (Named Fields since E-59: every reader of its
 *  view() still reads the Fields, each now with its band.) */
export class Fields {
  private readonly file: string | null;
  private s: State = seed();
  constructor(file: string | null = null) {
    this.file = file;
    if (file) try { this.s = whole(JSON.parse(readFileSync(file, "utf8"))); } catch { /* none kept yet */ }
  }
  private keep(s: State) {
    if (this.file) {
      mkdirSync(dirname(this.file), { recursive: true });
      writeFileSync(this.file + ".new", JSON.stringify({ v: 2, ...s }), { mode: 0o600 }); renameSync(this.file + ".new", this.file);
    }
    this.s = s;
  }
  /** the Fields, as every reader since E-59 takes them (id, name, about, lanes), each with its band and its planned lanes */
  view(): FieldRow[] { return this.s.fields.map((f) => ({ ...f, lanes: [...f.lanes], planned: f.planned.map((p) => ({ ...p })) })); }
  bands(): (Band & { fields: number })[] { return this.s.bands.map((b) => ({ ...b, fields: this.s.fields.filter((f) => f.band === b.id).length })); }
  note(lane: string): LaneNote { const n = this.s.notes[lane]; return { about: n?.about ?? "", session: n?.session ?? "" }; }
  /** E-59's own call, kept: a Field renamed and described */
  set(b: Record<string, unknown>) { return this.act({ ...b, do: "field-edit" }); }

  private named(what: string, b: Record<string, unknown>, others: { name: string }[]) {
    const name = line(b.name), about = line(b.about);
    if (!name || name.length > NAME_MOST) throw new Refused(`A ${what}'s name is 1 to ${NAME_MOST} letters.`);
    if (about.length > ABOUT_MOST) throw new Refused(`What it works on is ${ABOUT_MOST} letters at most.`);
    if (others.some((x) => x.name.toLowerCase() === name.toLowerCase())) throw new Refused(`Another ${what} has that name.`, 409);
    return { name, about };
  }
  /** one change to the org: {do: band-add | band-edit | band-remove | field-add | field-edit | field-remove | lane-move |
   *  lane-edit | lane-add | lane-remove, ...}. Returns the Fields, as set() always did. */
  act(b: Record<string, unknown>): FieldRow[] {
    const s: State = { bands: this.s.bands.map((x) => ({ ...x })), fields: this.view(), notes: { ...this.s.notes } };
    const band = (id: unknown) => { const x = s.bands.find((k) => k.id === id); if (!x) throw new Refused("No such band.", 404); return x; };
    const field = (id: unknown) => { const x = s.fields.find((k) => k.id === id); if (!x) throw new Refused("No such Field.", 404); return x; };
    const everyLane = () => s.fields.flatMap((f) => [...f.lanes, ...f.planned.map((p) => p.lane)]);
    switch (b.do) {
      case "band-add": {
        if (s.bands.length >= BANDS_MOST) throw new Refused(`A company has ${BANDS_MOST} bands at most.`, 409);
        s.bands.push({ id: nextId("band", s.bands.map((x) => x.id)), ...this.named("band", b, s.bands) }); break;
      }
      case "band-edit": { const x = band(b.band); Object.assign(x, this.named("band", b, s.bands.filter((k) => k !== x))); break; }
      case "band-remove": {
        const x = band(b.band);
        if (s.fields.some((f) => f.band === x.id)) throw new Refused(`${x.name} still has Fields: move or remove them first.`, 409);
        if (s.bands.length === 1) throw new Refused("A company keeps one band at least.", 409);
        s.bands = s.bands.filter((k) => k !== x); break;
      }
      case "field-add": {
        if (s.fields.length >= FIELDS_MOST) throw new Refused(`A company has ${FIELDS_MOST} Fields at most.`, 409);
        s.fields.push({ id: nextId("field", s.fields.map((x) => x.id)), ...this.named("Field", b, s.fields), band: band(b.band).id, lanes: [], planned: [] }); break;
      }
      case "field-edit": {
        const x = field(b.field);
        Object.assign(x, this.named("Field", b, s.fields.filter((k) => k !== x)));
        if (b.band !== undefined) x.band = band(b.band).id;
        break;
      }
      case "field-remove": {
        const x = field(b.field);
        if (x.lanes.length || x.planned.length) throw new Refused(`${x.name} still has lanes: move them to another Field first.`, 409);
        s.fields = s.fields.filter((k) => k !== x); break;
      }
      case "lane-move": {
        const to = field(b.field), l = String(b.lane), from = s.fields.find((f) => f.lanes.includes(l) || f.planned.some((p) => p.lane === l));
        if (!from) throw new Refused("No such lane.", 404);
        if (from === to) break;
        if (from.lanes.includes(l)) { from.lanes = from.lanes.filter((k) => k !== l); to.lanes.push(l); }
        else { const p = from.planned.find((k) => k.lane === l)!; from.planned = from.planned.filter((k) => k !== p); to.planned.push(p); }
        break;
      }
      case "lane-edit": {
        const l = String(b.lane), about = line(b.about), session = line(b.session);
        if (!everyLane().includes(l)) throw new Refused("No such lane.", 404);
        if (about.length > ABOUT_MOST) throw new Refused(`What it works on is ${ABOUT_MOST} letters at most.`);
        if (session && !SESSION_LINK.test(session)) throw new Refused("A session's link begins https://claude.ai/code/ .");
        const p = s.fields.flatMap((f) => f.planned).find((k) => k.lane === l);
        if (p) p.about = about;
        s.notes[l] = { about, session }; break;
      }
      case "lane-add": {
        const to = field(b.field), l = line(b.lane).toLowerCase(), about = line(b.about);
        if (!/^[a-z][a-z0-9-]{0,19}$/.test(l)) throw new Refused("A lane's name is 1 to 20 small letters, digits and dashes, a letter first.");
        if (about.length > ABOUT_MOST) throw new Refused(`What it works on is ${ABOUT_MOST} letters at most.`);
        if (everyLane().includes(l) || (LANES as readonly string[]).includes(l)) throw new Refused("Another lane has that name.", 409);
        if (s.fields.reduce((n, f) => n + f.planned.length, 0) >= PLANNED_MOST) throw new Refused(`${PLANNED_MOST} planned lanes at most.`, 409);
        to.planned.push({ lane: l, about }); s.notes[l] = { about, session: "" }; break;
      }
      case "lane-remove": {
        const l = String(b.lane), from = s.fields.find((f) => f.planned.some((p) => p.lane === l));
        if ((LANES as readonly string[]).includes(l)) throw new Refused("That lane has a harness and work in hand: it is moved, never removed here.", 409);
        if (!from) throw new Refused("No such lane.", 404);
        from.planned = from.planned.filter((p) => p.lane !== l); delete s.notes[l]; break;
      }
      default: throw new Refused("Send {do: band-add | band-edit | band-remove | field-add | field-edit | field-remove | lane-move | lane-edit | lane-add | lane-remove}.");
    }
    this.keep(s);
    return this.view();
  }
}

// The org the running site keeps, for the modules that ask which Field a lane is in (company_log, commons). main.ts
// says which; a test, or a module with no site, reads the Fields as first named.
let live: Fields | null = null;
export function useFields(f: Fields | null) { live = f; }
export function fieldsNow(): FieldRow[] { return live ? live.view() : seed().fields; }

/** how many Navigators: one for the whole company now; the others may come as more is automated and Bands are added */
export const NAVIGATOR_SCOPES = [
  { id: "one", name: "One for everything", ready: true },
  { id: "field", name: "One per Field", ready: false },
  { id: "band", name: "One per Band", ready: false },
] as const;

/** the company as it stands. The Navigator is the site's first open admin (the house's own person). */
export function company(accounts: Accounts, fields: Fields = new Fields()) {
  const holder = accounts.list().find((a) => a.kind === "person" && a.admin && !a.disabled) ?? null;
  return { fields: fields.view(), bands: fields.bands(),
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
