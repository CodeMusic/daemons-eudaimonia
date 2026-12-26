// E-171: every state the show can reach is drawn, and at every move each spot its beat names is a button on the set.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fits } from "../src/gameplan.ts";
import { ESTIMATES } from "../src/redmine.ts";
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
const { certificate, finale, marked, question, wentWrong } = (await import("../web/theoria_quiz.js")) as any;
const stage = join(import.meta.dirname, "..", "theoria"), written = readdirSync(stage).map((d) => join(stage, d, "episode.json")).filter(existsSync).map((f) => JSON.parse(readFileSync(f, "utf8")));

const drawing = (ep: any, s: any): Node_ => SETS[s.on.set](s.on.state, { name: (k: string) => { assert.ok(ep.cast[k], `${k} is drawn, and is not in the cast`); return ep.cast[k].name; }, face: (k: string) => { assert.ok(ep.cast[k], `${k} has no face`); return el("img", { alt: "" }); },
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

const by = (d: Node_, tag: string) => d.all().filter((e) => e.tag === tag);
const daemons: Record<string, string> = { bootrom: "BOOTROM", songmusai: "SONGMUSAI", rovercub: "ROVERCUB" };
const tools = { name: (k: string) => daemons[k], face: (k: string) => el("img", { alt: "", "data-face": k }), spot: (id: string, props: object = {}, ...kids: any[]) => el("button", { ...props, "data-spot": id }, ...kids) };
const pressable = (d: Node_) => Object.fromEntries(by(d, "button").map((b) => [b.attrs["data-spot"], b.text]));

test("the table says who is speaking, whose hand is up, and what became of each talk", () => {
  const s = { seats: ["bootrom", "rovercub", "songmusai"], day: "TUESDAY", speaking: "songmusai", asking: null, paused: false, left: false,
              hands: [{ by: "songmusai", at: "rovercub", kind: "unblock" }, { by: "you", at: "songmusai", kind: "your question", parked: true }, { by: "bootrom", at: "songmusai", kind: "interest", parked: true, consult: "HA-7" }] };
  const d: Node_ = SETS.table(s, tools), seats = d.all().filter((e) => /\bth-seat\b/.test(e.className)), rows = by(d, "li").map((l) => l.text);
  assert.deepEqual(seats.map((x) => [/turn/.test(x.className), /✋/.test(x.text)]), [[false, true], [false, false], [true, false]], "a hand is up at the one speaking");
  assert.match(seats[0].text, /BOOTROM.*CONDUCTOR/); assert.ok(!/CONDUCTOR/.test(seats[1].text));
  assert.deepEqual(rows, ["SONGMUSAI at ROVERCUB unblock", "YOU at SONGMUSAI your question PARKED", "BOOTROM at SONGMUSAI interest PARKED → CONSULT HA-7"]);
  assert.deepEqual(pressable(d), { all: "← ALL SYNCUPS", play: "PAUSE", hand: "✋ RAISE HAND" });
  assert.equal(pressable(SETS.table({ ...s, paused: true }, tools)).play, "PLAY");
  assert.match(SETS.table({ ...s, hands: [] }, tools).text, /No hands raised\./);
});

test("your question at the table is asked and answered, and counts its rounds", () => {
  const s = { seats: ["bootrom", "songmusai"], day: "TUESDAY", speaking: "songmusai", hands: [], paused: true, left: false };
  const open = SETS.table({ ...s, asking: { choices: [["why", "Why hens?"]], round: 0, said: null } }, tools), told = SETS.table({ ...s, asking: { choices: [], round: 2, said: ["Why hens?", "They were free."] } }, tools);
  assert.equal(pressable(open).why, "Why hens?"); assert.match(open.text, /Your question/); assert.ok(!/ROUND/.test(open.text));
  assert.match(told.text, /YOU: Why hens\?.*SONGMUSAI: They were free\..*ROUND 2 OF 3/);
});

test("a talk parked for you is on the dashboard, to settle or to drop", () => {
  const s = { open: "waiting", rule: { who: "songmusai", ended: null }, desks: [["rovercub", "the squeaky gate"]], talking: [], releases: [] };
  const d = SETS.dashboard(s, tools);
  assert.match(d.text, /TO RULE ON.*SONGMUSAI.*parked your talk at/); assert.equal(pressable(d).settled, "SETTLED"); assert.equal(pressable(d).dropped, "DROP IT");
  const done = SETS.dashboard({ ...s, rule: { who: "songmusai", ended: "settled" } }, tools); assert.match(done.text, /Nothing waits on you\./);
  assert.match(SETS.dashboard({ ...s, open: "channels" }, tools).text, /ROVERCUB.*the squeaky gate/);
});

test("the hens on the counter are as many as were settled, and are counted aloud", () => {
  const shop = { eggs: 3, slips: [], idea: false, card: null, counter: 3, zero: null, lights: true };
  const row = (d: Node_) => d.all().find((e) => / hens /.test(e.attrs["aria-label"] ?? ""));
  assert.equal(row(SETS.farm({ ...shop, hens: 11 }, tools))!.kids.length, 11); assert.match(row(SETS.farm({ ...shop, hens: 7 }, tools))!.attrs["aria-label"], /^7 hens/);
  assert.equal(row(SETS.farm(shop, tools)), undefined);
  assert.match(SETS.farm({ ...shop, page: true }, tools).text, /ABOUT THE HENS/);
});

const YARD = { field: "THE YARD", tempo: 8, room: 16, held: 2, applied: false, day: null, rows: {
  "HA-16": { title: "Put up the tent", votes: [["rovercub", 2], ["songmusai", 3], ["bootrom", 2]], card: null }, "HA-17": { title: "Teach the hens to bow", votes: [["rovercub", 5]], card: null },
  "HA-18": { title: "Bake forty pies", votes: [["rovercub", 5]], card: null }, "HA-19": { title: "Mend the sign", votes: [["rovercub", 1]], card: null } } };

test("the plan fills the Field exactly as GAMEPLAN does, whatever card is picked", () => {
  const f = { name: "THE YARD", by: "points" as const, tempo: 8, room: 16, typical: 3 };
  const its = [{ id: "HA-1", held: true, own: "2", votes: {} }, ...Object.entries(YARD.rows).map(([id, r]) => ({ id, held: false, own: null, votes: Object.fromEntries(r.votes.map(([w, n]) => [w, String(n)])) }))].map((t) => ({ title: "", field: "THE YARD", lane: null, ...t }));
  for (const [id, r] of Object.entries(YARD.rows)) for (const n of [null, ...ESTIMATES.map(Number)]) {
    const d: Node_ = SETS.plan({ ...YARD, rows: { ...YARD.rows, [id]: { ...r, card: n } } }, tools);
    const got = d.all().filter((e) => e.attrs["data-place"] === "cycle").map((e) => e.attrs["data-id"]);
    assert.deepEqual(got, fits(f, its as any, n ? { [id]: String(n) } : {}), `${id} at ${n}`);
  }
});

test("the plan shows each vote, marks your card, and says what stays behind", () => {
  const mine = { ...YARD, rows: { ...YARD.rows, "HA-16": { ...YARD.rows["HA-16"], card: 8 } } }, before: Node_ = SETS.plan(YARD, tools), d: Node_ = SETS.plan(mine, tools);
  assert.match(before.text, /TEMPO 8 points a week · room for 16 this cycle, 2 already in hand: 14 free/); assert.match(before.text, /READY FOR DEVELOPMENT \(4\)/); assert.ok(!/STAYS IN|YOUR CARD/.test(before.text));
  assert.match(d.text, /READY FOR DEVELOPMENT \(3\).*STAYS IN THE CYCLE BACKLOG \(1\).*Bake forty pies/); assert.match(d.text, /Put up the tent.*ROVERCUB 2 · SONGMUSAI 3 · BOOTROM 2.*YOUR CARD/);
  const buttons = by(d, "button"), on = (id: string) => buttons.filter((b) => b.attrs["data-spot"].startsWith(`${id}:`) && b.attrs["aria-pressed"] === "true").map((b) => b.attrs["data-spot"]);
  assert.deepEqual([on("HA-16"), on("HA-18")], [["HA-16:8"], ["HA-18:5"]]);
  assert.deepEqual(buttons.filter((b) => b.attrs["data-spot"].startsWith("HA-16:")).map((b) => b.attrs["data-spot"].slice(6)), ESTIMATES);
  assert.equal(pressable(d).refinement, "REFINEMENT");
});

test("refinement can be told you are done, and says so", () => {
  const s = { rows: { "HA-16": { title: "Put up the tent", place: "cycle", proposed: "cycle", mark: "PRIORITY" } }, slip: null, weeks: 0 };
  assert.equal(pressable(SETS.refinement(s, tools)).done, undefined, "a scene that does not ask has no button");
  assert.equal(pressable(SETS.refinement({ ...s, done: false }, tools)).done, "I'M DONE"); assert.equal(pressable(SETS.refinement({ ...s, done: true }, tools)).done, "DONE ✓ (REOPEN)");
  assert.match(SETS.refinement(s, tools).text, /Put up the tent.*PRIORITY/);
});

test("the fair is told in words as well as drawn: its tent, its pies, its sign and its hens", () => {
  const s = { when: "TWO WEEKS LATER", tent: "up", pies: 40, sign: "HALF ACRE", tractor: null, hens: 3, bow: false, rain: false, slip: null, lights: true };
  const labels = (d: Node_) => d.all().map((e) => e.attrs["aria-label"]).filter(Boolean).join(" | ");
  assert.match(labels(SETS.fair(s, tools)), /The tent, standing.*40 pies.*3 hens/); assert.match(SETS.fair(s, tools).text, /TWO WEEKS LATER.*HALF ACRE/);
  assert.match(labels(SETS.fair({ ...s, bow: true }, tools)), /3 hens, bowing/);
  for (const [tent, said] of [["down", /flat on the grass/], ["half", /half up/], [null, /No tent/]]) assert.match(labels(SETS.fair({ ...s, tent }, tools)), said as RegExp);
  assert.match(labels(SETS.fair({ ...s, pies: 1, rain: true, tractor: "half" }, tools)), /raining.*half gold.*1 pie\b/);
});

const labels = (d: Node_) => d.all().map((e) => e.attrs["aria-label"]).filter(Boolean).join(" | ");
const PATCH = { day: "TUESDAY", lettuces: 7, crows: 5, kind: "patch", face: "kind", cross: false, hens: 0, tune: null, slip: null, ways: false, lights: false };

test("the lettuce patch is told in words: each scarecrow, where the crows are, and what is left", () => {
  const d: Node_ = SETS.patch(PATCH, tools);
  assert.match(labels(d), /A scarecrow with a kind face, in the lettuces, 5 crows on it.*7 lettuces/); assert.match(d.text, /TUESDAY/); assert.deepEqual(pressable(d), {});
  const two = labels(SETS.patch({ ...PATCH, kind: "gate", cross: true, hens: 1 }, tools));
  assert.match(two, /A scarecrow with a cross face, in the lettuces(?!, 5)/); assert.match(two, /A scarecrow with a kind face, at the gate, 5 crows on it/); assert.match(two, /1 hen\b/);
  assert.match(labels(SETS.patch({ ...PATCH, face: "sorry", crows: 0 }, tools)), /A scarecrow with a sorry face, in the lettuces(?!, )/);
  assert.deepEqual(pressable(SETS.patch({ ...PATCH, ways: true }, tools)), { fields: "FIELDS", dmail: "D-MAIL", oneone: "1:1s" });
});

test("a chat has its ways to send while there is something to send, and says who said what", () => {
  const s = { comm: "THE YARD", members: ["bootrom", "rovercub"], text: "What time is it?", log: [] }, d: Node_ = SETS.comm(s, tools);
  assert.match(d.text, /FIELDS.*THE YARD.*What time is it\?/); assert.deepEqual(pressable(d), { dmail: "D-MAIL", named: "@UPTIME", all: "@all", send: "SEND, NAMING NOBODY" });
  const after: Node_ = SETS.comm({ ...s, text: "", log: [["you", "Hello?"], ["bootrom", "Good morning."]] }, tools);
  assert.deepEqual(pressable(after), { dmail: "D-MAIL" }); assert.match(after.text, /YOU.*Hello\?.*BOOTROM.*Good morning\./);
});

test("a letter says whose it is and whether it waits, and D-MAIL says how many more are to come", () => {
  const l = { from: "you", to: "songmusai", subject: "A song", body: "What should it sing?", status: "held" }, s = { day: "WEDNESDAY", letters: [l], waiting: 0, cap: 5 };
  assert.match(SETS.letters(s, tools).text, /D-MAIL.*WEDNESDAY.*A song.*YOU to SONGMUSAI.*waiting for an answer.*What should it sing\?/); assert.ok(!/more waiting/.test(SETS.letters(s, tools).text));
  const back = SETS.letters({ ...s, letters: [{ ...l, from: "songmusai", to: "you", status: "answered" }], waiting: 4 }, tools).text;
  assert.match(back, /4 more waiting: 5 may reach you in a week\./); assert.match(back, /SONGMUSAI to YOU/); assert.ok(!/waiting for an answer/.test(back));
});

test("a call is one daemon and you, and keeps what was agreed when it ends", () => {
  const s = { who: "bootrom", face: "worried", said: null, answers: [["ask", "How are you?"]], notes: null, ended: false }, d: Node_ = SETS.call(s, tools);
  assert.match(labels(d), /BOOTROM, looking worried/); assert.ok(d.all().some((e) => e.attrs["data-who"] === "bootrom"), "who is speaking can be shown on the set"); assert.match(d.text, /1:1.*BOOTROM.*YOU/); assert.deepEqual(pressable(d), { ask: "How are you?" }); assert.ok(!/COMMITMENTS/.test(d.text));
  const noted = SETS.call({ ...s, said: "How are you?", answers: [], notes: "A day off" }, tools).text; assert.match(noted, /YOU: How are you\?.*A day off.*END CALL/);
  assert.match(SETS.call({ ...s, answers: [], notes: "A day off", ended: true }, tools).text, /Ended\. Its notes are in the company log\..*COMMITMENTS A day off/);
});

const drawn = { sitting: "x", questions: [{ id: "a", text: "What first?", choices: ["This", "That", "Neither"] }, { id: "b", text: "And then?", choices: ["Up", "Down"] }] };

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

for (const ep of written) test(`${ep.id}: the end says only its own words, whether or not a certificate can be earned or is held`, () => {
  const held = { number: "CS-0007", learner: "@rowan", course: "THEORIA", mark: 80, letter: "B-", teacher: "ORPHEUS", day: "2026-12-25" };
  for (const more of [{}, { certifies: false }, { certifies: true }, { certifies: true, certificate: held }]) for (const admin of [true, false]) {
    const its = finale({ ...ep, ...more }, begin(ep), { admin, quiz: () => {}, again: () => {} }), d = el("div", {}, ...its);
    assert.ok(its.every((x: unknown) => x instanceof Node_), JSON.stringify(more));
    assert.ok(!/undefined|null|false|\[object/.test(d.text), d.text);
    assert.equal(/A pass gives you a certificate/.test(d.text), !!(more as any).certifies && !(more as any).certificate);
  }
});
