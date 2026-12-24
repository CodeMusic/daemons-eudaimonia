// E-165: what a guest reads of THE MANIFOLD WORKSPACE (docs/superpowers/specs/2026-12-22-guest-safe-design.md). A doc, a
// sheet, a deck or a file is locked until its maker opens it, and a person's words in somebody else's thing until they open
// those too. A yes is for the thing as it stands: any change to it shuts it again. Every view is built here field by field.
import { createHash } from "node:crypto";
import { Refused } from "./accounts.ts";
import { decoded, pageWords } from "./ceremony_guests.ts";
import { unpriced } from "./daebook.ts";
import type { Docs } from "./docs.ts";
import type { Drive } from "./drive.ts";
import { cellAt } from "./formula.ts";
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

/** a guest's words: no pay, and no numbers of ours, which would say how many there are */
const CALLED: Record<string, string> = { DOC: "a doc", SHEET: "a sheet", DECK: "a deck", FILE: "a file", EVENT: "a day" };
export const reworded = (t: string) => unpriced(t).replace(/\b(DOC|SHEET|DECK|FILE|EVENT)-\d+\b/gi, (_, k: string) => CALLED[k.toUpperCase()]);
/** a table read down its columns: a name can be split over two rows */
const down = (rows: string[][]) => { const cols: string[][] = []; for (const r of rows) r.forEach((x, c) => (cols[c] ??= []).push(x)); return cols.map((c) => c.join("\n")).join("\n"); };
const piped = (t: string) => down(t.split("\n").filter((l) => l.includes("|") && !/^[\s|:-]+$/.test(l)).map((l) => l.trim().replace(/^\||\|$/g, "").split("|")));
const CELLS = [/("(?:[^"]|"")*"|[^,]*)(?:,|$)/g, /("(?:[^"]|"")*"|[^;]*)(?:;|$)/g, /("(?:[^"]|"")*"|[^\t]*)(?:\t|$)/g];   // some write a CSV with ; or a tab
const columns = (t: string) => { const rows = t.split("\n"); return CELLS.map((by) => down(rows.map((l) => [...l.matchAll(by)].map((m) => m[1])))); };
const CODED = /&#x[0-9a-f]{1,6};?|&#\d{1,7};?|\\u[0-9a-f]{4}|&[a-z]+;/gi;
/** what `find` finds once the codes in a text are undone, put in its place; every other character stays as it was written */
const swapped = (t: string, find: RegExp, put: (m: RegExpMatchArray) => string | null): string => {
  if (t.search(CODED) < 0) return t.replace(find, (...m) => put(m as unknown as RegExpMatchArray) ?? m[0]);
  let open = "", from = 0;
  const begins: number[] = [], ends: number[] = [];   // where in `t` each character of `open` was written
  const asIs = (to: number) => { for (let i = from; i < to; i++) { begins.push(i); ends.push(i + 1); } open += t.slice(from, to); };
  for (const m of t.matchAll(CODED)) {
    asIs(m.index);
    from = m.index + m[0].length;
    const as = decoded(m[0]);
    for (let i = 0; i < as.length; i++) { begins.push(m.index); ends.push(from); }
    open += as;
  }
  asIs(t.length);
  let out = "", at = 0;
  for (const m of open.matchAll(find)) {
    const as = put(m);
    if (as !== null) { out += t.slice(at, begins[m.index]) + as; at = ends[m.index + m[0].length - 1]; }
  }
  return out + t.slice(at);
};
const PAY = /\b\d[\d,.]*(\s*(?:staters?|st)\b)?/gi, OURS = /\b(DOC|SHEET|DECK|FILE|EVENT)-\d+\b/gi;
const PLAIN_PAY = /\b\d[\d,.]*(\s*staters?\b)?/gi, PLAIN_OURS = /\b(DOC|SHEET|DECK|FILE|EVENT)-\d+\b/g;   // in code: "2 st" and "doc-7" may be its own
const inWords = (t: string) => reworded(swapped(swapped(t, PAY, (m) => (m[1] ? "some staters" : null)), OURS, (m) => CALLED[m[1].toUpperCase()]));
const inCode = (t: string, space = " ") => {
  const put = (w: string) => w.replaceAll(" ", space);
  return swapped(swapped(t, PLAIN_PAY, (m) => (m[1] ? put("some staters") : null)), PLAIN_OURS, (m) => put(CALLED[m[1]]));
};
/** whether a quoted value is one a tag shows, or a reader is told */
const shown = (before: string) => { const b = before.trimEnd(); return b.endsWith("=") && /\b(?:title|alt|label|placeholder)$/i.test(b.slice(0, -1).trimEnd().slice(-20)); };
/** a tag, a style or a script; a space in a tag's bare value is written as a code, or it would end the value there */
const rewordedCode = (t: string, tag: boolean) => {
  const parts = t.split(/("[^"]*"|'[^']*')/);
  return parts.map((x, i) => (i % 2 === 0 ? inCode(x, tag ? "&#32;" : " ") : shown(parts[i - 1]) ? x[0] + inWords(x.slice(1, -1)) + x[0] : inCode(x))).join("");
};
/** an HTML file reworded: its words and comments as any text, its code (tags, styles, scripts) only where a handle or pay is plainly meant */
const rewordedPage = (html: string): string => {
  const START = /<(?:(!--)|(script|style)\b|[a-z/!?])/gi;
  let out = "", from = 0;
  for (;;) {
    START.lastIndex = from;
    const m = START.exec(html);
    if (!m) return out + inWords(html.slice(from));
    out += inWords(html.slice(from, m.index));
    const close = m[1] ? /-->/g : m[2] ? new RegExp(`</${m[2]}`, "gi") : />/g;
    close.lastIndex = m.index + m[0].length;
    const e = close.exec(html), end = e ? e.index + (m[2] ? 0 : e[0].length) : html.length, part = html.slice(m.index, end);
    out += m[1] ? inWords(part) : rewordedCode(part, !m[2]);
    if (!e) return out;
    from = end;
  }
};
/** escapes undone as a page, a style or a script would */
const unhidden = (t: string) => decoded(t.replace(/\\x([0-9a-f]{2})/gi, "\\u00$1")).replace(/\\([0-9a-f]{1,6})\s?/gi, (m, h: string) => { const n = parseInt(h, 16); return n > 0x10ffff ? m : String.fromCodePoint(n); });
/** something carried inside a text as bytes */
const CARRIED = /\bdata:[\w.+-]{0,60}[/;]/i;

/** kept on the thing itself: who said yes, to exactly which words; and an admin's lock over it */
type Said = { opens: Record<string, string>; held?: true };
type Part = { by: ReadonlySet<string>; words: string[]; /** as a guest gets it; null where what it shows is locked */ give: (check: Check) => object | null };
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
  /** how often a no was said about a thing, so a yes still being checked is not written over it */
  private readonly noes = new Map<string, number>();
  private get p() { return this.docs.p; }
  private under(i: Item, kind: string) { return this.p.items(this.docs.space().id, { kind, parent: i.id, archived: false }); }
  private things(kind: Kind) { return this.p.items(this.docs.space().id, { kind, archived: false }); }
  private find(handle: unknown): Item | null {
    const m = typeof handle === "string" ? HANDLE.exec(handle) : null, i = m && this.p.numbered(this.docs.space().id, Number(m[2]), m[1]);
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

  /** as it stands: its words, and who it is shared with */
  private whole(i: Item): Whole { const w = this.read(i); return { ...w, of: hash([w.of, text(i.fields.share)]) }; }
  private read(i: Item): Whole {
    const head: Part = { by: this.people(i, ["title"]), words: [i.title], give: () => null };
    const part = (b: Item, fields: string[], words: string[], give: Part["give"]): Part => ({ by: this.people(b, fields), words, give });
    if (i.kind === "DOC") {
      const blocks = this.under(i, "BLOCK"), ids = new Set(blocks.map((b) => b.id));
      return { of: hash([i.title, blocks.map((b) => [b.fields.type, b.fields.text])]), head, all: false,
        more: blocks.some((b) => this.p.notes(b.id).length > 0) || this.p.proposals(this.docs.space().id, "open").some((s) => ids.has(s.item)),
        parts: blocks.map((b) => {
          const type = text(b.fields.type), t = text(b.fields.text), file = type === "picture" ? /^\s*(FILE-\d+)\s*$/i.exec(t)?.[1].toUpperCase() : null;
          return part(b, ["text"], type === "table" ? [t, piped(t)] : [t], (check) => {
            if (!file) return { type, text: reworded(t) };
            const f = this.open(this.find(file), "FILE", check);
            return f && { type, text: "", file: f.i.id };
          });
        }) };
    }
    if (i.kind === "DECK") {
      const slides = this.under(i, "SLIDE"), f = (s: Item, k: string) => text(s.fields[k]), all = ["type", "heading", "text", "lane", "file", "sheet", "chart"];
      return { of: hash([i.title, slides.map((s) => all.map((k) => f(s, k)))]), head, all: false, more: false,
        parts: slides.map((s) => part(s, all, [f(s, "heading"), f(s, "text"), f(s, "lane")], (check) => {
          const slide = { kind: f(s, "type"), title: reworded(f(s, "heading")), text: reworded(f(s, "text")), lane: f(s, "lane") || null };
          if (slide.kind === "picture" && f(s, "file")) { const p = this.open(this.find(f(s, "file")), "FILE", check); return p && { ...slide, file: p.i.id }; }
          if (slide.kind !== "chart") return slide;
          const from = this.sheetOf(this.find(f(s, "sheet")), check), chart = from?.charts[Number(f(s, "chart")) || 0];
          return chart ? { ...slide, drawn: { chart, values: from!.values } } : null;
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
  private given(i: Item, w: Whole, s: Said, check: Check): { views: object[]; left: boolean } | null {
    const yes = (who: string) => s.opens[who] === w.of, agreed = (p: Part) => [...p.by].every((who) => who === i.maker || yes(who));
    if (s.held || w.shut || !yes(i.maker) || !agreed(w.head)) return null;
    const some = w.parts.filter(agreed).flatMap((p) => { const v = p.give(check); return v ? [{ p, v }] : []; }), parts = some.map((x) => x.p);
    if ((w.all && parts.length < w.parts.length) || (w.parts.length && !parts.length) || this.why(w, parts, check)) return null;
    return { views: some.map((x) => x.v), left: parts.length < w.parts.length || w.more };
  }
  private why(w: Whole, parts: Part[], check: Check): string | null {
    for (const p of [w.head, ...parts]) for (const t of p.words) { const no = check(t); if (no) return no; }
    return check([w.head, ...parts].flatMap((p) => p.words).join("\n"));   // a name split over two parts
  }

  private row(i: Item): GuestRow {
    return { id: i.id, title: reworded(i.title), maker: isPerson(i.maker) ? MEMBER : i.maker, made: i.made };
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
    return g && { ...this.row(g.i), locked: g.left, parts: g.views };
  }
  sheet(id: string, check: Check) { return this.sheetOf(this.byId(id), check); }
  private sheetOf(i: Item | null, check: Check): (GuestRow & Pick<SheetView, "values" | "charts" | "size">) | null {
    const g = this.open(i, "SHEET", check), v = g && this.sheets?.read({ actor: g.i.maker, admin: false, fields: [], bands: [], employers: [] }, g.i.handle);
    if (!v || this.valuesWhy(v.values, check)) return null;
    const values = Object.fromEntries(Object.entries(v.values).map(([ref, x]) => [ref, typeof x === "string" ? reworded(x) : x]));
    return { ...this.row(g.i), values, charts: v.charts.map((c) => ({ ...c, title: reworded(text(c.title)) })), size: v.size };
  }
  deck(id: string, check: Check): GuestThing | null {
    const g = this.open(this.byId(id), "DECK", check);
    return g && { ...this.row(g.i), locked: g.left, parts: g.views };
  }
  async file(id: string, check: Check): Promise<{ name: string; mime: string; bytes: Buffer } | null> {
    const g = this.open(this.byId(id), "FILE", check);
    if (!g || !this.drive) return null;
    const of = this.whole(g.i).of, got = await this.bytes(g.i, check), still = this.open(this.byId(id), "FILE", check);   // it may be locked while it is fetched
    return "why" in got || !still || this.whole(still.i).of !== of ? null : { name: reworded(g.i.title), ...got };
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
    const html = /^text\/html\b/i.test(got.mime) || /^text\/html\b/i.test(text(f.fields.mime)), mime = text(f.fields.mime), open = unhidden(words);
    if (CARRIED.test(words) || CARRIED.test(open)) return { why: "It carries something the site can't read to check." };
    let why: string | null = null;
    for (const t of html ? [pageWords(words), pageWords(open)] : [words, open, piped(open), ...(/^text\/csv/i.test(mime) ? columns(open) : [])]) why ??= check(t);
    return why ? { why } : { mime: `${html ? "text/html" : mime.split(";")[0]}; charset=utf-8`, bytes: Buffer.from(html ? rewordedPage(words) : reworded(words)) };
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

  /** what they ask about, as it is now. One who can't open it may still take their own yes back */
  private asked(v: Viewer, handle: unknown, read: unknown) {
    const i = this.find(handle), s = i && this.said(i);
    if (!v || !i || !s || (!mayOpen(v, this.thing(i)) && !(read === false && Object.hasOwn(s.opens, v.actor)))) throw new Refused("Nothing like that.", 404);
    const w = this.whole(i);
    return { v, i, s, w, admin: v.admin && isPerson(v.actor), voice: this.voice(v, i, w) };
  }
  /** a yes or a no: the maker's for the thing, a person's for their own words in it. An admin locks anyone's, and lifts only that */
  async say(viewer: Viewer, handle: unknown, read: unknown, check: Check): Promise<GuestState> {
    let a = this.asked(viewer, handle, read);
    if (typeof read !== "boolean") throw new Refused("read is true or false.");
    if (read && a.i.kind === "FILE" && a.voice && !a.s.held && !a.w.shut) {
      const of = a.w.of, noes = this.noes.get(a.i.id), why = await this.fileWhy(a.i, check);
      if (why) throw new Refused(`${why} It stays members only.`, 409);
      a = this.asked(viewer, handle, read);
      if (a.w.of !== of || this.noes.get(a.i.id) !== noes) throw new Refused("It changed while it was being checked. Look again.", 409);
    }
    // nothing waits from here on, so what is written is worked from what is kept
    const { v, i, s, w, admin, voice } = a;
    const keep = (to: Said) => this.p.set(i.id, "guests", JSON.stringify({ opens: Object.fromEntries(Object.entries(to.opens).filter(([, of]) => of === w.of)), ...(to.held ? { held: true } : {}) }), { actor: v.actor });
    if (!read) {
      this.noes.set(i.id, (this.noes.get(i.id) ?? 0) + 1);
      const own = voice ?? (Object.hasOwn(s.opens, v.actor) ? v.actor : null), { [own ?? ""]: _, ...opens } = s.opens;
      if (!own && !admin) throw new Refused("Only its maker, or an admin, locks it.", 403);
      keep({ opens, ...(s.held || (admin && own !== i.maker) ? { held: true } : {}) });
    } else if (s.held) {
      if (!admin) throw new Refused("An admin keeps this members only.", 403);
      keep({ opens: s.opens });
    } else {
      if (!voice) throw new Refused("Only its maker opens it to guests, and a person their own words in it.", 403);
      const next: Said = { opens: { ...s.opens, [voice]: w.of } }, theirs = w.parts.filter((p) => [...p.by].every((who) => who === i.maker || next.opens[who] === w.of));
      const why = w.shut ?? this.why(w, theirs, check) ?? this.why(w, theirs.filter((p) => p.give(check)), check)
        ?? (i.kind === "SHEET" && this.sheets && theirs.length === w.parts.length ? this.valuesWhy(this.valuesOf(i), check) : null);
      if (why) throw new Refused(`${why} It stays members only.`, 409);
      keep(next);
    }
    return this.state(v, i.handle, check);
  }
  private async fileWhy(f: Item, check: Check) { if (!this.drive) return "This site keeps no DRIVE."; const got = await this.bytes(f, check); return "why" in got ? got.why : null; }
  private valuesOf(i: Item) { return this.sheets!.read({ actor: i.maker, admin: false, fields: [], bands: [], employers: [] }, i.handle).values; }
  /** a sheet's words as they are read: each cell, along the rows and down the columns. A formula can make what no cell says */
  private valuesWhy(values: SheetView["values"], check: Check): string | null {
    const cells = Object.entries(values).flatMap(([ref, x]) => { const at = cellAt(ref); return at && typeof x === "string" ? [{ col: at[0], row: at[1], x }] : []; });
    const rows = [...cells].sort((a, b) => a.row - b.row || a.col - b.col), cols = [...cells].sort((a, b) => a.col - b.col || a.row - b.row);
    for (const t of [...cells.map((c) => c.x), ...[rows, cols].map((l) => l.map((c) => c.x).join("\n"))]) { const no = check(t); if (no) return no; }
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
