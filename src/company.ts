// E-59: how the company is set up -- its Fields (the user, 2026-12-06: named for their essence, not a repo) and how many
// Navigators there are (one, the user, for now). An admin renames a Field and says what it works on; a Field's id and its
// lanes stay, so a rename breaks nothing. Every word DRAFT.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { type Accounts, Refused } from "./accounts.ts";
import { Ledger } from "./harness_ledger.ts";
import { atHome, type Harness, KINDS, kindOf, type Price, readiness } from "./harnesses.ts";
import { type Day, dayOf } from "./hours.ts";
import { LANES, LATER } from "./redmine.ts";

type Lane = (typeof LANES)[number];
export const FIELDS: readonly { id: string; name: string; about: string; lanes: readonly Lane[] }[] = [
  { id: "field-1", name: "Worlds", about: "What people enter and play", lanes: ["game", "story", "audio", "art"] },
  { id: "field-2", name: "Companions", about: "What lives alongside people", lanes: ["app", "esp32", "pi-zero", "body"] },
  { id: "field-3", name: "Platform", about: "What everything else runs on", lanes: ["hub", "playground", "docs", "ops", "writer"] },
];

// THE ORG (the user, 2026-12-17): MANIFOLD (the company) > BAND (a division) > FIELD (a long-standing team within one
// band) > LANE (a daemon and its work harness). Bands and Fields are added, renamed, described and removed here; a lane
// is moved between Fields, described, and linked to its session. A lane with a harness (LANES: a Redmine user and key)
// is never removed here and is always in exactly one Field; a lane PLANNED has a name and no harness yet. Every word DRAFT.
export const BANDS: readonly Band[] = [
  { id: "band-1", name: "Engineering", about: "What is built and kept running", icon: "🛠", navigators: 1 },
  { id: "band-2", name: "Design", about: "How it looks, sounds and reads", icon: "🎨", navigators: 1 },
  { id: "band-3", name: "Product", about: "Specs taken from the user and turned into tickets", icon: "🧭", navigators: 1 },
];
const FIELD_ICONS: Record<string, string> = { "field-1": "🌍", "field-2": "🐾", "field-3": "🏗" };
/** `navigators`, `conductors`: how many places there are for one (E-147); who holds them is the company log's */
export type Band = { id: string; name: string; about: string; icon: string; navigators: number };
export type Planned = { lane: string; about: string };
export type FieldRow = { id: string; name: string; about: string; icon: string; band: string; conductors: number; lanes: string[]; planned: Planned[] };
/** E-120: a SEAT (DRAFT) is a lane and the daemon employed in it: a title of its own, the role it plays, what it works on,
 *  its session's page, and (E-121) what works it */
export type LaneNote = { title: string; role: string; about: string; session: string; worker: string;
  /** E-148: the daemon that is only standing in here, or 0. It is TEMP while it sits here, and no other daemon after it is */
  temp: number;
  /** E-154: the daemon of a channel with no PRAXIS user yet, or 0. One with a user keeps its daemon on its account */
  daemon: number;
  /** E-149: its own days and hours (null: the company's), its own FERMATA, its own limit, and which of its Field's
   *  Conductors it reports to ("": no preference) */
  hours: Day | null; fermata: boolean; limit: Limit | null; reports: string };
/** E-149: past this THE METRONOME wakes the channel no more: a percent of the plan's week, or of the usage credits, or a number
 *  of wakes a day. The company's own limits hold above it, always. */
