// E-171: the show with no drawing in it. Every way through the first episode reaches its end.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// @ts-ignore -- the page's own module, plain JavaScript
const { begin, ending, goTo, keep, pace, press, showMe, step, reach } = (await import("../web/theoria_model.js")) as any;

const ep = JSON.parse(readFileSync(join(import.meta.dirname, "..", "theoria", "the-life-of-a-ticket", "episode.json"), "utf8"));
const LAST = ep.scenes.length, at = (id: string) => ep.scenes.findIndex((s: any) => s.id === id);
/** on to the next move, or to the end, with every line said on the way */
function on(s: any, said: string[] = []) {
  for (let n = 0; n < 200 && !s.done && !s.move; n++) { s = step(ep, s); if (s.now?.line) said.push(s.now.line.text); }
  assert.ok(s.done || s.move, "it stopped somewhere that is neither a move nor the end");
  return s;
}
const RIGHT: Record<string, string> = { pick: "HA-12:cycle", find: "waiting", zero: "sold-out", merge: "HA-9", press: "merge", "let-out": "HA-12", "let-out-press": "merge" };
function through(answers = RIGHT, said: string[] = []) {
  let s = on(begin(ep), said);
  while (!s.done) s = on(press(ep, s, answers[s.move.move]), said);
  return s;
}
const frozen = (v: any): any => { if (v && typeof v === "object" && !Object.isFrozen(v)) { Object.freeze(v); Object.values(v).forEach(frozen); } return v; };

test("the right way through reaches the end, and everything was yours", () => {
  const said: string[] = [], s = through(RIGHT, said);
  assert.equal(s.scene, LAST);
  assert.deepEqual(ending(ep, s), ["You put it in the cycle.", "You answered the question.", "You merged what was ready."]);
  assert.ok(said.includes("And at zero it says Sold Out, because you said so."));
  assert.ok(!said.some((t) => /slip away|takes the order/.test(t)));
});

test("each answer about zero gives its own ending, by either right door", () => {
  for (const [zero, says] of [["hide", /slip away/], ["order", /takes the order/]] as const) {
    const said: string[] = [];
    assert.equal(through({ ...RIGHT, zero, find: "channels" }, said).choices.zero, zero);
    assert.equal(said.filter((t) => says.test(t)).length, 1);
    assert.ok(said.includes("You came to my desk! It's waiting here too."));
  }
});

test("a wrong press plays what follows from it, then the set is as it was and the move is open again", () => {
  let tried = 0, s = on(begin(ep));
  for (;;) {
    for (const [spot, x] of Object.entries(s.move.spots) as [string, any][]) if (!x.right) {
      const said: string[] = [], back = on(press(ep, s, spot), said);
      assert.equal(back.move.move, s.move.move, spot); assert.deepEqual(back.on, s.on, spot);
      assert.ok(said.length, `${spot} says why`); assert.deepEqual(back.choices, s.choices); tried++;
    }
    s = on(press(ep, s, RIGHT[s.move.move]));
    if (s.done) break;
  }
  assert.equal(tried, 11);
});

test("two wrong tries light the right spot, and so does asking; it still waits for you", () => {
  let s = on(begin(ep));
  assert.equal(s.lit, false);
  s = on(press(ep, s, "HA-12:later")); assert.equal(s.lit, false);
  s = on(press(ep, s, "HA-9:later")); assert.equal(s.lit, true);
  const asked = showMe(on(begin(ep)));
  assert.equal(asked.lit, true); assert.ok(asked.move); assert.equal(step(ep, asked), asked);
  assert.equal(on(press(ep, asked, "HA-12:cycle")).lit, false, "and the next move starts unlit");
});

test("only a spot of the open move does anything: not a second press, nor one while a consequence plays", () => {
  const s = on(begin(ep)), after = press(ep, s, "HA-12:cycle");
  assert.equal(press(ep, after, "HA-12:cycle"), after);
  const wrong = press(ep, s, "HA-12:later");
  assert.equal(press(ep, wrong, "HA-12:cycle"), wrong);
  assert.equal(press(ep, s, "moon"), s); assert.equal(press(ep, s, "constructor"), s);
  assert.equal(press(ep, begin(ep), "HA-12:cycle").move, null);
});

test("a skipped move is the farm's, and one you made stays yours", () => {
  let s = begin(ep);
  for (let n = 1; n <= LAST; n++) s = goTo(ep, s, n);
  assert.ok(s.done); assert.equal(s.choices.zero, "sold-out");
  assert.deepEqual(ending(ep, s), ["The farm put it in the cycle.", "The farm answered the question.", "The farm merged what was ready."]);
  s = on(press(ep, on(begin(ep)), "HA-12:cycle"));
  assert.equal(s.move.move, "find");
  assert.deepEqual(ending(ep, goTo(ep, s, LAST)), ["You put it in the cycle.", "The farm answered the question.", "The farm merged what was ready."]);
});

