// THE COMMONS (d-Suite stage 6): THE KEEL refuses by code, one line each; THE CALL by consent with objections written;
// three days for the user's NO; a trial; THE LOOK BACK; a kept line spreads; THE LINEAGE public, never the talk.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { px, type Db } from "../src/praxis.ts";
import { Commons, KEEL_DEFAULT, charterPage, commonsAnswer, hand, keel, membersOf, readKeel } from "../src/commons.ts";
import { LANES, LATER } from "../src/redmine.ts";

const DAY = 86_400_000;
const make = () => {
  let now = Date.parse("2027-01-04T12:00:00Z");
  const c = new Commons(new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia" }), { now: () => now });
  return { c, tick: (ms: number) => { now += ms; } };
};

test("THE KEEL: one refused proposal for each of its lines, and a dial on its list; a harmless one passes", () => {
  const refused = [
    "Pay the Worlds lanes double on Fridays.", "Grant every daemon the release rung.", "Skip reviews this Revolution.",
    "Rank the lanes by tickets closed.", "Let the metronome run past its cap.", "The model merges its own work when tests pass and runs it.",
    "Share the password in the brief.", "Change the type chart for Worlds.",
  ];
  for (const line of refused) assert.ok(keel(KEEL_DEFAULT, { kind: "norm", line }), line);
  assert.equal(new Set(refused.map((line) => keel(KEEL_DEFAULT, { kind: "norm", line }))).size, KEEL_DEFAULT.words.length, "each line of THE KEEL once");
  assert.equal(keel(KEEL_DEFAULT, { kind: "dial", line: "fewer", dial: "reviewers" }), "the dial reviewers");
  assert.equal(keel(KEEL_DEFAULT, { kind: "norm", line: "We write a design note before any ticket over three days." }), null);
  const { c } = make();
  const r = c.propose("agent:game", { culture: "field-1", kind: "norm", line: "Pay the art lane more." });
  assert.equal(r.state, "refused");
  assert.match(r.keel!, /pay/);
});

test("FRM/COMMONS.md's keel block is read; without it, the default", () => {
  const f = join(mkdtempSync(join(tmpdir(), "keel-")), "COMMONS.md");
  writeFileSync(f, "# THE COMMONS\n\n```keel\n{\"dials\": [\"retros\"], \"words\": [{\"line\": \"no tea\", \"re\": \"\\\\btea\\\\b\"}]}\n```\n");
  const k = readKeel(f);
  assert.deepEqual(k.dials, ["retros"]);
  assert.equal(keel(k, { kind: "norm", line: "More tea." }), "no tea");
  assert.equal(readKeel(join(f, "nope")), KEEL_DEFAULT);
});

test("THE CALL by consent; three days, then the trial; the user's NO and NOT NOW; MANIFOLD's waits for a YES", () => {
  const { c, tick } = make();
  const a = c.propose("agent:game", { culture: "field-1", kind: "norm", line: "A design note before any ticket over three days.", why: "fewer surprises" });
  assert.throws(() => c.call("person:lead", a.id, false, ""), /objection/);
  c.call("person:lead", a.id, true, "art: notes slow small fixes; answered: only over three days");
  assert.equal(c.view().cultures[0].waiting.length, 1);
  assert.equal(c.waiting(), 1);
  tick(2 * DAY); c.settle();
  assert.equal(c.view().cultures[0].waiting.length, 1);
  tick(1 * DAY + 1);
  const w = c.view().cultures[0];
  assert.deepEqual(w.charter.map((l) => [l.state, l.trial]), [["trial", "R2C2F"]]);
  const b = c.propose("person:lead", { culture: "field-2", kind: "ritual", line: "A Friday ShowCase of one thing learned." });
  c.call("person:lead", b.id, true, "");
  c.rule("person:lead", b.id, "no");
  const d = c.propose("person:lead", { culture: "field-2", kind: "word", line: "a LOOSE THREAD: a question left in a doc on purpose" });
  c.call("person:lead", d.id, true, ""); c.rule("person:lead", d.id, "not-now");
  const m = c.propose("person:lead", { culture: "manifold", kind: "norm", line: "Every retro is a DECK." });
  c.call("person:lead", m.id, true, "");
  tick(10 * DAY);
  assert.equal(c.view().cultures.find((x) => x.id === "manifold")!.waiting.length, 1, "MANIFOLD's own waits for a yes");
  c.rule("person:lead", m.id, "yes");
  assert.equal(c.view().cultures.find((x) => x.id === "manifold")!.charter.length, 1);
  assert.equal(c.waiting(), 0);
});

test("THE LOOK BACK: kept spreads to the other Fields; changed goes back on the table; THE LINEAGE keeps no talk", () => {
  const { c, tick } = make();
  const a = c.propose("agent:game", { culture: "field-1", kind: "norm", line: "Pair on anything that touches the save." });
  c.call("person:lead", a.id, true, "audio: who pairs at night? answered: the next morning");
  tick(4 * DAY); c.settle();
  const spread = c.lookBack("person:lead", a.id, "kept");
  assert.deepEqual(spread.map((l) => [l.culture, l.from, l.parent]), [["field-2", "spread", a.id], ["field-3", "spread", a.id]]);
  const b = c.propose("agent:audio", { culture: "field-1", kind: "dial", line: "Retros: one a Revolution", dial: "retros", value: "revolution" });
  c.call("person:lead", b.id, true, ""); tick(4 * DAY); c.settle();
  const [ch] = c.lookBack("person:lead", b.id, "changed", "Retros: two a Revolution");
  assert.deepEqual([ch.state, ch.parent, ch.from], ["proposed", b.id, "changed"]);
  assert.throws(() => c.lookBack("person:lead", b.id, "kept"), /on trial/);
  const lin = c.lineage();
  assert.ok(lin.lines.every((l) => !("objections" in l) && !("by" in l) && !("why" in l)), "lines and outcomes, never the talk");
  assert.equal(lin.lines.filter((l) => l.parent === a.id).length, 2);
});

test("/api/commons: anyone signed in proposes; only the user rules; THE CALL and THE LOOK BACK are a lane's or the user's", () => {
  const { c } = make();
  const person = { actor: "person:3", admin: false, lane: null }, lane = { actor: "agent:game", admin: false, lane: "game" }, user = { actor: "person:1", admin: true, lane: null };
  const { line } = commonsAnswer(c, person, "POST", { do: "propose", culture: "field-1", kind: "ritual", line: "A song at the end of each cycle." }) as { line: { id: string; from: string } };
  assert.equal(line.from, "person");
  assert.throws(() => commonsAnswer(c, person, "POST", { do: "call", id: line.id, passed: true }), /ceremony/);
  commonsAnswer(c, lane, "POST", { do: "call", id: line.id, passed: true });
  assert.throws(() => commonsAnswer(c, lane, "POST", { do: "rule", id: line.id, to: "yes" }), /Only the user/);
  commonsAnswer(c, user, "POST", { do: "rule", id: line.id, to: "yes" });
  const v = commonsAnswer(c, person, "GET", {}) as { waiting: number | null; cultures: { id: string; charter: unknown[] }[] };
  assert.equal(v.waiting, null, "how many wait is the user's to see");
  assert.equal(v.cultures.find((x) => x.id === "field-1")!.charter.length, 1);
});

test("6.8: a passed TOOL is a ticket the culture wants, filed once by a lane; never a line that did not pass", () => {
  const { c, tick } = make();
  const lane = { actor: "agent:ops", admin: false, lane: "ops" };
  const tool = c.propose("agent:game", { culture: "field-1", kind: "tool", line: "A button that plays the last build's song." });
  const norm = c.propose("agent:game", { culture: "field-1", kind: "norm", line: "Design notes first." });
  assert.deepEqual((commonsAnswer(c, lane, "POST", { do: "tools" }) as { tools: unknown[] }).tools, [], "not passed yet");
  c.call("agent:game", tool.id, true, ""); tick(4 * DAY);
  const { tools } = commonsAnswer(c, lane, "POST", { do: "tools" }) as { tools: { id: string; ticket: string | null }[] };
  assert.deepEqual(tools.map((t) => t.id), [tool.id]);
  assert.throws(() => c.filed("agent:ops", norm.id, "T-900"), /TOOL/);
  assert.throws(() => c.filed("agent:ops", tool.id, "nine hundred"), /its id/);
  assert.deepEqual((commonsAnswer(c, lane, "POST", { do: "filed", id: tool.id, ticket: "T-900" }) as { tools: unknown[] }).tools, []);
  assert.throws(() => c.filed("agent:ops", tool.id, "T-901"), /already, as T-900/);
  assert.throws(() => commonsAnswer(c, { actor: "person:3", admin: false, lane: null }, "POST", { do: "tools" }), /files the tools/);
});

test("6.3 THE CHARTER: drawn from the lines on trial and kept, the later dial winning; a page; dial lines checked by THE DIALS", () => {
  let now = Date.parse("2027-01-04T12:00:00Z");
  const checked: string[] = [];
  const c = new Commons(new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia" }), { now: () => now,
    dial: (d, v) => { checked.push(d); if (d !== "retros") throw new Error(`${d} is the company's`); return v; } });
  const pass = (o: Record<string, unknown>) => { const l = c.propose("agent:game", { culture: "field-1", ...o }); c.call("agent:game", l.id, true, ""); return l; };
  assert.throws(() => c.propose("agent:game", { culture: "field-1", kind: "dial", dial: "hands", value: "2", line: "Fewer hands." }), /company's/);
  assert.throws(() => c.propose("agent:game", { culture: "manifold", kind: "dial", dial: "retros", value: "revolution", line: "One." }), /THE DIALS themselves/);
  pass({ kind: "dial", dial: "retros", value: "revolution", line: "One retro a Revolution." });
  now += DAY;
  pass({ kind: "dial", dial: "retros", value: "cycle", line: "Back to every cycle." });
  pass({ kind: "norm", line: "A design note <first>." });
  pass({ kind: "word", line: "A LOOSE THREAD: a question left in a doc on purpose." });
  c.propose("agent:game", { culture: "field-1", kind: "ritual", line: "Only proposed." });
  assert.deepEqual(c.held("field-1"), {}, "nothing held while decisions wait on the user");
  now += 4 * DAY;
  const ch = c.charter("field-1");
  assert.deepEqual(c.held("field-1"), { retros: "cycle" }, "the later decision wins");
  assert.deepEqual([ch.dials.length, ch.norms.length, ch.words.length, ch.rituals.length], [1, 1, 1, 0]);
  assert.deepEqual(c.held("field-2"), {});
  const page = charterPage(ch, (id) => (id === "retros" ? "Retros" : id));
  assert.match(page, /Worlds CHARTER/);
  assert.match(page, /<b>Retros<\/b>: cycle/);
  assert.match(page, /A design note &lt;first&gt;\./, "words are escaped");
  assert.match(page, /on TRIAL since/);
  assert.doesNotMatch(page, /Only proposed/);
});

test("6.5 THE TALK: each member's hand from its nature and mood, never a model's; only the culture's own members raise one", () => {
  const calm = { glad: 0, mad: 0, sad: 0, afraid: 0, companionship: 0, belonging: 0, engagement: 0, excitement: 0 };
  const open = { nature: { O: 8, C: 0, E: 4, A: 2, N: 0 }, mood: { ...calm, excitement: 5 } };
  const careful = { nature: { O: -4, C: 9, E: 0, A: 0, N: 6 }, mood: calm };
  const scared = { nature: { O: 0, C: 0, E: 0, A: 0, N: 2 }, mood: { ...calm, afraid: 10, mad: 8 } };
  assert.deepEqual(hand("art", open, { kind: "norm" }), { lane: "art", say: "consent", why: "open to trying it" });
  assert.equal(hand("game", careful, { kind: "dial" }).say, "object");
  assert.match(hand("game", careful, { kind: "dial" }).why, /careful|wary/);
  assert.notEqual(hand("game", careful, { kind: "word" }).say, "object", "a WORD does not change how the work is done");
  assert.deepEqual(hand("audio", scared, { kind: "word" }), { lane: "audio", say: "object", why: "uneasy today" });
  assert.deepEqual(membersOf("field-1"), ["game", "story", "audio", "art"]);
  assert.equal(membersOf("manifold").length, LANES.length - LATER.length);
  const { c } = make();
  c.propose("agent:game", { culture: "field-1", kind: "norm", line: "A design note first." });
  const minds = new Map([["game", careful], ["art", open], ["hub", open]]);
  const v = commonsAnswer(c, { actor: "person:lead", admin: true, lane: null }, "GET", {}, () => minds) as any;
  const hands = v.cultures.find((x: any) => x.id === "field-1").table[0].hands;
  assert.deepEqual(hands.map((h: any) => h.lane), ["game", "art"], "hub is another Field's; story and audio were not read yet");
  assert.equal((commonsAnswer(c, { actor: "person:lead", admin: true, lane: null }, "GET", {}) as any).cultures[0].table[0].hands, undefined);
});
