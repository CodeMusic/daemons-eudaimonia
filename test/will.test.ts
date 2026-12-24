// UNIFIED & ALIGNED WILL (E-83): the record and its rules, with no site.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { Ticket } from "../src/redmine.ts";
import { agreed, could, growth, heard, stands, told, Wills } from "../src/will.ts";

const ticket = (id: string, lane: string | null, status = "Backlog", more = {}): Ticket => ({ id, project: "daemons", title: `About ${id}`, status, lane, order: null, updated: "2026-12-01T00:00:00Z", closed: null, ...more });
const WORLDS = { id: "field-1", name: "Worlds", lanes: ["game", "art"] }, HUB = { id: "field-2", name: "Platform", lanes: ["hub"] }, FIELDS = [WORLDS, HUB];
const WREN = { id: "p-1", name: "wren" };
/** as a daemon was asked: no promise from its Field yet, and none accepted */
const NEW = { was: "null" }, NONE = "[null,null]";
const BOOT = { lane: "game", by: "BOOTROM" }, KEY = { lane: "hub", by: "KEYLOCK" };
const T = [ticket("T-1", "game"), ticket("T-2", "art", "In progress"), ticket("C-3", "hub"), ticket("T-4", "game", "Done"), ticket("T-5", null, "Backlog", { field: "field-1" })];
const no = (f: () => unknown, status: number, words: RegExp) => assert.throws(f, (e: any) => e.status === status && words.test(e.message));
const begun = (w = new Wills()) => { const m = w.call(WREN, FIELDS); w.say(WREN, m.id, "We make guests at home."); return { w, id: m.id, on: "We make guests at home." }; };

test("a Field promises only its own open tickets, five at most, and only once there is a will", () => {
  const w = new Wills(), id = w.call(WREN, FIELDS).id, may = could(WORLDS, T);
  assert.deepEqual(may.map((t) => t.id), ["T-2", "T-1", "T-5"], "in hand first; none finished, none of another Field");
  no(() => w.pledge(id, "", "field-1", BOOT, "We will try.", [], may, NEW), 409, /will first/);
  const s = begun(); 
  for (const bad of ["C-3", "T-4", "T-999", "__proto__"]) no(() => s.w.pledge(s.id, s.on, "field-1", BOOT, "We will.", ["T-1", bad], may, NEW), 400, /not an open ticket of Worlds/);
  no(() => s.w.pledge(s.id, s.on, "field-1", BOOT, "We will.", ["1", "2", "3", "4", "5", "6"], may, NEW), 400, /5 tickets at most/);
  no(() => s.w.pledge(s.id, s.on, "field-9", BOOT, "We will.", [], may, NEW), 404, /No such Field/);
  assert.equal(s.w.open()!.pledges.length, 0, "a refusal leaves nothing behind");
  s.w.pledge(s.id, s.on, "field-1", BOOT, "We will paint.", ["T-1", "T-1"], may, NEW); assert.deepEqual(s.w.open()!.pledges[0].tickets, ["T-1"]);
});

