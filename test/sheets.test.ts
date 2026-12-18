// SHEETS (d-Suite 7.1 to 7.3): a cell an item, one editor a cell, formulas worked by code, live ranges read-only and
// read as the viewer may, charts over a range, sharing as a doc's.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { px, type Db } from "../src/praxis.ts";
import { Docs } from "../src/docs.ts";
import { Sheets, sheetsAnswer } from "../src/sheets.ts";
import type { Viewer } from "../src/share.ts";

const person = (name: string, admin = false): Viewer => ({ actor: `person:${name}`, admin, fields: [], bands: [], employers: [] });
const daemon = (lane: string): Viewer => ({ actor: `agent:${lane}`, admin: false, fields: ["WORLDS"], bands: [], employers: ["manifold"] });
const make = () => {
  let now = 1_000_000;
  const docs = new Docs(new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia" }));
  const sh = new Sheets(docs, { now: () => now, tables: {
    company: { name: "THE COMPANY", rows: () => [["lane", "rungs"], ["game", 2], ["audio", 3]] },
    pay: { name: "PAY", rows: (v) => (v?.admin ? [["lane", "staters"], ["game", 40]] : null) },
  } });
  return { sh, tick: (ms: number) => { now += ms; } };
};

test("a sheet's cells and formulas, worked by code; one editor a cell", () => {
  const { sh, tick } = make(), rowan = person("rowan"), sam = person("sam");
  const h = sh.make(rowan, { title: "Budget", cells: { A1: "3", A2: "4", A3: "=SUM(A1:A2)" }, share: { everyone: true, editors: ["person:sam"] } });
  assert.equal(sh.read(rowan, h).values.A3, 7);
  sh.set(rowan, h, "A1", "10");
  assert.equal(sh.read(sam, h).values.A3, 14);
  assert.throws(() => sh.set(sam, h, "A1", "1"), /rowan is writing in A1/);
  sh.set(sam, h, "B1", "=A3*2");
  assert.equal(sh.read(rowan, h).values.B1, 28);
  tick(3 * 60_000);
  sh.set(sam, h, "A1", "1");
  assert.equal(sh.read(rowan, h).values.A3, 5);
  sh.set(sam, h, "A2", "");
  assert.equal(sh.read(rowan, h).cells.A2, undefined, "an empty cell is cleared");
  assert.throws(() => sh.set(rowan, h, "ZZZ9", "1"), /No such cell/);
  sh.set(rowan, h, "C1", "=C1");
  assert.deepEqual(sh.read(rowan, h).values.C1, { error: "#CYCLE!" });
});

test("sharing as a doc's: a stranger opens nothing, a reader writes nothing, a daemon writes only its own", () => {
  const { sh } = make(), rowan = person("rowan");
  const h = sh.make(rowan, { title: "Mine" });
  assert.throws(() => sh.read(person("kit"), h), /No such sheet/);
  sh.share(rowan, h, { everyone: true, editors: ["agent:game"] });
  assert.throws(() => sh.set(person("kit"), h, "A1", "x"), /read this sheet, not change it/);
  assert.throws(() => sh.set(daemon("game"), h, "A1", "x"), /read this sheet, not change it/, "a daemon writes only in its own");
  const own = sh.make(daemon("game"), { title: "Game's" });
  sh.set(daemon("game"), own, "A1", "1");
  assert.equal(sh.read(daemon("game"), own).values.A1, 1);
});

test("7.2: a live range reads the record, read-only, as this viewer may; a formula reads it; it never writes back", () => {
  const { sh } = make(), lead = person("lead", true), rowan = person("rowan");
  const h = sh.make(lead, { title: "Company", share: { everyone: true } });
  sh.place(lead, h, "A1", "company");
  sh.place(lead, h, "D1", "pay");
  sh.set(lead, h, "B5", "=SUM(B2:B3)");
  assert.equal(sh.read(lead, h).values.B5, 5);
  assert.equal(sh.read(lead, h).values.E2, 40);
  assert.equal(sh.read(rowan, h).values.E2, undefined, "pay is not this viewer's: empty");
  assert.throws(() => sh.set(lead, h, "A2", "x"), /live range/);
  assert.throws(() => sh.place(lead, h, "A9", "nope"), /live range reads one of/);
  sh.place(lead, h, "A1", "");
  assert.equal(sh.read(lead, h).values.A2, undefined);
});

test("7.3: charts over a range, a bar, a line or a gauge; the API answers as the class does", () => {
  const { sh } = make(), rowan = person("rowan");
  const h = sh.make(rowan, { title: "Charts" });
  sh.chart(rowan, h, [{ kind: "bar", range: "a1:b4", title: "Tempo" }]);
  assert.deepEqual(sh.read(rowan, h).charts, [{ kind: "bar", range: "A1:B4", title: "Tempo" }]);
  assert.throws(() => sh.chart(rowan, h, [{ kind: "pie", range: "A1:B4" }]), /bar, a line or a gauge/);
  const q = new URLSearchParams();
  assert.equal((sheetsAnswer(sh, rowan, "GET", "", {}, q) as { sheets: unknown[] }).sheets.length, 1);
  const got = sheetsAnswer(sh, rowan, "POST", `/${h}`, { do: "set", ref: "A1", raw: "=2+2" }, q) as { sheet: { values: Record<string, unknown> } };
  assert.equal(got.sheet.values.A1, 4);
  assert.equal(sheetsAnswer(sh, rowan, "GET", "/nope", {}, q), null);
});
