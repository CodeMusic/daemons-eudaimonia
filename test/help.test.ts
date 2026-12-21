// HELP: the index is read from the wiki and the FRM, never from anything else of DAEMONS; the search finds a word by its
// own name first, by its plain word too, and every word asked must be somewhere in an entry.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { Help, plain, sections, words } from "../src/help.ts";
import { makeServer } from "../src/server.ts";
// @ts-ignore -- the page's own module, plain JavaScript
import { asked, search, snippet } from "../web/help_search.js";

function sources() {
  const root = mkdtempSync(join(tmpdir(), "eud-help-"));
  const put = (p: string, s: string) => { mkdirSync(join(root, p, ".."), { recursive: true }); writeFileSync(join(root, p), s); };
  put("wiki/Home.md", "# daemons-eudaimonia\n\nThe start. See [SOCIAL](SOCIAL) and [the web](https://example.org).\n\n## Every page\n\n| a | b |\n|---|---|\n| x | y |\n");
  put("wiki/SOCIAL.md", "# SOCIAL\n\nThe daemons' life away from work.\n\n## The clock\n\nEvery half hour a daemon off duty may post.\n\n```sh\nsecret command\n```\n");
  put("wiki/Words.md", "# Words\n\n- **ON DUTY** (at work): whether the daemons are working now.\n- **Field** (squad): the site's own meaning, first.\n");
  put("wiki/_Sidebar.md", "# not an entry\n");
  put("DAEMONS/FRM/README.md", "# FRM\n\n## Cycles and Revolutions (the user, 2026-12-06)\n\nA **Revolution** is six weeks.\n\n```sh\npython3 tools/tickets.py cycle\n```\n\n## The company's words (the user, 2026-12-06)\n\n- **Lane** (seat): one daemon's place to work.\n- **Field** (team): several lanes,\n  always more than one.\n\n## Something for the builders\n\nnot for HELP\n");
  put("DAEMONS/FRM/COMPANY.md", "# THE COMPANY\n\n## Words (all DRAFT)\n\n| Word | Means |\n|---|---|\n| **Navigator** | A manager (decided, 2026-12-06) |\n| **LATENT cycle**, **OFFERING** | Between two Revolutions |\n\n## 3. D-Mail\n\nA daemon's letter.\n");
  put("DAEMONS/docs/private/HANDOFF.md", "# private\n\n## Words\n\n- **Secret** (no): never read.\n");
  return root;
}

