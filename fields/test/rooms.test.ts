// E-179: a chat with somebody from the contacts, by text. Every person here is made up, and nothing is sent.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fieldsCall } from "../../src/fields.ts";
import { type Book, book, NOBODY } from "../src/dmail/book.ts";
import { Engine, spokenTo } from "../src/engine.ts";
import { type Engineer, Eudaimonia } from "../src/eudaimonia.ts";
import { CommReader } from "../src/reader.ts";
import { type Door, Rooms } from "../src/rooms.ts";
import { makeServer } from "../src/server.ts";
import { Store } from "../src/store.ts";

const eng = (lane: string, name: string): Engineer => ({ lane, name, field: "Engineering", species: 1, presence: null, working: [], open: 0 });
const TEAM = [eng("game", "BOOTROM"), eng("ops", "UPTIME")];

/** RoverByte, made up: what it was asked to text, and what it gives back */
function rover() {
  const r = { texts: [] as any[], shut: [] as any[], back: {} as Record<string, any>, asked: [] as any[], went: true as boolean | null, no: null as null | { m: string; status: number } };
  const door: Door = {
    async roomSay(b) { if (r.no) throw Object.assign(new Error(r.no.m), { status: r.no.status }); r.texts.push(b); return { went: r.went }; },
    async roomClose(room, why) { if (r.no) throw new Error(r.no.m); r.shut.push([room, why]); return { ok: true }; },
    async roomsHeard(rooms) { if (r.no) throw new Error(r.no.m); r.asked.push(rooms); return { rooms: Object.fromEntries(Object.keys(rooms).map((id) => [id, r.back[id] ?? { open: true, why: "", lines: [] }])) }; },
  };
  return Object.assign(r, { door });
}
function rig(o: { file?: string; now?: () => number } = {}) {
  const store = new Store(o.file ?? ":memory:", o.now), heard: any[] = [], cookies: string[] = [], r = rover();
  const engine = new Engine(store, { roster: async (c) => { cookies.push(c); return TEAM; }, records: async (_l, c) => { cookies.push(c); return { working: [], next: [], waiting: [], done: [], history: [], mind: [] }; } },
    async (x) => { heard.push(x); return `I am ${x.name}.`; });
  const rooms = new Rooms(store, engine, r.door, () => {}, o.now), comm = store.makeRoom({ owner: "u", name: "Kim", members: ["ops"], entangled: false }, { card: "k", name: "Kim", daemons: ["UPTIME"] });
  const say = async (text: string) => { const m = store.add(comm.id, { kind: "person", id: "u", name: "Alex", species: null }, text); await rooms.say(comm, m.id, "Alex", text); };
  const told = () => store.read(comm.id).map((m) => `${m.from.kind === "notice" ? "*" : m.from.name}: ${m.text}`);
  return { store, rooms, comm, say, told, r, heard, cookies };
}
const line = (n: number, text: string) => ({ n, text, at: 0 });

test("what I say is texted, and what they text back is kept once", async () => {
  const x = rig();
  await x.rooms.tick();
  assert.deepEqual(x.r.asked, [], "nothing is asked while no chat is open");
  await x.say("are you in?");
  assert.deepEqual(x.r.texts, [{ room: x.comm.id, card: "k", who: "Alex", text: "are you in?", daemons: ["UPTIME"] }]);
  x.r.back[x.comm.id] = { open: true, why: "", lines: [line(1, "yes!"), line(2, "when?")] };
  await x.rooms.tick(); await x.rooms.tick(); await x.rooms.settled();
  assert.deepEqual(x.told(), ["Alex: are you in?", "Kim: yes!", "Kim: when?"]);
  assert.deepEqual(x.r.asked.at(-1), { [x.comm.id]: 2 }, "and Hermes is told they were taken");
  assert.equal(x.heard.length, 0, "no daemon was named, so none spoke");
});

test("a daemon speaks when named, by either of them, knowing only what a visitor could", async () => {
  const x = rig();
  await x.say("UPTIME, how is the site? Email ann@example.com about it");
  assert.deepEqual(x.r.texts.map((t) => [t.who, t.text]), [["Alex", "UPTIME, how is the site? Email ann@example.com about it"], ["UPTIME", "I am UPTIME."]]);
  x.r.back[x.comm.id] = { open: true, why: "", lines: [line(1, "uptime are you a robot")] };
  await x.rooms.tick(); await x.rooms.settled();
  assert.equal(x.r.texts.length, 3);
  assert.deepEqual([...new Set(x.cookies)], [""], "nobody's sign-in is used");
  assert.ok(x.heard.every((h) => h.how.includes("outside the project") && !h.how.includes("SUBJECT") && !h.how.includes("You are in a chat with the person who leads the project. ")));
  assert.equal(x.store.read(x.comm.id).some((m) => m.draft), false, "and no email is drafted");
});

