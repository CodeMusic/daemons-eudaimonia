// DRIVE (d-Suite stage 4.2; spec section 4): the company's files, in THE MANIFOLD WORKSPACE. Their bytes are on THE HOARD
// (the companion's server/src/hoard/), as MANIFOLD's: an owner of their own, reached with MANIFOLD's key alone, which opens
// no household file (the companion's test proves it). What is kept here, in the workspace's own space, is each file's
// FILE-n row: its name, its folder, its maker and who may open it -- share.ts's mayOpen, the same as a doc's. THE HOARD
// itself is never asked who may: it hands MANIFOLD's files to the site, and the site hands each only to whom it may.
//
// Folders: YOURS, SHARED (what reached you, share.ts standing), for an admin EVERYTHING, each Field's, MANIFOLD, CALLOW SCHOOL, THE COMMONS, and
// RECENTLY DELETED (yours, put away). DOCS are listed beside the files of a folder.
//
// d-Suite 4.3: what a daemon makes lands in its DRIVE -- a picture it posted on SOCIAL, a CALLOW SCHOOL certificate. Such a
// row names its SOURCE where it was made, and its bytes are read from there when opened: the original stays, and nothing
// is copied onto THE HOARD (so it needs no key). `gather` adds the rows a sweep finds, once each, even after one is put
// away. Every word DRAFT.
import type { Readable } from "node:stream";
import type { Item, Praxis } from "./praxis.ts";
import { Refused } from "./accounts.ts";
import type { Docs } from "./docs.ts";
import { mayOpen, mayShare, ONLY_ME, refuseShare, type Share, shareOf, standing, type Standing, type Thing, type Viewer } from "./share.ts";

/** the folders every company drive has, before the Fields' */
export const FOLDERS = ["MANIFOLD", "CALLOW SCHOOL", "THE COMMONS"] as const;
export const MOST_BYTES = 200 * 1024 * 1024;
export type HoardDoor = { url: string; key: string };
export type FileRow = { handle: string; name: string; folder: string; maker: string; made: string; mime: string; size: number; mine: boolean;
                        /** made by a daemon, read where it was made (4.3) */ kept: boolean;
                        /** who it is shared with, to one who may choose that (E-132) */ share: Share | null } & Standing;
/** something a daemon made, as a sweep finds it (4.3): its source names it, once and for always */
export type Made = { source: string; maker: string; name: string; mime: string; folder: string; share: Share };
/** a made thing's bytes, read where it was made, or null when it is gone */
export type MadeReader = (source: string) => { bytes: Buffer; mime?: string } | null;

const text = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));
const cleanName = (n: unknown) => text(n).replace(/[\u0000-\u001f\u007f]/g, "").split(/[\\/]/).pop()!.trim().slice(0, 160);
const cleanFolder = (f: unknown) => text(f).replace(/[\u0000-\u001f\u007f/\\]/g, "").trim().slice(0, 60);

export class Drive {
  readonly p: Praxis;
  private readonly docs: Docs;
  private readonly hoard: HoardDoor | null;
  private readonly fetch: typeof fetch;
  private readonly made: MadeReader | null;
  private readonly fieldNames: (ids: readonly string[]) => string[];
  constructor(docs: Docs, o: { hoard?: HoardDoor | null; fetch?: typeof fetch; made?: MadeReader | null; fieldNames?: (ids: readonly string[]) => string[] } = {}) {
    this.docs = docs; this.p = docs.p; this.hoard = o.hoard ?? null; this.fetch = o.fetch ?? fetch; this.made = o.made ?? null;
    this.fieldNames = o.fieldNames ?? ((ids) => [...ids]);
  }
  /** is THE HOARD reachable from here at all (a key given)? */
  get kept() { return !!this.hoard; }

  private thing(f: Item): Thing {
    let share = ONLY_ME;
    try { share = shareOf(JSON.parse(text(f.fields.share) || "{}")); } catch { /* only its maker's */ }
    return { maker: f.maker, share };
  }
  private rowOf(f: Item, v: Viewer): FileRow {
    const t = this.thing(f);
    return { handle: f.handle, name: f.title, folder: text(f.fields.folder), maker: f.maker, made: f.made, mime: text(f.fields.mime) || "application/octet-stream",
             size: Number(f.fields.size) || 0, mine: v?.actor === f.maker, kept: !!text(f.fields.source), share: mayShare(v, t) ? t.share : null, ...standing(v, t) };
  }
  private files(archived: boolean): Item[] { return this.p.items(this.docs.space().id, { kind: "FILE", archived }); }
  private file(v: Viewer, handle: string, archived = false): { f: Item; t: Thing } {
    const m = /^FILE-(\d+)$/.exec(handle);
    const f = m ? this.p.numbered(this.docs.space().id, Number(m[1]), "FILE") : null;
    if (!f || f.archived !== archived) throw new Refused("No such file.", 404);
    const t = this.thing(f);
    if (!mayOpen(v, t)) throw new Refused("No such file.", 404);
    return { f, t };
  }

