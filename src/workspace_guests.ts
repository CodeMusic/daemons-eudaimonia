// E-165: what a guest reads of THE MANIFOLD WORKSPACE (docs/superpowers/specs/2026-12-22-guest-safe-design.md). A doc, a
// sheet, a deck or a file is locked until its maker opens it, and a person's words in somebody else's thing until they open
// those too. A yes is for the thing as it stands: any change to it shuts it again. Every view is built here field by field.
import { createHash } from "node:crypto";
import { Refused } from "./accounts.ts";
import { pageWords } from "./ceremony_guests.ts";
import { unpriced } from "./daebook.ts";
import type { Docs } from "./docs.ts";
import type { Drive } from "./drive.ts";
import type { Check } from "./guest_safe.ts";
import type { Item } from "./praxis.ts";
import { mayOpen, ONLY_ME, shareOf, type Share, type Viewer } from "./share.ts";
import type { Sheets, SheetView } from "./sheets.ts";

const KINDS = { DOC: "docs", SHEET: "sheets", DECK: "decks", FILE: "files" } as const;
type Kind = keyof typeof KINDS;
const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const HANDLE = /^(DOC|SHEET|DECK|FILE)-(\d+)$/;
const SITE = "eudaimonia", MEMBER = "A member", TEXT_FILE_MOST = 1024 * 1024;

const text = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));
const json = <T>(v: unknown, or: T): T => { try { return (JSON.parse(text(v) || "null") as T) ?? or; } catch { return or; } };
const isPerson = (actor: string) => actor.startsWith("person:");
const hash = (v: unknown) => createHash("sha256").update(typeof v === "string" || Buffer.isBuffer(v) ? v : JSON.stringify(v)).digest("base64url");

/** kept on the thing itself: who said yes, to exactly which words; and an admin's lock over it */
type Said = { opens: Record<string, string>; held?: true };
type Part = { by: ReadonlySet<string>; words: string[]; give: () => object | null };
type Whole = { of: string; head: Part; parts: Part[]; /** one part a guest can't have shuts it all */ all: boolean; /** why nobody can open it */ shut?: string; more: boolean };

/** its id, not its handle: DOC-21 would say how many there are */
export type GuestRow = { id: string; title: string; maker: string; made: string };
export type GuestThing = GuestRow & { locked: boolean; parts: object[] };
export type GuestState = { read: "all" | "part" | "none"; open: boolean; lock: boolean; /** their say is over their own words in it, not the whole */ words?: true };

export class WorkspaceGuests {
  private readonly docs: Docs;
  private readonly sheets: Sheets | null;
  private readonly drive: Drive | null;
  constructor(docs: Docs, o: { sheets?: Sheets | null; drive?: Drive | null } = {}) { this.docs = docs; this.sheets = o.sheets ?? null; this.drive = o.drive ?? null; }
  private get p() { return this.docs.p; }
  private under(i: Item, kind: string) { return this.p.items(this.docs.space().id, { kind, parent: i.id, archived: false }); }
  private things(kind: Kind) { return this.p.items(this.docs.space().id, { kind, archived: false }); }
  private find(handle: unknown): Item | null {
    const m = HANDLE.exec(text(handle)), i = m && this.p.numbered(this.docs.space().id, Number(m[2]), m[1]);
    return i && !i.archived ? i : null;
  }
  private byId(id: string): Item | null {
    const i = ID.test(id) ? this.p.item(id) : null;
    return i && !i.archived && i.space === this.docs.space().id ? i : null;
  }
  private said(i: Item): Said {
    const s = json<Partial<Said>>(i.fields.guests, {});
    return { opens: s.opens && typeof s.opens === "object" ? s.opens : {}, ...(s.held || (text(i.fields.guests) && !s.opens) ? { held: true } : {}) };   // one that can't be read is locked
  }

  /** the people who ever wrote these fields of it, whoever accepted their words */
  private people(i: Item, fields: readonly string[]): Set<string> {
    const by = new Set<string>();
    for (const e of this.p.log(i.id)) {
      const accepted = e.op === "accept" ? this.p.proposal(text((e.value as { proposal?: string })?.proposal)) : null;
      const wrote = e.op === "make" || (e.op === "set" && fields.includes(text(e.field))) ? e.actor : accepted && fields.includes(text(accepted.field)) ? accepted.actor : null;
      if (wrote && isPerson(wrote)) by.add(wrote);
    }
    return by;
  }

