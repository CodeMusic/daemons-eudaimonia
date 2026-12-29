// YOUR CHARACTER (E-145; the user, 2026-12-21): a person describes one, the Tiiny draws it, and it may be their face.
// A drawing is one small sheet on green paper; png.ts cuts it into its views, and each view is kept as a picture beside
// the accounts, with the words that made it. The stock ones are the game's own people (web/characters/). Or a person
// uploads a picture (E-36): it is made into a sprite at the daemons' size and only that is kept. Words DRAFT.
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Refused } from "./accounts.ts";
import { readPng, smaller, sprite, views, writePng } from "./png.ts";

export type Character = { id: string; by: string; words: string; made: string; views: number };
export const UPLOADED = "Made from a picture you uploaded";
const PICTURE = /^(?:([0-9a-f]{16})-([0-5])|stock-([a-z]{2,20}))$/, KEPT_MOST = 100;
/** the game's own people, as the stock shows them, in this order; a file with no name here is not offered */
const STOCK: Record<string, string> = { reason: "REASON", instinct: "INSTINCT", crystal: "Crystal Clear", al: "Al Clear", holt: "Holt", cairn: "Cairn", init: "Init", scorn: "Scorn",
  penguin: "A penguin", beaver: "A beaver", capybara: "A capybara", frog: "A frog", fisher: "A pelican", runner: "A runner" };

/** the words with what makes every drawing of one kind: a sheet of three views on paper of a colour nothing else is */
export const asked = (words: string) => `CharacterDesignIZT. A character design sheet of ${words.replace(/[.\s]+$/, "")}. A clean hand drawn cartoon game character illustration for all ages, fully dressed, `
  + "confident dark ink outlines, flat colours with one soft shade, on a plain flat mint green background. Three views side by side with space between them: the full body standing and facing the viewer, "
  + "a large close-up headshot from the front, and a large close-up headshot from the side. No writing, no colour swatches.";

export class Characters {
  private readonly dir: string | null; private readonly stockDir: string; private readonly now: () => Date;
  private kept: Character[] = []; private readonly held = new Map<string, Buffer>();   // held: with no folder, a test's
  constructor(dir: string | null, stockDir: string, now: () => Date = () => new Date()) {
    this.dir = dir; this.stockDir = stockDir; this.now = now;
    if (dir) try { this.kept = JSON.parse(readFileSync(join(dir, "characters.json"), "utf8")); } catch { /* none drawn yet */ }
  }
  stock() { return Object.entries(STOCK).filter(([k]) => existsSync(join(this.stockDir, `${k}.png`))).map(([k, name]) => ({ name, picture: `stock-${k}` })); }
  /** one person's own, the newest first */
  of(by: string) { return this.kept.filter((c) => c.by === by).reverse().map((c) => ({ id: c.id, words: c.words, made: c.made, pictures: Array.from({ length: c.views }, (_, n) => `${c.id}-${n}`) })); }

