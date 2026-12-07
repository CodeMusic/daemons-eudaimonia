// C-763: the user's letters answered in the background, and the ticket an answer proposes.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Answerer, known, proposed } from "../src/dmail/answerer.ts";
import { type Daemon, Letters } from "../src/dmail/letters.ts";
import { DMail } from "../src/dmail/routes.ts";
import { argsOf } from "../src/dmail/tickets.ts";
import type { Say } from "../src/hub.ts";

const ORG: Daemon[] = [{ lane: "game", role: "engineer", field: "f1" }, { lane: "hub", role: "engineer", field: "f2" }];
const eud: any = { company: async () => ORG, records: async () => ({ working: [{ id: "T-1", title: "a cave", status: "In progress" }], next: [], waiting: [], done: [], history: [], mind: [] }),
  roster: async () => ORG.map((d, i) => ({ lane: d.lane, species: i + 1, name: d.lane.toUpperCase(), field: d.field, presence: null, working: [], open: 1 })) };
const rig = (say: Say) => { let at = Date.now(); const letters = new Letters(":memory:"); return { letters, later: (m: number) => { at += m * 60_000; }, a: new Answerer({ letters, eud, say, now: () => at }) }; };
const wrote = (letters: Letters, body = "How is the cave?", to = "game") => letters.fromUser(["game", "hub"], { to, subject: "The cave", body });

test("a letter is answered once, from its daemon's records, by the patient mind", async () => {
  const asked: Parameters<Say>[0][] = [], { letters, a } = rig(async (o) => { asked.push(o); return "**T-1** is in hand."; });
  wrote(letters);
  await a.run("c"); await a.run("c");
  assert.equal(asked.length, 1);
  assert.equal(asked[0].patient, true);
  assert.match(asked[0].about, /T-1 a cave/);
  assert.match(asked[0].ask, /How is the cave/);
  const u = letters.user();
  assert.deepEqual(u.inbox.map((l) => [l.from, l.body, l.ask]), [["game", "T-1 is in hand.", null]]);
  assert.equal(u.sent[0].status, "answered");
});

test("an answer to an answer carries the letters before it", async () => {
  const asked: string[] = [], { letters, a } = rig(async (o) => { asked.push(o.about); return "It is dark."; });
  wrote(letters); await a.run("c");
  letters.fromUser([], { re: letters.user().inbox[0].id, body: "How dark?" });
  await a.run("c");
  assert.match(asked[1], /They wrote: How is the cave\?\nYou wrote: It is dark\./);
});

test("one that could not be answered waits, and is tried again later; the others are not held up", async () => {
  let down = true; const { letters, a, later } = rig(async (o) => { if (down && o.name === "GAME") throw new Error("no thinker"); return "Yes."; });
  wrote(letters); wrote(letters, "And you?", "hub");
  await a.run("c");
  assert.deepEqual(letters.user().inbox.map((l) => l.from), ["hub"]);
  down = false; await a.run("c");
  assert.equal(letters.user().inbox.length, 1, "not at once");
  later(11); await a.run("c");
  assert.equal(letters.user().inbox.length, 2);
});

test("a letter that comes while another is being answered is answered too", async () => {
  let go = () => {}; const held = new Promise<void>((r) => { go = r; });
  const { letters, a } = rig(async () => { await held; return "Yes."; });
  wrote(letters);
  const first = a.run("c");
  wrote(letters, "And this?"); await a.run("c");
  go(); await first;
  assert.equal(letters.user().inbox.length, 2);
});

test("its daemon's own answer stands; people's letters and other daemons' are never answered here", async () => {
  const { letters, a } = rig(async () => { try { letters.reply(ORG, "game", 1, "Mine."); } catch { /* done */ } return "Not mine."; });
  wrote(letters);
  letters.email(["game"], { emails: ["pat@example.com"], to: "game", subject: "s", body: "b" });
  letters.send(ORG, "hub", { kind: "request", to: "game", subject: "s", body: "b" });
  assert.deepEqual(letters.toAnswer().map((l) => l.id), [1]);
  await a.run("c");
  assert.deepEqual(letters.user().inbox.map((l) => l.body), ["Mine."]);
});

test("a ticket it was never told of is never named", () => {
  assert.equal(known("T-1 goes well. T-99 is done. That is all.", "T-1"), "T-1 goes well. That is all.");
});

test("a proposed ticket is taken off the letter; only the user's click opens it, once", async () => {
  assert.deepEqual(proposed("I can't from here.\n\nTICKET: Light the cave"), { body: "I can't from here.\n", ticket: "Light the cave" });
  assert.equal(proposed("The TICKET: is a word").ticket, null);
  assert.equal(proposed("Nothing to do.").ticket, null);
  const { letters, a } = rig(async () => "It needs one.\nTICKET: Light the cave");
  wrote(letters); await a.run("c");
  const l = letters.user().inbox[0], opened: string[][] = [];
  assert.equal(l.body, "It needs one.");
  assert.deepEqual({ ...l.ask }, { title: "Light the cave", ticket: "" });
  const me = { id: "u", name: "U", kind: "person", admin: true }, post = (m: DMail, b: object, who: any = me) => m.asUser(who, "POST", async () => b as any, async () => []);
  await assert.rejects(post(new DMail(letters, async () => null), { do: "ticket", id: l.id, title: "x" }), /cannot open/);
  let fail = true; const m = new DMail(letters, async () => null, false, async (...x) => { if (fail) throw new Error("no"); opened.push(x); return "T-5"; });
  await assert.rejects(post(m, { do: "ticket", id: l.id, title: "x" }, { ...me, admin: false }), /project lead/);
  await assert.rejects(post(m, { do: "ticket", id: l.id, title: "x" }), /no/);
  fail = false;
  await post(m, { do: "ticket", id: l.id, title: "Light it" });
  await assert.rejects(post(m, { do: "ticket", id: l.id, title: "x" }), /opened already/);
  await assert.rejects(post(m, { do: "ticket", id: 1, title: "x" }), /proposes no ticket/);
  assert.deepEqual(opened, [["game", "Light it"]]);
  assert.equal(letters.user().inbox[0].ask?.ticket, "T-5");
});

test("a ticket's words can be no option of the tool that opens it", () => {
  assert.deepEqual(argsOf("hub", "--lane=ops | a\nb", "2026-12-07"), ["new", "--lane=hub", "--project=companion", "--title=--lane=ops / a b", "--from=the user, 2026-12-07, by D-Mail"]);
});
