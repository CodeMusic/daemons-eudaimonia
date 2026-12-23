// DOCS (d-Suite stage 3; spec section 4, plan stage 3): documents written together, in THE MANIFOLD WORKSPACE. Kept in
// PRAXIS, in a space of the workspace's own (its own database, as SOCIAL's: signed in only, given to no replica). A doc
// is an item of kind DOC (DOC-1, DOC-2...); its BLOCKS are items under it, in their order; a COMMENT is a note on a block;
// a SUGGESTION is a PRAXIS proposal on a block's text, which counts only once someone who may edit accepts it. So every
// change is an event with its author, and HISTORY is read from them. PRAXIS itself needed no change for any of it.
//
// One editor holds a block at a time: a lease of two minutes, renewed while they type. A daemon edits its own docs; on
// anyone else's its edit arrives as a SUGGESTION. A model only ever fills a block's words: code makes every block. The
// workspace never changes the record: nothing here writes a ticket, pay or a dial. Every word DRAFT.
import { px, type Form, type Item, type Praxis, type Space } from "./praxis.ts";
import { Refused } from "./accounts.ts";
import { mayEdit, mayOpen, mayShare, ONLY_ME, refuseShare, type Share, shareOf, standing, type Standing, type Thing, type Viewer } from "./share.ts";

export const BLOCKS = ["heading", "paragraph", "list", "quote", "table", "picture", "ticket", "daemon"] as const;
export type BlockType = (typeof BLOCKS)[number];

/** E-165: whose yes lets a guest read it, and to which words (workspace_guests.ts) */
const GUESTS = { type: "long" } as const;
export const FORM: Form = {
  name: "workspace", version: 6,   // 2: FILE (DRIVE) and EVENT (CALENDAR), d-Suite stage 4; 3: a FILE's source (4.3); 4: SHEET and CELL (7.1); 5: DECK and SLIDE (7.4); 6: guests (E-165)
  kinds: {
    DOC: { title: "Doc", prefix: "DOC", states: [{ name: "open", phase: "open" }],
           fields: { share: { type: "long" }, folder: { type: "text" }, guests: GUESTS } },
    BLOCK: { title: "Block", prefix: "BLOCK", states: [{ name: "open", phase: "open" }],
             fields: { type: { type: "choice", choices: [...BLOCKS] }, text: { type: "long" } } },
    // d-Suite 4.2: a file in DRIVE -- its bytes on THE HOARD, MANIFOLD's (drive.ts); here who may open it, and where it is
    FILE: { title: "File", prefix: "FILE", states: [{ name: "open", phase: "open" }],
            fields: { hoard: { type: "text" }, folder: { type: "text" }, share: { type: "long" }, mime: { type: "text" }, size: { type: "number" },
                      // 4.3: what a daemon made, kept where it was made ("picture:<id>", "certificate:CS-0001"): no bytes on THE HOARD
                      source: { type: "text" }, guests: GUESTS } },
    // d-Suite 7.1: a sheet (sheets.ts) and its cells, one item a cell under it; its live ranges and charts as JSON
    SHEET: { title: "Sheet", prefix: "SHEET", states: [{ name: "open", phase: "open" }],
             fields: { share: { type: "long" }, folder: { type: "text" }, live: { type: "long" }, charts: { type: "long" }, guests: GUESTS } },
    CELL: { title: "Cell", prefix: "CELL", states: [{ name: "open", phase: "open" }],
            fields: { ref: { type: "text" }, raw: { type: "long" } } },
    // d-Suite 7.4: a deck (decks.ts) and its slides, in order under it
    DECK: { title: "Deck", prefix: "DECK", states: [{ name: "open", phase: "open" }],
            fields: { share: { type: "long" }, folder: { type: "text" }, guests: GUESTS } },
    SLIDE: { title: "Slide", prefix: "SLIDE", states: [{ name: "open", phase: "open" }],
             fields: { type: { type: "text" }, heading: { type: "text" }, text: { type: "long" }, lane: { type: "text" },
                       file: { type: "text" }, sheet: { type: "text" }, chart: { type: "text" } } },
    // d-Suite 4.4: a person's own event on the CALENDAR (calendar.ts)
    EVENT: { title: "Event", prefix: "EVENT", states: [{ name: "open", phase: "open" }],
             fields: { day: { type: "text" }, time: { type: "text" }, share: { type: "long" } } },
  },
};

