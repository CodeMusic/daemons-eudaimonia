// E-31: AGENTS TALKING, read from tickets' notes (talk.ts) -- a note headed "Requesting Feedback From: @<lane>" by one
// lane's agent is a question, the tagged lane's next note on the ticket its answer. Made-up notes only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { asked, brought, consultOf, isActive, laneOfTag, newestAsks, shown, talk, type TalkTicket } from "../src/talk.ts";

test("an account names a lane however it is written, and nothing else is one", () => {
  assert.equal(laneOfTag("lane-pi-zero"), "pi-zero");
  assert.equal(laneOfTag("PI_ZERO"), "pi-zero");
  assert.equal(laneOfTag("game"), "game");
  assert.equal(laneOfTag("admin"), null);
  assert.equal(laneOfTag("lane-nobody"), null);
});

test("a question names the lanes it asks, and keeps its words without the heading or the choices", () => {
  assert.deepEqual(asked("Requesting Feedback From: @lane-audio\nWhich key does the chord sit in?"),
                   { to: ["audio"], words: "Which key does the chord sit in?" });
  assert.deepEqual(asked("**Requesting Feedback From:** @art @lane-game -- which sprite?\n\nChoices:\n- the old\n- the new"),
                   { to: ["art", "game"], words: "which sprite?" });
  assert.equal(asked("Requesting Feedback From: @admin\nYours to call."), null, "the user's questions are WAITING ON YOU's");
  assert.equal(asked("Claimed by lane-game on main."), null);
  assert.equal(asked("A note that mentions Requesting Feedback From: @game later on."), null, "only a note that starts with it");
});

const ticket = (id: string, notes: [string, string, string][], o: Partial<TalkTicket> = {}): TalkTicket =>
  ({ id, title: `the ${id}`, status: "In progress", redmine: 1000 + Number(id.split("-")[1]), closed: false,
     notes: notes.map(([at, actor, text]) => ({ at, actor, text })), ...o });

test("each question is answered by the asked lane's next note, and waits until then", () => {
  const all = talk([
    ticket("T-1", [["2026-11-30T10:00:00Z", "lane:game", "Requesting Feedback From: @audio\nDoes the summon's song end on the tonic?\n\nChoices:\n- yes\n- no"],
                   ["2026-11-30T10:05:00Z", "lane:game", "Waiting on audio."],
                   ["2026-11-30T11:00:00Z", "lane:audio", "Yes: the verse resolves there."]]),
    ticket("C-2", [["2026-11-30T12:00:00Z", "lane:app", "Requesting Feedback From: @lane-hub @esp32\nIs the route still /api/games/beat?"],
                   ["2026-11-30T12:30:00Z", "lane:esp32", "The board never calls it."]]),
    ticket("E-3", [["2026-11-29T09:00:00Z", "sessions", "Requesting Feedback From: @playground\nIs the egg's player on roverbyteseer?"]],
           { closed: true, status: "Closed" }),
    ticket("T-4", [["2026-11-30T09:00:00Z", "lane:art", "Requesting Feedback From: @art\nTalking to myself."]]),
  ]);
  assert.deepEqual(all.map((x) => [x.key, x.from, x.to, x.answer?.text ?? null, isActive(x)]), [
    ["C-2/2", "app", "esp32", "The board never calls it.", false],
    ["C-2/1", "app", "hub", null, true],
    ["T-1/1", "game", "audio", "Yes: the verse resolves there.", false],
    ["E-3/1", null, "playground", null, false],          // asked by a session; the ticket closed unanswered
  ]);
  const t1 = all.find((x) => x.key === "T-1/1")!;
  assert.equal(t1.question, "Does the summon's song end on the tonic?");
  assert.deepEqual(t1.choices, ["yes", "no"]);
  assert.equal(t1.redmine, 1001);
});

test("Awaiting Feedback waits on the user unless its newest question asks lanes only", () => {
  assert.equal(newestAsks([{ text: "Requesting Feedback From: @audio\nWhich?" }]), "lanes");
  assert.equal(newestAsks([{ text: "Requesting Feedback From: @audio\nWhich?" }, { text: "Requesting Feedback From: @admin\nYours." }]), "user");
  assert.equal(newestAsks([{ text: "Requesting Feedback From: @admin @audio" }]), "user");
  assert.equal(newestAsks([{ text: "**A question for the user**\nWhich?" }]), null);
});

test("T-653: the note DAEMONS tools/tickets.py ask --to writes is a question to that lane, its words and choices kept", () => {
  const note = "**Requesting Feedback From: @lane-playground @admin** Does THE DASHBOARD show a review request?\n\nChoices:\n- Yes\n- No";
  assert.deepEqual(asked(note), { to: ["playground"], words: "Does THE DASHBOARD show a review request?" });
  assert.equal(newestAsks([{ text: note }]), "user");
  assert.equal(newestAsks([{ text: note.replace(" @admin", "") }]), "lanes");
});

test("T-652: an @ inside a word is no account -- a review naming DAEMONS@973a33ea asks only its lanes", () => {
  const review = "**Requesting Feedback From: @lane-hub @lane-app**\nCode review, please: DAEMONS@973a33ea.\n\nChoices:\n- Approve\n- Changes needed";
  assert.deepEqual(asked(review), { to: ["hub", "app"], words: "Code review, please: DAEMONS@973a33ea." });
  assert.equal(newestAsks([{ text: review }]), "lanes");
  const onOneLine = "Requesting Feedback From: @lane-hub please read DAEMONS@973a33ea";
  assert.deepEqual(asked(onOneLine), { to: ["hub"], words: "please read DAEMONS@973a33ea" });
  assert.equal(newestAsks([{ text: onOneLine }]), "lanes");
});

