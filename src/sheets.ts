// SHEETS (d-Suite stage 7.1 to 7.3; spec section 4): tables that count, in THE MANIFOLD WORKSPACE. A SHEET is an item of
// the workspace's own space (docs.ts's form), and each cell a CELL item under it, so two people write two cells at once
// and each cell keeps its own history. One editor a cell: writing holds it for two minutes. Formulas are worked by
// formula.ts, in code, never a model and never eval.
//
// LIVE RANGES (7.2): a sheet may place a table read from the record (THE COMPANY, RESONANCE's Revolution) at a cell. It is
// read when the sheet is opened, is read-only, and a sheet never writes back. A table that is not this viewer's to see
// (pay, for one) is simply empty for them. CHARTS (7.3): a bar, a line or a gauge drawn from a range, as RESONANCE draws.
// Sharing is share.ts's, as a doc's. Every word DRAFT.
import { Refused } from "./accounts.ts";
import type { Docs } from "./docs.ts";
import { cellAt, evaluate, isErr, MOST_COLS, MOST_ROWS, plainRef, refOf, type Value } from "./formula.ts";
import type { Item, Praxis } from "./praxis.ts";
import { mayEdit, mayOpen, mayShare, ONLY_ME, refuseShare, type Share, shareOf, standing, type Standing, type Thing, type Viewer } from "./share.ts";

export const LEASE_MS = 2 * 60_000;
const TITLE_MOST = 200, RAW_MOST = 2000, CELLS_MOST = 20_000, LIVE_MOST = 8, CHARTS_MOST = 8;
export const CHARTS = ["bar", "line", "gauge"] as const;
export type Chart = { kind: (typeof CHARTS)[number]; range: string; title: string };
export type Live = { at: string; table: string };
/** a table from the record, for a live range: its rows (the first its headings), or null when not this viewer's to see */
export type Tables = Record<string, { name: string; rows: (v: Viewer) => Value[][] | null }>;
type SheetHead = { handle: string; title: string; maker: string; made: string; folder: string };
export type SheetRow = SheetHead & Standing;
export type SheetView = SheetHead & {
  share: Share; may: { edit: boolean; share: boolean };
  cells: Record<string, string>; values: Record<string, Value | { error: string }>; live: (Live & { name: string; cells: string[] })[];
  charts: Chart[]; held: Record<string, string>; size: { cols: number; rows: number };
};

const text = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));
const isAgent = (actor: string) => actor.startsWith("agent:");
const json = <T>(s: unknown, or: T): T => { try { const v = JSON.parse(text(s) || "null"); return v ?? or; } catch { return or; } };

export class Sheets {
  readonly p: Praxis;
  private readonly docs: Docs;
  private readonly tables: Tables;
  private readonly now: () => number;
  private readonly leases = new Map<string, { by: string; until: number }>();
  constructor(docs: Docs, o: { tables?: Tables; now?: () => number } = {}) {
    this.docs = docs; this.p = docs.p; this.tables = o.tables ?? {}; this.now = o.now ?? Date.now;
  }
  private space() { return this.docs.space(); }
  /** the tables a live range may read: their ids and names */
  tableNames() { return Object.entries(this.tables).map(([id, t]) => ({ id, name: t.name })); }

  private thing(s: Item): Thing { return { maker: s.maker, share: shareOf(json(s.fields.share, {})) }; }
  private sheet(v: Viewer, handle: string): { s: Item; t: Thing } {
    const m = /^SHEET-(\d+)$/.exec(handle);
    const s = m ? this.p.numbered(this.space().id, Number(m[1]), "SHEET") : null;
    if (!s || s.archived) throw new Refused("No such sheet.", 404);
    const t = this.thing(s);
    if (!mayOpen(v, t)) throw new Refused("No such sheet.", 404);
    return { s, t };
  }
  /** as a doc: an editor it is shared with writes; a daemon writes only in its own (an admin anywhere) */
  private writes(v: Viewer, t: Thing) { return !!v && mayEdit(v, t) && (!isAgent(v.actor) || v.actor === t.maker || v.admin); }
  private cellItems(s: Item) { return this.p.items(this.space().id, { kind: "CELL", parent: s.id, archived: false }); }

  list(v: Viewer, folder?: string): SheetRow[] {
    return this.p.items(this.space().id, { kind: "SHEET", archived: false })
      .filter((s) => mayOpen(v, this.thing(s)) && (!folder || text(s.fields.folder) === folder))
      .map((s) => ({ handle: s.handle, title: s.title, maker: s.maker, made: s.made, folder: text(s.fields.folder), ...standing(v, this.thing(s)) }))
      .sort((a, b) => b.made.localeCompare(a.made));
  }