export const LEASE_MS = 2 * 60_000;
const TITLE_MOST = 200, TEXT_MOST = 20_000, BLOCKS_MOST = 2000, NOTE_MOST = 2000;

export type BlockView = { id: string; type: BlockType; text: string; maker: string;
                          comments: { id: string; text: string; by: string; at: string }[];
                          suggestions: { id: string; text: string; by: string; at: string }[];
                          held: { by: string; until: number } | null };
export type DocView = { handle: string; title: string; maker: string; made: string; folder: string; share: Share;
                        may: { edit: boolean; share: boolean; suggest: boolean }; blocks: BlockView[] };
export type DocRow = { handle: string; title: string; maker: string; made: string; folder: string } & Standing;

const text = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));
const isAgent = (actor: string) => !actor.startsWith("person:");
const at = (hlc: string) => px.hlcIso(hlc);

export class Docs {
  readonly p: Praxis;
  private readonly now: () => number;
  private readonly leases = new Map<string, { by: string; until: number }>();
  constructor(p: Praxis, o: { now?: () => number } = {}) { this.p = p; this.now = o.now ?? Date.now; }

  /** the workspace's own space (DRIVE and CALENDAR keep theirs in it too) */
  space(): Space {
    const s = this.p.spaces().find((x) => x.form?.name === FORM.name);
    if (s && (s.form?.version ?? 0) < FORM.version) { this.p.adopt(s.id, FORM, { actor: "eudaimonia" }); return this.p.space(s.id)!; }
    return s ?? this.p.space(this.p.makeSpace({ title: "MANIFOLD WORKSPACE", prefix: "MW", form: FORM, reach: "home", actor: "eudaimonia" }))!;
  }

  private thing(d: Item): Thing {
    let share = ONLY_ME;
    try { share = shareOf(JSON.parse(text(d.fields.share) || "{}")); } catch { /* a share that does not read is only its maker's */ }
    return { maker: d.maker, share };
  }

  /** the doc a handle names, if this viewer may open it (a doc they may not open is not there, to them) */
  private doc(v: Viewer, handle: string): { d: Item; t: Thing } {
    const m = /^DOC-(\d+)$/.exec(handle);
    const d = m ? this.p.numbered(this.space().id, Number(m[1]), "DOC") : null;
    if (!d || d.archived) throw new Refused("No such doc.", 404);
    const t = this.thing(d);
    if (!mayOpen(v, t)) throw new Refused("No such doc.", 404);
    return { d, t };
  }

  private block(d: Item, id: string): Item {
    const b = this.p.item(id);
    if (!b || b.kind !== "BLOCK" || b.parent !== d.id || b.archived) throw new Refused("No such block.", 404);
    return b;
  }

  /** may they write straight in? An editor may; a daemon only in its own docs (elsewhere it suggests) */
  private writes(v: Viewer, t: Thing) {
    return !!v && mayEdit(v, t) && (!isAgent(v.actor) || v.actor === t.maker || v.admin);
  }

  /** the docs this viewer may open, newest first; `folder` narrows them */
  list(v: Viewer, folder?: string): DocRow[] {
    return this.p.items(this.space().id, { kind: "DOC", archived: false })
      .filter((d) => mayOpen(v, this.thing(d)) && (!folder || text(d.fields.folder) === folder))
      .map((d) => { const t = this.thing(d);
        return { handle: d.handle, title: d.title, maker: d.maker, made: d.made, folder: text(d.fields.folder), ...standing(v, t) }; })
      .sort((a, b) => b.made.localeCompare(a.made));
  }

