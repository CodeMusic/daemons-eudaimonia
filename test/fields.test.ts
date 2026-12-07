import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { test } from "node:test";
import { chosen, cleaned, Engine, facts, named, where, whole } from "../src/engine.ts";
import { type Engineer, Eudaimonia, type Records } from "../src/eudaimonia.ts";
import { hubSay, type Say } from "../src/hub.ts";
import { makeServer } from "../src/server.ts";
import { Store } from "../src/store.ts";

const eng = (lane: string, name: string, field = "Worlds"): Engineer => ({ lane, name, field, species: 1, presence: null, working: [], open: 0 });
const R: Records = { working: [{ id: "T-1", title: "a door", status: "In progress" }], next: [], waiting: [], done: [], history: [], mind: [] };
const TEAM = [eng("game", "BOOTROM"), eng("art", "ARTSAI"), eng("pi-zero", "ROVERSEER", "Companions")];
const rig = (say: Say, team = TEAM) => {
  const store = new Store(":memory:");
  return { store, engine: new Engine(store, { roster: async () => team, records: async () => R }, say) };
};
const group = (s: Store, members = ["game", "art"]) => s.make({ owner: "u", name: "g", kind: members.length > 1 ? "group" : "direct", members, entangled: false });
const tell = async (r: ReturnType<typeof rig>, c: ReturnType<typeof group>, text: string) => {
  r.store.add(c.id, { kind: "person", id: "u", name: "U", species: null }, text);
  await r.engine.turn(c, text, "k");
  return r.store.read(c.id).slice(1);
};

test("a comm is its owner's alone; direct and unified are made once", () => {
  const s = new Store(":memory:"), a = group(s, ["game"]);
  assert.equal(group(s, ["game"]).id, a.id);
  assert.equal(s.of(a.id, "other"), null);
  const u = { owner: "u", name: "Unified Field", kind: "unified" as const, members: [], entangled: true };
  assert.equal(s.make(u).id, s.make(u).id);
  s.add(a.id, { kind: "person", id: "u", name: "U", species: null }, "hi");
  assert.equal(s.list("u")[0].kind, "unified");
});

test("@ picks by daemon or lane, @all everyone, an email nobody", () => {
  assert.equal(named("@all hi", TEAM), "all");
  assert.deepEqual((named("ask @bootrom and @pi-zero.", TEAM) as Engineer[]).map((e) => e.lane), ["game", "pi-zero"]);
  assert.deepEqual(named("me@game.com", TEAM), []);
  assert.deepEqual(chosen("Art, game", TEAM).map((e) => e.lane), ["art", "game"]);
  assert.equal(chosen("ROVERSEER", TEAM)[0].lane, "pi-zero");
});

test("a 1:1 answers, citing its own tickets", async () => {
  const r = rig(async () => "I have *T-1*, says the demon."), [m] = await tell(r, group(r.store, ["game"]), "what's up?");
  assert.equal(m.from.name, "BOOTROM");
  assert.equal(m.text, "I have T-1, says the daemon.");
  assert.deepEqual(m.cites, ["T-1"]);
});

test("another lane's ticket is never claimed: asked again, then not said", async () => {
  const again = rig(async (o) => (o.about.includes("conversation so far") ? "I have T-999." : "I have T-1."));
  assert.equal((await tell(again, group(again.store, ["game"]), "hm?"))[0].text, "I have T-1.");
  const never = rig(async () => "I have T-999.");
  assert.doesNotMatch((await tell(never, group(never.store, ["game"]), "hm?"))[0].text, /T-999/);
});

test("@all: none hears another's answer to the same question", async () => {
  const heard: string[] = [], r = rig(async (o) => { heard.push(o.about); return `words of ${o.name}`; });
  await tell(r, group(r.store), "@all hm?");
  assert.equal(heard.length, 2);
  assert.doesNotMatch(heard[1], /words of/);
});

test("a group: the one chosen answers and a second adds a line", async () => {
  const r = rig(async (o) => (o.how.startsWith("Do not answer") ? "art, game" : `from ${o.name}`));
  assert.deepEqual((await tell(r, group(r.store), "hm")).map((m) => m.from.id), ["art", "game"]);
});

test("the chooser failing falls to whoever spoke last", async () => {
  const r = rig(async (o) => { if (o.how.startsWith("Do not answer")) throw new Error("x"); return "ok"; }), c = group(r.store);
  await tell(r, c, "@art hi");
  assert.equal((await tell(r, c, "and?")).at(-1)!.from.id, "art");
});

