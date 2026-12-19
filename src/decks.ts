// DECKS (d-Suite stage 7.4; spec section 4): slides to show, in THE MANIFOLD WORKSPACE. A DECK is an item of the
// workspace's own space and each slide a SLIDE under it, in order. A slide is one of: a title, bullets, a quote, a daemon
// speaking (its lane and its words), a picture (a DRIVE file the viewer may open), or a chart from a SHEET (that sheet's
// chart, drawn from its values as the viewer may see them). PRESENT shows it full screen on the page. Sharing is
// share.ts's, as a doc's; a daemon writes only in its own decks. Every word DRAFT.
import { Refused } from "./accounts.ts";
import type { Docs } from "./docs.ts";
import type { Item, Praxis } from "./praxis.ts";
import { mayEdit, mayOpen, mayShare, ONLY_ME, refuseShare, type Share, shareOf, standing, type Standing, type Thing, type Viewer } from "./share.ts";
import type { Sheets } from "./sheets.ts";

export const SLIDES = ["title", "bullets", "quote", "speaker", "picture", "chart"] as const;
export type SlideKind = (typeof SLIDES)[number];
const TITLE_MOST = 200, TEXT_MOST = 4000, SLIDES_MOST = 200;
export type Slide = { id: string; kind: SlideKind; title: string; text: string; lane: string | null; file: string | null; sheet: string | null; chart: number | null };
type DeckHead = { handle: string; title: string; maker: string; made: string; folder: string };
export type DeckRow = DeckHead & Standing;
export type DeckView = DeckHead & { share: Share; may: { edit: boolean; share: boolean }; slides: (Slide & { drawn?: unknown })[] };

const text = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));
const isAgent = (actor: string) => actor.startsWith("agent:");
const json = <T>(s: unknown, or: T): T => { try { return (JSON.parse(text(s) || "null") as T) ?? or; } catch { return or; } };

export class Decks {
  readonly p: Praxis;
  private readonly docs: Docs;
  private readonly sheets: Sheets | null;
  constructor(docs: Docs, o: { sheets?: Sheets | null } = {}) { this.docs = docs; this.p = docs.p; this.sheets = o.sheets ?? null; }
  private space() { return this.docs.space(); }
  private thing(d: Item): Thing { return { maker: d.maker, share: shareOf(json(d.fields.share, {})) }; }
  private deck(v: Viewer, handle: string): { d: Item; t: Thing } {
    const m = /^DECK-(\d+)$/.exec(handle);
    const d = m ? this.p.numbered(this.space().id, Number(m[1]), "DECK") : null;
    if (!d || d.archived) throw new Refused("No such deck.", 404);
    const t = this.thing(d);
    if (!mayOpen(v, t)) throw new Refused("No such deck.", 404);
    return { d, t };
  }
  private writes(v: Viewer, t: Thing) { return !!v && mayEdit(v, t) && (!isAgent(v.actor) || v.actor === t.maker || v.admin); }
  private slideItems(d: Item) { return this.p.items(this.space().id, { kind: "SLIDE", parent: d.id, archived: false }); }
  private slideOf(s: Item): Slide {
    const kind = (SLIDES as readonly string[]).includes(text(s.fields.type)) ? (text(s.fields.type) as SlideKind) : "bullets";
    return { id: s.id, kind, title: text(s.fields.heading), text: text(s.fields.text), lane: text(s.fields.lane) || null,
             file: text(s.fields.file) || null, sheet: text(s.fields.sheet) || null, chart: s.fields.chart == null || s.fields.chart === "" ? null : Number(s.fields.chart) };
  }
  /** a slide's fields, made safe */
  private fieldsOf(o: Record<string, unknown>) {
    const kind = (SLIDES as readonly string[]).includes(text(o.kind)) ? text(o.kind) : "bullets";
    const words = text(o.text), heading = text(o.title).trim();
    if (words.length > TEXT_MOST || heading.length > TITLE_MOST) throw new Refused(`A slide holds a title of ${TITLE_MOST} letters and ${TEXT_MOST} more.`);
    const lane = text(o.lane).trim(), file = text(o.file).trim(), sheet = text(o.sheet).trim();
    if (lane && !/^[a-z0-9-]{1,30}$/.test(lane)) throw new Refused("A speaker is a channel.");
    if (file && !/^FILE-\d+$/.test(file)) throw new Refused("A picture is a DRIVE file, FILE-n.");
    if (sheet && !/^SHEET-\d+$/.test(sheet)) throw new Refused("A chart is from a sheet, SHEET-n.");
    return { title: kind, type: kind, heading, text: words, lane, file, sheet, chart: o.chart == null || o.chart === "" ? "" : String(Math.max(0, Math.trunc(Number(o.chart)) || 0)) };
  }

