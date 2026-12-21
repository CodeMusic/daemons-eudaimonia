// T-778: D-Mail -- the chain, the cap, and who may do what.
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { test } from "node:test";
import { type Daemon, Letters } from "../src/dmail/letters.ts";
import { DMail, laneOf } from "../src/dmail/routes.ts";
import { Engine } from "../src/engine.ts";
import { Eudaimonia } from "../src/eudaimonia.ts";
import { makeServer } from "../src/server.ts";
import { Store } from "../src/store.ts";

const ORG: Daemon[] = [{ lane: "game", role: "engineer", field: "f1" }, { lane: "art", role: "resolution-conductor", field: "f1" },
                       { lane: "app", role: "engineer", field: "f2" }, { lane: "body", role: "engineer", field: "f2" }];
const L = (o = {}) => ({ kind: "request", subject: "s", body: "b", ...o });
const rig = () => { let at = new Date(2026, 11, 9, 12).getTime(); const m = new Letters(":memory:", () => at); return { m, days: (n: number) => { at += n * 86_400_000; } }; };
const ids = (ls: { id: number }[]) => ls.map((l) => l.id);

test("an engineer's letter goes to its Conductor, who sends it up; with none, or past it, to the user", () => {
  const { m } = rig(), a = m.send(ORG, "game", L());
  assert.deepEqual(ids(m.mailbox(ORG, "art").waiting), [a]);
  assert.deepEqual(m.user().inbox, []);
  assert.deepEqual(ids(m.user().company), [a], "readable in the company all the same");
  assert.throws(() => m.forward(ORG, "game", a, ""), /isn't yours/);
  assert.throws(() => m.forward(ORG, "app", a, ""), /isn't yours/);
  m.forward(ORG, "art", a, "worth it");
  assert.deepEqual(ids(m.user().inbox), [a]);
  assert.equal(m.user().inbox[0].steps[0].note, "worth it");
  assert.throws(() => m.forward(ORG, "art", a, ""), /isn't yours/, "once");
  const c = m.send(ORG, "game", L({ kind: "complaint", chain: true })), d = m.send(ORG, "app", L()), e = m.send(ORG, "art", L());
  assert.deepEqual(ids(m.user().inbox).sort(), [a, c, d, e]);
  const p = m.send(ORG, "game", L({ to: "app" }));
  assert.deepEqual(ids(m.mailbox(ORG, "app").waiting), [p], "daemons write to each other");
  assert.ok(ids(m.user().company).includes(p), "and the user can read it");
  assert.throws(() => m.send(ORG, "game", L({ kind: "rung-request", to: "app" })), /up the chain/);
  assert.throws(() => m.send(ORG, "game", L({ to: "game" })), /No such channel/);
  assert.throws(() => m.send(ORG, "game", L({ kind: "reply" })), /A letter is/);
});

test("a daemon Navigator stands between its band's Conductors and the user (E-147)", () => {
  const { m } = rig(), led: Daemon[] = ORG.map((d) => ({ ...d, navigators: ["body"] })), waits = (lane: string, org = led) => ids(m.mailbox(org, lane).waiting).sort();
  const a = m.send(led, "game", L());
  assert.deepEqual([waits("art"), waits("body")], [[a], []], "its Conductor first");
  m.forward(led, "art", a, "worth it");
  assert.deepEqual([waits("art"), waits("body"), ids(m.user().inbox)], [[], [a], []], "then the Navigator, and not yet the user");
  assert.equal(m.user().company[0].navigator, true);
  assert.deepEqual(waits("art", ORG), [a], "with no Navigator any more it is the Conductor's again");
  m.forward(led, "body", a, "");
  assert.deepEqual(ids(m.user().inbox), [a]);
  const b = m.send(led, "art", L()), c = m.send(led, "app", L()), d = m.send(led, "body", L()), e = m.send(led, "game", L({ kind: "complaint", chain: true }));
  assert.deepEqual([waits("body"), ids(m.user().inbox).sort()], [[b, c], [a, d, e]], "a Conductor's own, and one from a Field with none; its own and a complaint about the chain go to the user");
  const f = m.fold(led, "body", [b, c], "both", "they ask");
  assert.ok(ids(m.user().inbox).includes(f));
  const [g, h] = [1, 2].map(() => m.send(led, "game", L())), i = m.fold(led, "art", [g, h], "both", "they ask");
  assert.deepEqual(waits("body"), [i], "what a Conductor folds goes to the Navigator too");
});

test("a new Conductor takes up what the last one held", () => {
  const { m } = rig(), a = m.send(ORG, "game", L());
  const now = ORG.map((d) => (d.lane === "art" ? { ...d, role: "engineer" } : d.lane === "game" ? { ...d, role: "resolution-conductor" } : d));
  assert.deepEqual(m.mailbox(now, "art").waiting, []);
  assert.deepEqual(ids(m.mailbox(now, "game").waiting), [a]);
});

test("the cap: past it letters wait, oldest first, until next week; replies to the user never count", () => {
  const { m, days } = rig(), sent = [1, 2, 3, 4, 5, 6, 7].map((n) => m.send(ORG, "app", L({ subject: String(n) })));
  assert.equal(m.user().inbox.length, 5);
  assert.equal(m.user().waiting, 2);
  assert.equal(m.mailbox(ORG, "app").left, 0);
  assert.ok(!m.user().company.some((l) => l.status === "queued"), "what waits isn't shown early");
  const u = m.fromUser(["app"], { to: "app", subject: "hi", body: "how are you?" });
  assert.equal(m.user().sent[0].id, u);
  m.reply(ORG, "app", u, "well");
  assert.equal(m.user().inbox.length, 6, "an answer comes at once");
  assert.throws(() => m.reply(ORG, "app", u, "and more"), /isn't yours/, "one answer a letter");
  days(5);   // Monday
  assert.equal(m.user().inbox.length, 8);
  assert.equal(m.mailbox(ORG, "app").left, 3);
  assert.ok(ids(m.user().inbox).includes(sent[6]));
  m.setCap(0);
  m.send(ORG, "app", L());
  assert.equal(m.user().waiting, 1);
  m.setCap(3);
  assert.equal(m.user().waiting, 0);
  for (const bad of [-1, 1.5, "5", null, 101]) assert.throws(() => m.setCap(bad), /whole number/);
});

test("a Conductor answers, or folds several into one", () => {
  const { m } = rig(), [a, b, c] = [1, 2, 3].map(() => m.send(ORG, "game", L({ tickets: ["T-1"] })));
  const r = m.reply(ORG, "art", a, "no");
  assert.deepEqual(ids(m.mailbox(ORG, "game").waiting), [r]);
  assert.throws(() => m.fold(ORG, "art", [b, b], "s", "t"), /two/);
  assert.throws(() => m.fold(ORG, "art", [a, b], "s", "t"), /isn't yours/);
  const f = m.fold(ORG, "art", [b, c], "both", "they ask");
  assert.deepEqual(ids(m.user().inbox), [f]);
  assert.deepEqual(m.user().inbox[0].tickets, ["T-1"]);
  assert.deepEqual(m.mailbox(ORG, "art").waiting, []);
  assert.throws(() => m.forward(ORG, "game", r, ""), /sent up/, "an answer isn't sent on");
});

test("read, unread, and the user's answer, kept in the thread", () => {
  const { m } = rig(), a = m.send(ORG, "app", L());
  assert.equal(m.user().unread, 1);
  const u = m.fromUser([], { re: a, body: "yes" });
  assert.equal(m.user().unread, 0);
  const [w] = m.mailbox(ORG, "app").waiting;
  assert.deepEqual([w.id, w.thread, w.from], [u, a, null]);
  assert.throws(() => m.fromUser([], { re: u, body: "x" }), /inbox/);
  assert.throws(() => m.fromUser(["app"], { to: "nobody", subject: "s", body: "b" }), /channel/);
  assert.throws(() => m.send(ORG, "app", L({ body: " " })), /words/);
  assert.throws(() => m.send(ORG, "app", L({ tickets: ["x"] })), /Tickets/);
});

test("over HTTP: a lane by its key, the user by sign-in and only an admin", async (t) => {
  const f = (async (u: any, o: any) => {
    const p = new URL(u).pathname, name = /eudaimonia=(\w+)/.exec(o.headers.cookie ?? "")?.[1], key = o.headers["X-Redmine-Key"];
    if (p === "/api/company/log") return key === "old" ? Response.json({ daemons: ORG }) : key === "kg" ? Response.json({ you: "game", daemons: ORG }) : Response.json({}, { status: 403 });
    if (p === "/api/me") return Response.json({ account: name ? { id: name, name, kind: "person", admin: name === "boss" } : null });
    if (p === "/api/company") return Response.json({ fields: [] });
    return Response.json({ board: { lanes: [{ lane: "game", daemon: 1, daemonName: "BOOTROM" }] } });
  }) as typeof fetch;
  const eud = new Eudaimonia("http://e", f), store = new Store(":memory:"), dmail = new DMail(new Letters(":memory:"), laneOf("http://e", f));
  const s = makeServer({ store, eud, engine: new Engine(store, eud, async () => ""), dmail, web: join(import.meta.dirname, "../web"), signIn: 4741 }).listen(0, "127.0.0.1");
  await new Promise((r) => s.once("listening", r));
  t.after(() => s.close());
  const base = `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
  const call = async (h: Record<string, string>, b?: unknown) => {
    const r = await fetch(base + "/api/dmail", { method: b ? "POST" : "GET", headers: { "content-type": "application/json", ...h }, body: b ? JSON.stringify(b) : undefined });
    return { status: r.status, j: (await r.json()) as any };
  };
  const boss = { cookie: "eudaimonia=boss", origin: base }, lane = { "x-redmine-key": "kg" };
  assert.equal((await call({})).status, 401);
  assert.equal((await call({ cookie: "eudaimonia=ann" })).status, 403);
  assert.equal((await call({ "x-redmine-key": "nope" })).status, 403);
  assert.equal((await call({ "x-redmine-key": "old" })).status, 502, "a site without the log is said, not guessed at");
  assert.equal((await call(lane, { do: "send", ...L() })).status, 200);
  assert.equal((await call({ ...lane, ...boss }, { do: "cap", cap: 99 })).status, 400, "a key is only ever its lane");
  assert.equal((await call({ cookie: "eudaimonia=boss", origin: "http://evil.example" }, { do: "cap", cap: 1 })).status, 403);
  assert.equal((await call(boss, { do: "cap", cap: 1 })).j.cap, 1);
  assert.equal((await call(boss)).j.company.length, 1);
  assert.equal((await call(boss, { do: "send", to: "game", subject: "s", body: "b" })).j.sent.length, 1);
  assert.equal((await call(lane)).j.waiting.length, 1);
  for (const p of ["/dmail.html", "/dmail.js", "/dmail.css"]) assert.equal((await fetch(base + p)).status, 200);
});