  /** the folders this viewer has, each with how many files and docs they may open in it */
  folders(v: Viewer): { name: string; count: number }[] {
    const files = this.files(false).filter((f) => mayOpen(v, this.thing(f))), docs = this.docs.list(v);
    const stand = [...files.map((f) => standing(v, this.thing(f))), ...docs];
    const fields = new Set([...this.fieldNames(v?.fields ?? []), ...files.map((f) => text(f.fields.folder)), ...docs.map((d) => d.folder)].filter(Boolean));
    for (const f of FOLDERS) fields.delete(f);
    const count = (name: string) => files.filter((f) => text(f.fields.folder) === name).length + docs.filter((d) => d.folder === name).length;
    return [
      { name: "YOURS", count: stand.filter((s) => s.yours).length },
      { name: "SHARED", count: stand.filter((s) => s.via.length).length },
      ...(v?.admin ? [{ name: "EVERYTHING", count: stand.length }] : []),
      ...[...fields].sort().map((name) => ({ name, count: count(name) })),
      ...FOLDERS.map((name) => ({ name, count: count(name) })),
      { name: "RECENTLY DELETED", count: this.files(true).filter((f) => f.maker === v?.actor || v?.admin).length },
    ];
  }

  /** one folder's files and docs, newest first */
  list(v: Viewer, folder: string): { files: FileRow[]; docs: ReturnType<Docs["list"]> } {
    if (folder === "RECENTLY DELETED")
      return { files: this.files(true).filter((f) => f.maker === v?.actor || v?.admin).map((f) => this.rowOf(f, v)), docs: [] };
    if (folder === "EVERYTHING" && !v?.admin) throw new Refused("EVERYTHING is an admin's.", 403);
    const pick = (s: Standing, where: string) => folder === "YOURS" ? s.yours : folder === "SHARED" ? s.via.length > 0 : folder === "EVERYTHING" || where === folder;
    const files = this.files(false).filter((f) => mayOpen(v, this.thing(f))).map((f) => this.rowOf(f, v)).filter((f) => pick(f, f.folder));
    return { files: files.sort((a, b) => b.made.localeCompare(a.made)), docs: this.docs.list(v).filter((d) => pick(d, d.folder)) };
  }

  private async ask(method: string, path: string, body?: BodyInit, type = "application/json"): Promise<Response> {
    if (!this.hoard) throw new Refused("This site has no DRIVE: THE HOARD's MANIFOLD key is not set (HOARD_MANIFOLD_KEY).", 503);
    let r: Response;
    try {
      r = await this.fetch(this.hoard.url.replace(/\/$/, "") + path, { method, body, headers: { authorization: `Bearer ${this.hoard.key}`, "content-type": type },
                                                                       ...(body && typeof body !== "string" ? { duplex: "half" } : {}) } as RequestInit);
    } catch { throw new Refused("THE HOARD isn't answering. Try again in a minute.", 502); }
    if (!r.ok) {
      const why = await r.json().then((j: { error?: string }) => j.error).catch(() => null);
      throw new Refused(`THE HOARD said: ${why ?? r.status}`, r.status === 404 ? 404 : 502);
    }
    return r;
  }

  /** a file put in: its bytes to THE HOARD as MANIFOLD's, its row here. A file of the same name in the same folder by the
   *  same maker is a new VERSION of it (THE HOARD keeps the one before). Its handle. */
  async put(v: Viewer, o: { name?: unknown; mime?: unknown; folder?: unknown; share?: unknown; size?: number }, bytes: Readable | Buffer): Promise<string> {
    if (!v) throw new Refused("Sign in first.", 401);
    const name = cleanName(o.name), folder = cleanFolder(o.folder);
    if (!name) throw new Refused("A file needs a name.");
    if ((o.size ?? 0) > MOST_BYTES) throw new Refused("That file is too big for DRIVE.", 413);
    const same = this.files(false).find((f) => !text(f.fields.source) && f.maker === v.actor && f.title === name && text(f.fields.folder) === folder);
    const share = same ? this.thing(same).share : o.share === undefined ? ONLY_ME : shareOf(o.share);
    const bad = same ? null : refuseShare(v, { maker: v.actor, share: ONLY_ME }, share);
    if (bad) throw new Refused(bad, 403);
    // one name on THE HOARD for each row, so two folders' notes.txt never replace each other, and a version stays a version
    const key = same ? text(same.fields.hoard) : null;
    const id = same?.id ?? this.p.make(this.docs.space().id, "FILE", { title: name, folder, share: JSON.stringify(share), mime: text(o.mime).slice(0, 100) || "application/octet-stream", size: 0 }, { actor: v.actor });
    const q = new URLSearchParams({ name: `${id.slice(-12)} ${name}`, ...(o.mime ? { mime: text(o.mime).slice(0, 100) } : {}) });
    const r = await this.ask("POST", `/api/hoard/upload?${q}`, bytes as BodyInit, "application/octet-stream");
    const got = (await r.json()) as { file?: { id?: string; size?: number } };
    if (!got.file?.id) throw new Refused("THE HOARD kept nothing.", 502);
    if (got.file.id !== key) this.p.set(id, "hoard", got.file.id, { actor: v.actor });
    this.p.set(id, "size", Number(got.file.size) || 0, { actor: v.actor });
    return this.p.item(id)!.handle;
  }

