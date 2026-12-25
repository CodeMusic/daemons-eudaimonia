// THE ACCORD (E-168): each Field's note, and the words that say what is heard.
import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { accord, accordWords, flowers, places, stagesOf } from "../src/accord.ts";
import { agreed, type Meeting, Wills } from "../src/will.ts";

const F = [{ id: "field-1", name: "Worlds" }, { id: "field-2", name: "Companions" }, { id: "field-3", name: "Platform" }];
const CEO = { id: "a1", name: "wren" }, V = { lane: "game", by: "VEE" };
const now = (w: Wills) => w.list()[0];
const called = (w: Wills, fields = F) => { const m = w.call(CEO, fields); w.say(CEO, m.id, "We make guests at home."); return m.id; };
const promise = (w: Wills, id: string, f: string) => w.pledge(id, now(w).will, f, V, "We will.", [], [], CEO);
const ask = (w: Wills, id: string, f: string, doubt: string | null) => w.answered(id, now(w).will, f, V, doubt, agreed(now(w)));
const heard = (w: Wills, m: Meeting = now(w)) => accord(m, places(w.list()), null);
const midi = (w: Wills) => heard(w).map((n) => n.midi), states = (w: Wills) => heard(w).map((n) => n.state);

test("three promises and no doubts are C E G; a doubt leans until it is settled", () => {
  const w = new Wills(), id = called(w);
  for (const f of F) promise(w, id, f.id);
  assert.deepEqual(midi(w), [60, 64, 67]); assert.deepEqual(states(w), ["unasked", "unasked", "unasked"], "not being asked is not agreeing");
  for (const f of F) ask(w, id, f.id, null);
  assert.deepEqual(states(w), ["agrees", "agrees", "agrees"]); assert.deepEqual(heard(w).map((n) => n.colour), [0, 1, 2]);
  ask(w, id, "field-2", "It is too soon.");
  assert.deepEqual(midi(w), [60, 65, 67]); assert.deepEqual(heard(w).map((n) => n.lean), [false, true, false]); assert.deepEqual(states(w), ["agrees", "doubts", "agrees"]);
  ask(w, id, "field-2", "And another.");
  w.settle(CEO, now(w).doubts[0].id, "It waits."); assert.deepEqual(midi(w), [60, 65, 67], "one of its two is still open");
  w.settle(CEO, now(w).doubts[1].id, "That too."); assert.deepEqual(midi(w), [60, 64, 67]); assert.deepEqual(states(w), ["agrees", "agrees", "agrees"]);
  for (const f of F) ask(w, id, f.id, "Hm."); assert.deepEqual(midi(w), [62, 65, 69]);
});

test("a doubt is heard from a Field that promised nothing, and it is silent once settled; an offer is no promise", () => {
  const w = new Wills(), id = called(w);
  w.none(CEO, id, "field-1"); ask(w, id, "field-1", "Not this.");
  w.pledge(id, now(w).will, "field-2", V, "We will.", [], [], { was: "null" });
  assert.deepEqual(states(w), ["doubts", "silent", "silent"]); assert.equal(midi(w)[0], 62);
  w.settle(CEO, now(w).doubts[0].id, "Heard."); assert.deepEqual(states(w), ["silent", "silent", "silent"]);
});

test("a Field keeps its note when others come, go, or change their names", () => {
  const w = new Wills(), f = (id: string, name = id) => ({ id, name }), held = (...ids: { id: string; name: string }[]) => { const id = called(w, ids); w.plant(CEO, id, []); };
  held(f("a"), f("b"), f("c")); held(f("a"), f("c"), f("d")); held(f("d"), f("b", "Other"));
  assert.deepEqual([...places(w.list())], [["a", 0], ["b", 1], ["c", 2], ["d", 3]]);
  assert.deepEqual(heard(w).map((n) => [n.name, n.midi]), [["Other", 64], ["d", 72]], "the lowest first");
  assert.deepEqual(accord(w.list()[2], places(w.list()), null).map((n) => n.midi), [60, 64, 67]);
});

test("any number of Fields is C major: up an octave, up another, then again from the bottom", () => {
  const w = new Wills(); called(w, Array.from({ length: 11 }, (_, i) => ({ id: `f${i}`, name: `F${i}` })));
  const by = new Map(heard(w).map((n) => [n.field, n.midi]));
  assert.deepEqual([3, 5, 8, 9, 10].map((i) => by.get(`f${i}`)), [72, 79, 91, 60, 64]);
});

test("the words always say what is heard, in the same order", () => {
  const says = (...s: string[]) => accordWords(s.map((state, i) => ({ field: F[i].id, name: F[i].name, midi: 60, colour: 0, lean: false, state }) as any));
  assert.equal(says("agrees", "doubts", "agrees"), "Worlds and Platform agree. Companions still has a doubt.");
  assert.equal(says("agrees", "doubts", "unasked"), "Worlds agrees. Companions still has a doubt. Platform hasn't been asked for doubts.");
  assert.equal(says("agrees", "agrees", "agrees"), "Worlds, Companions and Platform agree.");
  assert.equal(says("silent", "doubts", "silent"), "Companions still has a doubt. Worlds and Platform have made no promise.");
  assert.equal(says("doubts", "doubts", "silent"), "Worlds and Companions still have doubts. Platform has made no promise.");
  assert.equal(says("unasked", "unasked", "silent"), "Worlds and Companions haven't been asked for doubts. Platform has made no promise.");
});