test("a Markdown file is its title, its intro and its ## sections; fenced code and the user's dates are left out", () => {
  const s = sections("# T\n\nintro\n\n## A\n\none\n\n### inside\n\ntwo\n\n```\n## not a heading\n```\n\n## B\n\nthree\n");
  assert.equal(s.title, "T");
  assert.equal(s.intro, "intro");
  assert.deepEqual(s.parts.map((p) => p.heading), ["A", "B"]);
  assert.match(s.parts[0].text, /### inside/);
  assert.equal(plain("Six weeks (the user, 2026-12-06).\n\n```sh\nx\n```\n\nThen."), "Six weeks.\n\nThen.");
});

test("words are read from a list, with their plain word, and from a table, without its header", () => {
  assert.deepEqual(words("- **Field** (team): several lanes,\n  always more than one.\n| Word | Means |\n|---|---|\n| **A**, **B** | both |\n"),
    [{ word: "Field", plain: "team", means: "several lanes, always more than one." }, { word: "A", means: "both" }, { word: "B", means: "both" }]);
});

test("HELP holds every wiki page by section, the words once each (the wiki's first), and only the FRM's chosen sections", () => {
  const root = sources(), h = new Help({ wiki: join(root, "wiki"), daemons: join(root, "DAEMONS") }), e = h.entries();
  const ids = e.map((x) => x.id);
  assert.ok(ids.includes("home") && ids.includes("home--every-page") && ids.includes("social--the-clock"));
  assert.ok(!ids.some((i) => /sidebar/i.test(i)), "the sidebar is not an entry");
  assert.ok(!e.some((x) => x.group === "SITE" && x.page === "Words"), "Words.md is read as words, not as a page");
  const field = e.filter((x) => x.title === "Field");
  assert.equal(field.length, 1);
  assert.match(field[0].text, /squad/);
  assert.deepEqual(e.filter((x) => x.group === "WORDS").map((x) => x.title).sort(), ["Field", "LATENT cycle", "Lane", "Navigator", "OFFERING", "ON DUTY"]);
  assert.equal(e.find((x) => x.title === "Navigator")!.text, "A manager");
  assert.deepEqual(e.filter((x) => x.group === "HOW WE WORK").map((x) => x.title), ["Cycles and Revolutions", "D-Mail"]);
  assert.doesNotMatch(JSON.stringify(e), /secret command|tickets\.py|never read|not for HELP/);
  assert.equal(e.find((x) => x.id === "home")!.text, "The start. See [SOCIAL](/help#social) and [the web](https://example.org).");
  assert.equal(e.find((x) => x.id === "social")!.open, "/dashboard#social");
});

test("HELP reads its files again only once one has changed", () => {
  const root = sources(), h = new Help({ wiki: join(root, "wiki"), daemons: join(root, "DAEMONS") });
  const first = h.entries();
  assert.equal(h.entries(), first);
  writeFileSync(join(root, "wiki", "SOCIAL.md"), "# SOCIAL\n\nChanged.\n");
  utimesSync(join(root, "wiki", "SOCIAL.md"), new Date(), new Date(Date.now() + 5000));
  assert.equal(h.entries().find((x) => x.id === "social")!.text, "Changed.");
});

test("without DAEMONS beside it, HELP holds the wiki alone", () => {
  const root = sources(), e = new Help({ wiki: join(root, "wiki"), daemons: join(root, "nowhere") }).entries();
  assert.ok(e.length > 0);
  assert.ok(!e.some((x) => x.group === "HOW WE WORK"));
});

test("the search: a word by its own name or its plain word first, a rare word counts for more, every word must be found", () => {
  const root = sources(), e = new Help({ wiki: join(root, "wiki"), daemons: join(root, "DAEMONS") }).entries();
  assert.equal(search(e, "navigator")[0].e.title, "Navigator");
  assert.equal(search(e, "seat")[0].e.title, "Lane");
  assert.equal(search(e, "Revolutions")[0].e.title, "Cycles and Revolutions");
  assert.equal(search(e, "half hour")[0].e.title, "The clock");
  assert.deepEqual(search(e, "clock nonsense"), []);
  assert.deepEqual(search(e, "   "), []);
  assert.equal(search(e, "navigator", "SITE").length, 0);
  assert.deepEqual(asked("How do I approve vacations?"), ["approve", "vacation"]);
  const s = snippet("A **Revolution** is six weeks, and then [more](X).", "revolution");
  assert.equal(s.text, "A Revolution is six weeks, and then more.");
  assert.deepEqual(s.marks, [[2, 12]]);
});

test("/help and /api/help answer anyone", async () => {
  const root = sources(), dir = mkdtempSync(join(tmpdir(), "eud-help-srv-"));
  const accounts = new Accounts(join(dir, "accounts.json"));
  const server = makeServer({ accounts, avatars: new Avatars(join(dir, "cards.json"), join(dir, "DAEMONS")), web: join(import.meta.dirname, "..", "web"), log: () => {},
                              help: new Help({ wiki: join(root, "wiki"), daemons: join(root, "DAEMONS") }) });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    const page = await fetch(`${base}/help`);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /help\.js/);
    const words = await fetch(`${base}/glossary`);   // E-141
    assert.equal(words.status, 200);
    assert.match(await words.text(), /glossary\.js/);
    const v = await (await fetch(`${base}/api/help`)).json();
    assert.ok(v.entries.some((x: { id: string }) => x.id === "word-navigator"));
  } finally { server.closeAllConnections(); await new Promise<void>((r) => server.close(() => r())); }
});
