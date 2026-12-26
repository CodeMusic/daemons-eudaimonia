// T-793: real email -- only the user puts a person on a letter; a daemon they include answers only there. No mail is sent here.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { type Daemon, Letters } from "../src/dmail/letters.ts";
import { type Book, book, type Let } from "../src/dmail/book.ts";
import { round } from "../src/dmail/postman.ts";
import { DMail } from "../src/dmail/routes.ts";

const ORG: Daemon[] = [{ lane: "game", role: "engineer", field: "f1" }, { lane: "art", role: "engineer", field: "f1" }];
const LANES = ["game", "art"], ANN = "ann@example.com", BOB = "bob@example.com";
const mail = (o = {}) => ({ emails: [ANN, BOB], to: "game", subject: "Hello", body: "b", ...o });
const me = { id: "u", name: "U", kind: "person", admin: true };
const YES: Let = { may: true, why: "", wait: false }, NO: Let = { may: false, why: "no contact card holds that number or email", wait: false }, OFF: Let = { may: false, why: "all messages out are switched off", wait: true };
/** the contacts, made up: everyone may, but for what `says` holds for an address, or for one and how it is asked about */
function contacts(says: Record<string, Let> = {}, cards: Record<string, string> = {}) {
  const asked: string[] = [];
  const b: Book = { may: async (to, how) => { asked.push(`${how} ${to}`); return says[`${how} ${to}`] ?? says[to] ?? YES; },
    emails: async (ids) => ids.map((i) => { if (!cards[i]) throw new Error("not there"); return cards[i]; }), picks: async () => ({ out: true, people: [], groups: [] }), texts: async () => ({ out: true, people: [], groups: [] }) };
  return Object.assign(b, { asked, says });
}
/** a post office: what was sent, and what comes back */
function post(m: Letters, b: Book = contacts()) {
  const sent: any[] = [], back: any[] = [], looked: any[] = [];
  return { sent, back, looked, go: () => round(m, async (j) => { if (j.do === "send") { sent.push(j); return { status: "sent" }; } looked.push(j.people); return { letters: back.splice(0), marks: {} }; }, b) };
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
  const on = new DMail(m, async () => null, true, contacts());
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
  await round(m, go, contacts()); await round(m, go, contacts());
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

test("nobody off the contacts is written to, by the user or a daemon, and it is asked again as it goes", async () => {
  const c = contacts({ [BOB]: NO }), m = new Letters(":memory:"), d = new DMail(m, async () => ({ you: "game", daemons: ORG }), true, c), p = post(m, c);
  const user = (b: object) => d.asUser(me, "POST", async () => b as any, async () => LANES), lane = (b: object) => d.asLane("k", "POST", async () => b as any);
  await assert.rejects(user({ do: "email", ...mail() }), /no contact card.*bob@example\.com.*SETTINGS: PEOPLE/);
  assert.equal(m.user().email.length, 0, "and nothing is kept");
  await user({ do: "email", ...mail({ emails: [ANN] }) });
  c.says[ANN] = NO; await p.go();                                // her card was taken out before it went
  assert.deepEqual([p.sent.length, m.user().email[0].email!.status, m.user().email[0].email!.why], [0, "failed", `${ANN}: ${NO.why}`]);
  delete c.says[ANN]; await user({ do: "send", re: 1, body: "again", people: true }); await p.go();
  assert.equal(p.sent.length, 1);
  p.back.push({ msgid: "<1@x>", refs: [p.sent[0].msgid], from: ANN, subject: "Re", text: "hi" }); await p.go();
  const l = m.mailbox(ORG, "game").waiting.find((x) => x.from === ANN)!;
  c.says[`in ${ANN}`] = NO; await assert.rejects(lane({ do: "reply", id: l.id, body: "x" }), /Not emailed/);
  delete c.says[`in ${ANN}`];
  await assert.rejects(new DMail(m, async () => ({ you: "art", daemons: ORG }), true, c).asLane("k", "POST", async () => ({ do: "reply", id: l.id, body: "x" })), /isn't yours/);
});

test("an answer is asked about as an answer, and everything else as a message begun", async () => {
  const c = contacts(), m = new Letters(":memory:"), p = post(m, c);
  m.email(LANES, mail()); await p.go();
  p.back.push({ msgid: "<1@x>", refs: [p.sent[0].msgid], from: ANN, subject: "Re", text: "hi" }); await p.go();
  const w = m.mailbox(ORG, "game").waiting, asked = async (f: () => void) => { f(); c.asked.length = 0; await p.go(); return c.asked.slice(0, p.sent.at(-1).to.length); };
  assert.deepEqual(await asked(() => m.reply(ORG, "game", w.find((x) => x.from === ANN)!.id, "x")), [`in ${ANN}`]);
  assert.deepEqual(await asked(() => m.reply(ORG, "game", w.find((x) => x.from === null)!.id, "x", true)), [`start ${ANN}`, `start ${BOB}`]);
});

test("who may not write in is not read; when nobody can be asked, the inbox is left as it is", async () => {
  const c = contacts(), m = new Letters(":memory:"), p = post(m, c);
  m.email(LANES, mail()); await p.go();
  assert.deepEqual(p.looked.pop(), [ANN, BOB]);
  c.says[`in ${BOB}`] = NO; await p.go();
  assert.deepEqual(p.looked.pop(), [ANN]);
  c.says[`in ${ANN}`] = OFF; await p.go();
  assert.equal(p.looked.length, 0);
});

test("a card is picked by its id, and with nobody to ask nobody is written to", async () => {
  const m = new Letters(":memory:"), c = contacts({}, { k: ANN }), b = async () => ({ do: "email", ...mail({ emails: [ANN.toUpperCase()], cards: ["k"] }) }) as any;
  await assert.rejects(new DMail(m, async () => null, true).asUser(me, "POST", b, async () => LANES), /isn't answering/);
  await new DMail(m, async () => null, true, c).asUser(me, "POST", b, async () => LANES);
  assert.deepEqual(m.nextOut()!.to, [ANN], "once, though named twice");
  const gone = book("/nowhere/key.json");
  assert.deepEqual([(await gone.may(ANN, "start")).may, (await gone.may(ANN, "in")).wait], [false, true]);
  await assert.rejects(gone.picks(), /isn't answering/);
  const d = new DMail(m, async () => null, true, c);
  await assert.rejects(d.people(null), /Sign in/);
  await assert.rejects(d.people({ ...me, admin: false }), /lead/);
});

const HERMES = join(homedir(), ".hermes/plugins/daemons_levels/mail.py");
test("the postman sends as Rover, and opens only a proved answer to D-Mail's own letter", { skip: !existsSync(HERMES) && "no Hermes here" }, () => {
  const r = spawnSync("/usr/bin/python3", [join(import.meta.dirname, "postman_test.py")], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});
