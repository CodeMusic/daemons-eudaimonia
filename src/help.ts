// HELP (the user, 2026-12-13: "a help section that is searchable and lets you find any info you need"): one index of
// everything a person may need to find their way, served at /api/help for /help (web/help.js) to search. It is written
// nowhere of its own: it is read from the pages that are already kept, so it can never drift from them --
//   - this repository's wiki/ (SITE): every page, split at its ## headings, each section an entry;
//   - the house words (WORDS): wiki/Words.md first, then DAEMONS' FRM/COMPANY.md's table and FRM/README.md's lists;
//   - a few sections of the FRM itself (HOW WE WORK): cycles, a ticket's way, LATENT, D-Mail, notices, pay.
// DAEMONS is read from beside this repository, as frm.ts does; where it is absent HELP holds the wiki alone. Only these
// named files are read, never a folder of DAEMONS, so nothing from its docs/private/ can reach it. Every word DRAFT.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join } from "node:path";

export type Group = "SITE" | "WORDS" | "HOW WE WORK";
export type Entry = {
  /** stable, for a link: /help#<id> */ id: string;
  group: Group;
  title: string;
  /** the page it is a section of (the word's own source, for a word) */ page: string;
  /** Markdown, as md.js draws it; links to other wiki pages already turned into /help#<id> */ text: string;
  /** a word's kind, for THE GLOSSARY (E-141): the heading it stands under */ kind?: string;
  /** where on the site it is, when it is somewhere */ open?: string;
  /** where it is kept */ source: string;
};

const WIKI_URL = "https://github.com/CodeMusic/daemons-eudaimonia/wiki/";
const FRM_URL = "https://github.com/CodeMusic/DAEMONS/blob/main/FRM/";

/** where on the site each wiki page's thing is (a page with none is about the playground, or about running it) */
export const OPEN: Record<string, string> = {
  "Home": "/home", "The-dashboard": "/dashboard", "PLAY": "/play", "SHOWCASES": "/frm/", "CEREMONIES": "/ceremonies",
  "HR-and-the-Fields": "/dashboard#hr", "SOCIAL": "/dashboard#social", "Initiatives-and-ENHANCE": "/dashboard#praxis",
  "THE-TOP-BAR": "/home", "THE-DIALS": "/dials", "THE-ALMANAC": "/almanac", "RESONANCE": "/dashboard#resonance", "ON-DUTY": "/dashboard", "READY-TO-MERGE": "/ready", "Accounts-and-sign-in": "/", "The-easter-egg": "/dashboard#egg", "HELP": "/help", "THEORIA": "/theoria",
  "THE-d-SUITE": "/home", "MANIFOLD-WORKSPACE": "/workspace/", "DOCS": "/workspace/#docs", "SHEETS": "/workspace/#sheets", "DECKS": "/workspace/#decks", "DRIVE": "/workspace/#drive", "CALENDAR": "/workspace/#calendar", "THE-COMMONS": "/workspace/#commons",
};

/** the FRM's sections a person may want, by file and heading (the rest of it is for the sessions that build) */
const FRM_SECTIONS: [string, RegExp][] = [
  ["README.md", /^Cycles and Revolutions$/], ["README.md", /^A ticket's way/], ["README.md", /^The LATENT cycle/],
  ["README.md", /^THE METRONOME/], ["COMPANY.md", /^1\. The org$/], ["COMPANY.md", /^3\. D-Mail$/],
  ["COMPANY.md", /^4\. Notices$/], ["COMPANY.md", /^5\. Earned responsibility/], ["COMPANY.md", /^6\. Shifts/],
  ["COMPANY.md", /^7\. Pay, reviews and promotions$/],
];

export const slug = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "x";

/** what a reader needs of a design's text: no fenced code, no "(the user, 2026-12-06)", no "DRAFT --" in a heading */
export function plain(text: string): string {
  return unwrap(text.replace(/\r/g, "")
    .replace(/^```[\s\S]*?^```\s*$/gm, "")
    .replace(/\s*\((?:the user|decided|approved)[^()]*\d{4}-\d\d-\d\d[^()]*\)/gi, "")
    .replace(/\n{3,}/g, "\n\n").trim());
}

/** the wiki is wrapped at 120 characters: a line of prose that runs on into the next is joined to it, so a paragraph
 *  reads as one (a heading, a table's row, a blank line and the start of a list item each stand alone) */
export function unwrap(text: string): string {
  const out: string[] = [], alone = (l: string) => !l.trim() || /^\s*(#|\||>)/.test(l), starts = (l: string) => /^\s*([-*]|\d+\.)\s/.test(l) || /^\s/.test(l);
  for (const line of text.split("\n")) {
    const last = out.at(-1);
    if (last !== undefined && !alone(last) && !alone(line) && !starts(line)) out[out.length - 1] = `${last} ${line.trim()}`;
    else out.push(line);
  }
  return out.join("\n");
}
const heading = (h: string) => plain(h).replace(/\s*\(DRAFT[^)]*\)\s*$/, "").replace(/\s*\*\([^)]*\)\*\s*$/, "").trim();