  list(v: Viewer, folder?: string): DeckRow[] {
    return this.p.items(this.space().id, { kind: "DECK", archived: false })
      .filter((d) => mayOpen(v, this.thing(d)) && (!folder || text(d.fields.folder) === folder))
      .map((d) => ({ handle: d.handle, title: d.title, maker: d.maker, made: d.made, folder: text(d.fields.folder), ...standing(v, this.thing(d)) }))
      .sort((a, b) => b.made.localeCompare(a.made));
  }

  make(v: Viewer, o: { title?: unknown; folder?: unknown; share?: unknown; slides?: unknown }): string {
    if (!v) throw new Refused("Sign in first.", 401);
    const title = text(o.title).trim();
    if (!title || title.length > TITLE_MOST) throw new Refused(`A deck needs a title, at most ${TITLE_MOST} letters.`);
    const share = o.share === undefined ? ONLY_ME : shareOf(o.share);
    const bad = refuseShare(v, { maker: v.actor, share: ONLY_ME }, share);
    if (bad) throw new Refused(bad, 403);
    const folder = text(o.folder).trim().slice(0, 60);
    const id = this.p.make(this.space().id, "DECK", { title, share: JSON.stringify(share), ...(folder ? { folder } : {}) }, { actor: v.actor });
    const slides = Array.isArray(o.slides) && o.slides.length ? o.slides.slice(0, SLIDES_MOST) : [{ kind: "title", title }];
    for (const s of slides) this.p.make(this.space().id, "SLIDE", this.fieldsOf(s ?? {}), { actor: v.actor, parent: id });
    return this.p.item(id)!.handle;
  }

  /** a deck, slide by slide; a chart slide carries its chart as the viewer may see the sheet (or nothing) */
  read(v: Viewer, handle: string): DeckView {
    const { d, t } = this.deck(v, handle);
    const slides = this.slideItems(d).map((s) => {
      const sl = this.slideOf(s);
      if (sl.kind !== "chart" || !sl.sheet || !this.sheets) return sl;
      try {
        const sh = this.sheets.read(v, sl.sheet), c = sh.charts[sl.chart ?? 0];
        return { ...sl, drawn: c ? { chart: c, values: sh.values } : null };
      } catch { return { ...sl, drawn: null }; }   // a sheet this viewer may not open draws nothing
    });
    return { handle: d.handle, title: d.title, maker: d.maker, made: d.made, folder: text(d.fields.folder), share: t.share,
             may: { edit: this.writes(v, t), share: mayShare(v, t) }, slides };
  }

