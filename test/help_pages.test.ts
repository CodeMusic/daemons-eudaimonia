// HELP BY PAGE and THE GLOSSARY (E-140, E-141): every page of the site has its own help, every question on it can be
// answered on its map, what it says to read is really in the wiki, and the way back never leaves this site.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Help } from "../src/help.ts";
import { Theoria } from "../src/theoria.ts";
// @ts-ignore -- the page's own modules, plain JavaScript
import { PAGES, helpTitle, isKnown, nextPage, toWatch } from "../web/help_pages.js";
// @ts-ignore
import { back, helpFor, leave, pageAt } from "../web/help_where.js";
// @ts-ignore
import { inOrder, letterOf, matching, split } from "../web/glossary_words.js";

const root = join(import.meta.dirname, "..");
const wiki = new Help({ wiki: join(root, "wiki"), daemons: null }).entries();
const pages = Object.entries(PAGES) as [string, any][];
const store = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };

test("every place on the site has its own help, FIELDS and D-MAIL included", () => {
  const at: [string, string, string][] = [
    ["/", "", "front"], ["/home", "", "home"], ["/almanac", "", "almanac"], ["/dashboard", "", "dashboard"], ["/dashboard", "#lane=game", "dashboard"],
    ["/dashboard", "#hr", "hr"], ["/dashboard", "#social-friends", "social"], ["/dashboard", "#resonance", "resonance"], ["/dashboard", "#praxis", "praxis"],
    ["/dashboard", "#space=T&view=board", "praxis"], ["/dashboard", "#company=hours", "company"], ["/dashboard", "#ceremony=syncups", "ceremonies"],
    ["/fields/", "", "fields"], ["/fields/dmail.html", "", "dmail"], ["/ceremonies", "", "ceremonies"], ["/refinement", "", "refinement"],
    ["/gameplan", "", "gameplan"], ["/will", "", "will"], ["/ready", "", "ready"], ["/dials", "#commands", "dials"], ["/workspace/", "", "workspace"], ["/workspace/", "#doc=3", "docs"],
    ["/workspace/", "#sheets", "sheets"], ["/workspace/", "#deck=1", "decks"], ["/workspace/", "#drive", "drive"], ["/workspace/", "#calendar", "calendar"],
    ["/workspace/", "#commons", "commons"], ["/frm/", "", "showcases"], ["/play", "", "play"], ["/play/ABCDEF", "", "play"], ["/privacy", "", "privacy"],
    ["/help", "", "help"], ["/glossary", "#word-arete", "glossary"], ["/theoria", "", "theoria"], ["/theoria", "#the-life-of-a-ticket", "theoria"]];
  for (const [path, hash, key] of at) { assert.equal(pageAt(path, hash), key, path + hash); assert.ok(PAGES[key], key); }
  assert.deepEqual([...new Set(at.map((a) => a[2]))].sort(), Object.keys(PAGES).sort(), "and no page's help is one nothing opens");
  assert.equal(helpFor("/dashboard", "#hr"), "/help?page=hr");
  assert.equal(helpFor("/play/ABCDEF", ""), "/help?page=play&tab=1", "a live session is never left: its help is a tab of its own, and its code is not in the address");
});

test("every question is answered by a place on that page's map, and each map fits its twelve columns", () => {
  for (const [key, p] of pages) {
    const ids = p.map.map((m: any[]) => m[0]);
    assert.equal(new Set(ids).size, ids.length, `${key}: a place twice`);
    assert.ok(p.quests.length >= 2, key);
    for (const [ask, id, line] of p.quests) {
      assert.ok(ids.includes(id), `${key}: "${ask}" is answered by ${id}, which is not on its map`);
      assert.match(ask, /^[A-Z][a-z]+ .*[^.?]$/, `${key}: "${ask}" is read after "Where would you go to"`);
      assert.match(line, /[.]$/, `${key}: ${line}`);
    }
    const taken = new Map<string, string>();
    for (const [id, , col, row, cols, rows, shape] of p.map) {
      assert.ok(col >= 1 && col + cols - 1 <= 12, `${key}: ${id} is off the map`);
      if (shape) continue;   // PRAXIS's circle stands over the four panels, as it does on HOME
      for (let c = col; c < col + cols; c++) for (let r = row; r < row + rows; r++) {
        assert.ok(!taken.has(`${c},${r}`), `${key}: ${id} covers ${taken.get(`${c},${r}`)}`);
        taken.set(`${c},${r}`, id);
      }
    }
  }
});

test("what a page's help says to read is in the wiki, so it can never be an empty heading", () => {
  const ids = new Set(wiki.map((e) => e.id));
  for (const [key, p] of pages) for (const r of p.read) assert.ok(ids.has(r), `${key} reads ${r}, which the wiki does not have`);
});

test("the way back is the exact place the ? was pressed, kept for each page, and only ever on this site", () => {
  const s = store();
  assert.equal(back("dashboard", "/dashboard", s), "/dashboard", "come by a link: the page's own address");
  leave("/dashboard#lane=game", s); leave("/help?page=dashboard", s);
  assert.equal(back("dashboard", "/dashboard", s), "/dashboard#lane=game", "help's own help does not forget it");
  assert.equal(back("help", "/help?page=help", s), "/help?page=dashboard");
  assert.equal(back("hr", "/dashboard#hr", s), "/dashboard#hr", "another page's place is not this one's");
  for (const bad of ["//evil.example", "/\\evil.example", "https://evil.example", "javascript:alert(1)", 7]) {
    s.setItem("help.from", JSON.stringify({ dashboard: bad }));
    assert.equal(back("dashboard", "/dashboard", s), "/dashboard", String(bad));
  }
  for (const broken of ["not json", "null", "[]", "3"]) { s.setItem("help.from", broken); assert.equal(back("dashboard", "/dashboard", s), "/dashboard"); }
});

