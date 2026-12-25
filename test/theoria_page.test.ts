// E-171: every state the show can reach is drawn, and at every move each spot its beat names is a button on the set.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { SET_NAMES } from "../src/theoria.ts";

class Node_ {
  tag: string; kids: any[] = []; attrs: Record<string, string> = {}; className = ""; nodeType = 1;
  constructor(tag: string) { this.tag = tag; }
  append(...k: any[]) { this.kids.push(...k); }
  setAttribute(k: string, v: string) { this.attrs[k] = String(v); }
  addEventListener() {}
  get text(): string { return this.kids.map((k) => k.text ?? "").join(""); }
  all(): Node_[] { return [this, ...this.kids.flatMap((k) => (k.all ? k.all() : []))]; }
}
(globalThis as any).document = { createElement: (t: string) => new Node_(t), createTextNode: (text: string) => ({ nodeType: 3, text }) };
// @ts-ignore -- the page's own modules, plain JavaScript
const { SETS } = (await import("../web/theoria_sets.js")) as any, { el } = (await import("../web/ui.js")) as any;
// @ts-ignore
const { begin, press, step } = (await import("../web/theoria_model.js")) as any;
// @ts-ignore
const { certificate, marked, question, wentWrong } = (await import("../web/theoria_quiz.js")) as any;
const stage = join(import.meta.dirname, "..", "theoria"), written = readdirSync(stage).map((d) => join(stage, d, "episode.json")).filter(existsSync).map((f) => JSON.parse(readFileSync(f, "utf8")));

const drawing = (ep: any, s: any): Node_ => SETS[s.on.set](s.on.state, { name: (k: string) => { assert.ok(ep.cast[k], `${k} is drawn, and is not in the cast`); return ep.cast[k].name; },
  spot: (id: string, props: object = {}, ...kids: any[]) => el("button", { ...props, "data-spot": id }, ...kids) });

test("the sets drawn are the sets an episode may name", () => assert.deepEqual(Object.keys(SETS).sort(), [...SET_NAMES].sort()));

for (const ep of written) test(`${ep.id}: every state of every way through is drawn, with a button for each spot`, () => {
  const seen = new Set<string>(), queue: any[] = [begin(ep)], names = new Set<string>();
  let moves = 0;
  while (queue.length) {
    let s = queue.pop();
    for (;;) {
      if (s.done) break;
      const d = drawing(ep, s), words = d.text;
      assert.ok(!/undefined|null|NaN|\[object/.test(words + JSON.stringify(d.all().map((e) => e.attrs))), `scene ${s.scene}: ${words}`);
      const keys = d.all().map((e) => e.attrs["data-k"]).filter(Boolean);
      assert.equal(new Set(keys).size, keys.length, `scene ${s.scene}: two parts are marked alike: ${keys}`);
      names.add(s.on.set);
      if (s.move) {
        const mark = JSON.stringify([s.scene, s.move.move, s.choices, s.lit, s.tries > 0]);
        if (seen.has(mark)) break;
        seen.add(mark); moves++;
        const there = d.all().filter((e) => e.tag === "button").map((e) => e.attrs["data-spot"]);
        for (const id of Object.keys(s.move.spots)) { assert.ok(there.includes(id), `${s.move.move}: ${id} is not on the set`); queue.push(press(ep, s, id)); }
        break;
      }
      s = step(ep, s);
    }
  }
  assert.ok(moves > 0); assert.deepEqual([...names].filter((n) => !SET_NAMES.includes(n)), []);
});

const drawn = { sitting: "x", questions: [{ id: "a", text: "What first?", choices: ["This", "That", "Neither"] }, { id: "b", text: "And then?", choices: ["Up", "Down"] }] };
const by = (d: Node_, tag: string) => d.all().filter((e) => e.tag === tag);

test("a question is asked by name, one at a time, and can't be left until it is answered", () => {
  const first = question(drawn, 0, {}, {}), last = question(drawn, 1, { a: 2, b: 1 }, {});
  assert.match(first.text, /QUESTION 1 OF 2/); assert.equal(by(first, "legend")[0].text, "What first?"); assert.deepEqual(by(first, "label").map((l) => l.text), ["This", "That", "Neither"]);
  assert.ok(!/And then/.test(first.text)); assert.deepEqual(by(first, "button").map((b) => [b.text, "disabled" in b.attrs]), [["NEXT", true]]);
  assert.deepEqual(by(last, "input").map((i) => "checked" in i.attrs), [false, true]); assert.deepEqual(by(last, "button").map((b) => [b.text, "disabled" in b.attrs]), [["BACK", false], ["HAND IT IN", false]]);
});

test("a marked quiz says which were right in words, what the answer was, why, and which scene to watch", () => {
  const m = { mark: 50, passed: false, certificate: null, answers: [{ id: "a", yours: 1, answer: 0, right: false, why: "Because.", scene: "one", title: "The first" }, { id: "b", yours: 1, answer: 1, right: true, why: "So it is.", scene: "two", title: "The second" }] };
  const d = marked(drawn, m, {}), [a, b] = by(d, "li");
  assert.match(d.text, /NOT YET/); assert.match(d.text, /1 of 2 right/);
  assert.match(a.text, /What first\?.*You said: That.*The answer: This.*Because\./); assert.deepEqual(by(a, "button").map((x) => x.text), ["WATCH: THE FIRST"]);
  assert.match(b.text, /RIGHT.*Down.*So it is\./); assert.ok(!/You said/.test(b.text)); assert.equal(by(b, "button").length, 0);
  const none = marked(drawn, { ...m, answers: [{ ...m.answers[0], yours: null }, m.answers[1]] }, {}); assert.ok(!/undefined|You said/.test(none.text));
  const pass = marked(drawn, { ...m, passed: true, mark: 100, note: "A certificate needs a member's sign-in." }, {}); assert.match(pass.text, /PASSED/); assert.match(pass.text, /needs a member's sign-in/);
});

test("a lost connection is told in plain words, and what the site said is told as it said it", () => {
  assert.match(wentWrong(new TypeError("Failed to fetch")), /connection.*try again/i);
  assert.equal(wentWrong(Object.assign(new Error("That quiz is over. Take a new one."), { status: 409 })), "That quiz is over. Take a new one.");
});

test("a certificate says whose it is and links to its public page", () => {
  const d = certificate({ number: "CS-0007", learner: "@rowan", course: "THEORIA: The life of a ticket", mark: 80, letter: "B-", teacher: "ORPHEUS", day: "2026-12-25" });
  assert.match(d.text, /CS-0007.*@rowan.*THEORIA: The life of a ticket.*80.*ORPHEUS/); assert.equal(by(d, "a")[0].attrs.href, "/cs/CS-0007");
});