  /** a file's bytes, for one who may open it: THE HOARD's door for it, read and handed on */
  async open(v: Viewer, handle: string): Promise<{ name: string; mime: string; body: ReadableStream<Uint8Array> | null; size: number }> {
    return this.bytes(this.file(v, handle).f);
  }
  /** something made here, read where it was made */
  madeBytes(source: string) { return this.made?.(source) ?? null; }
  /** a file's bytes, whoever asks: the caller has decided that they may */
  async bytes(f: Item): Promise<{ name: string; mime: string; body: ReadableStream<Uint8Array> | null; size: number }> {
    const id = text(f.fields.hoard), source = text(f.fields.source);
    if (source) {
      const got = this.made?.(source);
      if (!got) throw new Refused("Where it was made no longer has it.", 404);
      return { name: f.title, mime: got.mime || text(f.fields.mime) || "application/octet-stream", body: new Blob([new Uint8Array(got.bytes)]).stream(), size: got.bytes.length };
    }
    if (!id) throw new Refused("That file has no bytes yet.", 404);
    const files = ((await (await this.ask("GET", "/api/hoard/files?doors=1")).json()) as { files: { id: string; door: string | null }[] }).files;
    const door = files.find((x) => x.id === id)?.door;
    if (!door) throw new Refused("THE HOARD can't reach that file just now.", 503);
    const r = await this.ask("GET", door);
    return { name: f.title, mime: text(f.fields.mime) || r.headers.get("content-type") || "application/octet-stream", body: r.body, size: Number(f.fields.size) || 0 };
  }

  /** its EARLIER VERSIONS, as THE HOARD keeps them */
  async versions(v: Viewer, handle: string): Promise<{ id: string; added: number; size: number }[]> {
    const { f } = this.file(v, handle), id = text(f.fields.hoard);
    if (!id) return [];
    const got = (await (await this.ask("GET", `/api/hoard/files/${id}/versions`)).json()) as { versions: { id: string; added: number; size: number }[] };
    return got.versions.map((x) => ({ id: x.id, added: x.added, size: x.size }));
  }

  /** put away (RECENTLY DELETED), or brought back: its maker or an admin. THE HOARD keeps the bytes the while. */
  async remove(v: Viewer, handle: string) {
    const { f, t } = this.file(v, handle);
    if (!mayShare(v, t)) throw new Refused("Only its maker or an admin removes a file.", 403);
    this.p.archive(f.id, true, { actor: v!.actor });
  }
  async restore(v: Viewer, handle: string) {
    const { f, t } = this.file(v, handle, true);
    if (!mayShare(v, t)) throw new Refused("Only its maker or an admin brings a file back.", 403);
    this.p.archive(f.id, false, { actor: v!.actor });
  }

  /** who it is shared with, or its folder (share.ts says who may) */
  share(v: Viewer, handle: string, next: unknown): Share {
    const { f, t } = this.file(v, handle), s = shareOf(next), bad = refuseShare(v, t, s);
    if (bad) throw new Refused(bad, 403);
    this.p.set(f.id, "share", JSON.stringify(s), { actor: v!.actor });
    return s;
  }
  move(v: Viewer, handle: string, folder: unknown) {
    const { f, t } = this.file(v, handle);
    if (!mayShare(v, t)) throw new Refused("Only its maker or an admin moves a file.", 403);
    this.p.set(f.id, "folder", cleanFolder(folder), { actor: v!.actor });
  }

  /** what daemons made, into their DRIVEs (4.3): a row for each source not yet kept, put away or not. How many were added. */
  gather(made: readonly Made[]): number {
    const kept = new Set([...this.files(false), ...this.files(true)].map((f) => text(f.fields.source)).filter(Boolean));
    let added = 0;
    for (const m of made) {
      if (!m.source || kept.has(m.source)) continue;
      const name = cleanName(m.name);
      if (!name) continue;
      this.p.make(this.docs.space().id, "FILE", { title: name, folder: cleanFolder(m.folder), share: JSON.stringify(shareOf(m.share)),
        mime: text(m.mime).slice(0, 100) || "application/octet-stream", size: 0, source: m.source.slice(0, 200) }, { actor: m.maker });
      kept.add(m.source); added++;
    }
    return added;
  }
}