  private whole(i: Item): Whole {
    const head: Part = { by: this.people(i, ["title"]), words: [i.title], give: () => null };
    const part = (b: Item, fields: string[], words: string[], give: Part["give"]): Part => ({ by: this.people(b, fields), words, give });
    if (i.kind === "DOC") {
      const blocks = this.under(i, "BLOCK"), ids = new Set(blocks.map((b) => b.id));
      return { of: hash([i.title, blocks.map((b) => [b.fields.type, b.fields.text])]), head, all: false,
        more: blocks.some((b) => this.p.notes(b.id).length > 0) || this.p.proposals(this.docs.space().id, "open").some((s) => ids.has(s.item)),
        parts: blocks.map((b) => part(b, ["text"], [text(b.fields.text)], () => ({ type: text(b.fields.type), text: unpriced(text(b.fields.text)) }))) };
    }
    if (i.kind === "DECK") {
      const slides = this.under(i, "SLIDE"), f = (s: Item, k: string) => text(s.fields[k]), all = ["type", "heading", "text", "lane", "file", "sheet", "chart"];
      return { of: hash([i.title, slides.map((s) => all.map((k) => f(s, k)))]), head, all: false, more: false,
        parts: slides.map((s) => part(s, all, [f(s, "heading"), f(s, "text"), f(s, "lane")], () => {
          const give = { kind: f(s, "type"), title: unpriced(f(s, "heading")), text: unpriced(f(s, "text")), lane: f(s, "lane") || null };
          if (give.kind === "picture") return { ...give, file: f(s, "file") || null };
          return give.kind === "chart" ? { ...give, sheet: f(s, "sheet"), chart: Number(f(s, "chart")) || 0 } : give;
        })) };
    }
    if (i.kind === "SHEET") {
      const cells = this.under(i, "CELL").filter((c) => text(c.fields.raw)), charts = json<{ title: string }[]>(i.fields.charts, []);
      const place = this.people(i, ["title", "charts"]);
      return { of: hash([i.title, text(i.fields.charts), cells.map((c) => [c.fields.ref, c.fields.raw]).sort()]), all: true, more: false,
        ...(json<unknown[]>(i.fields.live, []).length ? { shut: "It reads the record as it stands." } : {}),
        head: { ...head, by: place, words: [i.title, ...charts.map((c) => text(c.title))] },
        parts: cells.map((c) => part(c, ["raw"], [text(c.fields.raw)], () => ({}))) };
    }
    const source = text(i.fields.source), made = source && !source.startsWith("picture:") ? this.drive?.madeBytes(source) ?? null : null;
    return { of: hash([i.title, source, text(i.fields.hoard), made ? hash(made.bytes) : ""]), head, parts: [], all: true, more: false,
      ...((source.startsWith("picture:") && !isPerson(i.maker)) || this.readsAsText(i) ? {} : { shut: "The site can't read that kind of file to check it." }) };
  }
  /** kinds whose bytes are their words: JSON and XML can spell a name in escapes the check wouldn't see */
  private readsAsText(f: Item) { return /^text\/(plain|markdown|csv|html)(;|$)/i.test(text(f.fields.mime)); }

  /** what of it a guest may have: null, or the parts, and whether some are kept back */
  private given(i: Item, w: Whole, s: Said, check: Check): { parts: Part[]; left: boolean } | null {
    const yes = (who: string) => s.opens[who] === w.of, agreed = (p: Part) => [...p.by].every((who) => who === i.maker || yes(who));
    if (s.held || w.shut || !yes(i.maker) || !agreed(w.head)) return null;
    const parts = w.parts.filter(agreed);
    if ((w.all && parts.length < w.parts.length) || (w.parts.length && !parts.length) || this.why(w, parts, check)) return null;
    return { parts, left: parts.length < w.parts.length || w.more };
  }
  private why(w: Whole, parts: Part[], check: Check): string | null {
    for (const p of [w.head, ...parts]) for (const t of p.words) { const no = check(t); if (no) return no; }
    return check([w.head, ...parts].flatMap((p) => p.words).join("\n"));   // a name split over two parts
  }

  private row(i: Item): GuestRow {
    return { id: i.id, title: unpriced(i.title), maker: isPerson(i.maker) ? MEMBER : i.maker, made: i.made };
  }
  /** what a guest finds on a shelf, and that something else is there, never how much */
  list(kind: "docs" | "sheets" | "decks" | "files", check: Check): { rows: GuestRow[]; locked: boolean } {
    const all = this.things((Object.keys(KINDS) as Kind[]).find((k) => KINDS[k] === kind)!);
    const rows = all.filter((i) => text(i.fields.guests) && this.given(i, this.whole(i), this.said(i), check)).map((i) => this.row(i));
    return { rows: rows.sort((a, b) => b.made.localeCompare(a.made)), locked: rows.length < all.length };
  }
  private open(i: Item | null, kind: Kind, check: Check) {
    if (!i || i.kind !== kind || !text(i.fields.guests)) return null;
    const g = this.given(i, this.whole(i), this.said(i), check);
    return g && { i, ...g };
  }

