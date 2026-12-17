// T-662: THE COPILOT -- a person's conversation with one daemon about a ticket or a project, thought by the hub (faked here)
// with the conversation's last turns, kept in that person's own private PRAXIS space, never shown to anyone else.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { px, type Db } from "../src/praxis.ts";
import { Copilot, hubSay, titleOf, type Say } from "../src/copilot.ts";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { makeServer } from "../src/server.ts";
import type { Detail } from "../src/redmine.ts";
import type { Corpus } from "../src/tiiny.ts";

const fresh = () => new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia" });
const servers: Server[] = [];
after(() => { for (const s of servers) { s.close(); s.closeAllConnections(); } });

const DETAIL: Detail = { id: "T-662", project: "daemons", title: "THE COPILOT", status: "In progress", lane: "ops", order: 1, updated: "",
                         closed: null, description: "A chat with one daemon.", fields: [], notes: [{ at: "", by: "ops", text: "the hub thinks" }] };
const CORPUS: Corpus = [{ id: "T-1", title: "Ferry", status: "Backlog", closed: false, description: "", notes: [] },
                        { id: "T-2", title: "Cave", status: "Done", closed: true, description: "", notes: [] }];
const tickets = {
  board: async () => { throw new Error("unused"); }, lane: async () => null, forget: () => {},
  ticket: async (id: string) => (id === "T-662" ? DETAIL : null),
  corpus: async (p: string) => (p === "daemons" ? CORPUS : null),
};
function fakeHub(answer = "Hello, I am here.") {
  const asked: Parameters<Say>[0][] = [];
  const say: Say = async (b) => { asked.push(b); return { answer: `${answer} (${asked.length}) @someone, a demon`, provider: "tiiny:fake" }; };
  return { say, asked };
}

test("a conversation: begun about a ticket, carried on with its turns, kept in the person's own HOME space", async () => {
  const p = fresh(), { say, asked } = fakeHub();
  let changed = 0;
  const c = new Copilot(p, { say, tickets, changed: () => changed++ });
  const first = await c.say("chris", { species: 7, nickname: "Sparky", context: { kind: "ticket", id: "T-662" }, text: "What is this ticket?" });
  assert.match(first.reply, /Hello, I am here\. \(1\)/);
  assert.doesNotMatch(first.reply, /@someone/, "no @-mention");
  assert.match(first.reply, /a daemon/, "the house's word");
  assert.equal(first.by, "tiiny:fake");
  assert.equal(asked[0].species, 7);
  assert.match(asked[0].how, /You are Sparky, a copilot to chris/);
  assert.match(asked[0].about, /THE TICKET T-662 \(In progress, lane ops\): THE COPILOT[\s\S]*A note by ops: the hub thinks/);
  assert.deepEqual(asked[0].history, []);

  const second = await c.say("chris", { talk: first.talk, context: { kind: "ticket", id: "ignored" }, text: "And then?" });
  assert.equal(second.talk, first.talk);
  assert.equal(asked[1].species, 7, "the conversation's own daemon");
  assert.deepEqual(asked[1].history, [{ said: "What is this ticket?", answer: first.reply }]);

  const s = p.spaces().find((x) => x.title === titleOf("chris"))!;
  assert.equal(s.reach, "home");
  assert.deepEqual(c.ids(), [s.id]);
  const t = c.talk("chris", first.talk)!;
  assert.deepEqual(t.lines.map((l) => l.who), ["you", "daemon", "you", "daemon"]);
  assert.equal(t.talk.context, "ticket:T-662");
  assert.equal(t.talk.nickname, "Sparky");
  assert.deepEqual(c.talks("chris", "ticket:T-662").map((x) => x.id), [first.talk]);
  assert.deepEqual(c.talks("chris", "project:daemons"), []);
  assert.equal(c.talk("someone", first.talk), null, "never anyone else's");
  assert.deepEqual(c.talks("someone"), []);
  await assert.rejects(c.say("someone", { talk: first.talk, context: { kind: "ticket", id: "T-662" }, text: "hi" }), /No such conversation/);
  assert.equal(changed, 2);
});

test("the context: a project's open tickets, or the page's own words for what PRAXIS does not hold", async () => {
  const c = new Copilot(fresh(), { say: fakeHub().say, tickets });
  assert.match((await c.facts({ kind: "project", id: "daemons", title: "DAEMONS" })).about, /1 open tickets, 1 closed[\s\S]*T-1 \[Backlog\] Ferry/);
  const inline = await c.facts({ kind: "issue", id: "42", title: "A ticket elsewhere", text: "its words" });
  assert.equal(inline.key, "issue:42");
  assert.match(inline.about, /THE TICKET: A ticket elsewhere\nits words/);
  await assert.rejects(c.facts({ kind: "issue", id: "43" }), /sent no words/);
  await assert.rejects(c.facts({ kind: "ticket", id: "bad id!" }), /not a project or a ticket/);
});