  /** a new doc, with its first blocks if given; its handle */
  make(v: Viewer, o: { title?: unknown; folder?: unknown; share?: unknown; blocks?: unknown }): string {
    if (!v) throw new Refused("Sign in first.", 401);
    const title = text(o.title).trim();
    if (!title || title.length > TITLE_MOST) throw new Refused(`A doc needs a title, at most ${TITLE_MOST} letters.`);
    const share = o.share === undefined ? ONLY_ME : shareOf(o.share);
    const bad = refuseShare(v, { maker: v.actor, share: ONLY_ME }, share);
    if (bad) throw new Refused(bad, 403);
    const folder = text(o.folder).trim().slice(0, 60);
    const id = this.p.make(this.space().id, "DOC", { title, share: JSON.stringify(share), ...(folder ? { folder } : {}) }, { actor: v.actor });
    for (const b of Array.isArray(o.blocks) ? o.blocks.slice(0, BLOCKS_MOST) : []) this.addTo(id, v.actor, b?.type, b?.text);
    return this.p.item(id)!.handle;
  }

  private addTo(doc: string, actor: string, type: unknown, words: unknown, after?: string | null): string {
    const t = BLOCKS.includes(type as BlockType) ? (type as BlockType) : "paragraph";
    const w = text(words);
    if (w.length > TEXT_MOST) throw new Refused(`A block holds at most ${TEXT_MOST} letters.`);
    if (this.p.items(this.space().id, { kind: "BLOCK", parent: doc }).length >= BLOCKS_MOST) throw new Refused("That doc is full.", 409);
    return this.p.make(this.space().id, "BLOCK", { title: t, type: t, text: w }, { actor, parent: doc, ...(after !== undefined ? { after } : {}) });
  }

  /** a doc, block by block, with what this viewer may do */
  read(v: Viewer, handle: string): DocView {
    const { d, t } = this.doc(v, handle), now = this.now();
    const open = this.p.proposals(this.space().id, "open");
    const blocks = this.p.items(this.space().id, { kind: "BLOCK", parent: d.id, archived: false }).map((b): BlockView => {
      const lease = this.leases.get(b.id);
      return { id: b.id, type: (BLOCKS.includes(b.fields.type as BlockType) ? b.fields.type : "paragraph") as BlockType, text: text(b.fields.text), maker: b.maker,
        comments: this.p.notes(b.id).map((n) => ({ id: n.id, text: n.text, by: n.actor, at: at(n.hlc) })),
        suggestions: open.filter((p) => p.item === b.id && p.field === "text").map((p) => ({ id: p.id, text: text((p.value as { text?: string })?.text ?? p.value), by: p.actor, at: at(p.hlc) })),
        held: lease && lease.until > now ? lease : null };
    });
    return { handle: d.handle, title: d.title, maker: d.maker, made: d.made, folder: text(d.fields.folder), share: t.share,
             may: { edit: this.writes(v, t), share: mayShare(v, t), suggest: !!v }, blocks };
  }

  /** hold a block to type in it, or renew the hold: refused while someone else holds it */
  hold(v: Viewer, handle: string, block: string): { until: number } {
    const { d, t } = this.doc(v, handle);
    if (!this.writes(v, t)) throw new Refused("You may suggest here, not edit.", 403);
    this.block(d, block);
    const now = this.now(), had = this.leases.get(block);
    if (had && had.until > now && had.by !== v!.actor) throw new Refused(`${had.by.replace(/^\w+:/, "")} is writing in that block.`, 409);
    const lease = { by: v!.actor, until: now + LEASE_MS };
    this.leases.set(block, lease);
    return { until: lease.until };
  }

  /** let a block go */
  release(v: Viewer, block: string) { const had = this.leases.get(block); if (had && had.by === v?.actor) this.leases.delete(block); }

  /** change a block's words (or its type). An editor holds it first, or takes it if it is free; anyone else's change, and
   *  a daemon's on someone else's doc, is a SUGGESTION instead. Says which it was. */
  edit(v: Viewer, handle: string, block: string, o: { text?: unknown; type?: unknown }): { done: "edited" | "suggested"; suggestion?: string } {
    const { d, t } = this.doc(v, handle), b = this.block(d, block), words = text(o.text);
    if (words.length > TEXT_MOST) throw new Refused(`A block holds at most ${TEXT_MOST} letters.`);
    if (!this.writes(v, t)) return { done: "suggested", suggestion: this.suggest(v, handle, block, words) };
    this.hold(v, handle, block);
    if (o.text !== undefined && words !== text(b.fields.text)) this.p.set(b.id, "text", words, { actor: v!.actor });
    if (o.type !== undefined) {
      if (!BLOCKS.includes(o.type as BlockType)) throw new Refused(`A block is one of: ${BLOCKS.join(", ")}.`);
      if (o.type !== b.fields.type) this.p.set(b.id, "type", o.type, { actor: v!.actor });
    }
    return { done: "edited" };
  }

