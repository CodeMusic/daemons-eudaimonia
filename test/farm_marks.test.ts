// THE FARM'S LOGO (E-162): the pictures, which one is in use, what is kept, and the logo each ShowCase keeps.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { drawer, SHEETS } from "../src/characters.ts";
import { COLOURS, Farm } from "../src/farm.ts";
import { askedMark, FarmMarks, OURS } from "../src/farm_marks.ts";
import { Frm } from "../src/frm.ts";
import { emblem, type Picture, quiet, readPng, writePng } from "../src/png.ts";
import { sprout, sproutQuiet } from "../web/farm_mark.js";
import { barn } from "./barn_sheet.ts";

const alpha = (p: Picture, x: number, y: number) => p.data[(y * p.width + x) * 4 + 3];

test("a drawn logo keeps every piece of itself, with the paper gone, and blank paper is none", () => {
  const e = emblem(barn())!;
  assert.deepEqual([e.width, e.height], [120, 130], "roof and wall in one box, the speck left out");
  assert.equal(alpha(e, 60, 20), 255); assert.equal(alpha(e, 60, 100), 255, "the wall"); assert.equal(alpha(e, 60, 55), 0, "the paper between"); assert.equal(alpha(e, 2, 100), 0);
  assert.equal(emblem({ width: 40, height: 40, data: new Uint8Array(6400).fill(255) }), null);
  const q = quiet(e), seen = new Set<string>();
  for (let i = 0; i < q.data.length; i += 4) if (q.data[i + 3]) seen.add([...q.data.subarray(i, i + 3)].join());
  assert.equal(seen.size, 1, "one grey"); assert.ok(alpha(q, 60, 20) > 20 && alpha(q, 60, 20) < 102, "and faint");
});
test("ours takes the farm's colours, and is lines only", () => {
  const s = sprout({ accent: "#a8d8ff", ok: "#81b29a" }), q = sproutQuiet();
  assert.match(s, /#a8d8ff/); assert.match(s, /#81b29a/); assert.doesNotMatch(q, /#a8d8ff|#e9c46a/);
  for (const x of [s, q]) { assert.match(x, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/); assert.doesNotMatch(x, /<script|<text|href|\bon\w+=/); }
});
test("the Tiiny is asked for a logo in a logo's words, and for a character in a character's", async () => {
  const asks: string[] = [];
  const f = (async (u: string, o: any) => { if (String(u).endsWith("/generations")) { asks.push(JSON.parse(o.body).prompt); return Response.json({ data: [{ b64_json: "" + Buffer.from("x").toString("base64") }] }); } return Response.json({ running: [SHEETS] }); }) as unknown as typeof fetch;
  const draws = drawer({ url: "http://t", key: "k" }, { fetch: f });
  await draws("a red barn.", askedMark); await draws("a fox");
  assert.match(asks[0], /logo of a red barn\. /); assert.match(asks[0], /No writing/); assert.doesNotMatch(asks[0], /Character/); assert.match(asks[1], /^CharacterDesignIZT/);
});

test("the farm's logo: one it does not have is refused, and a bad one in the file never costs the farm its name", () => {
  const file = join(mkdtempSync(join(tmpdir(), "farm-")), "farm.json"), known = (id: string) => id === OURS, f = new Farm(file, known);
  assert.equal(f.view().mark, ""); assert.equal(f.css(), "", "with no logo there is no sheet, as before");
  assert.equal(f.would({ mark: OURS }).mark, OURS); assert.equal(f.view().mark, "", "would changes nothing");
  f.set({ name: "Orchard", colours: { accent: "#a8d8ff" }, mark: OURS });
  assert.equal(new Farm(file, known).view().mark, OURS);
  for (const mark of ["0123456789abcdef", "../accounts", 7, {}, [OURS]]) assert.throws(() => f.set({ mark }), JSON.stringify(mark));
  const kept = JSON.parse(readFileSync(file, "utf8"));
  for (const mark of ["gone", 7, null, { a: 1 }]) {
    writeFileSync(file, JSON.stringify({ ...kept, mark })); const v = new Farm(file, known).view();
    assert.deepEqual([v.name, v.colours.accent, v.mark], ["Orchard", "#a8d8ff", ""]);
  }
  const g = new Farm(null, known); g.set({ mark: OURS });
  assert.match(g.css(), /:root:root body\.marked \{[^}]*url\("\/farm-mark-quiet"\)/); assert.doesNotMatch(g.css(), /--accent/); assert.match(g.css(), /@media print/);
  assert.equal(g.set({ mark: "" }).mark, ""); assert.equal(g.css(), "");
});

test("logos are kept over a restart, and one in use or kept by a ShowCase is not discarded", () => {
  const dir = join(mkdtempSync(join(tmpdir(), "marks-")), "farm-marks"), m = new FarmMarks(dir);
  const a = m.add("a barn", writePng(barn())), b = m.add("another", writePng(barn()));
  assert.deepEqual(m.list().map((x) => [x.id, x.words]), [[OURS, ""], [b, "another"], [a, "a barn"]]);
  assert.ok(m.has(OURS) && m.has(a)); for (const id of ["../x", "", "0123456789abcdef", null]) { assert.equal(m.has(id as string), false); assert.equal(m.picture(id as string, false, COLOURS), null); }
  assert.equal(m.picture(OURS, false, COLOURS)!.type, "image/svg+xml"); assert.match(m.picture(OURS, false, COLOURS)!.body.toString(), /#e9c46a/);
  assert.equal(readPng(m.picture(a, false, COLOURS)!.body).height, 130); assert.notDeepEqual(m.picture(a, true, COLOURS)!.body, m.picture(a, false, COLOURS)!.body);
  m.note(["R1C1F"], { mark: "", colours: COLOURS }); m.note(["R1C1F", "R1C2F"], { mark: a, colours: { ...COLOURS, accent: "#a8d8ff" } });
  assert.equal(m.noted("R1C1F")!.mark, "", "a note is never written over"); assert.equal(m.noted("R1C2F")!.colours.accent, "#a8d8ff"); assert.equal(m.noted("R9C9F"), null); assert.equal(m.noted("constructor"), null);
  assert.throws(() => m.discard(a, ""), /ShowCase/); assert.throws(() => m.discard(b, b), /in use/); assert.throws(() => m.discard(OURS, ""), /stays/); assert.throws(() => m.discard("nope", ""));
  m.discard(b, ""); assert.equal(m.has(b), false); assert.equal(readdirSync(dir).filter((f) => f.startsWith(b)).length, 0);
  const again = new FarmMarks(dir); assert.deepEqual(again.list().map((x) => x.id), [OURS, a]); assert.equal(again.noted("R1C2F")!.mark, a);
  unlinkSync(join(dir, `${a}.png`)); assert.equal(new FarmMarks(dir).has(a), false, "its picture is gone, so it is not one");
  assert.throws(() => m.add("x", Buffer.from("junk")));
  for (const w of ["", "ab", "x".repeat(401), "a <b>", null]) assert.throws(() => m.words(w)); assert.equal(m.words("  a  red barn "), "a red barn");
});

test("which cycles have a ShowCase, and a page is given its logo with no word added", () => {
  const root = mkdtempSync(join(tmpdir(), "frm-"));
  for (const [d, f] of [["R1C1F Forward", "demo.html"], ["R1C2F Forward", "retro.html"], ["R1C3H Horizon", "demo.html"]]) { mkdirSync(join(root, "FRM", d), { recursive: true }); writeFileSync(join(root, "FRM", d, f), "<!doctype html><html><head><title>t</title></head><body><main>words</main></body>\n</html>\n"); }
  const frm = new Frm({ root }); assert.deepEqual(frm.shown().sort(), ["R1C1F", "R1C3H"]);
  assert.deepEqual(new Frm({ root: "/nowhere" }).shown(), []);
  const f = frm.find("FRM/R1C1F Forward/demo.html")!, plain = frm.html(f).body, marked = frm.html(f, "/farm-mark-quiet?cycle=R1C1F").body;
  assert.doesNotMatch(plain, /farm-mark/); assert.equal(marked.replace(/<style>[^<]*farm-mark-quiet[^<]*<\/style>\n/, ""), plain);
});

test("logos that can't be read are never written over, and never cost the farm its name, colours or logo", () => {
  const worn = { mark: OURS, colours: { ...COLOURS } };
  for (const bad of ["{", "null", "[]", '{"kept":{},"notes":{}}', '{"kept":[{}],"notes":{}}', '{"kept":[],"notes":[]}', '{"kept":[],"notes":{"R1C1F":null}}', '{"kept":[],"notes":{"R1C1F":{"mark":"sprout","colours":{"accent":"\\"><script>"}}}}']) {
    const root = mkdtempSync(join(tmpdir(), "marks-")), dir = join(root, "farm-marks"), list = join(dir, "marks.json"), file = join(root, "farm.json");
    const id = new FarmMarks(dir).add("a barn", writePng(barn())); new Farm(file, () => true).set({ name: "Orchard", mark: id });
    writeFileSync(list, bad);
    const m = new FarmMarks(dir), farm = new Farm(file, (x) => m.has(x));
    assert.equal(m.broken, true, bad); assert.deepEqual([farm.view().name, farm.view().mark], ["Orchard", id], bad); assert.ok(m.picture(id, false, COLOURS), "its picture is still there");
    assert.equal(m.has("0123456789abcdef"), false); assert.equal(m.noted("R1C1F")?.mark, "", "a ShowCase shows none, rather than the wrong one");
    for (const f of [() => m.note(["R1C2F"], worn), () => m.words("a fox"), () => m.add("a fox", writePng(barn())), () => m.discard(id, OURS)]) assert.throws(f, /can't be read/, bad);
    assert.equal(readFileSync(list, "utf8"), bad); assert.equal(readdirSync(dir).length, 3, "no picture written or lost");
  }
  assert.equal(new FarmMarks(join(tmpdir(), "no-such-marks")).broken, false, "none drawn yet is not broken");
});