test("who a line speaks to", () => {
  const to = (t: string) => spokenTo(t, TEAM).map((e) => e.name);
  for (const t of ["UPTIME?", "what about UPTIME.", "uptime, hi", "Hey Uptime how are you", "@uptime hm", "@ops hm"]) assert.deepEqual(to(t), ["UPTIME"], t);
  for (const t of ["our uptime is fine", "UPTIMES", "hello", "me@uptime.com"]) assert.deepEqual(to(t), [], t);
  assert.deepEqual(to("@all hi"), ["BOOTROM", "UPTIME"]);
});

test("what did not go is said, and nothing follows it", async () => {
  const x = rig();
  x.r.no = { m: "All messages out are switched off.", status: 409 };
  await x.say("UPTIME, hi");
  assert.deepEqual(x.told(), ["Alex: UPTIME, hi", "*: Not sent to Kim: All messages out are switched off."]);
  assert.deepEqual([x.store.room(x.comm.id)!.status, x.heard.length], ["new", 0]);
  x.r.no = null; x.r.went = null;
  await x.say("hi");
  assert.match(x.told().at(-1)!, /may not have reached Kim/);
  assert.equal(x.r.texts.length, 1, "and is not sent again");
  x.r.no = { m: "That chat is closed.", status: 410 };
  await x.say("hello?");
  assert.equal(x.store.room(x.comm.id)!.status, "closed");
});

test("it closes by me, by them, or after a quiet day", async () => {
  const mine = rig();
  await mine.say("hi");
  mine.r.no = { m: "away", status: 503 };
  await assert.rejects(mine.rooms.close(mine.comm));
  assert.equal(mine.store.room(mine.comm.id)!.status, "open", "they were not told, so it is still open");
  mine.r.no = null;
  await mine.rooms.close(mine.comm); await mine.rooms.close(mine.comm);
  assert.deepEqual([mine.r.shut, mine.told().at(-1)], [[[mine.comm.id, "closed"]], "*: You closed this chat."]);
  const theirs = rig();
  await theirs.say("hi");
  theirs.r.back[theirs.comm.id] = { open: false, why: "left", lines: [line(1, "UPTIME bye")] };
  await theirs.rooms.tick(); await theirs.rooms.settled();
  assert.deepEqual(theirs.told().slice(1), ["Kim: UPTIME bye", "*: Kim left this chat."]);
  let now = 1e12;
  const quiet = rig({ now: () => now });
  await quiet.say("hi");
  now += 23 * 3600_000; await quiet.rooms.tick(); await quiet.rooms.settled();
  assert.equal(quiet.r.shut.length, 0);
  now += 2 * 3600_000; await quiet.rooms.tick(); await quiet.rooms.settled();
  assert.deepEqual([quiet.r.shut, quiet.store.room(quiet.comm.id)!.status], [[[quiet.comm.id, "quiet"]], "closed"]);
  const unused = rig();
  await unused.rooms.close(unused.comm);
  assert.deepEqual([unused.r.shut, unused.store.room(unused.comm.id)!.status], [[], "closed"], "nobody was texted, so nobody is told");
});

test("a text half sent when FIELDS stopped is said; the site's readers never see such a chat", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "rooms-")), file = join(dir, "f.db"), x = rig({ file });
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  await x.say("hi");
  x.store.sending(x.store.read(x.comm.id)[0].id);
  for (let i = 0; i < 2; i++) new Rooms(x.store, { inRoom: async () => [] }, x.r.door);
  assert.equal(x.told().filter((l) => l.includes("may not have gone")).length, 1);
  const g = x.store.make({ owner: "u", name: "g", kind: "group", members: ["game"], entangled: false });
  x.store.add(g.id, { kind: "person", id: "u", name: "U", species: null }, "hi");
  const reader = new CommReader(file);
  assert.deepEqual([reader.all(), reader.one(x.comm.id)], [[g.id], null]);
});

