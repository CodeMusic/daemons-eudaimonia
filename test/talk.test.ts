// E-31: AGENTS TALKING, read from tickets' notes (talk.ts) -- a note headed "Requesting Feedback From: @<lane>" by one
// lane's agent is a question, the tagged lane's next note on the ticket its answer. Made-up notes only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { asked, isActive, laneOfTag, newestAsks, talk, type TalkTicket } from "../src/talk.ts";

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