  /** a new block, after another (or at the start: after null; at the end: not given) */
  add(v: Viewer, handle: string, o: { type?: unknown; text?: unknown; after?: unknown }): string {
    const { d, t } = this.doc(v, handle);
    if (!this.writes(v, t)) throw new Refused("You may suggest here, not edit.", 403);
    const after = o.after === undefined ? undefined : o.after === null ? null : this.block(d, text(o.after)).id;
    return this.addTo(d.id, v!.actor, o.type, o.text, after);
  }

  remove(v: Viewer, handle: string, block: string) {
    const { d, t } = this.doc(v, handle);
    if (!this.writes(v, t)) throw new Refused("You may suggest here, not edit.", 403);
    const b = this.block(d, block), had = this.leases.get(b.id);
    if (had && had.until > this.now() && had.by !== v!.actor) throw new Refused(`${had.by.replace(/^\w+:/, "")} is writing in that block.`, 409);
    this.p.archive(b.id, true, { actor: v!.actor });
  }

  move(v: Viewer, handle: string, block: string, after: unknown) {
    const { d, t } = this.doc(v, handle);
    if (!this.writes(v, t)) throw new Refused("You may suggest here, not edit.", 403);
    const b = this.block(d, block);
    this.p.move(b.id, d.id, { after: after == null ? null : this.block(d, text(after)).id, actor: v!.actor });
  }

  /** a SUGGESTION: new words for a block, counting only once accepted */
  suggest(v: Viewer, handle: string, block: string, words: string): string {
    if (!v) throw new Refused("Sign in first.", 401);
    const { d } = this.doc(v, handle), b = this.block(d, block);
    if (words.length > TEXT_MOST) throw new Refused(`A block holds at most ${TEXT_MOST} letters.`);
    return this.p.propose(b.id, { op: "set", field: "text", value: { text: words, base: null } }, { actor: v.actor });
  }

  /** ACCEPT or DECLINE a suggestion: someone who may edit, never on their own */
  decide(v: Viewer, handle: string, suggestion: string, accept: boolean) {
    const { d, t } = this.doc(v, handle);
    if (!this.writes(v, t)) throw new Refused("Only someone who may edit it accepts a suggestion.", 403);
    const p = this.p.proposal(suggestion);
    if (!p || p.status !== "open" || this.p.item(p.item)?.parent !== d.id) throw new Refused("No such suggestion.", 404);
    if (p.actor === v!.actor && !v!.admin) throw new Refused("A suggestion is accepted by someone else.", 403);
    if (accept) this.p.accept(p.id, { actor: v!.actor }); else this.p.decline(p.id, { actor: v!.actor });
  }

  /** a COMMENT on a block: anyone who may open the doc */
  comment(v: Viewer, handle: string, block: string, words: unknown): string {
    if (!v) throw new Refused("Sign in first.", 401);
    const { d } = this.doc(v, handle), b = this.block(d, block), w = text(words).trim();
    if (!w || w.length > NOTE_MOST) throw new Refused(`A comment is one to ${NOTE_MOST} letters.`);
    return this.p.note(b.id, w, { actor: v.actor });
  }

  /** its title, or its folder */
  rename(v: Viewer, handle: string, o: { title?: unknown; folder?: unknown }) {
    const { d, t } = this.doc(v, handle);
    if (!this.writes(v, t)) throw new Refused("You may suggest here, not edit.", 403);
    if (o.title !== undefined) {
      const title = text(o.title).trim();
      if (!title || title.length > TITLE_MOST) throw new Refused(`A doc needs a title, at most ${TITLE_MOST} letters.`);
      this.p.set(d.id, "title", title, { actor: v!.actor });
    }
    if (o.folder !== undefined) this.p.set(d.id, "folder", text(o.folder).trim().slice(0, 60), { actor: v!.actor });
  }