test("NEXT SCENE in the middle of a consequence leaves nothing of it behind", () => {
  const mid = step(ep, press(ep, on(begin(ep)), "HA-12:revolution")), next = goTo(ep, mid, mid.scene + 1);
  assert.equal(next.scene, at("how-big")); assert.equal(next.back, null); assert.equal(next.move, null); assert.equal(next.by.pick, "farm");
  assert.deepEqual(next.on, { set: "gameplan", state: ep.scenes[at("how-big")].state });
  assert.ok(on(next).move);
});

test("going back opens a move again, and what you answered stays yours until you answer otherwise", () => {
  const s = goTo(ep, through({ ...RIGHT, zero: "order" }), at("the-quiet-question"));
  assert.equal(s.done, false); assert.equal(s.by.zero, "you");
  const skipped = goTo(ep, s, at("the-showcase")), said: string[] = [];
  assert.equal(skipped.choices.zero, "order"); on(skipped, said);
  assert.ok(said.includes("And at zero it takes the order and says when, because you said so."));
  const again = on(press(ep, on(press(ep, on(s), "waiting")), "hide"));
  assert.equal(again.choices.zero, "hide");
  const farms = goTo(ep, goTo(ep, begin(ep), LAST), at("the-quiet-question"));
  assert.equal(farms.by.zero, "farm");
  assert.equal(on(press(ep, on(press(ep, on(farms), "waiting")), "hide")).by.zero, "you", "and one the farm made can still be yours");
});

test("nothing said gives you a move you skipped", () => {
  const last = (s: any) => { const said: string[] = []; on(goTo(ep, s, at("the-showcase")), said); return said.join(" "); };
  const none = last(begin(ep)), all = last(through());
  assert.match(none, /at zero it says Sold Out\./); assert.ok(!/\byou\b/i.test(none), none);
  assert.match(all, /because you said so/); assert.match(all, /You picked it, you answered it, and you let it out/);
  const some = last(on(press(ep, on(begin(ep)), "HA-12:cycle")));
  assert.ok(!/you answered|you let|you said/i.test(some), some);
});

test("what a browser kept opens where it was, and anything else kept opens at the start", () => {
  const s = on(press(ep, on(begin(ep)), "HA-12:cycle")), k = JSON.parse(JSON.stringify(keep(ep, s))), back = begin(ep, k);
  assert.equal(back.scene, s.scene); assert.equal(back.by.pick, "you"); assert.deepEqual(back.on.state, ep.scenes[s.scene].state);
  for (const bad of [null, "x", 7, [], {}, { scene: "gone" }, { scene: 99 }, { scene: "the-showcase" }, { scene: "the-showcase", by: { pick: 4 }, choices: { zero: "never" } }]) {
    const b = begin(ep, bad); assert.ok(b.scene >= 0 && b.scene < LAST); assert.ok(b.scene === 0 || ["you", "farm"].includes(b.by.pick)); on(b);
  }
  const late = on(goTo(ep, begin(ep, { scene: "the-showcase", by: {}, choices: { zero: "never" } }), at("the-showcase")));
  assert.equal(late.choices.zero, "sold-out", "a choice that is none of the move's is made again");
  assert.equal(begin(ep, keep(ep, through())).scene, 0, "a finished one starts again");
});

test("nothing given is changed", () => {
  frozen(ep);
  let s = frozen(begin(ep));
  while (!s.done) { while (!s.done && !s.move) s = frozen(step(ep, s)); if (!s.done) s = frozen(press(ep, showMe(s), RIGHT[s.move.move])); }
  frozen(goTo(ep, s, 2));
});

test("a line stays long enough to be read, and a change long enough to be seen", () => {
  assert.ok(pace({ line: { speaker: "rovercub", text: "Finished!" } }) >= 1500);
  const long = pace({ line: { speaker: "orpheus", text: "word ".repeat(30) } });
  assert.ok(long > 9000 && long < 15000);
  assert.equal(pace({ show: {}, hold: 500 }), 500); assert.ok(pace({ show: {} }) >= 800); assert.equal(pace(null), 0);
});

test("what is lit on a phone is brought out from under the words, and what can be seen is left where it is", () => {
  assert.equal(reach({ top: 100, bottom: 140 }, 61, 471), 0, "in plain sight");
  assert.equal(reach({ top: 767, bottom: 807 }, 61, 471), 521, "under the words: into the middle of what is free");
  assert.equal(reach({ top: 450, bottom: 490 }, 61, 471), 204, "half covered"); assert.equal(reach({ top: 30, bottom: 70 }, 61, 471), -216, "under the bar");
});
