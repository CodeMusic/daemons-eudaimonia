// SHEETS' formulas (d-Suite 7.1): worked by a small parser in code, never a model and never eval. Every function, the
// four sums, references and ranges, and a cycle refused.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cellAt, evaluate, isErr, literal, refOf } from "../src/formula.ts";

const ev = (raw: Record<string, string>, live?: (r: string) => string | number | boolean | null | undefined) => evaluate(raw, live);
const err = (v: unknown) => (isErr(v) ? v.error : v);

test("cells: A1 to ZZ1000, and back", () => {
  assert.deepEqual(cellAt("A1"), [0, 0]);
  assert.deepEqual(cellAt("$AB$12"), [27, 11]);
  assert.equal(cellAt("A0"), null);
  assert.equal(cellAt("AAA1"), null);
  assert.equal(cellAt("A1001"), null);
  for (const r of ["A1", "Z9", "AA1", "AZ30", "ZZ1000"]) assert.equal(refOf(...cellAt(r)!), r);
});

// a leading minus binds before ^, as other sheets do: -2^2 is 4
test("the four sums, powers, a leading minus, brackets, text joined, comparisons", () => {
  const v = ev({ A1: "2", A2: "3", B1: "=A1+A2*4", B2: "=(A1+A2)*4", B3: "=-A1^2", B4: "=2^3^2", B5: "=A2/A1-1", B6: '="a"&A1&"b"', B7: "=A1<A2", B8: '="X"="x"', B9: "=A1<>2" });
  assert.deepEqual([v.B1, v.B2, v.B3, v.B4, v.B5, v.B6, v.B7, v.B8, v.B9], [14, 20, 4, 512, 0.5, "a2b", true, true, false]);
});

test("SUM, AVERAGE, MIN, MAX, COUNT over ranges (blanks and text left out), IF and ROUND", () => {
  const v = ev({ A1: "1", A2: "2", A3: "x", A4: "4", B1: "=SUM(A1:A5)", B2: "=AVERAGE(A1:A4)", B3: "=MIN(A1:A4, -1)", B4: "=MAX(A1:A4)",
                 B5: "=COUNT(A1:A5)", B6: '=IF(A4>3, "big", "small")', B7: "=ROUND(2.345, 2)", B8: "=ROUND(-2.5)", B9: "=IF(FALSE, 1)", C1: "=SUM(B1, 10)", C2: "=ROUND(1234, -2)" });
  assert.deepEqual([v.B1, v.B2, v.B3, v.B4, v.B5, v.B6, v.B7, v.B8, v.B9, v.C1, v.C2], [7, 7 / 3, -1, 4, 3, "big", 2.35, -3, false, 17, 1200]);
});

test("errors: a cycle near or far, a bad name, a bad ref, text summed, nought divided by", () => {
  const v = ev({ A1: "=A1", B1: "=C1", C1: "=D1+1", D1: "=B1", E1: "=NOPE(1)", E2: "=ZZZ1", E3: '="x"+1', E4: "=1/0", E5: "=SUM(", E6: "=E4+1", F1: "5", F2: "=F1*2" });
  assert.deepEqual([v.A1, v.B1, v.C1, v.D1].map(err), ["#CYCLE!", "#CYCLE!", "#CYCLE!", "#CYCLE!"]);
  assert.equal(err(v.E1), "#NAME?");
  assert.equal(err(v.E2), "#REF!");
  assert.equal(err(v.E3), "#VALUE!");
  assert.equal(err(v.E4), "#DIV/0!");
  assert.equal(err(v.E5), "#ERROR!");
  assert.equal(err(v.E6), "#DIV/0!", "an error carries");
  assert.equal(v.F2, 10, "the rest of the sheet still works");
});

test("a live range reads the record, and a formula over it works; literals read as typed", () => {
  const v = ev({ B1: "=SUM(A1:A3)" }, (r) => ({ A1: 3, A2: 4, A3: "n" } as Record<string, number | string>)[r]);
  assert.equal(v.B1, 7);
  assert.deepEqual([literal("12"), literal("-1.5e2"), literal("true"), literal("12 apples"), literal("")], [12, -150, true, "12 apples", null]);
});

test("never eval, never a Function, never a model", () => {
  const src = readFileSync(new URL("../src/formula.ts", import.meta.url), "utf8").replace(/\/\/.*$/gm, "");
  assert.doesNotMatch(src, /\beval\s*\(|new Function|Function\(|import\(|thinker|tiiny/);
});
