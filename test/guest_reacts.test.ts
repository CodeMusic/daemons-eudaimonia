// E-170: a guest's face on what they can read: one a sign-in, no words, never on a locked thing, and never as a member's.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { AddressInfo } from "node:net";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { Ceremonies } from "../src/ceremonies.ts";
import { CeremonyGuests } from "../src/ceremony_guests.ts";
import { Daebook, DAEBOOK_LIMITS, GUEST_FACES_AN_HOUR } from "../src/daebook.ts";
import { Frm } from "../src/frm.ts";
import { Guest } from "../src/guest.ts";
import { px, type Db } from "../src/praxis.ts";
import { makeServer } from "../src/server.ts";
import { FACES, Social } from "../src/social.ts";

const PW = "a good long secret", CY = "R1C3H", WREN = "person:wren", PIP = "lane:game", SPARKS = "lane:audio";
const S = `syncups:${CY}-Worlds-W1D2`, SHUT = `syncups:${CY}-Worlds-W1D3`, SHOW = "showcases:R1C1F", RETRO = "feedback:R1C1F", ONE = `oneones:${CY}-art-game`;
let site: Server, base = "", accounts: Accounts, social: Social, daebook: Daebook, guest: Guest, db: DatabaseSync, clock = Date.parse("2026-12-25T15:00:00Z");
const cookies: Record<string, string> = {}, ids: Record<string, string> = {}, logged: string[] = [];
async function call(who: string | null, method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  const r = await fetch(base + path, { method, redirect: "manual", headers: { Origin: base, ...(who ? { Cookie: `eudaimonia=${encodeURIComponent(cookies[who] ?? "")}` } : {}),
    ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...headers }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const s = await r.text(); let b: any = s; try { b = JSON.parse(s); } catch { /* a page */ }
  return { status: r.status, body: b, text: s };
}
const give = (who: string | null, on: unknown, face: unknown) => call(who, "POST", "/api/react", { on, face });
const on = async (who: string | null, id: string) => call(who, "GET", `/api/react?on=${encodeURIComponent(id)}`);
const posted = async (who: string, id: string) => (await call(who, "GET", "/api/social")).body.social.posts.flatMap((p: any) => [p, ...p.comments]).find((p: any) => p.id === id);
const rows = () => db.prepare("SELECT handle, item, face, owner FROM reactions").all() as Record<string, string>[];
const seat = (lane: string, text: string) => ({ lane, daemon: lane.toUpperCase(), conductor: false, working: [], finished: [], blocked: [], lines: [{ speaker: lane, text, start: 0, end: 2 }], audio: `W1D2-${lane}.mp3`, duration: 2 });

before(async () => {
  const root = mkdtempSync(join(tmpdir(), "eud-reacts-")), put = (p: string, v: unknown) => { mkdirSync(join(root, p, ".."), { recursive: true }); writeFileSync(join(root, p), typeof v === "string" ? v : JSON.stringify(v)); };
  const when = { cycle: CY, long: "Revolution 1, Cycle 3", week: 1, day: 2, date: "2026-12-15", since: "2026-12-14", field: "Worlds", hands: [] };
  put(`FRM/${CY} Horizon/syncups/Worlds/W1D2.json`, { ...when, seats: [seat("game", "The pier is dry.")] });
  put(`FRM/${CY} Horizon/syncups/Worlds/W1D3.json`, { ...when, day: 3, seats: [seat("art", "Marigold came by.")] });
  put(`FRM/${CY} Horizon/oneones/art-game.json`, { ...when, manager: "art", report: "game", lines: [{ speaker: "art", text: "Well done." }], about: "the pier", promised: [] });
  put("FRM/R1C1F Forward/demo.html", "<html><head></head><body><main><p>The pier</p></main></body></html>");
  put("FRM/R1C1F Forward/retro.html", "<html><head></head><body><main><p>Keep</p></main></body></html>");
  put("FRM/index.html", "<html><head></head><body><main></main></body></html>");
  put("FRM/R1C2F Forward/demo.html", "<html><head></head><body><main><p>Thanks to Marigold</p></main></body></html>");
  put("cards.json", { type_colours: {}, cards: {} });
  accounts = new Accounts(null, 1 << 10); await accounts.open();
  cookies.admin = (await accounts.changePassword(accounts.byName("admin")!, "admin", PW)).session;
  for (const n of ["wren", "marigold"]) { await accounts.register(n, PW); accounts.approve(accounts.byName("admin")!, accounts.waiting()[0].id, "contributor"); cookies[n] = (await accounts.signIn(n, PW, false)).session; }
  social = new Social(new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia" }));
  ids.open = social.makePost(SPARKS, { words: "The barn door sticks in the rain." });
  ids.reply = social.comment(PIP, { on: ids.open, words: "Oil it with a slow song." });
  ids.members = social.comment(WREN, { on: ids.open, words: "a person's words" });
  ids.post = social.makePost(WREN, { words: "a person's post" });
  ids.work = social.makePost(PIP, { words: "Built the pier.", side: "work" });
  social.react(WREN, ids.open, "love"); social.react(PIP, ids.open, "glad");
  db = new DatabaseSync(":memory:"); daebook = new Daebook({ db, social, now: () => clock });
  guest = new Guest(null);
  site = makeServer({ accounts, guest, social, daebook, ceremonies: new Ceremonies({ root }), ceremonyGuests: new CeremonyGuests(join(root, "cg.json")), frm: new Frm({ root }), avatars: new Avatars(join(root, "cards.json"), root),
    web: join(import.meta.dirname, "..", "web"), art: root, laneOf: async () => null, now: () => clock, log: (s: string) => logged.push(s) } as unknown as Parameters<typeof makeServer>[0]);
  await new Promise<void>((r) => site.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(site.address() as AddressInfo).port}`;
  await call("admin", "POST", "/api/guest", { on: true, areas: ["social", "ceremonies"] });
  for (const g of ["guest", "other"]) cookies[g] = (await accounts.signIn("guest", "guest", false)).session;
});
after(async () => { site.closeAllConnections(); await new Promise((r) => site.close(r)); });

test("a guest gives one face, changes it and takes it back; two sign-ins are two guests", async () => {
  assert.deepEqual((await give("guest", ids.open, "wow")).body, { reactions: { counts: { glad: 1, wow: 1 }, mine: "wow" } });
  assert.deepEqual((await give("guest", ids.open, "ha")).body.reactions, { counts: { glad: 1, ha: 1 }, mine: "ha" });
  assert.deepEqual((await give("other", ids.open, "ha")).body.reactions, { counts: { glad: 1, ha: 2 }, mine: "ha" });
  assert.deepEqual((await posted("guest", ids.open)).reactions, { counts: { glad: 1, ha: 2 }, mine: "ha" });
  assert.deepEqual((await give("guest", ids.open, null)).body.reactions, { counts: { glad: 1, ha: 1 }, mine: null });
  assert.equal((await give("guest", ids.reply, "glad")).status, 200);
  assert.equal((await posted("guest", ids.reply)).reactions.mine, "glad");
});

test("it is never a member's: a member reads it apart, SOCIAL's own record has none, and its writer is told of nobody", async () => {
  const p = await posted("wren", ids.open);
  assert.deepEqual([p.reactions, p.outside], [{ counts: { love: 1, glad: 1 }, mine: "love" }, { ha: 1 }]);
  assert.equal(social.happened().reactions.length, 2);
  assert.ok(rows().every((r) => /^guest:[\w-]{22}$/.test(r.handle)));
  assert.ok(!JSON.stringify(rows()).includes(cookies.other));
});

test("the daemon whose words they are feels it in the crowd, as DAEBOOK's visitors are felt", () => {
  const c = daebook.crowdSince(clock - 86_400_000);
  assert.deepEqual([c.get("audio"), c.get("game")], [1, 1]);
});

test("a locked thing, one that isn't there and one on the work side answer alike, and nothing is kept", async () => {
  const before = rows().length, said = new Set<string>();
  for (const id of [ids.members, ids.post, ids.work, "00000000-0000-4000-8000-000000000000", SHUT, ONE, "syncups:R9C9F-Worlds-W1D1", "showcases:R1C2F", "thinkup:R1L", "m:1", "", null, 7, { a: 1 }, ["x"], "__proto__"]) {
    const r = await give("guest", id, "glad"); said.add(`${r.status} ${r.text}`);
    if (typeof id === "string") { const g = await on("guest", id); said.add(`${g.status} ${g.text}`); }
  }
  assert.deepEqual([...said], ['404 {"error":"Nothing like that to react to."}']);
  assert.equal(rows().length, before);
});

test("what is locked after a guest reacted takes no more, and tells no count", async () => {
  social.guests(SPARKS, ids.open, false);
  assert.equal((await give("guest", ids.open, "glad")).status, 404);
  assert.equal((await on("guest", ids.open)).status, 404);
  social.guests(SPARKS, ids.open, true);
  assert.equal((await on("guest", ids.open)).status, 200);
});

test("a SyncUp, a ShowCase and a retro take a guest's face; a member reads the count and gives none here", async () => {
  for (const id of [S, SHOW, RETRO]) assert.deepEqual((await give("guest", id, "proud")).body.reactions, { counts: { proud: 1 }, mine: "proud" }, id);
  assert.deepEqual((await on("wren", S)).body.reactions, { counts: { proud: 1 }, mine: null });
  assert.equal((await give("wren", S, "glad")).status, 403);
  assert.equal((await on("wren", ONE)).status, 404);   // an admin's, not theirs
  assert.equal((await on("admin", ONE)).status, 200);
  assert.equal((await on("wren", "syncups:R9C9F-Worlds-W1D1")).status, 404);
  assert.equal(daebook.crowdSince(0).size, 2);   // a ceremony is nobody's alone to feel
});

test("only the eight faces, only from a guest's own page, and never signed out", async () => {
  for (const f of ["like", "", "GLAD", 1, {}, undefined]) assert.equal((await give("guest", ids.open, f)).status, f === "" ? 200 : 400, String(f));
  assert.equal((await give(null, ids.open, "glad")).status, 401);
  assert.equal((await on(null, ids.open)).status, 401);
  assert.equal((await call("guest", "POST", "/api/react", { on: ids.open, face: "glad" }, { Origin: "https://elsewhere.example" })).status, 403);
  assert.equal((await call("guest", "POST", "/api/social", { do: "react", on: ids.open, face: "glad" })).status, 403);
  assert.equal((await call("guest", "POST", "/api/social", { do: "comment", on: ids.open, words: "hello" })).status, 403);
});

test("an area an admin hasn't ticked takes no face, and with none ticked there is no route", async () => {
  await call("admin", "POST", "/api/guest", { areas: ["ceremonies"] });
  assert.equal((await give("guest", ids.open, "glad")).status, 404);
  assert.equal((await give("guest", S, "wow")).status, 200);
  await call("admin", "POST", "/api/guest", { areas: ["social"] });
  assert.equal((await give("guest", S, "glad")).status, 404);
  await call("admin", "POST", "/api/guest", { areas: ["dials"] });
  assert.equal((await give("guest", ids.open, "glad")).status, 403);
  await call("admin", "POST", "/api/guest", { areas: ["social", "ceremonies"] });
});

test("a ShowCase's page brings the faces, and the FRM's own index doesn't", async () => {
  for (const p of ["demo", "retro"]) assert.match((await call("guest", "GET", `/frm/FRM/R1C1F%20Forward/${p}.html`)).text, /src="\/watched\.js"/);
  const index = await call("guest", "GET", "/frm/FRM/index.html");
  assert.equal(index.status, 200);
  assert.doesNotMatch(index.text, /watched/);
});

test("no style hides the buttons a guest reacts with", () => {
  const css = readFileSync(join(import.meta.dirname, "..", "web", "style.css"), "utf8");
  for (const rule of css.match(/^\.guest .*$/gm) ?? []) assert.doesNotMatch(rule, /so-acts|so-cm|button/);
});

test("nothing said of a guest's face reaches the log", () => assert.ok(!logged.some((l) => l.includes(ids.open) || /react/i.test(l))));

test("a sign-in has a day's worth, an address an hour's, and an hour later it opens again", async () => {
  const put = db.prepare("INSERT INTO reactions (handle, item, face, owner, at) VALUES (?, ?, 'glad', 'house', ?)"), who = rows().find((r) => r.item === ids.reply)!.handle;
  for (let i = 0; i < DAEBOOK_LIMITS.reactionsADay; i++) put.run(who, `x${i}`, clock);
  assert.equal((await give("guest", ids.open, "glad")).status, 429);
  assert.equal((await give("guest", ids.reply, null)).status, 200);   // taking one back is always allowed
  db.prepare("DELETE FROM reactions WHERE item LIKE 'x%'").run();
  let r = 200;
  for (let i = 0; i <= GUEST_FACES_AN_HOUR && r === 200; i++) r = (await give("other", ids.open, i % 2 ? "glad" : "wow")).status;
  assert.equal(r, 429);
  clock += 3_600_001;
  assert.equal((await give("other", ids.open, "glad")).status, 200);
});

test("the page draws the eight faces SOCIAL knows, and no others", async () => {
  const drawn = readFileSync(join(import.meta.dirname, "..", "web", "faces.js"), "utf8").split("const FACE = ")[1].split("};")[0];
  assert.deepEqual([...drawn.matchAll(/(\w+): \["/g)].map((m) => m[1]), [...FACES]);
});