// E-103: a consult (DAEMONS tools/consults.py writes its notes) is one conversation, up to its Settled line
const round1 = "**Requesting Feedback From: @lane-hub**\nConsult: how the hub retries a sync\n\nWhere I am: C-512, the queue. Done so far: daemons-companion@4f2a9c1\nWhy you: you worked on C-301\nMy questions:\n1. Does it dedupe?\nWhat I think now: it does";
const reply = (from: string) => `**Consulted** (lane hub, from ${from})\n1. It dedupes (C-301).\nSure: 1.\nBack to you: read C-344.`;
const round2 = "**Requesting Feedback From: @lane-hub**\nConsult: how the hub retries a sync  (round 2 of 3)\n\nMy questions:\n1. Past 500?\nWhat I think now: batch";

test("a consult's rounds are one conversation, what it brought and was shown read from its notes, Settled ends it", () => {
  const notes: [string, string, string][] = [
    ["2026-12-15T10:00:00Z", "lane:app", round1],
    ["2026-12-15T11:00:00Z", "lane:hub", reply("C-301, C-344, DAEMONS@8be01d2")],
    ["2026-12-15T12:00:00Z", "lane:app", round2],
  ];
  let [c] = talk([ticket("C-512", notes)]);
  assert.equal(c.kind, "consult");
  assert.equal(c.topic, "how the hub retries a sync");
  assert.equal(c.round, 2);
  assert.equal(c.answer, null);
  assert.ok(isActive(c));
  assert.deepEqual(c.brought, ["C-512", "daemons-companion@4f2a9c1"]);
  assert.deepEqual(c.shown, ["C-301", "C-344", "DAEMONS@8be01d2"]);
  assert.deepEqual(c.turns!.map((t) => [t.by, t.sure ?? null]), [["asker", null], ["consulted", "Sure: 1."], ["asker", null]]);
  notes.push(["2026-12-15T13:00:00Z", "lane:hub", reply("C-344")],
             ["2026-12-15T14:00:00Z", "lane:app", "**Settled (consult with hub):** batch by 500 and resend freely"]);
  [c] = talk([ticket("C-512", notes)]);
  assert.equal(c.round, 2);
  assert.equal(c.settled?.text, "batch by 500 and resend freely");
  assert.equal(c.turns!.length, 5);
  assert.equal(isActive(c), false);
  // a new consult on the same topic after it settled is a new conversation
  notes.push(["2026-12-15T15:00:00Z", "lane:app", round1]);
  assert.deepEqual(talk([ticket("C-512", notes)]).map((x) => [x.key, x.round, !!x.settled]), [["C-512/2", 1, false], ["C-512/1", 2, true]]);
});

test("kinds: a review, a check-in; old two-line questions read as they did", () => {
  const all = talk([ticket("T-9", [
    ["2026-12-15T10:00:00Z", "lane:ops", "**Requesting Feedback From: @lane-hub**\nCode review, please: DAEMONS@973a33ea.\n\nChoices:\n- Approve\n- Changes needed"],
    ["2026-12-15T10:01:00Z", "lane:ops", "**Requesting Feedback From: @lane-art**\nWhich sprite?"]])]);
  assert.deepEqual(all.map((x) => [x.to, x.kind, x.turns ?? null]), [["art", "check-in", null], ["hub", "review", null]]);
  assert.equal(all[0].question, "Which sprite?");
});

test("the parts of a consult's notes", () => {
  assert.deepEqual(consultOf("Consult: retries  (round 3 of 3)\nmore"), { topic: "retries", round: 3 });
  assert.equal(consultOf("Which key?"), null);
  assert.deepEqual(brought("Consult: x\n\nWhere I am: E-94, a thing. Done so far: eudaimonia@5e8ef80 on lane/playground/E-94"), ["E-94", "eudaimonia@5e8ef80"]);
  assert.deepEqual(shown("I have not worked on this."), []);
});

test("T-896: a review handed on replaces the one asked, a new round or sign-off those before it, and a sign-off is a review", () => {
  const ask = (to: string, more = "") => `**Requesting Feedback From: ${to}**\nCode review, please: DAEMONS@973a33ea.${more} Read it.\n\nChoices:\n- Approve\n- Changes needed`;
  const sign = (to: string) => `**Requesting Feedback From: @lane-${to}**\nSign-off, please: DAEMONS@973a33ea.\n\nChoices:\n- Ready to merge\n- Not yet`;
  const live = (...n: [string, string][]) => talk([ticket("T-9", n.map(([by, text], i) => [`2026-12-15T10:0${i}:00Z`, `lane:${by}`, text]))]).filter(isActive).map((x) => [x.to, x.kind]).sort();
  const first: [string, string] = ["hub", ask("@lane-docs @lane-app")];
  assert.deepEqual(live(first), [["app", "review"], ["docs", "review"]]);
  assert.deepEqual(live(first, ["hub", ask("@lane-art", " In place of: app.")]), [["art", "review"], ["docs", "review"]]);
  assert.deepEqual(live(first, ["hub", ask("@lane-story")]), [["story", "review"]]);
  assert.deepEqual(live(["hub", sign("ops")]), [["ops", "review"]]);
  assert.deepEqual(live(["hub", sign("ops")], ["ops", "Needs the user's approval before it is merged: money"]), [["ops", "review"]]);
  assert.deepEqual(live(["hub", sign("ops")], ["hub", sign("game")]), [["game", "review"]]);
});