test("nothing kept when the daemon does not answer; no hub, no talk", async () => {
  const p = fresh();
  const c = new Copilot(p, { say: async () => ({ error: "No thinker in the house answered." }), tickets });
  await assert.rejects(c.say("chris", { species: 7, context: { kind: "ticket", id: "T-662" }, text: "hi" }), /did not answer \(No thinker/);
  assert.deepEqual(c.talks("chris"), []);
  assert.deepEqual(p.spaces(), [], "not even a space");
  await assert.rejects(new Copilot(p, { say: null, tickets }).say("chris", { species: 7, context: { kind: "ticket", id: "T-662" }, text: "hi" }), /no hub/);
  await assert.rejects(c.say("chris", { species: 0, context: { kind: "ticket", id: "T-662" }, text: "hi" }), /by its number/);
  await assert.rejects(c.say("chris", { species: 7, context: { kind: "ticket", id: "T-662" }, text: "  " }), /Say something/);
});

test("hubSay: the hub's /api/ai/say with this site's key", async () => {
  let seen: { url: string; auth: string; body: { species: number; history: unknown[] } } | null = null;
  const f = (async (u: string, init: RequestInit) => {
    seen = { url: u, auth: (init.headers as Record<string, string>).authorization, body: JSON.parse(String(init.body)) };
    return new Response(JSON.stringify({ answer: "hi", provider: "tiiny:q" }));
  }) as unknown as typeof fetch;
  const say = hubSay({ url: "http://hub", key: "k" }, f)!;
  assert.deepEqual(await say({ species: 3, how: "h", about: "a", ask: "q", tokens: 10, history: [] }), { answer: "hi", provider: "tiiny:q" });
  assert.equal(seen!.url, "http://hub/api/ai/say");
  assert.equal(seen!.auth, "Bearer k");
  assert.equal(hubSay(null), null);
  const down = hubSay({ url: "http://hub", key: "k" }, (async () => new Response("{}", { status: 500 })) as unknown as typeof fetch)!;
  assert.deepEqual(await down({ species: 3, how: "h", about: "a", ask: "q", tokens: 10, history: [] }), { error: "the hub said 500" });
});

test("the API: a signed-in person's own conversations; never a lane's key, never a stranger", async () => {
  const dir = mkdtempSync(join(tmpdir(), "eud-copilot-"));
  writeFileSync(join(dir, "cards.json"), JSON.stringify({ type_colours: {}, cards: {} }));
  const accounts = new Accounts(null, 1 << 10);
  await accounts.open();
  const admin = accounts.byName("admin")!;
  delete admin.mustChange; delete admin.firstPassword;
  const agent = await accounts.make(admin, "game", "agent");
  const zoe = await accounts.make(admin, "zoe", "person");
  delete accounts.byName("zoe")!.mustChange;
  const copilot = new Copilot(fresh(), { say: fakeHub().say, tickets });
  const server = makeServer({ accounts, avatars: new Avatars(join(dir, "cards.json"), dir), web: join(import.meta.dirname, "..", "web"),
                              log: () => {}, copilot });
  servers.push(server);
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const signIn = async (name: string, password: string) => {
    const r = await fetch(base + "/api/signin", { method: "POST", headers: { "content-type": "application/json", origin: base }, body: JSON.stringify({ name, password }) });
    assert.equal(r.status, 200, await r.clone().text());
    return { cookie: r.headers.get("set-cookie")!.split(";")[0], origin: base, "content-type": "application/json" };
  };
  const A = await signIn("admin", "admin"), B = await signIn("zoe", zoe.secret);
  const said = await fetch(base + "/api/copilot/say", { method: "POST", headers: A,
    body: JSON.stringify({ species: 7, context: { kind: "project", id: "daemons", title: "DAEMONS" }, text: "What is open?" }) });
  assert.equal(said.status, 200, await said.clone().text());
  const { talk, reply } = await said.json();
  assert.match(reply, /Hello/);
  assert.equal((await (await fetch(base + "/api/copilot/talks?context=project:daemons", { headers: A })).json()).talks[0].id, talk);
  assert.equal((await (await fetch(`${base}/api/copilot/talks/${talk}`, { headers: A })).json()).lines.length, 2);
  assert.equal((await fetch(`${base}/api/copilot/talks/${talk}`, { headers: B })).status, 404, "not someone else's");
  assert.deepEqual((await (await fetch(base + "/api/copilot/talks", { headers: B })).json()).talks, []);
  assert.equal((await fetch(base + "/api/copilot/talks")).status, 401, "signed in only");
  assert.equal((await fetch(base + "/api/copilot/talks", { headers: { authorization: `Bearer ${agent.secret}` } })).status, 403, "a lane has no copilot");
  assert.equal((await fetch(base + "/api/copilot/say", { method: "POST", headers: A, body: JSON.stringify({ species: 7, text: "hi" }) })).status, 400);
});