  doc(id: string, check: Check): GuestThing | null {
    const g = this.open(this.byId(id), "DOC", check);
    return g && { ...this.row(g.i), locked: g.left, parts: g.parts.map((p) => p.give()!) };
  }
  sheet(id: string, check: Check) { return this.sheetOf(this.byId(id), check); }
  private sheetOf(i: Item | null, check: Check): (GuestRow & Pick<SheetView, "values" | "charts" | "size">) | null {
    const g = this.open(i, "SHEET", check), v = g && this.sheets?.read({ actor: g.i.maker, admin: false, fields: [], bands: [], employers: [] }, g.i.handle);
    if (!v) return null;
    const values = Object.fromEntries(Object.entries(v.values).map(([ref, x]) => [ref, typeof x === "string" ? unpriced(x) : x]));
    // a formula can join two cells into what neither says
    if (check(Object.values(values).filter((x) => typeof x === "string").join("\n")) !== null || Object.values(values).some((x) => typeof x === "string" && check(x) !== null)) return null;
    return { ...this.row(g.i), values, charts: v.charts.map((c) => ({ ...c, title: unpriced(text(c.title)) })), size: v.size };
  }
  /** a deck: a picture or a chart only where its own file or sheet is open too */
  deck(id: string, check: Check): GuestThing | null {
    const g = this.open(this.byId(id), "DECK", check);
    if (!g) return null;
    const slides = g.parts.flatMap((p) => {
      const s = p.give() as { kind: string; file?: string | null; sheet?: string; chart?: number };
      if (s.kind === "picture" && s.file) { const f = this.open(this.find(s.file), "FILE", check); return f ? [{ ...s, file: f.i.id }] : []; }
      if (s.kind !== "chart") return [s];
      const { sheet, chart, ...rest } = s, from = sheet ? this.sheetOf(this.find(sheet), check) : null, c = from?.charts[chart ?? 0];
      return c ? [{ ...rest, drawn: { chart: c, values: from!.values } }] : [];
    });
    return slides.length ? { ...this.row(g.i), locked: g.left || slides.length < g.parts.length, parts: slides } : null;
  }
  async file(id: string, check: Check): Promise<{ name: string; mime: string; bytes: Buffer } | null> {
    const g = this.open(this.byId(id), "FILE", check);
    if (!g || !this.drive) return null;
    const got = await this.bytes(g.i, check);
    return "why" in got ? null : { name: unpriced(g.i.title), ...got };
  }
  private async bytes(f: Item, check: Check): Promise<{ mime: string; bytes: Buffer } | { why: string }> {
    const got = await this.drive!.bytes(f), parts: Uint8Array[] = [];
    let n = 0;
    if (got.body) for await (const c of got.body as unknown as AsyncIterable<Uint8Array>) {
      if ((n += c.length) > (this.readsAsText(f) ? TEXT_FILE_MOST : 20 * TEXT_FILE_MOST)) return { why: "It is too long to check." };
      parts.push(c);
    }
    const bytes = Buffer.concat(parts);
    if (!this.readsAsText(f)) return { mime: "image/png", bytes };
    let words: string;
    try { words = new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { return { why: "The site can't read it to check it." }; }
    if (words.includes("\0")) return { why: "The site can't read it to check it." };
    const html = /^text\/html\b/i.test(got.mime) || /^text\/html\b/i.test(text(f.fields.mime)), why = check(html ? pageWords(words) : words);
    return why ? { why } : { mime: `${html ? "text/html" : text(f.fields.mime).split(";")[0]}; charset=utf-8`, bytes: Buffer.from(unpriced(words)) };
  }

  private thing(i: Item): { maker: string; share: Share } { return { maker: i.maker, share: i.fields.share ? shareOf(json(i.fields.share, {})) : ONLY_ME }; }
  /** whose yes this viewer can give: their own, or for what the site itself made, an admin's */
  private voice(v: NonNullable<Viewer>, i: Item, w: Whole): string | null {
    if (i.maker === v.actor || [w.head, ...w.parts].some((p) => p.by.has(v.actor))) return v.actor;
    return i.maker === SITE && v.admin && isPerson(v.actor) ? SITE : null;
  }
  /** what a member is told: what a guest reads of it now, and what they may do about it */
  state(v: Viewer, handle: string, check: Check): GuestState {
    const i = this.find(handle);
    if (!i || !v || !mayOpen(v, this.thing(i))) return { read: "none", open: false, lock: false };
    const w = this.whole(i), s = this.said(i), g = this.given(i, w, s, check), admin = v.admin && isPerson(v.actor), voice = this.voice(v, i, w);
    const mine = !!voice && s.opens[voice] === w.of;
    return { read: !g ? "none" : g.left ? "part" : "all", open: s.held ? admin : !!voice && !mine && !w.shut, lock: !s.held && (mine || (admin && s.opens[i.maker] === w.of)), ...(voice && voice !== i.maker && !admin ? { words: true as const } : {}) };
  }

  /** a yes or a no: the maker's for the thing, a person's for their own words in it. An admin locks anyone's, and lifts only that */
  async say(v: Viewer, handle: unknown, read: unknown, check: Check): Promise<GuestState> {
    const i = this.find(handle);
    if (!v || !i || !mayOpen(v, this.thing(i))) throw new Refused("Nothing like that.", 404);
    if (typeof read !== "boolean") throw new Refused("read is true or false.");
    const w = this.whole(i), s = this.said(i), admin = v.admin && isPerson(v.actor), voice = this.voice(v, i, w);
    const keep = (to: Said) => this.p.set(i.id, "guests", JSON.stringify({ opens: Object.fromEntries(Object.entries(to.opens).filter(([, of]) => of === w.of)), ...(to.held ? { held: true } : {}) }), { actor: v.actor });
    const { held: _, ...open } = s;
    if (s.held) {
      if (!admin) throw new Refused(read ? "An admin keeps this members only." : "It is members only already.", 403);
      if (read) keep(open);
    } else if (!read) {
      if (voice && (!admin || voice === i.maker || voice === SITE)) { const opens = { ...s.opens }; delete opens[voice]; keep({ opens }); }
      else if (admin) keep({ ...s, held: true });
      else throw new Refused("Only its maker, or an admin, locks it.", 403);
    } else {
      if (!voice) throw new Refused("Only its maker opens it to guests, and a person their own words in it.", 403);
      const next: Said = { opens: { ...s.opens, [voice]: w.of } }, ok = (p: Part) => [...p.by].every((who) => who === i.maker || next.opens[who] === w.of);
      const why = w.shut ?? this.why(w, w.parts.filter(ok), check) ?? (i.kind === "FILE" ? await this.fileWhy(i, check) : null)
        ?? (i.kind === "SHEET" && this.sheets && w.parts.every(ok) ? this.sheetWhy(i, check) : null);
      if (why) throw new Refused(`${why} It stays members only.`, 409);
      if (this.whole(this.find(handle)!).of !== w.of) throw new Refused("It changed while it was being checked. Look again.", 409);
      keep(next);
    }
    return this.state(v, i.handle, check);
  }
  private async fileWhy(f: Item, check: Check) { if (!this.drive) return "This site keeps no DRIVE."; const got = await this.bytes(f, check); return "why" in got ? got.why : null; }
  private sheetWhy(i: Item, check: Check): string | null {
    const v = this.sheets!.read({ actor: i.maker, admin: false, fields: [], bands: [], employers: [] }, i.handle), words = Object.values(v.values).filter((x): x is string => typeof x === "string");
    for (const t of [...words, words.join("\n")]) { const no = check(t); if (no) return no; }
    return null;
  }
}

/** one read of the workspace by a guest; null is not found, for a locked thing as for one that isn't there */
export function guestAnswer(g: WorkspaceGuests, rest: string, check: Check): object | null {
  const shelf = /^\/(docs|sheets|decks|drive)$/.exec(rest)?.[1];
  if (shelf) { const { rows, locked } = g.list(shelf === "drive" ? "files" : shelf as "docs", check); return { [shelf === "drive" ? "files" : shelf]: rows, locked }; }
  const m = /^\/(docs|sheets|decks)\/([0-9a-f-]{36})$/.exec(rest);
  if (!m) return null;
  const doc = m[1] === "docs" ? g.doc(m[2], check) : null, sheet = m[1] === "sheets" ? g.sheet(m[2], check) : null, deck = m[1] === "decks" ? g.deck(m[2], check) : null;
  return doc ? { doc } : sheet ? { sheet } : deck ? { deck } : null;
}
