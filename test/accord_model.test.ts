// THE ACCORD's score (E-168): when each note is struck and how long it is held.
import assert from "node:assert/strict";
import { test } from "node:test";
// @ts-ignore: a page's module, plain JavaScript
import { home, PLAIN, score } from "../web/accord_model.js";

const n = (field: string, midi: number, state = "agrees") => ({ field, midi, state, lean: state === "doubts" });
const near = (x: { at: number; long: number }[], want: number[][]) => assert.deepEqual(x.map((y) => [y.at, y.long].map((v) => Math.round(v * 100) / 100)), want);

test("one note after another from the lowest, all held to the same end; a silent Field is left out", () => {
  const s = score([n("a", 60), n("b", 65, "doubts"), n("c", 67)]);
  near(s, [[0, 2.6], [0.22, 2.38], [0.44, 2.16]]); assert.deepEqual(s.map((x: any) => [x.field, x.midi, x.lean]), [["a", 60, false], ["b", 65, true], ["c", 67, false]]);
  near(score([n("a", 60, "silent"), n("b", 64)]), [[0, 2.6]]);
  assert.deepEqual(score([]), []); assert.deepEqual(score([n("a", 60, "silent")]), []);
  assert.equal(score([n("a", 60), n("j", 60)]).length, 2, "two Fields on one note are two");
  const many = Array.from({ length: 30 }, (_, i) => n(`f${i}`, 60)); assert.ok(score(many).every((x: any) => Math.abs(x.at + x.long - 2.6) < 1e-9 && x.long > 1), "thirty Fields, and the last is still heard");
  assert.deepEqual(PLAIN.map((x: any) => x.midi), [60, 64, 67]); assert.equal(score(PLAIN).length, 3);
});

test("coming home: as it leaned, then its new shape struck together; nothing when nothing is heard to change", () => {
  const was = [n("a", 60), n("b", 65, "doubts")], is = [n("a", 60), n("b", 64)], s = home(was, is);
  near(s, [[0, 2.2], [0.22, 1.98], [2.2, 2.8], [2.2, 2.8]]); assert.deepEqual(s.map((x: any) => x.midi), [60, 65, 60, 64]);
  assert.deepEqual(home(was, was), []); assert.deepEqual(home(undefined, is), []);
  near(home([n("b", 65, "doubts")], [n("b", 64, "silent")]), [[0, 2.2]]);
  assert.deepEqual(home([n("a", 60, "unasked")], [n("a", 60)]), [], "asked, and heard the same");
});