test("a Field is never said to agree to promises it wasn't asked about, whenever its doubt is settled", () => {
  const begin = () => { const w = new Wills(), id = called(w); for (const f of F) promise(w, id, f.id); for (const f of F) ask(w, id, f.id, f.id === "field-2" ? "Too soon." : null); return { w, id }; };
  const settle = (w: Wills, k = 0) => w.settle(CEO, now(w).doubts[k].id, "It waits.");
  const rewrite = (w: Wills, id: string) => w.pledge(id, now(w).will, "field-2", V, "Something else.", [], [], CEO);
  const none = ["unasked", "unasked", "unasked"];
  { const { w, id } = begin(); settle(w); rewrite(w, id); assert.deepEqual(states(w), none, "settled, then rewritten"); w.plant(CEO, id, []); assert.deepEqual(states(w), none); }
  { const { w, id } = begin(); rewrite(w, id); assert.deepEqual(states(w), ["unasked", "doubts", "unasked"]); settle(w); assert.deepEqual(states(w), none, "rewritten, then settled"); }
  { const { w, id } = begin(); rewrite(w, id); w.plant(CEO, id, []); settle(w); assert.deepEqual(states(w), none, "settled once planted"); }
  { const { w, id } = begin(), of = agreed(now(w)); rewrite(w, id); w.answered(id, now(w).will, "field-2", V, "And this.", of); settle(w); assert.equal(states(w)[1], "doubts"); settle(w, 1); assert.equal(states(w)[1], "unasked", "it doubted what stood before"); }
  { const { w, id } = begin(); rewrite(w, id); ask(w, id, "field-2", null); settle(w); assert.equal(states(w)[1], "agrees", "asked again since"); }
});

// ---- part 2: it grows
const done = (ids: string[], all = ["T-1", "T-2", "T-3", "T-4"]) => all.map((id) => ({ id, project: "daemons", title: id, status: ids.includes(id) ? "Done" : "Backlog", lane: "game", order: null, updated: "2026-12-01T00:00:00Z", closed: null })) as any[];
const grew = (w: Wills, tickets: any[] | null, m = now(w)) => accord(m, places(w.list()), stagesOf(m, tickets)).map((n) => n.stage);
const seeded = (file: string | null = null) => {
  const w = new Wills(file), id = called(w);
  for (const [f, its] of [["field-1", ["T-1", "T-2"]], ["field-2", ["T-3"]], ["field-3", []]] as const) w.pledge(id, now(w).will, f, V, "We will.", [...its], done([]), CEO);
  return { w, id };
};
test("each Field's note grows by its own tickets, from when the seed is planted; uncounted, it says so", () => {
  const { w, id } = seeded();
  assert.deepEqual(grew(w, done(["T-1", "T-3"])), [2, 2, 2], "nothing is planted yet: part 1's middle");
  w.plant(CEO, id, done([]));
  assert.deepEqual(grew(w, done([])), [0, 0, 0]); assert.deepEqual(grew(w, done(["T-1", "T-3"])), [2, 4, 0]); assert.deepEqual(grew(w, null), [null, null, null]);
  assert.match(accordWords(accord(now(w), places(w.list()), null)), /can't be counted just now\.$/);
});
test("harvested, each Field's stage is kept: no ticket moved later changes it; one kept before this uses the whole seed's, unwritten", () => {
  const file = join(mkdtempSync(join(tmpdir(), "accord-")), "w.json"), { w, id } = seeded(file); w.plant(CEO, id, done([]));
  const two = w.call(CEO, F).id; w.say(CEO, two, "Another."); w.plant(CEO, two, done(["T-1", "T-3"]));
  const old = () => w.list()[1]; assert.deepEqual(old().harvested!.fields, { "field-1": 2, "field-2": 4, "field-3": 0 });
  for (const t of [done([]), done(["T-1", "T-2", "T-3"]), null]) assert.deepEqual(grew(w, t, old()), [2, 4, 0]);
  const v = JSON.parse(readFileSync(file, "utf8")); delete v.meetings[0].harvested.fields; const before = JSON.stringify(v); writeFileSync(file, before);
  const again = new Wills(file); assert.equal(again.broken, false); assert.deepEqual(grew(again, null, again.list()[1]), [2, 2, 2]); assert.equal(readFileSync(file, "utf8"), before);
  for (const bad of [[], { "field-1": "2" }, { "field-1": 7 }]) { v.meetings[0].harvested.fields = bad; writeFileSync(file, JSON.stringify(v)); assert.equal(new Wills(file).broken, true, JSON.stringify(bad)); }
});
test("the whole flowers only when it is all finished, something sounds and nothing leans", () => {
  const n = (state: string) => ({ state, lean: state === "doubts" }) as any;
  assert.equal(flowers([n("agrees"), n("silent")], 4), true); assert.equal(flowers([n("agrees")], 3), false); assert.equal(flowers([n("agrees")], undefined), false);
  assert.equal(flowers([n("agrees"), n("doubts")], 4), false); assert.equal(flowers([n("silent")], 4), false);
});
