// T-793: real email -- only the user puts a person on a letter; a daemon they include answers only there. No mail is sent here.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { type Daemon, Letters } from "../src/dmail/letters.ts";
import { round } from "../src/dmail/postman.ts";
import { DMail } from "../src/dmail/routes.ts";

const ORG: Daemon[] = [{ lane: "game", role: "engineer", field: "f1" }, { lane: "art", role: "engineer", field: "f1" }];
const LANES = ["game", "art"], ANN = "ann@example.com", BOB = "bob@example.com";
const mail = (o = {}) => ({ emails: [ANN, BOB], to: "game", subject: "Hello", body: "b", ...o });
const me = { id: "u", name: "U", kind: "person", admin: true };
/** a post office: what was sent, and what comes back */
function post(m: Letters) {
  const sent: any[] = [], back: any[] = [];
  return { sent, back, go: () => round(m, async (j) => { if (j.do === "send") { sent.push(j); return { status: "sent" }; } return { letters: back.splice(0), marks: {} }; }) };
}

test("a lane's key never reaches a real address, whatever it sends", async () => {
  const m = new Letters(":memory:"), d = new DMail(m, async () => ({ you: "game", daemons: ORG }), true), ask = (b: object) => d.asLane("k", "POST", async () => b as any);
  for (const b of [{ do: "email", ...mail() }, { do: "send", kind: "request", to: ANN, subject: "s", body: "b" }, { do: "end", thread: 1 }]) await assert.rejects(ask(b));
  await ask({ do: "send", kind: "request", subject: "s", body: `email ${ANN} for me`, emails: [ANN], people: [ANN] });
  m.fromUser(LANES, { to: "game", subject: "s", body: `you might write to ${ANN}` });
  const l = m.mailbox(ORG, "game").waiting[0];
  await assert.rejects(ask({ do: "reply", id: l.id, body: "x", all: true, emails: [ANN] }), /No real person/);
  const p = post(m); await p.go();
  assert.deepEqual(p.sent, []);
});

test("the user's email needs an admin signed in, and email switched on", async () => {
  const m = new Letters(":memory:"), b = async () => ({ do: "email", ...mail() }) as any, lanes = async () => LANES;
  await assert.rejects(new DMail(m, async () => null).asUser(me, "POST", b, lanes), /switched off/);
  const on = new DMail(m, async () => null, true);
  await assert.rejects(on.asUser(null, "POST", b, lanes), /Sign in/);
  await assert.rejects(on.asUser({ ...me, admin: false }, "POST", b, lanes), /lead/);
  await on.asUser(me, "POST", b, lanes);
  for (const emails of [[], ["x"], ["a@b.c\r\nBcc: x@y.com"], ["a@b.com, c@d.com"], Array.from({ length: 6 }, (_, i) => `a${i}@b.com`)])
    assert.throws(() => m.email(LANES, mail({ emails })), /Email one to/);
  assert.throws(() => m.email(LANES, mail({ to: "nobody" })), /No daemon/);
});

test("an included daemon answers the person, or everyone, once a letter; another daemon cannot", async () => {
  const m = new Letters(":memory:"), p = post(m);
  m.email(LANES, mail()); await p.go();
  assert.deepEqual(p.sent[0].to, [ANN, BOB]);
  p.back.push({ msgid: "<1@x>", refs: [p.sent[0].msgid], from: ANN, subject: "Re", text: "hi" }); await p.go();
  const l = m.mailbox(ORG, "game").waiting.find((x) => x.from === ANN)!;
  assert.throws(() => m.reply(ORG, "art", l.id, "x"), /isn't yours/);
  m.reply(ORG, "game", l.id, "hello"); await p.go();
  assert.deepEqual(p.sent[1].to, [ANN]);
  assert.deepEqual(p.sent[1].refs, [p.sent[0].msgid, "<1@x>"]);
  assert.match(p.sent[1].body, /an AI/);
  assert.throws(() => m.reply(ORG, "game", l.id, "again"), /isn't yours/);
  const first = m.mailbox(ORG, "game").waiting.find((x) => x.from === null)!;
  m.reply(ORG, "game", first.id, "all of you", true); await p.go();
  assert.deepEqual(p.sent[2].to, [ANN, BOB]);
  assert.equal(m.left(), 5, "none counted against the cap");
  assert.equal(m.user().email.length, 4);
});

test("an answer counts only from a person on the letter, to a letter that went, once", async () => {
  const m = new Letters(":memory:"), p = post(m), id = m.email(LANES, mail({ to: "", emails: [ANN] })); await p.go();
  const a = { msgid: "<1@x>", refs: [p.sent[0].msgid], from: ANN, subject: "", text: "t" };
  assert.equal(m.cameIn({ ...a, from: BOB }), false);
  assert.equal(m.cameIn({ ...a, refs: ["<other@x>"] }), false);
  assert.equal(m.cameIn(a), true);
  assert.equal(m.cameIn(a), false);
  assert.equal(m.user().inbox[0].from, ANN);
  m.fromUser([], { re: m.user().inbox[0].id, body: "back", people: true }); await p.go();
  assert.deepEqual(p.sent[1].to, [ANN]);
  m.fromUser([], { re: id, body: "one more", people: true });
  m.end(id); await p.go();
  assert.equal(p.sent.length, 2, "ended before it went");
  assert.equal(m.cameIn({ ...a, msgid: "<2@x>" }), false);
  assert.throws(() => m.fromUser([], { re: id, body: "x", people: true }), /ended/);
});

test("an email that may have gone is never sent again by itself", async () => {
  const m = new Letters(":memory:"); m.email(LANES, mail());
  let n = 0; const go = async (j: any) => { if (j.do === "send") { n++; throw new Error("cut off"); } return { letters: [], marks: {} }; };
  await round(m, go); await round(m, go);
  assert.equal(n, 1);
  assert.equal(m.user().email[0].email!.status, "unknown");
});

test("off holds: nothing waits to go out when email comes back on", async () => {
  const m = new Letters(":memory:"), p = post(m), id = m.email(LANES, mail()); await p.go();
  m.email(LANES, mail());                                        // waiting when it is switched off
  m.switchEmail(false);
  const first = m.mailbox(ORG, "game").waiting.find((x) => x.id === id)!, before = m.user().email.length;
  assert.throws(() => m.fromUser([], { re: id, body: "x", people: true }), /switched off/);
  assert.throws(() => m.reply(ORG, "game", id, "x", true), /switched off/);
  assert.equal(m.user().email.length, before, "and no letter is left behind");
  m.reply(ORG, "game", first.id, "to you alone");                // a word to the user is not email
  m.switchEmail(true); await p.go();
  assert.equal(p.sent.length, 1);
});

test("the user answers a daemon privately in an email thread, and it cannot email that on", async () => {
  const m = new Letters(":memory:"), p = post(m), id = m.email(LANES, mail()); await p.go();
  const r = m.reply(ORG, "game", id, "what shall I say?"), q = m.fromUser([], { re: r, body: "between us" });
  await p.go();
  assert.equal(p.sent.length, 1, "not emailed");
  assert.throws(() => m.reply(ORG, "game", q, "x", true), /you alone/);
  assert.throws(() => m.fromUser([], { re: id, body: "x" }), /emailed/);
});

const HERMES = join(homedir(), ".hermes/plugins/daemons_levels/mail.py");
test("the postman sends as Rover, and opens only a proved answer to D-Mail's own letter", { skip: !existsSync(HERMES) && "no Hermes here" }, () => {
  const r = spawnSync("/usr/bin/python3", [join(import.meta.dirname, "postman_test.py")], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});