  /** what a person may have drawn: checked before the Tiiny is asked */
  words(by: string, v: unknown) {
    const s = String(v ?? "").replace(/\s+/g, " ").trim();
    if (s.length < 3) throw new Refused("Say what your character looks like first.");
    if (s.length > 400 || /[<>\p{Cc}]/u.test(s)) throw new Refused("Describe it in plain words, 400 letters at most.");
    if (this.kept.filter((c) => c.by === by).length >= KEPT_MOST) throw new Refused(`You have ${KEPT_MOST} characters. Discard one first.`, 409);
    return s;
  }
  /** a sheet, cut and kept */
  add(by: string, words: string, sheet: Buffer) {
    const cut = views(readPng(sheet)).map((p) => writePng(smaller(p, 480)));
    if (!cut.length) throw new Error("nothing on the sheet could be told from its paper");
    const c: Character = { id: randomBytes(8).toString("hex"), by, words, made: this.now().toISOString(), views: cut.length };
    if (this.dir) mkdirSync(this.dir, { recursive: true, mode: 0o700 });
    cut.forEach((b, n) => { if (this.dir) writeFileSync(join(this.dir, `${c.id}-${n}.png`), b, { mode: 0o600 }); else this.held.set(`${c.id}-${n}`, b); });
    this.kept = [...this.kept, c]; this.keep();
    return this.of(by)[0];
  }
  /** E-36: an uploaded picture, a PNG, made into one sprite at the daemons' size; the picture itself is not kept */
  upload(by: string, png: unknown) {
    if (this.kept.filter((c) => c.by === by).length >= KEPT_MOST) throw new Refused(`You have ${KEPT_MOST} characters. Discard one first.`, 409);
    const m = /^(?:data:image\/png;base64,)?([A-Za-z0-9+/]+=*)$/.exec(String(png ?? ""));
    if (!m) throw new Refused("Send a picture as a PNG.");
    let p; try { p = readPng(Buffer.from(m[1], "base64")); } catch { throw new Refused("That picture could not be read. Try a PNG or a JPEG."); }
    const c: Character = { id: randomBytes(8).toString("hex"), by, words: UPLOADED, made: this.now().toISOString(), views: 1 }, b = writePng(sprite(p));
    if (this.dir) { mkdirSync(this.dir, { recursive: true, mode: 0o700 }); writeFileSync(join(this.dir, `${c.id}-0.png`), b, { mode: 0o600 }); } else this.held.set(`${c.id}-0`, b);
    this.kept = [...this.kept, c]; this.keep();
    return this.of(by)[0];
  }
  discard(by: string, id: unknown) {
    const c = this.kept.find((x) => x.id === id && x.by === by);
    if (!c) throw new Refused(String(id).startsWith("stock-") ? "The stock ones stay." : "You have no such character.", 404);
    this.kept = this.kept.filter((x) => x !== c); this.keep();
    for (let n = 0; n < c.views; n++) { this.held.delete(`${c.id}-${n}`); if (this.dir) try { unlinkSync(join(this.dir, `${c.id}-${n}.png`)); } catch { /* gone already */ } }
    return c.id;
  }
  /** a picture this person may wear: one of theirs, or a stock one */
  wearable(by: string, picture: unknown) {
    const m = PICTURE.exec(String(picture ?? ""));
    if (m?.[3] ? STOCK[m[3]] && existsSync(join(this.stockDir, `${m[3]}.png`)) : m && this.kept.some((c) => c.id === m[1] && c.by === by && Number(m[2]) < c.views)) return m![0];
    throw new Refused("You have no such character.", 404);
  }
  picture(name: string): Buffer | null {
    const m = PICTURE.exec(name); if (!m) return null;
    if (m[3]) { const p = join(this.stockDir, `${m[3]}.png`); return STOCK[m[3]] && existsSync(p) ? readFileSync(p) : null; }
    if (!this.dir) return this.held.get(name) ?? null;
    try { return readFileSync(join(this.dir, `${name}.png`)); } catch { return null; }
  }
  private keep() {
    if (!this.dir) return;
    mkdirSync(this.dir, { recursive: true, mode: 0o700 });
    const file = join(this.dir, "characters.json");
    writeFileSync(file + ".new", JSON.stringify(this.kept), { mode: 0o600 }); renameSync(file + ".new", file);
  }
}

// ---- the Tiiny's part ------------------------------------------------------------------------------------------------

export const SHEETS = "YeiYeiArt/Z-Image-Turbo-CharacterDesignSheet";
/** `as` makes the whole request of the words: a character sheet's, unless it is said (E-162: a logo's) */
export type Draws = (words: string, as?: (words: string) => string) => Promise<Buffer>;
type Tiiny = { url: string; key: string };

/** where the Tiiny is and its key, as the house's own model list has them (its voice's entry): read, never copied */
export function tiinyOf(file: string): Tiiny | null {
  let t = ""; try { t = readFileSync(file, "utf8"); } catch { return null; }
  const one = /model_name:\s*tiiny-voice\b([\s\S]*?)(?=\n\s*-\s*model_name:|$)/.exec(t)?.[1] ?? "", of = (k: string) => new RegExp(`${k}:\\s*["']?([^\\s"']+)`).exec(one)?.[1];
  const url = of("api_base")?.replace(/\/(v1\/?)?$/, ""), key = of("api_key");
  return url && key ? { url, key } : null;
}
/** One drawing at a time: the model is loaded if it is not, asked, and put away again if this loaded it (the Tiiny's
 *  other work wants the room). About twenty seconds in all. */
export function drawer(at: Tiiny, o: { fetch?: typeof fetch; wait?: (ms: number) => Promise<void>; model?: string } = {}): Draws {
  const f = o.fetch ?? fetch, wait = o.wait ?? ((ms) => new Promise((r) => setTimeout(r, ms))), model = o.model ?? SHEETS;
  const call = async (method: string, path: string, body?: unknown, most = 20_000) => {
    const r = await f(at.url + path, { method, headers: { Authorization: `Bearer ${at.key}`, "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(most) });
    if (!r.ok) throw new Error(`it said ${r.status}`);
    return await r.json() as any;
  };
  const up = async () => ((await call("GET", "/api/v1/models/running")).running ?? []).includes(model);
  const one = async (words: string, as: (words: string) => string) => {
    const mine = !(await up());
    try {
      if (mine) { await call("POST", `/api/v1/models/${model}/start`, {}); for (let i = 0; !(await up()); i++) { if (i >= 45) throw new Error("its drawing model would not start"); await wait(2000); } }
      const r = await call("POST", "/v1/images/generations", { model, prompt: as(words), size: "512x512", n: 1, response_format: "b64_json" }, 120_000), b = r.data?.[0]?.b64_json;
      if (!b) throw new Error("it drew nothing");
      return Buffer.from(String(b).split(",").at(-1)!, "base64");
    } finally { if (mine) await call("POST", `/api/v1/models/${model}/stop`, {}).catch(() => {}); }
  };
  let last: Promise<unknown> = Promise.resolve();
  return (words, as = asked) => { const p = last.then(() => one(words, as)); last = p.catch(() => {}); return p; };
}
