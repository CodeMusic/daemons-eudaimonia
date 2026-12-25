// THE ACCORD's score (E-168): when each note is struck and how long it is held.
import assert from "node:assert/strict";
import { test } from "node:test";
// @ts-ignore: a page's module, plain JavaScript
import { home, plain, score, year } from "../web/accord_model.js";

const n = (field: string, midi: number, state = "agrees", stage: number | null = 2) => ({ field, midi, state, lean: state === "doubts", stage });
const near = (x: { at: number; long: number }[], want: number[][]) => assert.deepEqual(x.map((y) => [y.at, y.long].map((v) => Math.round(v * 100) / 100)), want);

test("one note after another from the lowest, all held to the same end; a silent Field is left out", () => {
  const s = score([n("a", 60), n("b", 65, "doubts"), n("c", 67)]);
  near(s, [[0, 2.6], [0.22, 2.38], [0.44, 2.16]]); assert.deepEqual(s.map((x: any) => [x.field, x.midi, x.lean]), [["a", 60, false], ["b", 65, true], ["c", 67, false]]);
  near(score([n("a", 60, "silent"), n("b", 64)]), [[0, 2.6]]);
  assert.deepEqual(score([]), []); assert.deepEqual(score([n("a", 60, "silent")]), []);
  assert.equal(score([n("a", 60), n("j", 60)]).length, 2, "two Fields on one note are two");
  const many = Array.from({ length: 30 }, (_, i) => n(`f${i}`, 60)); assert.ok(score(many).every((x: any) => Math.abs(x.at + x.long - 2.6) < 1e-9 && x.long > 1), "thirty Fields, and the last is still heard");
  assert.deepEqual(plain(1).map((x: any) => [x.midi, x.full]), [[60, 1], [64, 1], [67, 1]]); assert.deepEqual(plain(undefined).map((x: any) => x.full), [0, 0, 0]);
});

test("coming home: as it leaned, then its new shape struck together; nothing when nothing is heard to change", () => {
  const was = [n("a", 60), n("b", 65, "doubts")], is = [n("a", 60), n("b", 64)], s = home(was, is);
  near(s, [[0, 2.2], [0.22, 1.98], [2.2, 2.8], [2.2, 2.8]]); assert.deepEqual(s.map((x: any) => x.midi), [60, 65, 60, 64]);
  assert.deepEqual(home(was, was), []); assert.deepEqual(home(undefined, is), []);
  near(home([n("b", 65, "doubts")], [n("b", 64, "silent")]), [[0, 2.2], [2.2, 2.8]]);   // heard once at its own note, softly, then silent
  assert.deepEqual(home([n("a", 60, "unasked")], [n("a", 60)]), [], "asked, and heard the same");
});

test("a note is as full as its Field's stage; when the whole flowers, the C above joins at the end and all ring on", () => {
  assert.deepEqual(score([n("a", 60, "agrees", 4), n("b", 65, "doubts", 0), n("c", 67, "agrees", null)]).map((x: any) => x.full), [4, 0, 0]);
  const s = score([n("a", 60, "agrees", 4), n("c", 67, "agrees", 4)], true); near(s, [[0, 3.8], [0.22, 3.58], [2, 1.8]]); assert.deepEqual([s.at(-1).midi, s.at(-1).full], [72, 4]);
  assert.equal(score([n("a", 72, "agrees", 4)], true).at(-1).midi, 84, "above it, never the same"); assert.equal(plain(4).at(-1).midi, 72);
  const h = home([n("a", 60, "doubts", 4)].map((x) => ({ ...x, midi: 62 })), [n("a", 60, "agrees", 4)], true); assert.equal(h.at(-1).midi, 72); assert.ok(h.at(-1).at > 2.2);
});
test("the year: planted in the last twelve months, the oldest first, a second and a half each, a silent one keeping its place", () => {
  const m = (id: string, planted: string, ...notes: any[]) => ({ id, planted, accord: { notes, flowers: false } }), at = new Date("2026-12-25T12:00:00Z");
  const all = [m("W-4", "2026-12-20T00:00:00Z", n("a", 60), n("b", 64)), m("W-3", "2026-09-01T00:00:00Z", n("a", 60, "silent")), m("W-2", "2026-01-02T00:00:00Z", n("a", 60)), m("W-1", "2025-12-01T00:00:00Z", n("a", 60))];
  const y = year(all, at); assert.deepEqual(y.map((x: any) => [x.id, x.midi]), [["W-2", 60], ["W-3", null], ["W-4", 60], ["W-4", 64]]); near(y, [[0, 1.5], [1.5, 1.5], [3, 1.5], [3.12, 1.38]]);
  assert.deepEqual(year(all.slice(0, 1), at), []); assert.deepEqual(year([all[1], { ...all[1], id: "W-9" }], at), [], "nothing to hear"); assert.deepEqual(year([{ ...all[0], planted: null }, all[2]], at), []);
});