export const LIMITS = ["usage", "credit", "wakes"] as const;
export type Limit = { kind: (typeof LIMITS)[number]; most: number };
/** E-149: a channel removed, with the Field it left. It is in no Field and woken no more; its history stays, and it can come back */
export type Retired = { lane: string; field: string; at: string };
/** E-121: what works a seat. THE METRONOME wakes Claude's, and since E-152 any harness that is ready; one that isn't says why. */
/** How it is spoken to, what it may do and spend (harnesses.ts), and its symbol. Whether it has a key is not known here. */
export type Provider = Harness & { icon: string };
export type Worker = { id: string; name: string; icon: string; runs: boolean; why: string };
const CLAUDE = "claude", WORKERS: Worker[] = [{ id: CLAUDE, name: "Claude, woken by THE METRONOME", icon: "\u{1F3BC}", runs: true, why: "" },
  { id: "tiiny", name: "The Tiiny", icon: "\u{1F4E6}", runs: false, why: "it has no runner of its own: add it under Add a harness, as The Tiiny" }];   // DRAFT
type State = { bands: Band[]; fields: FieldRow[]; notes: Record<string, LaneNote>; providers: Provider[]; nicknames: Record<string, string>; retired: Retired[] };

const NAME_MOST = 40, ABOUT_MOST = 400, BANDS_MOST = 12, FIELDS_MOST = 40, PLANNED_MOST = 40, ROLE_MOST = 60, PROVIDERS_MOST = 20, NICKNAME_MOST = 24;
/** places for one role in one band or Field: one at least */
export const PLACES_MOST = 8;
const places = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v >= 1 ? Math.min(v, PLACES_MOST) : 1);
const NOTE: LaneNote = { title: "", role: "", about: "", session: "", worker: CLAUDE, temp: 0, daemon: 0, hours: null, fermata: false, limit: null, reports: "" };
const CHANNEL = /^[a-z][a-z0-9-]{0,19}$/;
const limitOf = (v: unknown): Limit | null => {
  const o = (v ?? {}) as Record<string, unknown>;
  return LIMITS.some((k) => k === o.kind) && Number.isInteger(o.most) && (o.most as number) >= 0 && (o.most as number) <= 99 ? { kind: o.kind as Limit["kind"], most: o.most as number } : null;
};
const daemonId = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v > 0 && v < 10_000 ? v : 0);
/** a session's page on claude.ai, and nothing else: the link a lane's card opens */
export const SESSION_LINK = /^https:\/\/claude\.ai\/code\/[A-Za-z0-9_\-/]{1,160}$/;
const line = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");
/** an icon is one emoji or sign, or none */
const icon = (v: unknown) => { const x = line(v); return [...new Intl.Segmenter().segment(x)].length === 1 && x.length <= 16 && !/[<>&"'\w]/.test(x) ? x : ""; };
const iconOf = (kind: unknown) => KINDS.find((k) => k.id === kindOf(kind))!.icon;
/** the most a harness may spend in a day, however sure the hand that typed it */
const MOST_A_DAY = 500;
const dollars = (v: unknown, most: number) => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= most ? v : null);
const priceIn = (v: unknown): Price | null => { const o = (v ?? {}) as Record<string, unknown>, a = dollars(o.in, 10_000), b = dollars(o.out, 10_000); return a === null || b === null ? null : { in: a, out: b }; };
/** a provider's address: https anywhere, http only at home (an address of this house or the tailnet, or a bare name) */
export const providerUrl = (v: unknown) => {
  let u: URL;
  try { u = new URL(line(v)); } catch { return ""; }
  return (u.protocol === "https:" || (u.protocol === "http:" && atHome(u.href))) && !u.username && !u.password && !u.search && !u.hash && u.href.length <= 200 ? u.href : "";
};
const seed = (): State => ({ bands: BANDS.map((b) => ({ ...b })), fields: FIELDS.map((f) => ({ id: f.id, name: f.name, about: f.about, icon: FIELD_ICONS[f.id] ?? "", band: "band-1", conductors: 1, lanes: [...f.lanes], planned: [] })), notes: {}, providers: [], nicknames: {}, retired: [] });
const nextId = (kind: "band" | "field", ids: string[]) => `${kind}-${Math.max(0, ...ids.map((x) => Number(/-(\d+)$/.exec(x)?.[1] ?? 0))) + 1}`;

/** what was kept, made whole: every harnessed lane in exactly one Field, every Field in a band that is there */
function whole(v: unknown): State {
  const s = seed(), o = (v ?? {}) as Record<string, unknown>;
  if (o.v !== 2) {   // E-59's file: { "field-1": { name, about } }
    for (const f of s.fields) { const k = (o as Record<string, { name?: unknown; about?: unknown }>)[f.id]; if (Object.hasOwn(o, f.id) && typeof k?.name === "string" && typeof k.about === "string") { f.name = k.name; f.about = k.about; } }
    return s;
  }
  const bands: Band[] = [], fields: FieldRow[] = [], seen = new Set<string>(), known = new Set<string>(LANES);
  for (const b of Array.isArray(o.bands) ? o.bands as Band[] : []) if (/^band-\d{1,4}$/.test(b?.id) && line(b.name) && !bands.some((x) => x.id === b.id)) bands.push({ id: b.id, name: line(b.name).slice(0, NAME_MOST), about: line(b.about).slice(0, ABOUT_MOST), icon: b.icon === undefined ? BANDS.find((x) => x.id === b.id)?.icon ?? "" : icon(b.icon), navigators: places(b.navigators) });
  if (!bands.length) bands.push({ ...BANDS[0] });
  for (const f of Array.isArray(o.fields) ? o.fields as FieldRow[] : []) {
    if (!/^field-\d{1,4}$/.test(f?.id) || !line(f.name) || fields.some((x) => x.id === f.id)) continue;
    const lanes = (Array.isArray(f.lanes) ? f.lanes : []).filter((l) => known.has(l) && !seen.has(l) && (seen.add(l), true));
    const planned = (Array.isArray(f.planned) ? f.planned : []).filter((p) => /^[a-z][a-z0-9-]{0,19}$/.test(p?.lane) && !known.has(p.lane)).map((p) => ({ lane: p.lane, about: line(p.about).slice(0, ABOUT_MOST) }));
    fields.push({ id: f.id, name: line(f.name).slice(0, NAME_MOST), about: line(f.about).slice(0, ABOUT_MOST), icon: f.icon === undefined ? FIELD_ICONS[f.id] ?? "" : icon(f.icon), band: bands.some((b) => b.id === f.band) ? f.band : bands[0].id, conductors: places(f.conductors), lanes, planned });
  }
  const retired: Retired[] = [];
  for (const r of Array.isArray(o.retired) ? o.retired as Retired[] : []) if (known.has(r?.lane) && !seen.has(r.lane)) { seen.add(r.lane); retired.push({ lane: r.lane, field: String(r.field ?? ""), at: String(r.at ?? "") }); }
  // a harnessed lane the file lost goes back where it was first, or to the first Field: it is never in none, unless it is retired
  for (const l of LANES) if (!seen.has(l) && !LATER.includes(l)) {
    const home = FIELDS.find((f) => (f.lanes as readonly string[]).includes(l))!;
    let f = fields.find((x) => x.id === home.id) ?? fields[0];
    if (!f) { f = { id: home.id, name: home.name, about: home.about, icon: FIELD_ICONS[home.id] ?? "", band: bands[0].id, conductors: 1, lanes: [], planned: [] }; fields.push(f); }
    f.lanes.push(l);
  }
  const providers: Provider[] = [];
  for (const p of Array.isArray(o.providers) ? o.providers as Provider[] : []) if (/^provider-\d{1,4}$/.test(p?.id) && line(p.name) && providerUrl(p.url) && !providers.some((x) => x.id === p.id))
    providers.push({ id: p.id, name: line(p.name).slice(0, NAME_MOST), url: providerUrl(p.url), model: line(p.model).slice(0, 100), kind: kindOf(p.kind), icon: icon(p.icon) || iconOf(p.kind),
      code: p.code === true, most: dollars(p.most, MOST_A_DAY) ?? 0, price: priceIn(p.price), tested: typeof p.tested === "string" && !Number.isNaN(Date.parse(p.tested)) ? p.tested : "" });
  const notes: Record<string, LaneNote> = {};
  for (const [l, n] of Object.entries((o.notes ?? {}) as Record<string, LaneNote>)) if (/^[a-z][a-z0-9-]{0,19}$/.test(l) && n) notes[l] = { title: line(n.title).slice(0, NAME_MOST), role: line(n.role).slice(0, ROLE_MOST), about: line(n.about).slice(0, ABOUT_MOST),
    session: SESSION_LINK.test(String(n.session)) ? String(n.session) : "", worker: WORKERS.some((w) => w.id === n.worker) || providers.some((p) => p.id === n.worker) ? n.worker : CLAUDE, temp: daemonId(n.temp), daemon: daemonId(n.daemon),
    hours: dayOf(n.hours), fermata: n.fermata === true, limit: limitOf(n.limit), reports: CHANNEL.test(String(n.reports ?? "")) ? n.reports : "" };
  const nicknames = Object.fromEntries(Object.entries((o.nicknames ?? {}) as Record<string, unknown>).filter(([d, n]) => daemonId(Number(d)) && line(n)).map(([d, n]) => [d, line(n).slice(0, NICKNAME_MOST)]));
  return { bands, fields, notes, providers, nicknames, retired };
}

/** THE ORG, kept in a file beside the accounts; with none, as first named. (Named Fields since E-59: every reader of its
 *  view() still reads the Fields, each now with its band.) */
export class Fields {
  private readonly file: string | null;
  private s: State = seed();
  /** E-152: what each harness did and spent */
  ledger = new Ledger();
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
  note(lane: string): LaneNote { return { ...NOTE, ...this.s.notes[lane] }; }
  /** E-149: the channels removed, newest first */
  retired(): Retired[] { return this.s.retired.map((r) => ({ ...r })); }
  /** the channels named and not in a Field yet, nor ever: nobody meets, pays or wakes them until lane-restore seats one */
  unseated(): string[] { return LATER.filter((l) => !this.s.fields.some((f) => f.lanes.includes(l)) && !this.s.retired.some((r) => r.lane === l)); }
  /** E-148: what the user calls a daemon, or "". It goes with the daemon wherever it sits */
  nickname(daemon: number | null): string { return daemon === null ? "" : this.s.nicknames[daemon] ?? ""; }
  nicknames(): Record<string, string> { return { ...this.s.nicknames }; }
  /** E-121: the providers kept, and every worker a seat may have; `runs`: it can be woken today, and if not, why not */
  providers(): Provider[] { return this.s.providers.map((p) => ({ ...p, price: p.price && { ...p.price } })); }
  workers(): Worker[] { return [...WORKERS, ...this.s.providers.map((p) => { const r = readiness(p, this.ledger.today(p.id).spent); return { id: p.id, name: p.name, icon: p.icon, runs: r.runs, why: r.why }; })]; }
  /** E-152: what a TEST of a harness, just as it is kept, said: when it passed, or "", and the prices if it says them */
  tested(id: string, at: string, price?: Price) {
    if (!this.s.providers.some((p) => p.id === id)) return;
    this.keep({ ...this.s, providers: this.providers().map((p) => (p.id === id ? { ...p, tested: at, price: price ?? p.price } : p)) });
  }
  /** E-59's own call, kept: a Field renamed and described */
  set(b: Record<string, unknown>) { return this.act({ ...b, do: "field-edit" }); }

  private named(what: string, b: Record<string, unknown>, others: { name: string }[]) {
    const name = line(b.name), about = line(b.about);
    if (!name || name.length > NAME_MOST) throw new Refused(`A ${what}'s name is 1 to ${NAME_MOST} letters.`);
    if (about.length > ABOUT_MOST) throw new Refused(`What it works on is ${ABOUT_MOST} letters at most.`);
    if (what === "Field" && (/[/\\,]/.test(name) || name.startsWith("."))) throw new Refused("A Field's name has no slash or comma in it, and does not begin with a dot: its SyncUps are kept in a folder of that name.");
    if (others.some((x) => x.name.toLowerCase() === name.toLowerCase())) throw new Refused(`Another ${what} has that name.`, 409);
    const seats = what === "Field" ? "conductors" : "navigators", many = b[seats];
    if (many !== undefined && !(Number.isInteger(many) && (many as number) >= 1 && (many as number) <= PLACES_MOST)) throw new Refused(`A ${what} has 1 to ${PLACES_MOST} places for a ${what === "Field" ? "Conductor" : "Navigator"}.`);
    const sign = icon(b.icon);
    if (line(b.icon) && !sign) throw new Refused("An icon is one emoji or sign.");
    return { name, about, ...(b.icon === undefined ? {} : { icon: sign }), ...(many === undefined ? {} : { [seats]: many as number }) };
  }
  /** one change to the org: {do: band-add | band-edit | band-remove | field-add | field-edit | field-remove | lane-move |
   *  lane-edit | lane-add | lane-daemon | lane-remove | lane-restore | provider-add | provider-edit | provider-remove, ...}. Returns the Fields, as set() always did. */
  act(b: Record<string, unknown>): FieldRow[] {
    const s: State = { bands: this.s.bands.map((x) => ({ ...x })), fields: this.view(), notes: { ...this.s.notes }, providers: this.providers(), nicknames: { ...this.s.nicknames }, retired: this.retired() };
    const band = (id: unknown) => { const x = s.bands.find((k) => k.id === id); if (!x) throw new Refused("No such band.", 404); return x; };
    const field = (id: unknown) => { const x = s.fields.find((k) => k.id === id); if (!x) throw new Refused("No such Field.", 404); return x; };
    const everyLane = () => s.fields.flatMap((f) => [...f.lanes, ...f.planned.map((p) => p.lane)]);
    switch (b.do) {
      case "band-add": {
        if (s.bands.length >= BANDS_MOST) throw new Refused(`A company has ${BANDS_MOST} bands at most.`, 409);
        s.bands.push({ id: nextId("band", s.bands.map((x) => x.id)), icon: "", navigators: 1, ...this.named("band", b, s.bands) }); break;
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
        s.fields.push({ id: nextId("field", s.fields.map((x) => x.id)), icon: "", conductors: 1, ...this.named("Field", b, s.fields), band: band(b.band).id, lanes: [], planned: [] }); break;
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
        if (!from) throw new Refused("No such channel.", 404);
        if (from === to) break;
        if (s.notes[l]) s.notes[l] = { ...s.notes[l], reports: "" };   // E-149: the Conductor it chose stays behind
        if (from.lanes.includes(l)) { from.lanes = from.lanes.filter((k) => k !== l); to.lanes.push(l); }
        else { const p = from.planned.find((k) => k.lane === l)!; from.planned = from.planned.filter((k) => k !== p); to.planned.push(p); }
        break;
      }
      case "lane-edit": {
        const l = String(b.lane), about = line(b.about), session = line(b.session);
        if (!everyLane().includes(l)) throw new Refused("No such channel.", 404);
        if (about.length > ABOUT_MOST) throw new Refused(`What it works on is ${ABOUT_MOST} letters at most.`);
        if (session && !SESSION_LINK.test(session)) throw new Refused("A session's link begins https://claude.ai/code/ .");
        const had = this.note(l), kept = (k: "title" | "role" | "worker") => (b[k] === undefined ? had[k] : line(b[k])), title = kept("title"), role = kept("role"), worker = kept("worker");
        if (title.length > NAME_MOST) throw new Refused(`A seat's name is ${NAME_MOST} letters at most.`);
        if (role.length > ROLE_MOST) throw new Refused(`Its role is ${ROLE_MOST} letters at most.`);
        if (!this.workers().some((w) => w.id === worker)) throw new Refused("No such harness.", 404);
        const p = s.fields.flatMap((f) => f.planned).find((k) => k.lane === l);
        if (p) p.about = about;
        // E-149: each kept as it was unless it is said
        const hours = b.hours === undefined ? had.hours : b.hours === null ? null : dayOf(b.hours), limit = b.limit === undefined ? had.limit : b.limit === null ? null : limitOf(b.limit);
        if (b.hours && !hours) throw new Refused("A channel's own hours are seven ticks, Sunday to Saturday, and two hours, 0 to 23.");
        if (b.limit && !limit) throw new Refused("A channel's limit is a percent of the plan's week, a percent of the credits, or wakes a day: 0 to 99.");
        if (b.fermata !== undefined && typeof b.fermata !== "boolean") throw new Refused("FERMATA is on or off.");
        const fermata = b.fermata === undefined ? had.fermata : b.fermata as boolean, reports = b.reports === undefined ? had.reports : line(b.reports);
        if (reports && reports !== had.reports && !s.fields.some((f) => f.lanes.includes(l) && f.lanes.includes(reports) && l !== reports)) throw new Refused("A channel reports to a Conductor of its own Field.", 409);
        s.notes[l] = { ...had, title, role, about, session, worker, hours, fermata, limit, reports }; break;
      }
      case "lane-daemon": {   // E-154: the daemon of a channel with no PRAXIS user yet, TEMP or not, or none
        const l = String(b.lane), d = b.daemon === null ? 0 : daemonId(b.daemon);
        if (!everyLane().includes(l)) throw new Refused("No such channel.", 404);
        if (b.daemon !== null && !d) throw new Refused("No such daemon.", 404);
        s.notes[l] = { ...this.note(l), daemon: d, temp: b.temp === true && d ? d : 0 }; break;
      }
      case "lane-temp": {   // E-148: the daemon in it is standing in, or no longer
        const l = String(b.lane); if (!everyLane().includes(l)) throw new Refused("No such channel.", 404);
        s.notes[l] = { ...this.note(l), temp: daemonId(b.temp) }; break;
      }
      case "nickname": {
        const d = daemonId(b.daemon), name = line(b.name);
        if (!d) throw new Refused("No such daemon.", 404);
        if (name.length > NICKNAME_MOST || /[<>]/.test(name)) throw new Refused(`A nickname is ${NICKNAME_MOST} letters at most.`);
        if (name) s.nicknames[d] = name; else delete s.nicknames[d];
        break;
      }
      case "lane-add": {
        const to = field(b.field), l = line(b.lane).toLowerCase(), about = line(b.about);
        if (!/^[a-z][a-z0-9-]{0,19}$/.test(l)) throw new Refused("A channel's name is 1 to 20 small letters, digits and dashes, a letter first.");
        if (about.length > ABOUT_MOST) throw new Refused(`What it works on is ${ABOUT_MOST} letters at most.`);
        if (this.unseated().includes(l)) throw new Refused("That one waits under NOT SEATED YET: seat it there.", 409);
        if (everyLane().includes(l) || (LANES as readonly string[]).includes(l)) throw new Refused("Another channel has that name.", 409);
        if (s.fields.reduce((n, f) => n + f.planned.length, 0) >= PLANNED_MOST) throw new Refused(`${PLANNED_MOST} planned channels at most.`, 409);
        // E-155: planned with its daemon, for one given a Conductor's or a Navigator's place that had no channel
        const d = daemonId(b.daemon);
        to.planned.push({ lane: l, about }); s.notes[l] = { ...NOTE, about, daemon: d, temp: b.temp === true && d ? d : 0 }; break;
      }
      case "lane-remove": {
        const l = String(b.lane), from = s.fields.find((f) => f.planned.some((p) => p.lane === l)), home = s.fields.find((f) => f.lanes.includes(l));
        if (home) {   // E-149: one that has worked is retired, never forgotten
          home.lanes = home.lanes.filter((k) => k !== l); s.retired.unshift({ lane: l, field: home.id, at: new Date().toISOString() }); break;
        }
        if (!from) throw new Refused("No such channel.", 404);
        from.planned = from.planned.filter((p) => p.lane !== l); delete s.notes[l]; break;
      }
      case "lane-restore": {   // E-149: a retired channel comes back, to the Field it left or another
        const r = s.retired.find((x) => x.lane === b.lane);
        if (!r && this.unseated().includes(String(b.lane))) { field(b.field).lanes.push(String(b.lane)); break; }
        if (!r) throw new Refused("No such retired channel.", 404);
        field(b.field ?? r.field).lanes.push(r.lane); s.retired = s.retired.filter((x) => x !== r); break;
      }
      case "provider-add": case "provider-edit": {
        const had = b.do === "provider-edit" ? s.providers.find((p) => p.id === b.provider) : undefined, name = line(b.name), url = providerUrl(b.url), model = line(b.model);
        if (b.do === "provider-edit" && !had) throw new Refused("No such harness.", 404);
        if (b.kind !== undefined && !KINDS.some((k) => k.id === b.kind)) throw new Refused("No such kind of harness.", 404);
        const kind = kindOf(b.kind ?? had?.kind), sign = icon(b.icon) || (had && had.kind === kind && b.icon === undefined ? had.icon : iconOf(kind));
        if (line(b.icon) && !icon(b.icon)) throw new Refused("A symbol is one emoji.");
        if (!had && s.providers.length >= PROVIDERS_MOST) throw new Refused(`${PROVIDERS_MOST} harnesses at most.`, 409);
        if (!name || name.length > NAME_MOST) throw new Refused(`A harness's name is 1 to ${NAME_MOST} letters.`);
        if (!url) throw new Refused("Its address begins https:// (http:// only at home), with no key in it.");
        if (model.length > 100) throw new Refused("A model's name is 100 letters at most.");
        if (s.providers.some((p) => p !== had && p.name.toLowerCase() === name.toLowerCase())) throw new Refused("Another harness has that name.", 409);
        // E-152: each kept as it was unless it is said. A change to what answers wants another TEST, and its price goes with it
        if (b.code !== undefined && typeof b.code !== "boolean") throw new Refused("CHANGES CODE is on or off.");
        const code = b.code === undefined ? had?.code ?? false : b.code, most = b.most === undefined ? had?.most ?? 0 : dollars(b.most, MOST_A_DAY);
        if (most === null) throw new Refused(`MOST A DAY is dollars, 0 to ${MOST_A_DAY}.`);
        const same = !!had && had.url === url && had.kind === kind && had.model === model, typed = b.price ? priceIn(b.price) : null;
        if (b.price && !typed) throw new Refused("Its prices are dollars for a million tokens, read and written.");
        const price = b.price === undefined ? (same ? had.price : null) : typed, tested = same && (b.key === undefined || b.key === "") ? had.tested : "";
        if (had) Object.assign(had, { name, url, model, kind, icon: sign, code, most, price, tested });
        else s.providers.push({ id: `provider-${Math.max(0, ...s.providers.map((p) => Number(p.id.slice(9)))) + 1}`, name, url, model, kind, icon: sign, code, most, price, tested });
        break;
      }
      case "provider-remove": {
        if (!s.providers.some((p) => p.id === b.provider)) throw new Refused("No such harness.", 404);
        const on = Object.entries(s.notes).filter(([, n]) => n.worker === b.provider).map(([l]) => l);
        if (on.length) throw new Refused(`It still works ${on.join(", ")}: choose another worker there first.`, 409);
        s.providers = s.providers.filter((p) => p.id !== b.provider); break;
      }
      default: throw new Refused("Send {do: band-add | band-edit | band-remove | field-add | field-edit | field-remove | lane-move | lane-edit | lane-add | lane-daemon | lane-remove | lane-restore | provider-add | provider-edit | provider-remove}.");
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
/** E-154: the daemon a channel's note keeps, for one with no PRAXIS user yet; a user's account says it for one with */
export function noteDaemonNow(lane: string): number | null { return live?.note(lane).daemon || null; }
/** E-155: every channel in a Field now, at work or planned */
export function lanesNow(): string[] { return fieldsNow().flatMap((f) => [...f.lanes, ...f.planned.map((p) => p.lane)]); }
/** E-148: whether this daemon is only standing in in this channel */
export function standsIn(lane: string, daemon: number | null): boolean { return daemon !== null && live?.note(lane).temp === daemon; }
/** E-149: whether a channel has been removed: in no Field, and woken no more */
export function retiredNow(lane: string): boolean { return unseatedNow(lane) || !!live?.retired().some((r) => r.lane === lane); }
/** named, and never yet in a Field: it is on no list of who works here */
export function unseatedNow(lane: string): boolean { return live ? live.unseated().includes(lane) : LATER.includes(lane); }
/** the Field a channel is in, or the one it left, or the first: a retired channel's history still has a home */
export function homeOf(lane: string): FieldRow {
  const all = fieldsNow();
  return all.find((f) => f.lanes.includes(lane)) ?? all.find((f) => f.id === live?.retired().find((r) => r.lane === lane)?.field) ?? all[0];
}
export function bandsNow(): Band[] { return live ? live.bands() : seed().bands; }

/** how many Navigators: one for the whole company now; the others may come as more is automated and Bands are added */
export const NAVIGATOR_SCOPES = [
  { id: "one", name: "One for everything", ready: true },
  { id: "field", name: "One per Field", ready: false },
  { id: "band", name: "One per Band", ready: false },
] as const;

/** the people who are admins now. The first is the Navigator: the house's own person */
export const openAdmins = (accounts: Accounts) => accounts.list().filter((a) => a.kind === "person" && a.admin && !a.disabled);
/** the company as it stands */
export function company(accounts: Accounts, fields: Fields = new Fields()) {
  const holder = openAdmins(accounts)[0] ?? null;
  return { fields: fields.view(), bands: fields.bands(),
           navigator: { scope: "one", scopes: NAVIGATOR_SCOPES, holder: holder && { id: holder.id, name: holder.alias ?? holder.name } } };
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
export function lines(roleOf: (lane: string) => string, engineers: ReportTo, cadence: number | null, o: { navigators?: (band: string) => string[]; prefers?: (lane: string) => string } = {}): Line[] {
  const out: Line[] = [], has = new Map<string, number>(), leads = new Set(bandsNow().flatMap((b) => o.navigators?.(b.id) ?? []));
  // E-147: of several, whichever has the fewest reports so far; a daemon Navigator with a channel stands between its band and the user
  const fewest = (ls: string[]) => ls.reduce((a, b) => ((has.get(b) ?? 0) < (has.get(a) ?? 0) ? b : a));
  const to = (report: string, manager: string, group: Line["group"]) => { has.set(manager, (has.get(manager) ?? 0) + 1); out.push({ report, manager, group }); };
  for (const f of fieldsNow()) {
    const conductors = f.lanes.filter((l) => roleOf(l) === "resolution-conductor"), navigators = o.navigators?.(f.band) ?? [];
    for (const l of f.lanes) {
      const prefers = o.prefers?.(l) ?? "";
      if (leads.has(l)) to(l, "navigator", "NAVIGATORS");
      else if (!conductors.includes(l) && engineers === "conductor" && conductors.length) to(l, conductors.includes(prefers) ? prefers : fewest(conductors), "CONDUCTORS");
      else to(l, navigators.length ? fewest(navigators) : "navigator", "NAVIGATORS");
    }
  }
  if (cadence != null) out.push({ report: "cadence", manager: "navigator", group: "NAVIGATORS" });
  return out;   // the Navigator's line to the CEO is empty while one person is both
}