/** a Markdown file's sections: the intro under its # title, then each ## (### stays inside its ##) */
export function sections(md: string): { title: string; intro: string; parts: { heading: string; text: string }[] } {
  const lines = md.replace(/\r/g, "").split("\n");
  let title = "", fence = false;
  const parts: { heading: string; text: string[] }[] = [{ heading: "", text: [] }];
  for (const line of lines) {
    if (/^```/.test(line)) fence = !fence;
    const h1 = !fence && /^#\s+(.*)$/.exec(line), h2 = !fence && /^##\s+(.*)$/.exec(line);
    if (h1 && !title) { title = h1[1].trim(); continue; }
    if (h2) { parts.push({ heading: h2[1].trim(), text: [] }); continue; }
    parts.at(-1)!.text.push(line);
  }
  const [intro, ...rest] = parts;
  return { title, intro: intro.text.join("\n").trim(), parts: rest.map((p) => ({ heading: p.heading, text: p.text.join("\n").trim() })) };
}

/** what stands in a word's brackets, without the notes to ourselves there: "DRAFT; ticket" is "ticket", and a file's link is nothing */
const plainWord = (s: string) => s.split(/;\s*/).filter((x) => x && !/^DRAFT\b/.test(x) && !/^\[?`/.test(x)).join("; ").replace(/\*/g, "").trim() || undefined;

/** the words a list or a table gives, each with what it means: "- **Lane** (seat): one daemon's ..." and "| **Lane** | A seat |" */
export function words(md: string): { word: string; plain?: string; means: string }[] {
  const out: { word: string; plain?: string; means: string }[] = [];
  const lines = plain(md).split("\n");
  for (let i = 0; i < lines.length; i++) {
    const b = /^\s*-\s+\*\*([^*]+)\*\*\s*(?:\(((?:[^()]|\([^()]*\))*)\))?\s*:?\s*(.*)$/.exec(lines[i]);
    if (b) {
      let means = b[3];
      while (i + 1 < lines.length && /^\s{2,}\S/.test(lines[i + 1])) means += " " + lines[++i].trim();
      out.push({ word: b[1].trim(), plain: b[2] === undefined ? undefined : plainWord(b[2]), means: means.trim() });
      continue;
    }
    const t = /^\s*\|\s*(\*\*[^|]+)\|\s*(.+?)\s*\|\s*$/.exec(lines[i]);
    if (t) for (const w of t[1].matchAll(/\*\*([^*]+)\*\*/g)) out.push({ word: w[1].trim(), means: t[2].split(/\s*\|\s*/).join(": ").trim() });
  }
  return out.filter((w) => w.means && !(w.word === "Word" && w.means === "Means"));
}

/** wiki links [WORDS](Page) and [WORDS](Page#part) become /help#<the page's id> (Words, THE GLOSSARY); anything else stays as it is */
function relink(text: string, pages: Set<string>) {
  return text.replace(/\]\(([A-Za-z0-9_-]+)(?:#[^)]*)?\)/g, (all, p) => (p === "Words" ? "](/glossary)" : pages.has(p) ? `](/help#${slug(p)})` : all));
}

export class Help {
  #cache: { key: string; entries: Entry[] } | null = null;
  readonly o: { wiki: string; daemons?: string | null };
  constructor(o: { wiki: string; daemons?: string | null }) { this.o = o; }

  /** the files it is read from, those that are there */
  files(): string[] {
    const wiki = existsSync(this.o.wiki) ? readdirSync(this.o.wiki).filter((f) => f.endsWith(".md") && !f.startsWith("_")).sort().map((f) => join(this.o.wiki, f)) : [];
    const frm = this.o.daemons ? ["README.md", "COMPANY.md"].map((f) => join(this.o.daemons!, "FRM", f)).filter((f) => existsSync(f)) : [];
    return [...wiki, ...frm];
  }

  /** every entry, read again only when a file it is read from has changed */
  entries(): Entry[] {
    const files = this.files(), key = files.map((f) => `${f}:${statSync(f).mtimeMs}`).join("|");
    if (this.#cache?.key === key) return this.#cache.entries;
    const entries = this.#build(files);
    this.#cache = { key, entries };
    return entries;
  }

  #build(files: string[]): Entry[] {
    const out: Entry[] = [], ids = new Set<string>(), seen = new Set<string>();
    const add = (e: Omit<Entry, "id">, want: string) => {
      let id = want, n = 2;
      while (ids.has(id)) id = `${want}-${n++}`;
      ids.add(id); out.push({ id, ...e });
    };
    const word = (w: { word: string; plain?: string; means: string }, page: string, source: string, kind: string) => {
      const k = w.word.toLowerCase();
      if (seen.has(k)) return;
      seen.add(k);
      add({ group: "WORDS", title: w.word, page, source, kind, text: relink(w.plain ? `*${w.plain}.* ${w.means}` : w.means, pages) }, `word-${slug(w.word)}`);
    };
    const wiki = files.filter((f) => f.startsWith(this.o.wiki + "/") || f.startsWith(this.o.wiki + "\\"));
    const pages = new Set(wiki.map((f) => basename(f, ".md")));
    // the site, page by page (Words.md is the house words, read as words below)
    for (const f of wiki) {
      const name = basename(f, ".md"), s = sections(readFileSync(f, "utf8")), source = WIKI_URL + name, open = OPEN[name];
      if (name === "Words") {
        for (const p of [{ heading: "The site", text: s.intro }, ...s.parts]) for (const w of words(p.text)) word(w, "WORDS", source, heading(p.heading));
        continue;
      }
      const title = s.title || name.replace(/-/g, " ");
      add({ group: "SITE", title, page: title, text: relink(plain(s.intro), pages), source, ...(open ? { open } : {}) }, slug(name));
      for (const p of s.parts) {
        const text = relink(plain(p.text), pages);
        if (text) add({ group: "SITE", title: heading(p.heading), page: title, text, source: `${source}#${slug(p.heading)}`, ...(open ? { open } : {}) }, `${slug(name)}--${slug(p.heading)}`);
      }
    }
    // the house words, then the FRM's sections
    const frm = files.filter((f) => !wiki.includes(f));
    for (const f of frm) {
      const s = sections(readFileSync(f, "utf8")), file = basename(f);
      for (const p of s.parts) if (/^(The company's )?Words\b/i.test(p.heading)) for (const w of words(p.text)) word(w, file === "COMPANY.md" ? "THE COMPANY" : "THE FRM", FRM_URL + file, "The company");
    }
    for (const f of frm) {
      const s = sections(readFileSync(f, "utf8")), file = basename(f), page = file === "COMPANY.md" ? "THE COMPANY" : "THE FRM";
      for (const p of s.parts) {
        if (!FRM_SECTIONS.some(([ff, re]) => ff === file && re.test(heading(p.heading)))) continue;
        const title = heading(p.heading).replace(/^\d+\.\s*/, "");
        add({ group: "HOW WE WORK", title, page, text: plain(p.text), source: `${FRM_URL}${file}#${slug(p.heading)}` }, `frm-${slug(title)}`);
      }
    }
    return out;
  }
}