test("@all over four: those with nothing to say pass", async () => {
  const team = [..."abcde"].map((l) => eng(l, l.toUpperCase()));
  const r = rig(async (o) => (o.name === "B" ? "I do." : "PASS."), team);
  assert.deepEqual((await tell(r, group(r.store, [..."abcde"]), "@all who?")).map((m) => m.from.id), ["b"]);
});

test("the hub down is said as a notice, and the comm is free again", async () => {
  const r = rig(hubSay(null)), c = group(r.store, ["game"]), [m] = await tell(r, c, "hi");
  assert.equal(m.from.kind, "notice");
  assert.match(m.text, /BOOTROM can't answer/);
  assert.equal(r.engine.thinking(c.id), null);
});

test("away is told plainly, records are bounded, markdown goes", () => {
  assert.match(where({ state: "offline", seen: null }), /NOT at your keyboard/);
  const big = { ...R, working: Array(60).fill({ id: "T-1", title: "x".repeat(500), status: "s" }) };
  assert.ok(facts(TEAM[0], big, ["g"]).length <= 5000);
  assert.equal(cleaned("**a** demons"), "a daemons");
});

test("a question longer than the hub takes still reaches it whole", async () => {
  let sent: any;
  const f = (async (_: string, o: any) => { sent = JSON.parse(o.body); return Response.json({ answer: "ok" }); }) as unknown as typeof fetch;
  await hubSay({ url: "http://h", key: "k" }, f)({ species: 1, name: "N", how: "h", about: "a".repeat(9000), ask: "q".repeat(3000) + "END", tokens: 9 });
  assert.ok(sent.about.length <= 8000 && sent.about.endsWith("END") && sent.ask.length <= 600);
});

test("over HTTP: sign-in, owners, other sites, Fields apart", async (t) => {
  const eud = new Eudaimonia("http://e", (async (u: any, o: any) => {
    const p = new URL(u).pathname, name = /eudaimonia=(\w+)/.exec(o.headers.cookie ?? "")?.[1];
    if (p === "/api/me") return Response.json({ account: name ? { id: name, name, kind: "person" } : null, limited: name === "first" });
    if (p === "/api/company") return Response.json({ fields: [{ name: "Worlds", lanes: ["game"] }, { name: "Companions", lanes: ["app"] }] });
    if (p === "/api/board") return Response.json({ board: { lanes: [{ lane: "game", daemon: 1, daemonName: "BOOTROM" }, { lane: "app", daemon: 2, daemonName: "CUB" }, { lane: "body", daemon: null }] } });
    return Response.json({ lane: { mind: [{ words: "held" }] } });
  }) as typeof fetch);
  const store = new Store(":memory:"), engine = new Engine(store, eud, async () => "hello");
  const s = makeServer({ store, eud, engine, web: join(import.meta.dirname, "../web"), signIn: 4741 }).listen(0, "127.0.0.1");
  await new Promise((r) => s.once("listening", r));
  t.after(() => s.close());
  const base = `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
  const call = async (who: string, method: string, path: string, b?: unknown, origin = base) => {
    const r = await fetch(base + path, { method, headers: { ...(who ? { cookie: `eudaimonia=${who}` } : {}), origin, "content-type": "application/json" }, body: b ? JSON.stringify(b) : undefined });
    return { status: r.status, j: (await r.json().catch(() => ({}))) as any };
  };
  assert.equal((await call("", "GET", "/api/comms")).status, 401);
  assert.equal((await call("first", "GET", "/api/comms")).status, 401);
  assert.equal((await call("ann", "POST", "/api/comms", { members: ["game"] }, "http://evil.example")).status, 403);
  assert.equal((await call("ann", "POST", "/api/comms", { members: ["body"] })).status, 400);
  assert.equal((await call("ann", "POST", "/api/comms", { members: ["game", "app"] })).status, 400);
  assert.equal((await call("ann", "POST", "/api/comms", { members: ["game", "app"], entangled: true })).j.comm.entangled, true);
  const { comm } = (await call("ann", "POST", "/api/comms", { members: ["game"] })).j;
  assert.equal((await call("bob", "GET", `/api/comms/${comm.id}/messages`)).status, 404);
  assert.equal((await call("ann", "POST", `/api/comms/${comm.id}/messages`, { text: "hi" })).status, 202);
  let got: any;
  for (let i = 0; i < 50 && got?.messages?.length !== 2; i++) { await new Promise((r) => setTimeout(r, 10)); got = (await call("ann", "GET", `/api/comms/${comm.id}/messages`)).j; }
  assert.deepEqual(got.messages.map((m: any) => m.text), ["hi", "hello"]);
  assert.equal((await eud.records("game", "ann")).mind[0], "held");
  assert.equal((await fetch(base + "/")).status, 200);
  assert.equal((await fetch(base + "/..%2fpackage.json")).status, 404);
});

test("a reply cut short ends on a whole sentence", () => {
  assert.equal(whole("One thing here. Then anoth"), "One thing here.");
  assert.equal(whole("All of it."), "All of it.");
});

test("a long comm: its older talk is folded once, and still heard", async () => {
  const heard: string[] = [], r = rig(async (o) => { if (o.ask.startsWith("Write the summary")) return "U likes blue doors."; heard.push(o.about); return "ok."; });
  const c = group(r.store, ["game"]);
  for (let i = 0; i < 12; i++) { await tell(r, c, `line ${i}`); await new Promise((f) => setImmediate(f)); }
  const s = r.store.summary(c.id);
  assert.equal(s.text, "U likes blue doors.");
  assert.ok(r.store.read(c.id).filter((m) => m.id > s.upto).length >= 12);   // what is still heard whole is not folded
  await tell(r, c, "and now?");
  assert.match(heard.at(-1)!, /blue doors[\s\S]*and now\?/);
  assert.ok(heard.at(-1)!.length < 8000);
});

test("a fold that fails leaves the comm as it was", async () => {
  const r = rig(async (o) => { if (o.ask.startsWith("Write the summary")) throw new Error("x"); return "ok."; }), c = group(r.store, ["game"]);
  for (let i = 0; i < 13; i++) await tell(r, c, `line ${i}`);
  await r.engine.remember(c, "k");
  assert.deepEqual(r.store.summary(c.id), { upto: 0, text: "" });
});

test("a role is the company log's: told to its daemon, and @conductor finds it", () => {
  const lead = { ...TEAM[1], role: "resolution-conductor", navigator: "ANN" };
  assert.match(facts(lead, R, ["g"]), /Your role in the company is resolution conductor: say so when asked your role\. The Navigator of every Field is ANN/);
  assert.deepEqual((named("@conductor?", [TEAM[0], lead]) as Engineer[]).map((e) => e.lane), ["art"]);
});

test("E-78: a host is a visitor; an observer reads and changes nothing", async (t) => {
  const eud = new Eudaimonia("http://eud", (async (u: string, o: RequestInit) => {
    const p = new URL(u).pathname, level = /eudaimonia=(\w+)/.exec(String((o.headers as Record<string, string>).cookie ?? ""))?.[1];
    if (p === "/api/me") return Response.json({ account: level ? { id: level, name: level, kind: "person", admin: false, level, host: level === "host" } : null });
    if (p === "/api/board") return Response.json({ board: { lanes: [] } });
    return new Response("", { status: 403 });
  }) as typeof fetch), store = new Store(":memory:");
  const s = makeServer({ store, eud, engine: rig(async () => "x").engine, web: join(import.meta.dirname, "../web"), signIn: 4741 }).listen(0, "127.0.0.1");
  t.after(() => { s.closeAllConnections(); s.close(); });
  await new Promise((r) => s.once("listening", r));
  const at = `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
  const go = (level: string, path: string, body?: unknown) => fetch(at + path, { method: body ? "POST" : "GET", body: body ? JSON.stringify(body) : undefined, headers: { cookie: `eudaimonia=${level}`, origin: at, "content-type": "application/json" } });
  assert.equal((await go("host", "/api/comms")).status, 401);
  assert.deepEqual(await (await go("observer", "/api/comms")).json(), { comms: [] });   // not even its own first one is made
  const c = store.make({ owner: "observer", name: "old", kind: "direct", members: ["game"], entangled: false });
  for (const p of ["/api/comms", `/api/comms/${c.id}/messages`, `/api/comms/${c.id}/drafts/1`]) assert.equal((await go("observer", p, { text: "x", members: ["game"] })).status, 403, p);
  assert.equal((await go("observer", `/api/comms/${c.id}/messages`)).status, 200);   // from when they wrote
  assert.equal((await go("contributor", `/api/comms/${c.id}/messages`)).status, 404);   // never anyone else's
  assert.equal((await (await go("contributor", "/api/comms")).json() as any).comms.length, 1);
});
