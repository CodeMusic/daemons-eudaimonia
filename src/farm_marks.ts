// THE FARM'S LOGOS (E-162; the user, 2026-12-24): ours, and any an admin has had the Tiiny draw, each kept as a full
// picture and a quiet one. farm.ts keeps which is in use. A ShowCase keeps the logo it was made with, in the colours of
// that day: the outgoing one is noted for it before a change, so that looking at a page writes nothing. Words DRAFT.
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { sprout, sproutQuiet } from "../web/farm_mark.js";
import { Refused } from "./accounts.ts";
import { COLOURS, type FarmView } from "./farm.ts";
import { emblem, quiet, readPng, smaller, writePng } from "./png.ts";

/** ours: the seed that is also a note (web/farm_mark.js) */
export const OURS = "sprout";
export type FarmMark = { id: string; words: string; made: string };
export type Worn = { mark: string; colours: FarmView["colours"] };
const ID = /^[0-9a-f]{16}$/, HEX = /^#[0-9a-f]{6}$/i, KEPT_MOST = 100;
const some = (v: unknown): v is Record<string, any> => !!v && typeof v === "object" && !Array.isArray(v);
const isMark = (m: unknown) => some(m) && ID.test(m.id) && typeof m.words === "string" && typeof m.made === "string";
const isWorn = (w: unknown) => some(w) && typeof w.mark === "string" && some(w.colours) && (Object.keys(COLOURS) as (keyof typeof COLOURS)[]).every((k) => HEX.test(w.colours[k]));

export const askedMark = (words: string) => `A simple flat logo of ${words.replace(/[.\s]+$/, "")}. One emblem, centred, bold and minimal like a stamp, thick smooth shapes, two or three flat colours, `
  + "no shading, no texture, on a plain flat mint green background. No writing, no letters, no numbers, no people.";

export class FarmMarks {
  private readonly dir: string | null; private readonly now: () => Date;
  private kept: FarmMark[] = []; private notes: Record<string, Worn> = {}; private readonly held = new Map<string, Buffer>();   // held: with no folder, a test's
  /** a list that can't be read: nothing is written over it, and what is drawn stays on the disk */
  readonly broken: boolean = false;
  constructor(dir: string | null = null, now: () => Date = () => new Date()) {
    this.dir = dir; this.now = now;
    if (!dir || !existsSync(join(dir, "marks.json"))) return;   // none drawn yet
    try {
      const v = JSON.parse(readFileSync(join(dir, "marks.json"), "utf8"));
      if (!some(v) || !Array.isArray(v.kept) || !v.kept.every(isMark) || !some(v.notes) || !Object.values(v.notes).every(isWorn)) throw new Error("not the logos");
      this.kept = v.kept as FarmMark[]; this.notes = v.notes;
    } catch { this.broken = true; }
  }
  private whole() { if (this.broken) throw new Refused("The farm's logos can't be read here, so its logo and colours can't be changed.", 503); }
  /** ours first, then the drawn ones, the newest first */
  list(): FarmMark[] { return [{ id: OURS, words: "", made: "" }, ...this.kept.toReversed().map((m) => ({ ...m }))]; }
  has(id: string): boolean { return id === OURS || ((this.broken || this.kept.some((m) => m.id === id)) && this.read(id) !== null && this.read(`${id}-quiet`) !== null); }

  words(v: unknown): string {
    this.whole();
    const s = String(v ?? "").replace(/\s+/g, " ").trim();
    if (s.length < 3) throw new Refused("Say what the logo looks like first.");
    if (s.length > 400 || /[<>\p{Cc}]/u.test(s)) throw new Refused("Describe it in plain words, 400 letters at most.");
    if (this.kept.length >= KEPT_MOST) throw new Refused(`The farm has ${KEPT_MOST} drawn logos. Discard one first.`, 409);
    return s;
  }
  add(words: string, drawn: Buffer): string {
    this.whole();
    const e = emblem(readPng(drawn)); if (!e) throw new Error("nothing could be told from its paper");
    const full = smaller(e, 480), id = randomBytes(8).toString("hex");
    this.write(id, writePng(full)); this.write(`${id}-quiet`, writePng(quiet(smaller(full, 240))));
    this.kept = [...this.kept, { id, words, made: this.now().toISOString() }]; this.keep();
    return id;
  }
  discard(id: unknown, inUse: string) {
    this.whole();
    if (id === OURS) throw new Refused("The first one stays.");
    const m = this.kept.find((x) => x.id === id); if (!m) throw new Refused("The farm has no such logo.", 404);
    if (m.id === inUse) throw new Refused("That logo is in use. Choose another first.", 409);
    if (this.keeps(m.id)) throw new Refused("A ShowCase was made with that logo, so it stays.", 409);
    this.kept = this.kept.filter((x) => x !== m); this.keep();
    for (const n of [m.id, `${m.id}-quiet`]) { this.held.delete(n); if (this.dir) try { unlinkSync(join(this.dir, `${n}.png`)); } catch { /* gone already */ } }
  }
  picture(id: string, isQuiet: boolean, colours: FarmView["colours"]): { type: string; body: Buffer } | null {
    if (id === OURS) return { type: "image/svg+xml", body: Buffer.from(isQuiet ? sproutQuiet() : sprout(colours)) };
    const body = this.has(id) ? this.read(isQuiet ? `${id}-quiet` : id) : null;
    return body && { type: "image/png", body };
  }

  // ---- the ShowCases ----
  /** what these cycles' ShowCases were made with, for each that has no note yet */
  note(cycles: string[], worn: Worn) {
    this.whole();
    const fresh = cycles.filter((c) => !Object.hasOwn(this.notes, c)); if (!fresh.length) return;
    this.notes = { ...this.notes, ...Object.fromEntries(fresh.map((c) => [c, { mark: worn.mark, colours: { ...worn.colours } }])) }; this.keep();
  }
  /** with no list to read it from, none: better than the wrong one */
  noted(cycle: string): Worn | null { if (this.broken) return { mark: "", colours: COLOURS }; return Object.hasOwn(this.notes, cycle) ? this.notes[cycle] : null; }
  keeps(id: string): boolean { return Object.values(this.notes).some((n) => n.mark === id); }

  private read(name: string): Buffer | null {
    if (!ID.test(name.replace(/-quiet$/, ""))) return null;
    if (!this.dir) return this.held.get(name) ?? null;
    const p = join(this.dir, `${name}.png`); return existsSync(p) ? readFileSync(p) : null;
  }
  private write(name: string, b: Buffer) {
    if (!this.dir) { this.held.set(name, b); return; }
    mkdirSync(this.dir, { recursive: true, mode: 0o700 }); writeFileSync(join(this.dir, `${name}.png`), b, { mode: 0o600 });
  }
  private keep() {
    if (!this.dir) return;
    mkdirSync(this.dir, { recursive: true, mode: 0o700 });
    const file = join(this.dir, "marks.json");
    writeFileSync(file + ".new", JSON.stringify({ kept: this.kept, notes: this.notes }), { mode: 0o600 }); renameSync(file + ".new", file);
  }
}