test("only an admin begins one, with someone who may be texted", async (t) => {
  const x = rig(), book: Book = { ...NOBODY, texts: async () => ({ out: true, people: [{ id: "k", name: "Kim", shown: "…0101", may: true }, { id: "s", name: "Sam", shown: "…0102", may: false }],
    groups: [{ id: "b1", name: "The Band", people: ["Kim", "Sam"], last: 1, may: true }, { id: "o1", name: "Odd", people: ["Kim", "?"], last: 0, may: false }] }) };
  const eud = new Eudaimonia("http://e", (async (u: any, o: any) => {
    const p = new URL(u).pathname, who = /eudaimonia=(\w+)/.exec(o.headers.cookie ?? "")?.[1];
    if (p === "/api/me") return Response.json({ account: who ? { id: who, name: who, kind: "person", admin: who === "ann" } : null });
    if (p === "/api/board") return Response.json({ board: { lanes: [{ lane: "ops", daemon: 1, daemonName: "UPTIME" }] } });
    return Response.json({}, { status: 403 });
  }) as typeof fetch);
  const engine = new Engine(x.store, eud, async () => "ok"), s = makeServer({ store: x.store, eud, engine, rooms: x.rooms, contacts: book, web: ".", signIn: 1 }).listen(0, "127.0.0.1");
  await new Promise((r) => s.once("listening", r));
  t.after(() => s.close());
  const base = `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
  const call = async (who: string, path: string, b?: unknown) => { const r = await fetch(base + path, { method: b ? "POST" : "GET", body: b ? JSON.stringify(b) : undefined, headers: { cookie: `eudaimonia=${who}`, ...(b ? { origin: base, "content-type": "application/json" } : {}) } }); return { status: r.status, j: await r.json() as any }; };
  assert.equal((await call("bob", "/api/comms/people")).status, 403);
  assert.equal((await call("bob", "/api/comms", { person: "k" })).status, 403);
  assert.equal((await call("ann", "/api/comms/people")).j.people.length, 2);
  for (const person of ["s", "nobody"]) assert.equal((await call("ann", "/api/comms", { person })).status, 409, person);
  const { comm } = (await call("ann", "/api/comms", { person: "k", members: ["ops"] })).j;
  assert.deepEqual([comm.kind, comm.name, comm.room], ["people", "Kim · UPTIME", { name: "Kim", status: "new" }]);
  assert.ok(!JSON.stringify((await call("ann", "/api/comms")).j).includes("0101"), "no number is in the list");
  assert.equal(x.r.texts.length, 0, "beginning one texts nobody");
  assert.equal((await call("ann", `/api/comms/${comm.id}/messages`, { text: "hi" })).status, 202);
  await x.rooms.settled();
  assert.deepEqual(x.r.texts.map((q) => [q.who, q.text]), [["ann", "hi"]]);
  assert.deepEqual((await call("ann", `/api/comms/${comm.id}/messages`)).j.room, { name: "Kim", status: "open" });
  for (const p of ["messages", "close"]) assert.equal((await call("bob", `/api/comms/${comm.id}/${p}`, { text: "hi" })).status, 404, p);
  for (const group of ["o1", "nobody"]) assert.equal((await call("ann", "/api/comms", { group })).status, 409, group);
  assert.equal((await call("bob", "/api/comms", { group: "b1" })).status, 403);
  const band = (await call("ann", "/api/comms", { group: "b1" })).j.comm;
  assert.deepEqual([band.name, x.store.room(band.id)!.card], ["The Band", "group:b1"]);
  const other = (await call("ann", "/api/comms", { members: ["ops"] })).j.comm;
  assert.equal((await call("ann", `/api/comms/${other.id}/close`, {})).status, 404);
  assert.equal((await call("ann", `/api/comms/${comm.id}/close`, {})).j.comm.room.status, "closed");
  assert.equal((await call("ann", `/api/comms/${comm.id}/messages`, { text: "hi" })).status, 409);
  await assert.rejects(NOBODY.texts());
});

test("a group text: everyone in it by name, and STOP from any of them", async () => {
  const x = rig(), comm = x.store.makeRoom({ owner: "u", name: "The Band", members: [], entangled: false }, { card: "group:b1", name: "The Band", daemons: [] });
  const m = x.store.add(comm.id, { kind: "person", id: "u", name: "Alex", species: null }, "hi");
  await x.rooms.say(comm, m.id, "Alex", "hi");
  assert.deepEqual(x.r.texts, [{ room: comm.id, group: "b1", who: "Alex", text: "hi", daemons: [] }]);
  x.r.back[comm.id] = { open: false, why: "left", by: "Sam", lines: [{ ...line(1, "yes"), who: "Kim" }, { ...line(2, "no"), who: "Sam" }] };
  await x.rooms.tick(); await x.rooms.settled();
  assert.deepEqual(x.store.read(comm.id).map((q) => `${q.from.name}: ${q.text}`), ["Alex: hi", "Kim: yes", "Sam: no", "FIELDS: Sam texted STOP, so this chat is closed."]);
});

test("the contacts are still offered when the groups can't be read", async () => {
  const people = { view: async () => ({ out: true, people: [{ id: "k", name: "Kim", own: false, start: true, in: true, ways: [{ way: "text", shown: "…0101" }] }], groups: [] }), roomGroups: async () => { throw new Error("not now"); } };
  const got = await book("", people as never).texts();
  assert.deepEqual([got.people.length, got.groups, typeof got.groupsWhy], [1, [], "string"]);
});

test("the site carries these calls, and no others like them", () => {
  const id = "00000000-0000-4000-8000-00000000000a", q = new URLSearchParams();
  assert.equal(fieldsCall("GET", "/fields/api/comms/people", q), "/api/comms/people");
  assert.equal(fieldsCall("POST", `/fields/api/comms/${id}/close`, q), `/api/comms/${id}/close`);
  for (const [m, p] of [["POST", "/fields/api/comms/people"], ["GET", `/fields/api/comms/${id}/close`], ["POST", "/fields/rooms/say"]]) assert.equal(fieldsCall(m, p, q), null, p);
});
