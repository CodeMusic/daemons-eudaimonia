// E-167: what a guest reads of FIELDS: nothing, until the person whose conversation it is and every daemon in it have opened
// it, and then only as far as all of them had read. No number, email, notice or name of a person is ever sent.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { DatabaseSync } from "node:sqlite";
import { CommReader } from "../fields/src/reader.ts";
import { type Comm, type From, Store } from "../fields/src/store.ts";
import { Accounts } from "../src/accounts.ts";
import { Agreed } from "../src/agreed.ts";
import { Avatars } from "../src/avatars.ts";
import { CommGuests } from "../src/comm_guests.ts";
import { Docs } from "../src/docs.ts";
import { Guest } from "../src/guest.ts";
import { px, type Db } from "../src/praxis.ts";
import { makeServer } from "../src/server.ts";

const PW = "a good long secret";
let site: Server, base = "", accounts: Accounts, root = "", file = "", db = "", store: Store, guest: Guest;
const cookies: Record<string, string> = {};
async function call(who: string | null, method: string, path: string, body?: unknown) {
  const key = who?.startsWith("key-") ? who : null;
  const r = await fetch(base + path, { method, redirect: "manual", headers: { Origin: base, ...(key ? { "x-redmine-key": key } : who ? { Cookie: `eudaimonia=${encodeURIComponent(cookies[who] ?? "")}` } : {}),
    ...(body === undefined ? {} : { "Content-Type": "application/json" }) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const s = await r.text(); let b: any = s; try { b = JSON.parse(s); } catch { /* a page */ }
  return { status: r.status, body: b, text: s };
}
const idOf = (n: string) => accounts.byName(n)!.id;
const daemon = (lane: string): From => ({ kind: "daemon", id: lane, name: lane.toUpperCase(), species: 1 });
const person = (n = "admin"): From => ({ kind: "person", id: idOf(n), name: n, species: null });
const comm = (name: string, members: string[], owner = "admin", kind: Comm["kind"] = "group") => store.make({ owner: idOf(owner), name, kind, members, entangled: false });
const say = (c: Comm, from: From, text: string, cites: string[] = []) => store.add(c.id, from, text, cites).id;
const open = (who: string, c: Comm | string, upto: number, read: unknown = true) => call(who, "POST", "/api/fields/guests", { id: typeof c === "string" ? c : c.id, read, upto });
const shut = (who: string, c: Comm) => call(who, "POST", "/api/fields/guests", { id: c.id, read: false });
const state = async (who: string, c: Comm) => (await call(who, "GET", `/api/fields/guests?id=${c.id}`)).body.guests;
const chats = async () => (await call("guest", "GET", "/api/workspace/chat")).body;
const find = async (name: string) => (await chats()).chats.find((c: any) => c.name === name);
const words = (c: any) => c?.messages.map((m: any) => [m.from, m.text]);

before(async () => {
  root = mkdtempSync(join(tmpdir(), "eud-cg-")); file = join(root, "agreed-guests.json"); db = join(root, "fields.db");
  writeFileSync(join(root, "cards.json"), JSON.stringify({ type_colours: {}, cards: {} }));
  accounts = new Accounts(null, 1 << 10); await accounts.open();
  cookies.admin = (await accounts.changePassword(accounts.byName("admin")!, "admin", PW)).session;
  for (const [n, level] of [["wren", "admin"], ["marigold", "contributor"]] as const) { await accounts.register(n, PW); accounts.approve(accounts.byName("admin")!, accounts.waiting()[0].id, level); cookies[n] = (await accounts.signIn(n, PW, false)).session; }
  guest = new Guest(null); guest.set({ on: true, areas: ["workspace"] }); await accounts.setGuest(accounts.byName("admin")!, true, "guest");
  store = new Store(db);
  site = makeServer({ accounts, guest, agreed: new Agreed(file), comms: new CommReader(db), avatars: new Avatars(join(root, "cards.json"), root), web: join(import.meta.dirname, "..", "web"), art: root,
    docs: new Docs(new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia" })), laneOf: async (k: string) => (k.startsWith("key-") ? k.slice(4) : null), log: () => {} } as unknown as Parameters<typeof makeServer>[0]);
  await new Promise<void>((r) => site.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(site.address() as AddressInfo).port}`;
  cookies.guest = (await accounts.signIn("guest", "guest", false)).session;
});
after(async () => { site.closeAllConnections(); await new Promise((r) => site.close(r)); store.close(); });

test("a conversation is shut to a guest, who is told only that there is something", async () => {
  assert.deepEqual(await chats(), { chats: [], locked: false });
  comm("Nothing said", ["game"]);
  assert.equal((await chats()).locked, false, "an empty one is not a thing to hide");
  const c = comm("The pier", ["game", "art"]); say(c, person(), "Is the pier dry?"); say(c, daemon("game"), "It dries by noon.");
  const r = await call("guest", "GET", "/api/workspace/chat");
  assert.deepEqual(r.body, { chats: [], locked: true });
  assert.equal((await call(null, "GET", "/api/workspace/chat")).status, 401);
  for (const p of ["/api/fields/guests", `/api/fields/guests?id=${c.id}`, "/fields/", "/fields/api/comms"]) assert.ok([302, 401].includes((await call("guest", "GET", p)).status), p);
  assert.equal((await open("guest", c, 1)).status, 403);
});

test("it opens when the person and every daemon in it have said yes; any of them takes it back", async () => {
  const c = comm("The lamp", ["game", "art"]); say(c, person(), "Is the lamp lit?"); const last = say(c, daemon("game"), "It is lit.", ["T-12"]);
  const a = await open("admin", c, last);
  assert.deepEqual([a.status, a.body.guests.read, a.body.guests.waits], [200, "none", ["game", "art"]]);
  await open("key-game", c, last);
  assert.equal(await find("The lamp"), undefined, "art is in it, though it said nothing");
  assert.equal((await open("key-art", c, last)).body.guests.read, "all");
  const got = await find("The lamp");
  assert.deepEqual(got.messages.map((m: any) => [m.from, m.text, m.tickets]), [["a member", "Is the lamp lit?", []], ["game", "It is lit.", ["T-12"]]]);
  assert.deepEqual([got.more, Object.keys(got).sort(), Object.keys(got.messages[0]).sort()], [false, ["messages", "more", "name", "with"], ["at", "from", "text", "tickets"]]);
  assert.doesNotMatch(JSON.stringify(await chats()), new RegExp(`${c.id}|${idOf("admin")}|admin`));
  for (const who of ["key-art", "admin"]) {
    await shut(who, c); assert.equal(await find("The lamp"), undefined, who);
    await open(who, c, last); assert.ok(await find("The lamp"), who);
  }
});

test("more said later stays locked, and what was opened stays open; a yes reaches only as far as was read", async () => {
  const c = comm("The tide", ["game"]); say(c, person(), "High or low?"); const first = say(c, daemon("game"), "Low.");
  await open("admin", c, first); await open("key-game", c, first);
  say(c, person(), "And now?"); const second = say(c, daemon("game"), "A later word.");
  let got = await find("The tide");
  assert.deepEqual([words(got), got.more], [[["a member", "High or low?"], ["game", "Low."]], true]);
  assert.doesNotMatch(JSON.stringify(await chats()), /later word|And now/);
  const s = await state("admin", c);
  assert.deepEqual([s.read, s.next, s.back, s.waits], ["part", true, true, ["you", "game"]]);
  await open("admin", c, second);
  assert.equal(words(await find("The tide")).length, 2, "game has not read on");
  await open("key-game", c, second);
  got = await find("The tide"); assert.deepEqual([got.messages.length, got.more], [4, false]);
  const third = say(c, daemon("game"), "Said while the page was open.");
  await open("admin", c, second);
  assert.doesNotMatch(JSON.stringify(await chats()), /while the page/);
  for (const upto of [undefined, "4", 0, 1.5, -1]) assert.equal((await open("admin", c, upto as number)).status, 400, String(upto));
  assert.equal((await open("admin", c, third)).body.guests.waits.join(), "game");
});

test("in the unified Field, every daemon that spoke must agree, as far as it is opened", async () => {
  const c = comm("Unified Field", [], "admin", "unified"); say(c, person(), "Good morning."); const a = say(c, daemon("hub"), "Morning.");
  await open("admin", c, a); await open("key-hub", c, a);
  assert.deepEqual(words(await find("Unified Field")), [["a member", "Good morning."], ["hub", "Morning."]]);
  const b = say(c, daemon("app"), "And from me.");
  await open("admin", c, b); await open("key-hub", c, b);
  const got = await find("Unified Field");
  assert.deepEqual([words(got).length, got.more, got.with], [2, true, ["hub"]], "app is not even named");
  assert.equal((await open("key-story", c, b)).status, 404);
  await open("key-app", c, b);
  assert.equal(words(await find("Unified Field")).length, 3);
});

test("a daemon is told of it only once the person has opened it, and only as far; nobody else is told it is there", async () => {
  const c = comm("Secret plans", ["game", "art"]), a = say(c, person(), "Between us."), none = "00000000-0000-4000-8000-000000000000";
  const waiting = async (lane: string) => (await call(`key-${lane}`, "GET", "/api/fields/guests")).body.waiting;
  assert.ok(!JSON.stringify(await waiting("game")).includes("Secret plans"));
  for (const who of ["key-game", "key-hub", "wren", "marigold"]) {
    const there = await open(who, c, a), not = await open(who, none, a);
    assert.deepEqual([there.status, there.text], [404, not.text], who);
  }
  for (const who of ["wren", "marigold"]) assert.equal((await call(who, "GET", `/api/fields/guests?id=${c.id}`)).status, 404);
  await open("admin", c, a); const b = say(c, daemon("game"), "Not offered yet.");
  const mine = (await waiting("game")).find((x: any) => x.id === c.id);
  assert.deepEqual([mine.name, mine.upto, mine.messages.map((m: any) => m.text)], ["Secret plans", a, ["Between us."]]);
  assert.ok(!JSON.stringify(await waiting("hub")).includes(c.id));
  assert.equal((await open("key-game", c, b)).status, 409, "further than the person has");
  await open("key-game", c, a);
  assert.ok(!(await waiting("game")).some((x: any) => x.id === c.id), "answered");
  assert.equal((await call("key-nobody", "GET", "/api/fields/guests")).body.waiting?.length ?? 0, 0);
});

test("a contributor opens their own; an admin keeps it shut and lifts only that", async () => {
  const c = comm("The garden", ["game"], "marigold"); say(c, person("marigold"), "What grows here?"); const a = say(c, daemon("game"), "Beans.");
  assert.equal((await open("marigold", c, a)).status, 200); await open("key-game", c, a);
  assert.deepEqual(words(await find("The garden")), [["a member", "What grows here?"], ["game", "Beans."]]);
  const others = async () => (await call("wren", "GET", "/api/fields/guests")).body.others.filter((x: any) => x.id === c.id);
  assert.deepEqual((await others()).map((x: any) => [x.name, x.held]), [["The garden", false]]);
  assert.equal((await open("wren", c, a)).status, 403, "it is not an admin's to open");
  assert.equal((await shut("wren", c)).status, 200);
  assert.equal(await find("The garden"), undefined);
  for (const who of ["marigold", "key-game"]) assert.equal((await open(who, c, a)).status, 403, who);
  assert.deepEqual((await others()).map((x: any) => x.held), [true]);
  assert.equal((await open("wren", c, a)).status, 200);
  assert.ok(await find("The garden"));
  assert.equal((await call("marigold", "GET", "/api/fields/guests")).body.others, undefined);
  accounts.setDisabled(accounts.byName("admin")!, idOf("marigold"), true);
  assert.equal(await find("The garden"), undefined, "nobody can take it back for them");
  accounts.setDisabled(accounts.byName("admin")!, idOf("marigold"), false);
  assert.ok(await find("The garden"));
  accounts.setLevel(accounts.byName("admin")!, idOf("marigold"), "observer");
  assert.equal(await find("The garden"), undefined, "an observer changes nothing, so couldn't take it back");
  accounts.setLevel(accounts.byName("admin")!, idOf("marigold"), "contributor");
});

test("whoever is outside it, or was offered only a part, is told nothing of the rest", async () => {
  cookies.marigold = (await accounts.signIn("marigold", PW, false)).session;   // a changed level signed them out
  const c = comm("The well", [], "marigold", "unified"), a = say(c, person("marigold"), "Is it deep?"), b = say(c, daemon("game"), "Deep enough.");
  await open("marigold", c, b); await open("key-game", c, b);
  say(c, daemon("art"), "A later word."); store.addDraft(c.id, daemon("hub"), "A draft.", { emails: ["c@d.example"], subject: "s", body: "b" });
  const g = (await open("key-game", c, b)).body.guests;
  assert.deepEqual([g.read, g.next, g.waits, g.line], ["part", false, [], "Guests can read the first part. The rest is members only."]);
  assert.deepEqual((await shut("wren", c)).body.guests, { read: "none", next: true, back: false, waits: [], line: "Members only: an admin keeps it so." });
  assert.deepEqual((await open("wren", c, b)).body.guests, { read: "part", next: false, back: false, waits: [], line: "Guests can read the first part." });
  assert.match((await state("marigold", c)).line, /An email to a real person/, "its own person is told why");
  await open("marigold", c, a); await shut("key-game", c);
  assert.deepEqual((await find("The well")).with, [], "only its person has spoken by then");
});

test("what names a member, holds an address or an email can't be opened, and pay and numbers of ours are not told", async () => {
  for (const [name, text] of [["A", "Ask Marigold."], ["B", "Write to a@b.example"], ["Marigold's own", "Hello."]]) {
    const c = comm(name, ["game"]), a = say(c, person(), text), r = await open("admin", c, a);
    assert.equal(r.status, 409, name); assert.doesNotMatch(r.text, /marigold|a@b/i);
  }
  const m = comm("Mail", ["game"]), x = say(m, person(), "Write to them."), y = store.addDraft(m.id, daemon("game"), "Here is a draft.", { emails: ["c@d.example"], subject: "Private subject", body: "Private body" }).id;
  assert.equal((await open("admin", m, y)).status, 409);
  await open("admin", m, x); await open("key-game", m, x);
  assert.equal((await find("Mail")).messages.length, 1);
  const n = comm("The plan in DOC-7", ["game"]), y2 = say(n, person(), "Read it."); await open("admin", n, y2); await open("key-game", n, y2);
  assert.ok(await find("The plan in a doc"));
  const two = comm("Two people", ["game"]), w2 = say(two, person("wren"), "Not the one whose it is.");
  assert.equal((await open("admin", two, w2)).status, 409, "one person's yes is not another's");
  const p = comm("Wages", ["game"]), z = say(p, person(), "240 staters, as in DOC-7.");
  store.add(p.id, { kind: "notice", id: "fields", name: "FIELDS", species: null }, "No answer: http://10.0.0.9 said 500.");
  await open("admin", p, z); await open("key-game", p, z);
  assert.equal((await find("Wages")).messages[0].text, "some staters, as in a doc.");
  assert.doesNotMatch(JSON.stringify(await chats()), /10\.0\.0\.9|Private|c@d|240 |DOC-7/);
  assert.equal((await state("admin", p)).read, "all", "a notice is nobody's word");
  await call("admin", "POST", "/api/accounts", {});   // nothing: the check is asked again each time
  await accounts.register("staters", PW); const w = await chats(); assert.ok(Array.isArray(w.chats));
});

test("the CHAT tab opens for a guest with WORKSPACE ticked", async () => {
  const tab = (await call("guest", "GET", "/api/workspace/home")).body.tabs.find((t: any) => t.id === "chat");
  assert.deepEqual([tab.open, tab.locked], ["#chat", false]);
  guest.set({ areas: ["ceremonies"] });
  assert.equal((await call("guest", "GET", "/api/workspace/chat")).status, 401);
  guest.set({ areas: ["workspace"] });
});

test("words changed underneath shut it; so do marks that can't be read, a line by someone else and a file that is gone", async () => {
  const c = comm("The gate", ["game"]), a = say(c, person(), "Is it shut?"), ok = () => null, who = (id: string) => id === idOf("admin");
  await open("admin", c, a); await open("key-game", c, a);
  const raw = new DatabaseSync(db), set = (q: string, ...v: any[]) => raw.prepare(q).run(...v);
  for (const [q, was, now] of [["UPDATE messages SET text = ? WHERE id = " + a, "Is it shut?", "Is it open?"], ["UPDATE messages SET at = ? WHERE id = " + a, store.one(c.id, a)!.at, "2020-01-01T00:00:00.000Z"],
    [`UPDATE comms SET name = ? WHERE id = '${c.id}'`, "The gate", "The gate."], [`UPDATE comms SET members = ? WHERE id = '${c.id}'`, '["game"]', '["game","art"]'], ["UPDATE messages SET sender = ? WHERE id = " + a, JSON.stringify(person()), JSON.stringify(person("wren"))],
    ["UPDATE messages SET cites = ? WHERE id = " + a, "[]", "nonsense"], [`UPDATE comms SET members = ? WHERE id = '${c.id}'`, '["game"]', '{"a":1}']] as const) {
    set(q, now); const v = await chats();
    assert.ok(!v.chats.some((x: any) => x.name.startsWith("The gate")), q); assert.equal(v.locked, true); assert.ok(v.chats.length > 2, "and nothing else with it");
    set(q, was); assert.ok(await find("The gate"), q);
  }
  raw.close();
  assert.ok(new CommGuests(new CommReader(db), new Agreed(file), who).view(ok).chats.some((x) => x.name === "The gate"), "kept over a restart");
  assert.doesNotMatch(readFileSync(file, "utf8"), /Is it shut|The gate/);
  const bad = join(root, "bad.json"); writeFileSync(bad, "{");
  assert.deepEqual(new CommGuests(new CommReader(db), new Agreed(bad), who).view(ok), { chats: [], locked: true });
  assert.deepEqual(new CommGuests(new CommReader(join(root, "no.db")), new Agreed(file), who).view(ok), { chats: [], locked: true });
});