  /** who it is shared with (sharing.ts says who may choose, and when a public link may be given) */
  share(v: Viewer, handle: string, next: unknown): Share {
    const { d, t } = this.doc(v, handle), s = shareOf(next), bad = refuseShare(v, t, s);
    if (bad) throw new Refused(bad, 403);
    this.p.set(d.id, "share", JSON.stringify(s), { actor: v!.actor });
    return s;
  }

  /** put a doc away (its maker or an admin); its history is kept */
  archive(v: Viewer, handle: string) {
    const { d, t } = this.doc(v, handle);
    if (!mayShare(v, t)) throw new Refused("Only its maker or an admin puts a doc away.", 403);
    this.p.archive(d.id, true, { actor: v!.actor });
  }

  /** HISTORY: every change to the doc and its blocks, newest first, each by whom */
  history(v: Viewer, handle: string): { at: string; by: string; what: string; block: string | null }[] {
    const { d } = this.doc(v, handle);
    const blocks = this.p.items(this.space().id, { kind: "BLOCK", parent: d.id });
    const say = (op: string, field?: string) => op === "make" ? "made it" : op === "set" ? (field === "text" ? "wrote" : field === "share" ? "shared it" : field === "guests" ? "changed whether guests read it" : `changed its ${field}`)
      : op === "note" ? "commented" : op === "propose" ? "suggested" : op === "accept" ? "accepted a suggestion" : op === "decline" ? "declined a suggestion"
      : op === "archive" ? "removed it" : op === "move" ? "moved it" : op;
    return [...this.p.log(d.id).map((e) => ({ e, block: null as string | null })), ...blocks.flatMap((b) => this.p.log(b.id).map((e) => ({ e, block: b.id })))]
      .sort((a, b) => b.e.hlc.localeCompare(a.e.hlc)).slice(0, 500)
      .map(({ e, block }) => ({ at: at(e.hlc), by: e.actor, what: say(e.op, e.field), block }));
  }
}

/** one request to /api/workspace/docs<rest>, from a person signed in or a lane by its key: what to answer, or null (not
 *  found). The server says who is asking; everything else is decided here, and through share.ts. */
export function docsAnswer(d: Docs, v: Viewer, method: string, rest: string, body: Record<string, any>, q: URLSearchParams): object | null {
  if (rest === "" && method === "GET") return { docs: d.list(v, q.get("folder") ?? undefined) };
  if (rest === "" && method === "POST") return { handle: d.make(v, body) };
  const m = /^\/(DOC-\d+)(\/history)?$/.exec(rest);
  if (!m) return null;
  const h = m[1];
  if (m[2]) return method === "GET" ? { history: d.history(v, h) } : null;
  if (method === "GET") return { doc: d.read(v, h) };
  if (method !== "POST") return null;
  const block = String(body.block ?? "");
  switch (body.do) {
    case "hold": return d.hold(v, h, block);
    case "release": d.release(v, block); break;
    case "edit": return { ...d.edit(v, h, block, body), doc: d.read(v, h) };
    case "add": return { block: d.add(v, h, body), doc: d.read(v, h) };
    case "remove": d.remove(v, h, block); break;
    case "move": d.move(v, h, block, body.after); break;
    case "suggest": return { suggestion: d.suggest(v, h, block, text(body.text)), doc: d.read(v, h) };
    case "accept": case "decline": d.decide(v, h, text(body.suggestion), body.do === "accept"); break;
    case "comment": d.comment(v, h, block, body.text); break;
    case "rename": d.rename(v, h, body); break;
    case "share": d.share(v, h, body.share); break;
    case "archive": d.archive(v, h); return { archived: h };
    default: throw new Refused("Do one of: hold, release, edit, add, remove, move, suggest, accept, decline, comment, rename, share, archive.");
  }
  return { doc: d.read(v, h) };
}
