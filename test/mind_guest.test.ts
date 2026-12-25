// E-169: what a guest reads of what the daemons have in mind: nothing, until a channel opens one of its own, those very words.
import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { DatabaseSync } from "node:sqlite";
import { Accounts } from "../src/accounts.ts";
import { Agreed } from "../src/agreed.ts";
import { Avatars } from "../src/avatars.ts";
import { Guest } from "../src/guest.ts";
import { MindGuests } from "../src/mind_guests.ts";
import { Minds } from "../src/mind.ts";
import { px, type Db } from "../src/praxis.ts";
import { makeServer } from "../src/server.ts";

const PW = "a good long secret";
let site: Server, base = "", accounts: Accounts, root = "", file = "", minds: Minds, guest: Guest, agreed: Agreed;
const cookies: Record<string, string> = {}, logs: string[] = [];
async function call(who: string | null, method: string, path: string, body?: unknown) {
  const key = who?.startsWith("key-") ? who : null;
  const r = await fetch(base + path, { method, redirect: "manual", headers: { Origin: base, ...(key ? { "x-redmine-key": key } : who ? { Cookie: `eudaimonia=${encodeURIComponent(cookies[who] ?? "")}` } : {}),
    ...(body === undefined ? {} : { "Content-Type": "application/json" }) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const text = await r.text(); let b: any = text; try { b = JSON.parse(text); } catch { /* a page */ }
  return { status: r.status, body: b, text, cache: r.headers.get("cache-control") ?? "" };
}
const say = (who: string | null, b: object) => call(who, "POST", "/api/minds/guests", b), seen = async () => call("guest", "GET", "/api/minds");
const hold = (lane: string, words: string, about = "next", more = {}) => call(`key-${lane}`, "POST", `/api/mind/${lane}`, { hold: words, about, ...more });
const game = async () => (await seen()).body.lanes.game;

before(async () => {
  root = mkdtempSync(join(tmpdir(), "eud-mg-")); file = join(root, "agreed-guests.json");
  writeFileSync(join(root, "cards.json"), JSON.stringify({ type_colours: {}, cards: { 1: { name: "GAME", number: "001", types: ["QUALIA"], art: { front: "gfx/daemons/1.png" } } } }));
  accounts = new Accounts(null, 1 << 10); await accounts.open();
  cookies.admin = (await accounts.changePassword(accounts.byName("admin")!, "admin", PW)).session;
  for (const [n, level] of [["marigold", "contributor"], ["fennimore", "observer"]] as const) { await accounts.register(n, PW); accounts.approve(accounts.byName("admin")!, accounts.waiting()[0].id, level); cookies[n] = (await accounts.signIn(n, PW, false)).session; }
  guest = new Guest(null); await accounts.setGuest(accounts.byName("admin")!, true, "guest");
  minds = new Minds(new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia" })); agreed = new Agreed(file);
  site = makeServer({ accounts, guest, agreed, minds, redmine: { board: async () => ({ at: "", lanes: [{ lane: "game", working: [], next: [], open: 0 }], waiting: [] }), lane: async (l: string) => ({ lane: l, working: [], next: [], recent: [], open: 0 }) }, avatars: new Avatars(join(root, "cards.json"), root), web: join(import.meta.dirname, "..", "web"), art: root,
    laneOf: async (k: string) => (k.startsWith("key-") ? k.slice(4) : null), log: (l: string) => logs.push(l) } as unknown as Parameters<typeof makeServer>[0]);
  await new Promise<void>((r) => site.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(site.address() as AddressInfo).port}`;
});
beforeEach(async () => {
  guest.set({ on: true, areas: ["mind"] }); cookies.guest = (await accounts.signIn("guest", "guest", false)).session;
  for (const lane of ["game", "hub"]) await call(`key-${lane}`, "POST", `/api/mind/${lane}`, { letGo: true });
  for (const k of agreed.ids("mind:")) agreed.hold(k, false);
});
after(() => { site.close(); site.closeAllConnections(); });

test("shut at first: a guest is told that a daemon holds something, and no part of it", async () => {
  await hold("game", "The pier's boards are drying."); await hold("game", "The rail wants a coat.", "in-flight");
  const r = await seen(); assert.equal(r.status, 200); assert.match(r.cache, /no-store/);
  assert.deepEqual(r.body.lanes.game, { words: [], locked: true }); assert.deepEqual(r.body.lanes.hub, { words: [], locked: false });
  for (const s of ["pier", "rail", "next", "in-flight", minds.held("game")[0].id, minds.held("game")[0].at]) assert.ok(!r.text.includes(s), s);
});

test("its daemon opens one, by what it is about; the rest stays locked, uncounted", async () => {
  await hold("game", "The rail wants a coat.", "in-flight"); await hold("game", "Something else.", "waiting"); await hold("game", "The pier's boards are drying.");
  const r = await say("key-game", { about: "next", read: true }); assert.equal(r.status, 200); assert.equal(r.body.guests.line, "Guests can read this.");
  assert.deepEqual(await game(), { words: ["The pier's boards are drying."], locked: true });
  await say("key-game", { about: "in-flight", read: true }); await say("key-game", { id: minds.held("game").find((h) => h.about === "waiting")!.id, read: true });
  const g = await game(); assert.equal(g.words.length, 3); assert.equal(g.locked, false);
  assert.equal((await say("key-game", { about: "next", read: false })).body.guests.read, "none"); assert.ok(!(await game()).words.includes("The pier's boards are drying."));
});

test("a yes is for those words: other words, let go and held again, or made private and back, shut it", async () => {
  const open = async () => { await hold("game", "One."); assert.equal((await say("key-game", { about: "next", read: true })).status, 200); assert.deepEqual((await game()).words, ["One."]); };
  await open(); await hold("game", "Two."); assert.deepEqual(await game(), { words: [], locked: true }); await hold("game", "One."); assert.deepEqual((await game()).words, [], "the old words again are not opened again");
  await open(); await call("key-game", "POST", "/api/mind/game", { letGo: "next" }); assert.deepEqual(agreed.ids("mind:"), [], "its mark goes with it"); await hold("game", "One."); assert.deepEqual((await game()).words, []);
  await open(); await hold("game", "One.", "next", { private: true }); assert.deepEqual(await game(), { words: [], locked: true }); await hold("game", "One.", "next", { private: false }); assert.deepEqual((await game()).words, []);
  await open(); await hold("game", "One."); assert.deepEqual((await game()).words, ["One."], "the same words thought of again stay open");
  for (let i = 0; i < px.SPAN; i++) await hold("game", `More ${i}`, `more-${i}`); assert.ok(!minds.held("game").some((h) => h.about === "next")); assert.deepEqual(agreed.ids("mind:"), [], "crowded out: its mark goes too");
});

test("a private one, a member's name, an address: refused, saying why and never quoting", async () => {
  await hold("game", "A quiet thing.", "next", { private: true }); let r = await say("key-game", { about: "next", read: true }); assert.equal(r.status, 409); assert.match(r.body.error, /private/); assert.ok(!r.text.includes("quiet"));
  for (const w of ["Marigold asked for red.", "Write to a@b.example."]) { await hold("game", w, "in-flight"); r = await say("key-game", { about: "in-flight", read: true }); assert.equal(r.status, 409, w); assert.ok(!/marigold|a@b/i.test(r.text)); }
  await hold("game", "Bellwether is a fine word.", "waiting"); await say("key-game", { about: "waiting", read: true }); assert.equal((await game()).words.length, 1);
  await accounts.register("bellwether", PW); accounts.approve(accounts.byName("admin")!, accounts.waiting()[0].id, "observer"); assert.deepEqual((await game()).words, [], "checked again at each look");
  await hold("game", "DOC-7 costs 240 staters.", "next", { private: false }); await say("key-game", { about: "next", read: true }); const w = (await game()).words[0]; assert.ok(w && !/7|240/.test(w), w);
});

test("only the channel itself opens it; an admin keeps one for members, and lifts only that", async () => {
  await hold("game", "The pier."); const id = minds.held("game")[0].id, b = { lane: "game", id };
  assert.equal((await say("key-hub", { ...b, read: true })).status, 404); assert.equal((await say("admin", { ...b, read: true })).status, 403); assert.deepEqual((await game()).words, []);
  for (const who of ["marigold", "fennimore"]) for (const x of [b, { lane: "game", id: "x" }]) assert.equal((await say(who, { ...x, read: true })).status, 403, who); for (const who of [null, "guest"]) assert.ok([401, 403].includes((await say(who, { ...b, read: true })).status), String(who)); assert.equal((await say("nobody-key", b)).status, 401);
  await say("key-game", { id, read: true }); assert.equal((await say("admin", { ...b, read: false })).body.guests.line, "Members only: an admin keeps it so."); assert.deepEqual((await game()).words, []);
  assert.equal((await say("key-game", { id, read: true })).status, 403); await call("key-game", "POST", "/api/mind/game", { letGo: true }); await hold("game", "The pier."); assert.equal((await say("key-game", { about: "next", read: true })).status, 403, "letting it go does not lose the admin's lock");
  await say("admin", { lane: "game", id: minds.held("game")[0].id, read: true }); assert.deepEqual((await game()).words, [], "lifted, not opened"); await say("key-game", { about: "next", read: true }); assert.deepEqual((await game()).words, ["The pier."]);
});

test("an admin's lock is on the words too, however they or what they are about are written", async () => {
  await hold("game", "The pier."); const lock = (read: boolean, i = 0) => say("admin", { lane: "game", id: minds.held("game")[i].id, read }); await lock(false);
  for (const about of ["Next", " next ", "n\u00e9xt", "ne\u200bxt", "next step", undefined]) for (const words of ["The pier.", "the  PIER", "The p\u00efer!"]) {
    await call("key-game", "POST", "/api/mind/game", { letGo: true }); await hold("game", words, about as string); const id = minds.held("game")[0].id;
    assert.equal((await say("key-game", { id, read: true })).status, 403, JSON.stringify([about, words])); assert.deepEqual((await game()).words, []);
  }
  await call("key-game", "POST", "/api/mind/game", { letGo: true }); await hold("game", "Other words.", " NEXT "); assert.equal((await say("key-game", { id: minds.held("game")[0].id, read: true })).status, 403, "and on what it is about");
  await hold("hub", "The pier."); assert.equal((await say("key-hub", { about: "next", read: true })).status, 200, "another channel's are its own");
  await call("key-game", "POST", "/api/mind/game", { letGo: true }); await hold("game", "The pier.", "Next"); await lock(true); assert.equal((await say("key-game", { about: "Next", read: true })).status, 200, "one lift takes off both"); assert.deepEqual((await game()).words, ["The pier."]);
});

test("words with no letters are locked as they are; two about nothing are opened and locked each by itself", async () => {
  await hold("game", "\u2600\u2600", undefined as unknown as string); await hold("game", "\u2601", ""); const [b, a] = minds.held("game"); assert.notEqual(a.id, b.id);
  for (const h of [a, b]) assert.equal((await say("key-game", { id: h.id, read: true })).status, 200); assert.equal((await game()).words.length, 2);
  await say("admin", { lane: "game", id: a.id, read: false }); assert.deepEqual(await game(), { words: [b.words], locked: true });
});

test("the order tells nothing of which was thought of last", async () => {
  for (const x of ["b", "c", "a"]) { await hold("game", `About ${x}.`, x); await say("key-game", { about: x, read: true }); }
  const was = (await game()).words; for (const x of ["a", "c", "b"]) { await hold("game", `About ${x}.`, x); assert.deepEqual((await game()).words, was); }
});

test("a name split over two memories: the second is refused, the first stays open", async () => {
  for (const [first, second] of [["one", "two"], ["two", "one"]]) {
    const words: Record<string, string> = { one: "Mari", two: "gold wants red." }; for (const x of ["one", "two"]) await hold("game", words[x], x);
    assert.equal((await say("key-game", { about: first, read: true })).status, 200); const r = await say("key-game", { about: second, read: true }); assert.equal(r.status, 409); assert.ok(!/marigold/i.test(r.text));
    assert.deepEqual(await game(), { words: [words[first]], locked: true }); const states = (await call("key-game", "GET", "/api/mind/game")).body.held; assert.equal(states.find((h: any) => h.about === second).guests.read, "none");
    await call("key-game", "POST", "/api/mind/game", { letGo: true });
  }
  // a member who joins later: what is told of each is still what a guest reads
  for (const [w, x] of [["Fern", "one"], ["wick is out.", "two"]]) { await hold("game", w, x); assert.equal((await say("key-game", { about: x, read: true })).status, 200); }
  await accounts.register("fernwick", PW); accounts.approve(accounts.byName("admin")!, accounts.waiting()[0].id, "observer"); assert.deepEqual(await game(), { words: ["Fern"], locked: true });
  assert.equal((await call("key-game", "GET", "/api/mind/game")).body.held.find((h: any) => h.about === "two").guests.read, "none");
});

test("odd asks are refused, and change nothing", async () => {
  await hold("game", "The pier."); const was = JSON.stringify(agreed.ids("mind:"));
  for (const b of [{}, { about: "next" }, { about: "next", read: "yes" }, { id: 7, read: true }, { about: "__proto__", read: true }, { about: ["next"], read: true }, { id: "x", read: true }]) assert.ok([400, 404].includes((await say("key-game", b)).status), JSON.stringify(b));
  for (const lane of ["__proto__", "nowhere", 7, null]) assert.equal((await say("admin", { lane, id: "x", read: true })).status, 404); assert.equal(JSON.stringify(agreed.ids("mind:")), was);
});

test("its tick is off at first, and without it a guest is told nothing at all", async () => {
  assert.equal(new Guest(null).areas.includes("mind"), false); await hold("game", "The pier."); await say("key-game", { about: "next", read: true });
  guest.set({ on: true, areas: ["social"] }); assert.equal((await seen()).status, 401); assert.equal((await call(null, "GET", "/api/minds")).status, 401);
  assert.equal((await call("marigold", "GET", "/api/minds")).status, 403, "a member who may not see what is in mind"); assert.equal((await call("admin", "GET", "/api/minds")).status, 200);
  for (const who of [null, "guest"]) for (const p of ["/api/board", "/api/lane/game"]) { const r = await call(who, "GET", p); assert.equal(r.status, 200, `${who} ${p}`); assert.ok(!r.text.includes("The pier."), `${who} ${p}`); }
  assert.ok((await call("admin", "GET", "/api/lane/game")).text.includes("The pier."), "and it is there to be told");
});

test("the channel and an admin are told how each stands; the words are never logged or kept in the marks", async () => {
  await hold("game", "The UNSAID-THING.", "UNSAID-ABOUT"); await say("key-game", { about: "UNSAID-ABOUT", read: true });
  const h = (await call("key-game", "GET", "/api/mind/game")).body.held[0]; assert.equal(h.guests.read, "all");
  const l = (await call("admin", "GET", "/api/board")).body.board.lanes[0].mind[0]; assert.equal(l.guests.read, "all"); assert.equal(l.guests.next, false);
  assert.ok(!readFileSync(file, "utf8").includes("UNSAID") && !logs.join("\n").includes("UNSAID"));
});

test("let go and held again elsewhere, with no tidying: the same words are another memory, and shut", () => {
  const m = new Minds(new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia" })), g = new MindGuests(m, new Agreed(null)), v = { who: "game", admin: false };
  m.hold("game", "One.", { about: "next" }); g.say(v, "game", { about: "next" }, true, () => null); assert.deepEqual(g.view(["game"], () => null).game.words, ["One."]);
  m.letGo("game"); m.hold("game", "One.", { about: "next" }); assert.deepEqual(g.view(["game"], () => null).game, { words: [], locked: true });
});

test("marks that can't be read shut all of it", () => {
  const f = join(root, "bad.json"); writeFileSync(f, "{"); const g = new MindGuests(minds, new Agreed(f));
  assert.ok(Object.values(g.view(["game"], () => null)).every((l) => !l.words.length)); assert.throws(() => g.say({ who: "game", admin: false }, "game", { about: "next" }, true, () => null));
});
