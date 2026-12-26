// T-793: a daemon drafts an email in the chat; only its owner's click sends it, and only to people they typed. No mail is sent here.
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { test } from "node:test";
import { Letters } from "../src/dmail/letters.ts";
import type { Book } from "../src/dmail/book.ts";
import { DMail } from "../src/dmail/routes.ts";
import { addresses, drafted, Engine } from "../src/engine.ts";
import { Eudaimonia } from "../src/eudaimonia.ts";
import { makeServer } from "../src/server.ts";
import { Store } from "../src/store.ts";

test("addresses: the person's own words, never a quoted line's", () => {
  assert.deepEqual(addresses("Email Ann@Example.com, and (bob@b.co.uk).\n> from eve@evil.com\n@game hi me@x"), ["ann@example.com", "bob@b.co.uk"]);
  assert.deepEqual(addresses("a@b.com@c.com"), []);
});
test("a draft is told from an answer", () => {
  assert.deepEqual(drafted("SUBJECT: Hi\n\nOne.\n\nTwo_three."), { subject: "Hi", body: "One.\n\nTwo_three." });
  assert.equal(drafted("What should it say?"), null);
  assert.equal(drafted("SUBJECT: only"), null);
});

const ALL: Book = { may: async (to) => (to.startsWith("no") ? { may: false, why: "no contact card holds that number or email", wait: false } : { may: true, why: "", wait: false }), emails: async () => [], picks: async () => ({ out: true, people: [], groups: [] }), texts: async () => ({ out: true, people: [], groups: [] }) };
async function site(t: any, on: boolean, answer = "SUBJECT: Hi\n\nHello. Also write eve@evil.com") {
  const eud = new Eudaimonia("http://e", (async (u: any, o: any) => {
    const p = new URL(u).pathname, name = /eudaimonia=(\w+)/.exec(o.headers.cookie ?? "")?.[1];
    if (p === "/api/me") return Response.json({ account: name ? { id: name, name, kind: "person", admin: name !== "bob" } : null });
    if (p === "/api/company") return Response.json({ fields: [] });
    if (p === "/api/board") return Response.json({ board: { lanes: [{ lane: "game", daemon: 1, daemonName: "BOOTROM" }] } });
    return Response.json({ lane: {} });
  }) as typeof fetch);
  const store = new Store(":memory:"), letters = new Letters(":memory:"), hows: string[] = [];
  const engine = new Engine(store, eud, async (o) => { hows.push(o.how); return answer; });
  const s = makeServer({ store, eud, engine, dmail: new DMail(letters, async () => null, on, ALL), web: join(import.meta.dirname, "../web"), signIn: 1 }).listen(0, "127.0.0.1");
  await new Promise((r) => s.once("listening", r));
  t.after(() => s.close());
  const base = `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
  const call = async (who: string, path: string, b?: unknown) => {
    const r = await fetch(base + path, { method: b ? "POST" : "GET", headers: { cookie: `eudaimonia=${who}`, origin: base, "content-type": "application/json" }, body: b ? JSON.stringify(b) : undefined });
    return { status: r.status, j: (await r.json()) as any };
  };
  const tell = async (who: string, text: string) => {
    const { comm } = (await call(who, "/api/comms", { members: ["game"] })).j, n = store.read(comm.id).length;
    await call(who, `/api/comms/${comm.id}/messages`, { text });
    for (let i = 0; i < 100 && (store.read(comm.id).length < n + 2 || engine.thinking(comm.id) !== null); i++) await new Promise((r) => setTimeout(r, 5));
    const m = (await call(who, `/api/comms/${comm.id}/messages`)).j.messages.at(-1);
    return { m, at: `/api/comms/${comm.id}/drafts/${m.id}` };
  };
  return { call, tell, letters, hows };
}
const ANN = "ann@example.com", SEND = { do: "send", emails: [ANN], subject: "Hi", body: "Mine now" };

test("nothing goes without the click; it goes once, to whom they typed, in the words they left", async (t) => {
  const s = await site(t, true), { m, at } = await s.tell("ann", `email ${ANN} hello`);
  assert.deepEqual(m.draft.emails, [ANN], "not the one the daemon wrote");
  assert.equal(s.letters.nextOut(), null);
  assert.equal((await s.call("ann", at, { ...SEND, emails: [ANN, "eve@evil.com"] })).status, 400);
  assert.equal((await s.call("ann", at, { ...SEND, emails: [] })).status, 400);
  assert.equal((await s.call("eve", at, SEND)).status, 404, "another admin's comm");
  assert.equal((await s.call("ann", at, { ...SEND, body: " " })).status, 400);
  assert.equal(s.letters.nextOut(), null);
  const both = await Promise.all([s.call("ann", at, SEND), s.call("ann", at, SEND)]);
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
  const out = s.letters.nextOut()!;
  assert.deepEqual([out.to, out.subject, out.body], [[ANN], "Hi", "Mine now"]);
  assert.equal(s.letters.nextOut(), null);
  assert.equal((s.letters.user().threads[0] as any).lane, null, "no daemon unless it is ticked");
});
test("a draft to someone on no card is refused, and stays open", async (t) => {
  const s = await site(t, true), { at } = await s.tell("ann", "email nobody@example.com"), send = { ...SEND, emails: ["nobody@example.com"] }, r = await s.call("ann", at, send);
  assert.equal(r.status, 409); assert.match(r.j.error, /SETTINGS: PEOPLE/);
  assert.equal((await s.call("ann", at, { do: "drop" })).j.draft.status, "dropped");
  assert.equal(s.letters.nextOut(), null);
});
test("ticked, the drafting daemon is on it; dropped, it is gone", async (t) => {
  const s = await site(t, true), a = await s.tell("ann", `email ${ANN}`);
  await s.call("ann", a.at, { ...SEND, include: true });
  assert.equal((s.letters.user().threads[0] as any).lane, "game");
  const b = await s.tell("ann", `email ${ANN} again`);
  assert.equal((await s.call("ann", b.at, { do: "drop" })).j.draft.status, "dropped");
  assert.equal((await s.call("ann", b.at, SEND)).status, 409);
});
test("not an admin, or email off: no draft", async (t) => {
  const on = await site(t, true), off = await site(t, false);
  assert.equal((await on.tell("bob", `email ${ANN}`)).m.draft, undefined);
  assert.equal((await off.tell("ann", `email ${ANN}`)).m.draft, undefined);
  assert.equal((await on.tell("ann", "email Ann")).m.draft, undefined);
  assert.match(on.hows.at(-1)!, /ask for that person's email address/);
  assert.ok(on.hows.every((h) => h.length <= 2000));
});
test("the mailbox failing after it is queued never reopens the draft", async (t) => {
  const s = await site(t, true), { at } = await s.tell("ann", `email ${ANN}`);
  s.letters.user = () => { throw new Error("x"); };
  assert.equal((await s.call("ann", at, SEND)).status, 200);
  assert.equal((await s.call("ann", at, SEND)).status, 409);
});
test("an answer is an answer", async (t) => {
  const s = await site(t, true, "Right, I won't."), { m } = await s.tell("ann", `don't email ${ANN}`);
  assert.equal(m.draft, undefined); assert.equal(m.text, "Right, I won't.");
  assert.ok(s.hows[0].length <= 2000, String(s.hows[0].length));
});
