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