test("nothing is planted without a will, or with a promise undecided; an old seed is harvested as it stands", () => {
  const w = new Wills(), first = w.call(WREN, FIELDS).id;
  no(() => w.plant(WREN, first, T), 409, /will first/); no(() => w.call(WREN, FIELDS), 409, /being held/);
  w.say(WREN, first, "One."); w.pledge(first, "One.", "field-1", BOOT, "We will.", ["T-1", "T-2"], could(WORLDS, T), NEW);
  no(() => w.plant(WREN, first, T), 409, /Worlds's promise/);
  w.pledge(first, "One.", "field-1", BOOT, "We will.", ["T-1", "T-2"], could(WORLDS, T), WREN); w.none(WREN, first, "field-2");
  w.plant(WREN, first, T); assert.equal(w.open(), null); assert.equal(w.growing()!.id, first);
  no(() => w.say(WREN, first, "Another."), 409, /planted already/);
  const two = w.call(WREN, FIELDS).id; assert.equal(w.growing()!.id, first, "still growing while the next is held");
  w.say(WREN, two, "Two."); w.plant(WREN, two, [ticket("T-1", "game", "Done"), T[1]]);
  const old = w.list().find((m) => m.id === first)!; assert.equal(old.harvested!.finished, 1); assert.equal(old.harvested!.total, 2); assert.equal(w.growing()!.id, two);
});

test("the seed grows by promised tickets finished alone; a cancelled one is let go", () => {
  const { w, id, on } = begun(), may = could(WORLDS, T); w.pledge(id, on, "field-1", BOOT, "We will.", ["T-1", "T-2", "T-5"], may, WREN); const m = w.plant(WREN, id, T);
  const at = (a: string, b: string, c: string) => growth(m, [ticket("T-1", "game", a), ticket("T-2", "art", b), ticket("T-5", "game", c), ticket("T-9", "game", "Done")]);
  assert.deepEqual(at("Backlog", "Backlog", "Backlog"), { total: 3, finished: 0, letGo: 0, stage: 0 }, "a finished ticket nobody promised moves nothing");
  assert.deepEqual([at("Done", "Backlog", "Backlog").stage, at("Done", "Done", "Backlog").stage, at("Done", "Done", "Done").stage], [1, 2, 4]);
  assert.deepEqual(at("Done", "Cancelled", "Done"), { total: 2, finished: 2, letGo: 1, stage: 4 });
  assert.deepEqual(at("Cancelled", "Cancelled", "Cancelled"), { total: 0, finished: 0, letGo: 3, stage: 0 });
  assert.equal(growth(m, []).total, 3, "one no longer listed is still to do");
});

test("other words for the will send promises back and ask every Field again, and doubts stay", () => {
  const { w, id, on } = begun(); w.pledge(id, on, "field-1", BOOT, "We will.", [], [], WREN); w.none(WREN, id, "field-2");
  w.answered(id, on, "field-1", BOOT, null, agreed(w.open()!)); w.answered(id, on, "field-2", KEY, "We are too few.", agreed(w.open()!));
  w.say(WREN, id, on); assert.equal(w.open()!.pledges.filter((p) => p.state === "accepted").length, 1, "the same words change nothing");
  w.say(WREN, id, "Something else."); const m = w.open()!;
  assert.deepEqual(m.pledges.map((p) => [p.field, p.state]), [["field-1", "offered"]]); assert.deepEqual(m.asked, {}); assert.equal(m.doubts.length, 1);
  for (const late of [() => w.answered(id, on, "field-1", BOOT, null, NONE), () => w.pledge(id, on, "field-1", BOOT, "We will.", [], [], NEW), () => w.offer(id, on, BOOT, "Hello.")]) no(late, 409, /other words now/);
});

test("a doubt stays open, with its name, until the CEO settles it, meetings later", () => {
  const { w, id, on } = begun(); w.answered(id, on, "field-2", KEY, "We are too few.", NONE); w.plant(WREN, id, T); w.call(WREN, FIELDS);
  const d = w.list().flatMap((m) => m.doubts)[0]; assert.deepEqual([d.by, d.said, d.settled], ["KEYLOCK", "We are too few.", null]);
  no(() => w.settle(WREN, d.id, " "), 400, /needs some words/); no(() => w.settle(WREN, "W-9.1", "ok"), 404, /No such doubt/);
  w.settle(WREN, d.id, "We grow in spring."); assert.equal(w.list().flatMap((m) => m.doubts)[0].settled!.said, "We grow in spring."); no(() => w.settle(WREN, d.id, "again"), 409, /already/);
});

test("what a daemon answers is read plainly: only tickets it was shown, and no doubt only when it said so", () => {
  const shown = could(WORLDS, T);
  assert.deepEqual(heard.promise("We will paint the town (T-1, T-2). Tickets: T-1, T-2, C-3, T-999.", shown), { said: "We will paint the town.", tickets: ["T-1", "T-2"] });
  assert.deepEqual(heard.promise("We will paint the town: T-1 and T-5", shown), { said: "We will paint the town", tickets: ["T-1", "T-5"] });
  assert.deepEqual(heard.promise("\"We will wait.\" None.", shown), { said: "We will wait.", tickets: [] });
  for (const t of ["No doubts.", "no doubts", "\"No doubts.\"", "**No doubts.**", "No doubts from us.", "No doubts here!", "No doubts from Worlds."]) assert.equal(heard.doubt(t, "Worlds"), null, t);
  for (const t of ["No doubts, but the pier is late.", "No doubt this will break the hub.", "No doubt we lose the audio by June.", "No doubts if the hub gets a rest.", "No doubts, provided audio is ready.", "No doubt about it: this is too much.",
    "No doubts from game. Audio has one, it is tired.", "No doubts. We are ready.", "No doubts from Platform.", "No doubts \u65e5\u672c", "", "I doubt it.", "No.", "Nothing much.", "No doubts about the will itself. The promise from Platform leaves out the phone, and that is most of us."]) assert.equal(heard.doubt(t, "Worlds"), t, t);
  assert.equal(heard.doubt("No doubts from R&D (new).", "R&D (new)"), null, "a Field's name is only a name"); assert.notEqual(heard.doubt("No doubts from RxD.", "R.D"), null);
  assert.equal(heard.words("\"We welcome everyone.\" It is shorter."), "We welcome everyone.");
  const { w } = begun(); assert.ok(told.promise(BOOT, "Worlds", w.open()!, shown).about.includes("T-1: About T-1"));
});

test("it is kept whole, and a record it can't read is never written over", () => {
  const dir = mkdtempSync(join(tmpdir(), "will-")), f = join(dir, "will.json"), { w, id, on } = begun(new Wills(f));
  w.pledge(id, on, "field-1", BOOT, "We will.", ["T-1"], could(WORLDS, T), WREN); w.answered(id, on, "field-2", KEY, "Hm.", NONE); w.plant(WREN, id, T);
  assert.deepEqual(new Wills(f).list(), w.list());
  const good = readFileSync(f, "utf8");
  for (const bad of ["{", "null", "[]", '{"meetings":{}}', '{"meetings":[null]}', good.replace('"accepted"', '"maybe"'), good.replace(/"planted": "20[^"]+"/, '"planted": "x"')]) {
    writeFileSync(f, bad); const b = new Wills(f); assert.equal(b.broken, true, bad.slice(0, 30)); no(() => b.call(WREN, FIELDS), 503, /can't be read/); assert.equal(readFileSync(f, "utf8"), bad);
  }
});

test("a daemon's answer never lands over what was decided while it thought", () => {
  const { w, id, on } = begun(), may = could(WORLDS, T), was = stands(w.open()!, "field-1"), of = agreed(w.open()!);
  w.pledge(id, on, "field-1", BOOT, "By my hand.", ["T-1"], may, WREN); const late = () => w.pledge(id, on, "field-1", BOOT, "Late.", [], may, { was });
  no(late, 409, /changed while BOOT.* was thinking/); assert.equal(w.open()!.pledges[0].said, "By my hand.");
  no(() => w.answered(id, on, "field-2", KEY, null, of), 409, /promises changed/); assert.deepEqual(w.open()!.asked, {});
  w.answered(id, on, "field-2", KEY, "Too much.", of); assert.equal(w.open()!.doubts.length, 1, "a doubt is kept, however late");
  w.none(WREN, id, "field-1"); no(late, 409, /changed while/); assert.equal(w.open()!.pledges[0].state, "none");
  w.pledge(id, on, "field-1", BOOT, "Another.", [], may, { was: stands(w.open()!, "field-1") }); assert.equal(w.open()!.pledges[0].state, "offered");
});

test("no doubts lasts only while the promises it was said of do; a doubt stays", () => {
  const { w, id, on } = begun(), may = could(WORLDS, T), now = () => agreed(w.open()!);
  const asked = () => Object.keys(w.open()!.asked).sort(), both = () => { w.answered(id, on, "field-1", BOOT, null, now()); w.answered(id, on, "field-2", KEY, null, now()); };
  both(); w.pledge(id, on, "field-1", BOOT, "We will.", [], may, { was: stands(w.open()!, "field-1") }); assert.equal(asked().length, 2, "an offer is not agreed yet");
  w.pledge(id, on, "field-1", BOOT, "We will.", [], may, WREN); assert.deepEqual(asked(), [], "accepted");
  both(); w.pledge(id, on, "field-1", BOOT, "We will.", ["T-1"], may, WREN); assert.equal(asked().length, 2, "the same words");
  w.pledge(id, on, "field-1", BOOT, "We will not.", ["T-1"], may, WREN); assert.deepEqual(asked(), [], "changed");
  both(); w.none(WREN, id, "field-1"); assert.deepEqual(asked(), [], "dropped");
  w.answered(id, on, "field-1", BOOT, null, now()); w.answered(id, on, "field-2", KEY, "Hm.", now()); w.pledge(id, on, "field-1", BOOT, "We will.", [], may, WREN); assert.deepEqual(asked(), ["field-2"]);
});
