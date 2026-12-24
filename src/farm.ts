// THE FARM (E-144; the user, 2026-12-21): the company's name and what is said of it, and the three colours the whole site
// takes. The name reads with MANIFOLD after it, so Orchard is THE ORCHARD MANIFOLD (bar_model.js companyName). Kept in a
// small file beside the accounts. The colours reach every page as /farm.css, which bar.css asks for. Every word DRAFT.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { Refused } from "./accounts.ts";

/** the site's first colours, as style.css has them, each with what it is for */
export const COLOURS = { accent: "#e9c46a", ok: "#81b29a", bad: "#e07a5f" } as const;
const SAID = { accent: "The accent", ok: "The colour for good", bad: "The colour for trouble" } as const;
type Colour = keyof typeof COLOURS;
export type FarmView = { name: string; about: string; place: string; since: string; colours: Record<Colour, string>; mark: string };   // mark: E-162, the logo in use (farm_marks.ts), or none
const FIRST: FarmView = { name: "", about: "", place: "", since: "", colours: { ...COLOURS }, mark: "" };   // E-156: none made up; it reads YOUR COMPANY until named

/** what words are written on, and the ink on a filled button: a colour is read against both */
const PANEL = "#1e222b", INK = "#111111", LEAST = 4.5;
const light = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4))
  .reduce((sum, c, i) => sum + c * [.2126, .7152, .0722][i], 0);
/** how far apart two colours are to read, 1 to 21 (WCAG) */
export function contrast(a: string, b: string) { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); }

const line = (v: unknown, most: number, what: string) => {
  const s = String(v ?? "").replace(/\s+/g, " ").trim();
  if (s.length > most) throw new Refused(`${what} is ${most} letters at most.`);
  if (/[<>\p{Cc}]/u.test(s)) throw new Refused(`${what} is plain words.`);
  return s;
};
const colour = (v: unknown, k: Colour) => {
  const s = String(v ?? "").trim().toLowerCase();
  if (!/^#[0-9a-f]{6}$/.test(s)) throw new Refused(`${SAID[k]} is a colour like ${COLOURS[k]}.`);
  if (contrast(s, PANEL) < LEAST || contrast(s, INK) < LEAST) throw new Refused(`${SAID[k]} would be hard to read on the site's dark pages. Choose a lighter one.`);
  return s;
};

/** E-162: the quiet logo behind a page's words, at the bottom right, clear of the ? and the egg; none on a phone or on paper */
export const quietRule = (on: string, from: string) => `${on} { background-image: url("${from}"); background-repeat: no-repeat; background-attachment: fixed; background-position: right 112px bottom 16px; background-size: 84px 84px; }
@media (max-width: 760px) { ${on} { background-image: none; } }
@media print { ${on} { background-image: none; } }
`;

export class Farm {
  private readonly file: string | null;
  private readonly known: (mark: string) => boolean;
  private kept: FarmView = FIRST;
  constructor(file: string | null = null, known: (mark: string) => boolean = () => false) {
    this.file = file; this.known = known;
    // a logo it does not have, or one gone from the disk, is no logo: it never costs the farm its name and colours
    if (file) try { const b = JSON.parse(readFileSync(file, "utf8")); this.kept = this.with({ ...b, mark: this.has(b.mark) ? b.mark : "" }); } catch { /* none set yet, or not one of ours */ }
  }
  view(): FarmView { return { ...this.kept, colours: { ...this.kept.colours } }; }

  private has(mark: unknown): mark is string { return typeof mark === "string" && this.known(mark); }
  /** what a change would make of it, checked and not kept */
  would(b: Record<string, unknown>): FarmView { return this.with(b); }
  private with(b: Record<string, any>): FarmView {
    const v = this.view();
    if (b.name !== undefined) v.name = line(b.name, 40, "The farm's name").replace(/\s+manifold$/i, "");
    if (b.about !== undefined) v.about = line(b.about, 400, "What it is for");
    if (b.place !== undefined) v.place = line(b.place, 60, "Where it is");
    if (b.since !== undefined) v.since = line(b.since, 20, "Since when");
    if (b.colours !== undefined) {
      if (!b.colours || typeof b.colours !== "object") throw new Refused("Send {colours: {accent?, ok?, bad?}}.");
      for (const k of Object.keys(COLOURS) as Colour[]) if (b.colours[k] !== undefined) v.colours[k] = colour(b.colours[k], k);
    }
    if (b.mark !== undefined) {
      if (b.mark !== "" && !this.has(b.mark)) throw new Refused("The farm has no such logo.", 404);
      v.mark = b.mark as string;
    }
    return v;
  }
  /** an admin's change: any of it, all checked before any is kept */
  set(b: Record<string, unknown>): FarmView {
    this.kept = this.with(b);
    if (this.file) {
      mkdirSync(dirname(this.file), { recursive: true });
      writeFileSync(this.file + ".new", JSON.stringify(this.kept), { mode: 0o600 });
      renameSync(this.file + ".new", this.file);
    }
    return this.view();
  }
  /** the colours and the quiet logo, for every page: nothing while the colours are the site's first ones and there is no logo */
  css(): string {
    const own = (Object.keys(COLOURS) as Colour[]).filter((k) => this.kept.colours[k] !== COLOURS[k]);
    return (own.length ? `:root:root { ${own.map((k) => `--${k}: ${this.kept.colours[k]};`).join(" ")} }\n` : "") + (this.kept.mark ? quietRule(":root:root body.marked", "/farm-mark-quiet") : "");
  }
}
