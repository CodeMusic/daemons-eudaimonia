// DECKS (d-Suite 7.4): slides in order, each a kind; a chart slide draws its sheet's chart as the viewer may see the
// sheet; sharing as a doc's; a daemon writes only in its own.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { px, type Db } from "../src/praxis.ts";
import { Docs } from "../src/docs.ts";
import { Sheets } from "../src/sheets.ts";
import { Decks, decksAnswer } from "../src/decks.ts";
import type { Viewer } from "../src/share.ts";

const person = (name: string, admin = false): Viewer => ({ actor: `person:${name}`, admin, fields: [], bands: [], employers: [] });
const daemon = (lane: string): Viewer => ({ actor: `agent:${lane}`, admin: false, fields: [], bands: [], employers: ["manifold"] });
const make = () => {
  const docs = new Docs(new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia" }));
  const sheets = new Sheets(docs);
  return { sheets, decks: new Decks(docs, { sheets }) };
};

test("a deck starts with its title slide; slides are added, edited, moved and removed in order", () => {
  const { decks } = make(), rowan = person("rowan");
  const h = decks.make(rowan, { title: "The pier" });
  assert.deepEqual(decks.read(rowan, h).slides.map((s) => [s.kind, s.title]), [["title", "The pier"]]);
  const b = decks.add(rowan, h, { kind: "bullets", title: "What we did", text: "a\nb" });
  const q = decks.add(rowan, h, { kind: "quote", text: "It sings.", after: null });
  assert.deepEqual(decks.read(rowan, h).slides.map((s) => s.kind), ["quote", "title", "bullets"]);
  decks.move(rowan, h, q, b);
  decks.edit(rowan, h, b, { text: "a\nb\nc" });
  const sp = decks.add(rowan, h, { kind: "speaker", lane: "game", text: "We built the pier." });
  assert.deepEqual(decks.read(rowan, h).slides.map((s) => s.kind), ["title", "bullets", "quote", "speaker"]);
  assert.equal(decks.read(rowan, h).slides[1].text, "a\nb\nc");
  decks.remove(rowan, h, sp);
  assert.equal(decks.read(rowan, h).slides.length, 3);
  assert.throws(() => decks.add(rowan, h, { kind: "picture", file: "../etc" }), /DRIVE file/);
  assert.throws(() => decks.add(rowan, h, { kind: "speaker", lane: "Not A Lane" }), /channel/);
});

test("a chart slide draws its sheet's chart, and nothing for one who may not open the sheet", () => {
  const { sheets, decks } = make(), rowan = person("rowan"), sam = person("sam");
  const s = sheets.make(rowan, { title: "Numbers", cells: { A1: "x", B1: "3" } });
  sheets.chart(rowan, s, [{ kind: "bar", range: "A1:B1" }]);
  const h = decks.make(rowan, { title: "Show", share: { everyone: true }, slides: [{ kind: "chart", sheet: s, chart: 0 }] });
  const mine = decks.read(rowan, h).slides[0] as { drawn?: { values: Record<string, unknown> } | null };
  assert.equal(mine.drawn?.values.B1, 3);
  assert.equal((decks.read(sam, h).slides[0] as { drawn?: unknown }).drawn, null);
});

test("sharing: a stranger sees nothing, a watcher changes nothing, a daemon writes only its own; the API answers", () => {
  const { decks } = make(), rowan = person("rowan");
  const h = decks.make(rowan, { title: "Mine" });
  assert.throws(() => decks.read(person("kit"), h), /No such deck/);
  decks.share(rowan, h, { everyone: true, editors: ["agent:game"] });
  assert.throws(() => decks.add(daemon("game"), h, { kind: "title" }), /watch this deck/);
  const own = decks.make(daemon("game"), { title: "Game's" });
  decks.add(daemon("game"), own, { kind: "bullets", text: "x" });
  const q = new URLSearchParams();
  assert.equal((decksAnswer(decks, rowan, "GET", "", {}, q) as { decks: unknown[] }).decks.length, 1, "the daemon's own is its own");
  assert.equal(decksAnswer(decks, rowan, "GET", "/DECK-99x", {}, q), null);
});