test("a book is yours once everything on its page is found, and the next is the next not yet yours", () => {
  const all = (k: string) => PAGES[k].quests.map((_: unknown, i: number) => i);
  assert.equal(helpTitle("dashboard"), "THE DASHBOARD HELP");
  assert.equal(helpTitle("help"), "HELP");
  assert.ok(!isKnown("home", {}) && !isKnown("home", { home: [0] }) && isKnown("home", { home: all("home") }));
  assert.equal(nextPage("home", {}), "almanac");
  assert.equal(nextPage("home", { almanac: all("almanac") }), "dashboard");
  assert.equal(nextPage("home", Object.fromEntries(Object.keys(PAGES).map((k) => [k, all(k)]))), null);
});

test("THE GLOSSARY has the words the site uses, ARETE properly told, filed without their THE", () => {
  const words = wiki.filter((e) => e.group === "WORDS"), titles = words.map((e) => e.title);
  for (const w of ["ARETE", "PRAXIS", "EUDAIMONIA", "THE COMPANY", "CEO", "Cycle", "Revolution", "FRM", "Refinement", "LevelUp++", "Fine-Tuning", "CALLOW SCHOOL", "DAEBOOK", "THE HUB", "Code Review", "THE SWELL", "PARKED", "THE KEEL", "Guest"])
    assert.ok(titles.includes(w), `${w} is missing`);
  const arete = words.find((e) => e.title === "ARETE")!;
  assert.match(arete.text, /Aristotle/); assert.match(arete.text, /spend/);
  assert.equal(arete.kind, "The site");
  assert.ok(words.every((e) => e.kind), "each has its kind");
  assert.ok(!words.some((e) => /DRAFT/.test(split(e.text).plain)), "a note to ourselves is no plain word");
  assert.equal(letterOf("THE DASHBOARD"), "D"); assert.equal(letterOf("💡ThinkUp"), "T"); assert.equal(letterOf("1:1"), "#");
  const order = inOrder(words).map((e: any) => letterOf(e.title)).filter((l: string) => l !== "#");
  assert.deepEqual(order, [...order].sort());
  assert.equal(matching(inOrder(words), "sprint")[0].title, "Cycle");
  assert.ok(matching(words, "", "Where a ticket stands").every((e: any) => e.kind === "Where a ticket stands"));
});

test("the full search is still a page of its own, one link from every page's help", () => {
  const html = readFileSync(join(root, "web", "help.html"), "utf8"), js = readFileSync(join(root, "web", "help_page.js"), "utf8");
  for (const id of ["help-page", "help-all", "help-q", "help-results", "help-browse", "help-entry"]) assert.ok(html.includes(`id="${id}"`), id);
  assert.match(js, /href: "\/help\?all"/); assert.match(js, /href: "\/glossary"/);
});

test("a page's help offers the episodes that show it, and THEORIA is one link from HELP's top", () => {
  const seasons = new Theoria(join(root, "theoria")).list();
  const life = { words: "WATCH: THE LIFE OF A TICKET · 5 MIN", href: "/theoria#the-life-of-a-ticket" };
  const table = { words: "WATCH: ROUND THE TABLE · 5 MIN", href: "/theoria#round-the-table" };
  const monday = { words: "WATCH: THE MONDAY BEFORE · 5 MIN", href: "/theoria#the-monday-before" };
  const say = { words: "WATCH: SAY IT TO A DAEMON · 5 MIN", href: "/theoria#say-it-to-a-daemon" };
  for (const key of ["fields", "dmail"]) assert.deepEqual(toWatch(seasons, key), [say], key);
  for (const key of ["refinement", "gameplan"]) assert.deepEqual(toWatch(seasons, key), [life, monday], key);
  for (const key of ["praxis", "ready", "showcases", "home", "help"]) assert.deepEqual(toWatch(seasons, key), [life], key);
  assert.deepEqual(toWatch(seasons, "dashboard"), [life, table]); assert.deepEqual(toWatch(seasons, "theoria"), [life, table, monday, say]);
  assert.deepEqual(toWatch(seasons, "ceremonies"), [table, monday, say]);
  assert.deepEqual(toWatch(seasons, "sheets"), []);
  assert.deepEqual(toWatch([], "praxis"), [], "a site with no THEORIA, or one that can't be reached, offers nothing");
  for (const s of seasons) for (const e of s.episodes) for (const key of e.helps ?? []) assert.ok(PAGES[key], `${e.title} says it helps ${key}, which has no help page`);
  assert.match(readFileSync(join(root, "web", "help_page.js"), "utf8"), /href: "\/theoria"/);
  assert.match(readFileSync(join(root, "web", "help.html"), "utf8"), /href="\/theoria"/);
});

test("THEORIA is a word in THE GLOSSARY, and its wiki page opens it", () => {
  assert.match(wiki.find((e) => e.group === "WORDS" && e.title === "THEORIA")!.text, /watch/);
  assert.equal(wiki.find((e) => e.id === "theoria")!.open, "/theoria");
});