  /** a new sheet, with its first cells if given ({A1: "..."}); its handle */
  make(v: Viewer, o: { title?: unknown; folder?: unknown; share?: unknown; cells?: unknown }): string {
    if (!v) throw new Refused("Sign in first.", 401);
    const title = text(o.title).trim();
    if (!title || title.length > TITLE_MOST) throw new Refused(`A sheet needs a title, at most ${TITLE_MOST} letters.`);
    const share = o.share === undefined ? ONLY_ME : shareOf(o.share);
    const bad = refuseShare(v, { maker: v.actor, share: ONLY_ME }, share);
    if (bad) throw new Refused(bad, 403);
    const folder = text(o.folder).trim().slice(0, 60);
    const id = this.p.make(this.space().id, "SHEET", { title, share: JSON.stringify(share), ...(folder ? { folder } : {}), live: "[]", charts: "[]" }, { actor: v.actor });
    const cells = o.cells && typeof o.cells === "object" ? Object.entries(o.cells as Record<string, unknown>).slice(0, CELLS_MOST) : [];
    this.p.transaction(() => { for (const [ref, raw] of cells) { const r = plainRef(ref); if (r && text(raw)) this.p.make(this.space().id, "CELL", { title: r, ref: r, raw: text(raw).slice(0, RAW_MOST) }, { actor: v.actor, parent: id }); } });
    return this.p.item(id)!.handle;
  }

  /** the tables placed on this sheet, as this viewer may see them: each cell's value, by ref */
  private liveCells(s: Item, v: Viewer): { at: Map<string, Value>; ranges: (Live & { name: string; cells: string[] })[] } {
    const at = new Map<string, Value>(), ranges: (Live & { name: string; cells: string[] })[] = [];
    for (const l of json<Live[]>(s.fields.live, []).slice(0, LIVE_MOST)) {
      const t = this.tables[l.table], start = cellAt(l.at);
      if (!t || !start) continue;
      const rows = t.rows(v) ?? [], cells: string[] = [];
      rows.slice(0, MOST_ROWS - start[1]).forEach((row, r) => row.slice(0, MOST_COLS - start[0]).forEach((val, c) => {
        const ref = refOf(start[0] + c, start[1] + r);
        at.set(ref, val); cells.push(ref);
      }));
      ranges.push({ ...l, name: t.name, cells });
    }
    return { at, ranges };
  }

  read(v: Viewer, handle: string): SheetView {
    const { s, t } = this.sheet(v, handle), now = this.now();
    const cells: Record<string, string> = {};
    for (const c of this.cellItems(s)) if (text(c.fields.raw)) cells[text(c.fields.ref)] = text(c.fields.raw);
    const live = this.liveCells(s, v);
    for (const ref of live.at.keys()) delete cells[ref];   // a live range is read-only: what is under it is not shown
    const worked = evaluate(cells, (ref) => live.at.get(ref));
    const values: SheetView["values"] = {};
    for (const [ref, val] of Object.entries(worked)) values[ref] = isErr(val) ? { error: val.error } : (val as Value);
    for (const [ref, val] of live.at) values[ref] = val;
    const held: Record<string, string> = {};
    for (const [key, l] of this.leases) if (key.startsWith(`${s.id}:`) && l.until > now) held[key.slice(s.id.length + 1)] = l.by;
    const all = [...Object.keys(cells), ...live.at.keys()].map((r) => cellAt(r)!).filter(Boolean);
    return { handle: s.handle, title: s.title, maker: s.maker, made: s.made, folder: text(s.fields.folder), share: t.share,
             may: { edit: this.writes(v, t), share: mayShare(v, t) }, cells, values, live: live.ranges, held,
             charts: json<Chart[]>(s.fields.charts, []).slice(0, CHARTS_MOST),
             size: { cols: Math.max(6, ...all.map(([c]) => c + 2)), rows: Math.max(20, ...all.map(([, r]) => r + 2)) } };
  }

  /** write one cell (an empty one clears it). Writing holds the cell: refused while someone else holds it, or under a live range */
  set(v: Viewer, handle: string, ref0: unknown, raw0: unknown) {
    const { s, t } = this.sheet(v, handle);
    if (!this.writes(v, t)) throw new Refused("You may read this sheet, not change it.", 403);
    const ref = plainRef(text(ref0)), raw = text(raw0);
    if (!ref) throw new Refused("No such cell.");
    if (raw.length > RAW_MOST) throw new Refused(`A cell holds at most ${RAW_MOST} letters.`);
    if (this.liveCells(s, v).at.has(ref)) throw new Refused("That cell is a live range's: it reads the record, and is not written.", 409);
    const key = `${s.id}:${ref}`, now = this.now(), had = this.leases.get(key);
    if (had && had.until > now && had.by !== v!.actor) throw new Refused(`${had.by.replace(/^\w+:/, "")} is writing in ${ref}.`, 409);
    this.leases.set(key, { by: v!.actor, until: now + LEASE_MS });
    const c = this.cellItems(s).find((x) => text(x.fields.ref) === ref);
    if (c) { if (text(c.fields.raw) !== raw) this.p.set(c.id, "raw", raw, { actor: v!.actor }); }
    else if (raw) {
      if (this.cellItems(s).length >= CELLS_MOST) throw new Refused("That sheet is full.", 409);
      this.p.make(this.space().id, "CELL", { title: ref, ref, raw }, { actor: v!.actor, parent: s.id });
    }
  }
  /** let a cell go */
  release(v: Viewer, handle: string, ref: unknown) {
    const { s } = this.sheet(v, handle), key = `${s.id}:${plainRef(text(ref)) ?? ""}`, had = this.leases.get(key);
    if (had && had.by === v?.actor) this.leases.delete(key);
  }