  private slide(d: Item, id: string): Item {
    const s = this.p.item(String(id));
    if (!s || s.kind !== "SLIDE" || s.parent !== d.id || s.archived) throw new Refused("No such slide.", 404);
    return s;
  }
  private editing(v: Viewer, handle: string) {
    const { d, t } = this.deck(v, handle);
    if (!this.writes(v, t)) throw new Refused("You may watch this deck, not change it.", 403);
    return d;
  }
  /** a slide added, after another or at the end; its id */
  add(v: Viewer, handle: string, o: Record<string, unknown>): string {
    const d = this.editing(v, handle);
    if (this.p.items(this.space().id, { kind: "SLIDE", parent: d.id }).length >= SLIDES_MOST) throw new Refused("That deck is full.", 409);
    const after = o.after === undefined ? undefined : o.after === null ? null : String(o.after);
    return this.p.make(this.space().id, "SLIDE", this.fieldsOf(o), { actor: v!.actor, parent: d.id, ...(after !== undefined ? { after } : {}) });
  }
  edit(v: Viewer, handle: string, id: string, o: Record<string, unknown>) {
    const d = this.editing(v, handle), s = this.slide(d, id), was = this.slideOf(s);
    const f = this.fieldsOf({ kind: was.kind, title: was.title, text: was.text, lane: was.lane, file: was.file, sheet: was.sheet, chart: was.chart, ...o });
    this.p.transaction(() => { for (const [k, val] of Object.entries(f)) if (text(s.fields[k]) !== text(val)) this.p.set(s.id, k, val, { actor: v!.actor }); });
  }
  remove(v: Viewer, handle: string, id: string) { const d = this.editing(v, handle); this.p.archive(this.slide(d, id).id, true, { actor: v!.actor }); }
  move(v: Viewer, handle: string, id: string, after: unknown) {
    const d = this.editing(v, handle), s = this.slide(d, id);
    this.p.move(s.id, d.id, { after: after == null || after === "" ? null : this.slide(d, String(after)).id, actor: v!.actor });
  }
  rename(v: Viewer, handle: string, o: { title?: unknown; folder?: unknown }) {
    const d = this.editing(v, handle);
    if (o.title !== undefined) {
      const title = text(o.title).trim();
      if (!title || title.length > TITLE_MOST) throw new Refused(`A deck needs a title, at most ${TITLE_MOST} letters.`);
      this.p.set(d.id, "title", title, { actor: v!.actor });
    }
    if (o.folder !== undefined) this.p.set(d.id, "folder", text(o.folder).trim().slice(0, 60), { actor: v!.actor });
  }
  share(v: Viewer, handle: string, next: unknown): Share {
    const { d, t } = this.deck(v, handle), s = shareOf(next), bad = refuseShare(v, t, s);
    if (bad) throw new Refused(bad, 403);
    this.p.set(d.id, "share", JSON.stringify(s), { actor: v!.actor });
    return s;
  }
  archive(v: Viewer, handle: string) {
    const { d, t } = this.deck(v, handle);
    if (!mayShare(v, t)) throw new Refused("Only its maker or an admin puts a deck away.", 403);
    this.p.archive(d.id, true, { actor: v!.actor });
  }
}

/** one request to /api/workspace/decks<rest>: what to answer, or null (not found) */
export function decksAnswer(dk: Decks, v: Viewer, method: string, rest: string, body: Record<string, any>, q: URLSearchParams): object | null {
  if (rest === "" && method === "GET") return { decks: dk.list(v, q.get("folder") ?? undefined) };
  if (rest === "" && method === "POST") return { handle: dk.make(v, body) };
  const m = /^\/(DECK-\d+)$/.exec(rest);
  if (!m) return null;
  const h = m[1];
  if (method === "GET") return { deck: dk.read(v, h) };
  if (method !== "POST") return null;
  const slide = String(body.slide ?? "");
  switch (body.do) {
    case "add": return { slide: dk.add(v, h, body), deck: dk.read(v, h) };
    case "edit": dk.edit(v, h, slide, body); break;
    case "remove": dk.remove(v, h, slide); break;
    case "move": dk.move(v, h, slide, body.after); break;
    case "rename": dk.rename(v, h, body); break;
    case "share": dk.share(v, h, body.share); break;
    case "archive": dk.archive(v, h); return { archived: h };
    default: throw new Refused("Do one of: add, edit, remove, move, rename, share, archive.");
  }
  return { deck: dk.read(v, h) };
}