  /** place a table from the record at a cell (7.2), or take one off (table empty) */
  place(v: Viewer, handle: string, at0: unknown, table: unknown) {
    const { s, t } = this.sheet(v, handle);
    if (!this.writes(v, t)) throw new Refused("You may read this sheet, not change it.", 403);
    const at = plainRef(text(at0));
    if (!at) throw new Refused("No such cell.");
    const live = json<Live[]>(s.fields.live, []).filter((l) => l.at !== at);
    if (text(table)) {
      if (!Object.hasOwn(this.tables, text(table))) throw new Refused(`A live range reads one of: ${Object.keys(this.tables).join(", ") || "nothing yet"}.`);
      if (live.length >= LIVE_MOST) throw new Refused(`A sheet holds at most ${LIVE_MOST} live ranges.`);
      live.push({ at, table: text(table) });
    }
    this.p.set(s.id, "live", JSON.stringify(live), { actor: v!.actor });
  }

  /** the charts (7.3), all at once: each a kind, a range and a title */
  chart(v: Viewer, handle: string, charts: unknown) {
    const { s, t } = this.sheet(v, handle);
    if (!this.writes(v, t)) throw new Refused("You may read this sheet, not change it.", 403);
    const list = (Array.isArray(charts) ? charts : []).slice(0, CHARTS_MOST).map((c): Chart => {
      const kind = CHARTS.find((k) => k === c?.kind), m = /^([A-Z]{1,2}\d{1,4}):([A-Z]{1,2}\d{1,4})$/i.exec(text(c?.range));
      if (!kind || !m || !cellAt(m[1]) || !cellAt(m[2])) throw new Refused("A chart is a bar, a line or a gauge, over a range like A1:B6.");
      return { kind, range: `${plainRef(m[1])}:${plainRef(m[2])}`, title: text(c?.title).trim().slice(0, 80) };
    });
    this.p.set(s.id, "charts", JSON.stringify(list), { actor: v!.actor });
  }

  rename(v: Viewer, handle: string, o: { title?: unknown; folder?: unknown }) {
    const { s, t } = this.sheet(v, handle);
    if (!this.writes(v, t)) throw new Refused("You may read this sheet, not change it.", 403);
    if (o.title !== undefined) {
      const title = text(o.title).trim();
      if (!title || title.length > TITLE_MOST) throw new Refused(`A sheet needs a title, at most ${TITLE_MOST} letters.`);
      this.p.set(s.id, "title", title, { actor: v!.actor });
    }
    if (o.folder !== undefined) this.p.set(s.id, "folder", text(o.folder).trim().slice(0, 60), { actor: v!.actor });
  }
  share(v: Viewer, handle: string, next: unknown): Share {
    const { s, t } = this.sheet(v, handle), sh = shareOf(next), bad = refuseShare(v, t, sh);
    if (bad) throw new Refused(bad, 403);
    this.p.set(s.id, "share", JSON.stringify(sh), { actor: v!.actor });
    return sh;
  }
  archive(v: Viewer, handle: string) {
    const { s, t } = this.sheet(v, handle);
    if (!mayShare(v, t)) throw new Refused("Only its maker or an admin puts a sheet away.", 403);
    this.p.archive(s.id, true, { actor: v!.actor });
  }
}

/** one request to /api/workspace/sheets<rest>: what to answer, or null (not found) */
export function sheetsAnswer(sh: Sheets, v: Viewer, method: string, rest: string, body: Record<string, any>, q: URLSearchParams): object | null {
  if (rest === "" && method === "GET") return { sheets: sh.list(v, q.get("folder") ?? undefined), tables: sh.tableNames() };
  if (rest === "" && method === "POST") return { handle: sh.make(v, body) };
  const m = /^\/(SHEET-\d+)$/.exec(rest);
  if (!m) return null;
  const h = m[1];
  if (method === "GET") return { sheet: sh.read(v, h), tables: sh.tableNames() };
  if (method !== "POST") return null;
  switch (body.do) {
    case "set": sh.set(v, h, body.ref, body.raw); break;
    case "release": sh.release(v, h, body.ref); break;
    case "place": sh.place(v, h, body.at, body.table); break;
    case "chart": sh.chart(v, h, body.charts); break;
    case "rename": sh.rename(v, h, body); break;
    case "share": sh.share(v, h, body.share); break;
    case "archive": sh.archive(v, h); return { archived: h };
    default: throw new Refused("Do one of: set, release, place, chart, rename, share, archive.");
  }
  return { sheet: sh.read(v, h) };
}


