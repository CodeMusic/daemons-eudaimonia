// E-166: what a guest reads of the 1:1s and of D-MAIL: nothing, until every channel in it says yes to those very words, and
// any person in it does too. No brief, step, number or address is ever sent.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { DatabaseSync } from "node:sqlite";
import { type Daemon, Letters } from "../fields/src/dmail/letters.ts";
import { LetterReader } from "../fields/src/dmail/reader.ts";
import { Accounts } from "../src/accounts.ts";
import { Agreed } from "../src/agreed.ts";
import { Avatars } from "../src/avatars.ts";
import { Ceremonies } from "../src/ceremonies.ts";
import { Docs } from "../src/docs.ts";
import { Guest } from "../src/guest.ts";
import { LetterGuests } from "../src/letter_guests.ts";
import { OneOneGuests } from "../src/oneone_guests.ts";
import { LiveOneOnes } from "../src/oneones.ts";
import { px, type Db } from "../src/praxis.ts";
import { makeServer } from "../src/server.ts";

const PW = "a good long secret", CY = "R1C3H", ONE = `oneones:${CY}-art-game`, LIVE = `oneones:${CY}-navigator-hub`;
const ORG: Daemon[] = [{ lane: "game", role: "engineer", field: "f1" }, { lane: "art", role: "resolution-conductor", field: "f1" }, { lane: "app", role: "engineer", field: "f2" }, { lane: "hub", role: "engineer", field: "f2" }];
let site: Server, base = "", accounts: Accounts, root = "", file = "", letters: Letters, live: LiveOneOnes, guest: Guest, agreed: Agreed;
const cookies: Record<string, string> = {};
async function call(who: string | null, method: string, path: string, body?: unknown) {
  const key = who?.startsWith("key-") ? who : null;
  const r = await fetch(base + path, { method, redirect: "manual", headers: { Origin: base, ...(key ? { "x-redmine-key": key } : who ? { Cookie: `eudaimonia=${encodeURIComponent(cookies[who] ?? "")}` } : {}),
    ...(body === undefined ? {} : { "Content-Type": "application/json" }) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const s = await r.text(); let b: any = s; try { b = JSON.parse(s); } catch { /* a page or a voice */ }
  return { status: r.status, body: b, text: s, cache: r.headers.get("cache-control") ?? "" };
}
const when = { cycle: CY, long: "Revolution 1, Cycle 3", week: 1, day: 2, date: "2026-12-15" };
const one = (manager: string, report: string, text = "The pier is dry.", more = {}) => ({ ...when, manager, report, group: "CONDUCTORS", live: manager === "navigator", briefs: { report: "a private brief", manager: "another brief" },
  last: "what was said last time", watch: "a private watch", draft: "a private draft", lines: [{ speaker: manager, text, face: "glad", start: 0, end: 2 }, { speaker: report, text: "It dries by noon.", face: "proud", start: 2, end: 4 }],
  about: "the pier", commitments: ["paint it"], audio: `${manager}-${report}.mp3`, ...more });
const put = (pair: string, v: unknown) => writeFileSync(join(root, `FRM/${CY} Horizon/oneones/${pair}`), typeof v === "string" ? v : JSON.stringify(v));

before(async () => {
  root = mkdtempSync(join(tmpdir(), "eud-ag-")); file = join(root, "data", "agreed-guests.json");
  mkdirSync(join(root, `FRM/${CY} Horizon/oneones`), { recursive: true });
  put("art-game.json", one("art", "game")); put("art-game.mp3", "ID3 one");
  put("navigator-hub.json", one("navigator", "hub", "Hello.", { lines: [{ speaker: "hub", text: "The lamp is lit.", start: 0, end: 2 }] })); put("navigator-hub.mp3", "ID3 live");
  put("art-app.json", one("art", "app", "Marigold came by."));
  put("game-app.json", one("game", "app", "That is 240 staters.")); put("game-app.mp3", "ID3 pay");
  writeFileSync(join(root, "cards.json"), JSON.stringify({ type_colours: {}, cards: { 1: { name: "GAME", number: "001", types: ["QUALIA"], art: { front: "gfx/daemons/1.png" } } } }));
  accounts = new Accounts(null, 1 << 10); await accounts.open();
  cookies.admin = (await accounts.changePassword(accounts.byName("admin")!, "admin", PW)).session;
  for (const [n, level] of [["wren", "admin"], ["marigold", "contributor"]] as const) { await accounts.register(n, PW); accounts.approve(accounts.byName("admin")!, accounts.waiting()[0].id, level); cookies[n] = (await accounts.signIn(n, PW, false)).session; }
  guest = new Guest(null); guest.set({ on: true, areas: ["ceremonies", "workspace"] }); await accounts.setGuest(accounts.byName("admin")!, true, "guest");
  letters = new Letters(join(root, "fields.db")); live = new LiveOneOnes(null); agreed = new Agreed(file);
  site = makeServer({ accounts, guest, ceremonies: new Ceremonies({ root }), agreed, letters: new LetterReader(join(root, "fields.db")), live, speaker: { answer: async () => ({ text: "It is bright.", id: "s" }) }, avatars: new Avatars(join(root, "cards.json"), root), web: join(import.meta.dirname, "..", "web"), art: root,
    docs: new Docs(new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia" })), laneOf: async (k: string) => (k.startsWith("key-") ? k.slice(4) : null), log: () => {} } as unknown as Parameters<typeof makeServer>[0]);
  await new Promise<void>((r) => site.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(site.address() as AddressInfo).port}`;
  cookies.guest = (await accounts.signIn("guest", "guest", false)).session;
});
after(async () => { site.closeAllConnections(); await new Promise((r) => site.close(r)); letters.close(); });

const sayOne = (who: string, id: string, read: unknown) => call(who, "POST", "/api/ceremonies/guests", { id, read });
const sayMail = (who: string | null, id: unknown, read: unknown) => call(who, "POST", "/api/dmail/guests", { id, read });
const see = async (pair: string, who = "guest") => call(who, "GET", `/api/oneone/${CY}/${pair}`);
const mail = async () => (await call("guest", "GET", "/api/workspace/mail")).body;
const L = (o = {}) => ({ kind: "request", subject: "The pier", body: "Is it dry?", ...o });
const subjects = async () => (await mail()).threads.map((t: any) => t.subject);

// ---- 1:1s ---------------------------------------------------------------------------------------------------------------
test("a 1:1 is shut to a guest, who is told only that there is something", async () => {
  assert.equal((await see("art-game")).status, 404);
  assert.equal((await call("guest", "GET", `/api/oneone/${CY}/art-game.mp3`)).status, 404);
  const l = await call("guest", "GET", "/api/ceremonies/oneones");
  assert.deepEqual([l.body.rows, l.body.locked], [[], true]);
  assert.doesNotMatch(l.text, /pier|"art"|R1C3H|Revolution/);
  const item = (await call("guest", "GET", "/api/ceremonies")).body.items.find((i: any) => i.kind === "oneones");
  assert.deepEqual([item.count, item.locked, item.fresh], [0, true, []]);
  assert.equal((await see("nobody-here")).status, 404);
  assert.equal((await call(null, "GET", `/api/oneone/${CY}/art-game`)).status, 401);
  assert.equal((await see("art-game", "marigold")).status, 403);
});

test("it opens when both its channels have said yes, without its briefs; either takes it back", async () => {
  const a = await sayOne("key-game", ONE, true);
  assert.deepEqual([a.status, a.body.guests.read, a.body.guests.waits], [200, "none", ["art"]]);
  assert.equal((await see("art-game")).status, 404);
  assert.equal((await sayOne("key-art", ONE, true)).body.guests.read, "all");
  const r = await see("art-game");
  assert.deepEqual([r.status, r.body.oneone.lines.map((l: any) => l.text), r.body.oneone.about, r.body.oneone.commitments, r.body.oneone.live], [200, ["The pier is dry.", "It dries by noon."], "the pier", ["paint it"], false]);
  assert.doesNotMatch(r.text, /brief|last time|private|watch|draft/);
  const v = await call("guest", "GET", `/api/oneone/${CY}/art-game.mp3`);
  assert.deepEqual([v.status, v.text, v.cache], [200, "ID3 one", "no-store"]);
  const l = await call("guest", "GET", "/api/ceremonies/oneones");
  assert.deepEqual([l.body.rows.map((x: any) => [x.id, x.covers]), l.body.locked], [[[ONE, "the pier"]], true]);
  assert.equal((await sayOne("key-game", ONE, false)).status, 200);
  assert.equal((await see("art-game")).status, 404);
  assert.equal((await call("guest", "GET", `/api/oneone/${CY}/art-game.mp3`)).status, 404);
  await sayOne("key-game", ONE, true);
  assert.equal((await see("art-game")).status, 200);
});

test("a yes is for those words only", async () => {
  put("art-game.json", one("art", "game", "The pier is wet."));
  assert.equal((await see("art-game")).status, 404);
  put("art-game.json", one("art", "game"));
  assert.equal((await see("art-game")).status, 200);
});

test("only the two in it say so; an admin keeps it shut and lifts only that; nobody else is told it is there", async () => {
  assert.deepEqual([(await sayOne("key-hub", ONE, true)).status, (await sayOne("marigold", ONE, false)).status, (await sayOne("guest", ONE, true)).status, (await sayOne("key-art", "oneones:R9C1F-art-game", true)).status, (await sayOne("key-art", ONE, "yes")).status], [404, 404, 403, 404, 400]);
  for (const who of ["key-hub", "marigold"]) assert.equal((await sayOne(who, ONE, true)).text, (await sayOne(who, "oneones:R9C1F-art-game", true)).text, who);
  assert.equal((await sayOne("wren", ONE, false)).body.guests.read, "none");
  assert.equal((await see("art-game")).status, 404);
  assert.equal((await sayOne("key-art", ONE, true)).status, 403);
  assert.equal((await sayOne("wren", ONE, true)).body.guests.read, "all");
  await sayOne("key-art", ONE, false);
  assert.equal((await sayOne("wren", ONE, true)).status, 403);
  assert.equal((await see("art-game")).status, 404);
  await sayOne("key-art", ONE, true);
});

test("one that names a member can't be opened, and is told why without the name; one that speaks of pay loses the sum and its voice", async () => {
  const r = await sayOne("key-art", `oneones:${CY}-art-app`, true);
  assert.equal(r.status, 409); assert.match(r.text, /names a member/); assert.doesNotMatch(r.text, /marigold/i);
  await sayOne("key-game", `oneones:${CY}-game-app`, true); await sayOne("key-app", `oneones:${CY}-game-app`, true);
  const p = await see("game-app");
  assert.equal(p.status, 200); assert.doesNotMatch(p.text, /240|mp3/); assert.match(p.text, /some staters/);
  assert.equal((await call("guest", "GET", `/api/oneone/${CY}/game-app.mp3`)).status, 404);
});

test("a live 1:1 needs its daemon and the person in it, and shuts when more is said; they are not named", async () => {
  live.say(`${CY}/navigator-hub`, { said: "Is it bright?", answer: "Bright enough.", at: "2026-12-15T10:00:00Z", id: "f".repeat(24), by: accounts.byName("admin")!.id });
  await sayOne("key-hub", LIVE, true);
  assert.equal((await see("navigator-hub")).status, 404);
  assert.equal((await sayOne("wren", LIVE, true)).status, 403);
  const mine = await see("navigator-hub", "admin");
  assert.deepEqual([mine.body.oneone.guests.read, mine.body.oneone.guests.next, mine.body.oneone.guests.waits], ["none", true, ["you"]]);
  assert.equal((await sayOne("admin", LIVE, true)).body.guests.read, "all");
  const r = await see("navigator-hub");
  assert.deepEqual(r.body.oneone.lines.map((l: any) => [l.speaker, l.text]), [["hub", "The lamp is lit."], ["a member", "Is it bright?"], ["hub", "Bright enough."]]);
  assert.deepEqual([r.body.oneone.live, r.body.oneone.now, r.body.oneone.audio, r.body.oneone.who.manager.name], [false, undefined, undefined, "A member"]);
  assert.doesNotMatch(r.text, /admin|ffff|brief/);
  assert.equal((await call("guest", "GET", `/api/oneone/${CY}/navigator-hub.mp3`)).status, 404);
  live.say(`${CY}/navigator-hub`, { said: "One more.", answer: "Yes.", at: "2026-12-15T10:01:00Z", by: accounts.byName("admin")!.id });
  assert.equal((await see("navigator-hub")).status, 404);
});

test("a guest asks for no 1:1 and says nothing in one; without CEREMONIES ticked there is none", async () => {
  for (const p of ["request", "say", "end"]) assert.equal((await call("guest", "POST", `/api/oneone/${p}`, { cycle: CY, pair: "art-game", said: "x", report: "game" })).status, 403, p);
  guest.set({ areas: ["workspace"] });
  assert.equal((await see("art-game")).status, 401);
  guest.set({ areas: ["ceremonies", "workspace"] });
});

// ---- D-MAIL ---------------------------------------------------------------------------------------------------------------
test("a letter is shut until who wrote it and who it is to both open it, and its number and steps are never sent", async () => {
  assert.deepEqual(await mail(), { threads: [], locked: false });
  const a = letters.send(ORG, "game", L({ to: "app", tickets: ["T-1"] }));
  assert.deepEqual(await mail(), { threads: [], locked: true });
  const r = await sayMail("key-game", a, true);
  assert.deepEqual([r.status, r.body.guests.read, r.body.guests.waits], [200, "none", ["app"]]);
  assert.deepEqual(await subjects(), []);
  assert.equal((await sayMail("key-app", a, true)).body.guests.read, "all");
  const m = await mail();
  assert.equal(m.locked, false);
  assert.deepEqual(m.threads.map((t: any) => [t.subject, t.locked, t.letters.map((l: any) => [l.from, l.to, l.kind, l.body, l.tickets])]), [["The pier", false, [["game", "app", "request", "Is it dry?", ["T-1"]]]]]);
  assert.deepEqual(Object.keys(m.threads[0].letters[0]).sort(), ["at", "body", "from", "kind", "tickets", "to"]);
  const b = letters.reply(ORG, "app", a, "By noon.");
  const half = await mail();
  assert.deepEqual([half.locked, half.threads[0].locked, half.threads[0].letters.length], [true, true, 1]);
  await sayMail("key-game", b, true); await sayMail("key-app", b, true);
  assert.deepEqual((await mail()).threads[0].letters.map((l: any) => l.body), ["Is it dry?", "By noon."]);
  assert.doesNotMatch(JSON.stringify(await mail()), /answered|steps/);
  await sayMail("key-app", a, false);   // an answer hangs from what it answers
  assert.deepEqual(await mail(), { threads: [], locked: true });
  await sayMail("key-app", a, true);
});

test("one that goes up is its writer's to open, until it reaches the project lead, who must agree too", async () => {
  const a = letters.send(ORG, "game", L({ subject: "Going up" }));
  assert.equal((await sayMail("key-art", a, true)).status, 404);
  assert.equal((await sayMail("key-game", a, true)).body.guests.read, "all");
  assert.ok((await subjects()).includes("Going up"));
  letters.forward(ORG, "art", a, "a private word about it");
  assert.ok(!(await subjects()).includes("Going up"));
  assert.equal((await sayMail("wren", a, true)).status, 403);
  assert.equal((await sayMail("admin", a, true)).body.guests.read, "all");
  const t = (await mail()).threads.find((x: any) => x.subject === "Going up");
  assert.equal(t.letters[0].to, "a member");
  assert.doesNotMatch(JSON.stringify(t), /private word/);
});

test("the project lead's own letter needs their yes and its daemon's; they are not named", async () => {
  const from = () => letters.fromUser(["hub"], { to: "hub", subject: "From above", body: "How is the lamp?" }), wren = accounts.byName("wren")!.id;
  const old = from(); await sayMail("key-hub", old, true);
  assert.equal((await sayMail("admin", old, true)).status, 409, "either of two admins may have written it");
  accounts.setDisabled(accounts.byName("admin")!, wren, true); await call("admin", "GET", "/api/me"); await new Promise((r) => setTimeout(r, 5));
  assert.equal((await sayMail("admin", old, true)).status, 409, "nor once one of them has gone");
  const a = from();
  await sayMail("key-hub", a, true);
  assert.ok(!(await subjects()).includes("From above"));
  await sayMail("admin", a, true);
  const t = (await mail()).threads.find((x: any) => x.subject === "From above");
  assert.deepEqual([t.letters[0].from, t.letters[0].to], ["a member", "hub"]);
  accounts.setDisabled(accounts.byName("admin")!, wren, false); cookies.wren = (await accounts.signIn("wren", PW, false)).session;
  assert.equal((await call("wren", "GET", "/api/me")).status, 200);
  assert.ok(!(await subjects()).includes("From above"), "shut again while there are two");
});

test("a letter with a real person in it, or one that asks for a rung, is nobody's to open", async () => {
  const e = letters.email(["hub"], { to: "hub", emails: ["someone@example.com"], subject: "Out", body: "Hello out there" });
  const rung = letters.send(ORG, "game", L({ kind: "rung-request", subject: "A rung" }));
  for (const [who, id] of [["key-hub", e], ["admin", e], ["key-game", rung]] as const) assert.equal((await sayMail(who, id, true)).status, 409, String(id));
  assert.doesNotMatch(JSON.stringify(await mail()), /example\.com|out there|A rung/);
});

test("a letter that names a member or holds an address can't be opened, and pay is not told", async () => {
  const n = letters.send(ORG, "game", L({ to: "app", body: "Ask Marigold." })), at = letters.send(ORG, "game", L({ to: "app", body: "Write to a@b.example" }));
  for (const id of [n, at]) { const r = await sayMail("key-game", id, true); assert.equal(r.status, 409); assert.doesNotMatch(r.text, /marigold|a@b/i); }
  const p = letters.send(ORG, "game", L({ to: "app", subject: "Pay", body: "It cost 240 staters. See DOC-7." }));
  await sayMail("key-game", p, true); await sayMail("key-app", p, true);
  const t = (await mail()).threads.find((x: any) => x.subject === "Pay");
  assert.equal(t.letters[0].body, "It cost some staters. See a doc.");
});

test("who may say so: the channels in it, the lead for their own, an admin to shut it; no one else learns it exists", async () => {
  const a = letters.send(ORG, "game", L({ to: "app", subject: "Ours" }));
  for (const id of [a, 9999]) assert.equal((await sayMail("key-hub", id, true)).status, 404);
  assert.deepEqual([(await sayMail(null, a, true)).status, (await sayMail("guest", a, true)).status, (await sayMail("marigold", a, true)).status, (await sayMail("wren", a, true)).status, (await sayMail("key-game", String(a), true)).status, (await sayMail("key-game", a, 1)).status], [401, 403, 403, 403, 404, 400]);
  assert.equal((await sayMail("key-game", a, true)).body.guests.line, "Members only, until app agrees."); await sayMail("key-app", a, true);
  assert.ok((await subjects()).includes("Ours"));
  await sayMail("wren", a, false);
  assert.ok(!(await subjects()).includes("Ours"));
  assert.equal((await sayMail("key-game", a, true)).status, 403);
  await sayMail("wren", a, true);
  assert.ok((await subjects()).includes("Ours"));
  const g = await call("admin", "GET", "/api/dmail/guests");
  assert.deepEqual([g.body.letters[a].read, g.body.letters[a].next], ["all", false]);
  assert.deepEqual([(await call("marigold", "GET", "/api/dmail/guests")).status, (await call("guest", "GET", "/api/dmail/guests")).status], [403, 401]);
});

test("the workspace's D-MAIL tab opens for a guest; the letters themselves stay the project lead's", async () => {
  const tab = (await call("guest", "GET", "/api/workspace/home")).body.tabs.find((t: any) => t.id === "mail");
  assert.deepEqual([tab.open, tab.locked], ["#mail", false]);
  assert.equal((await call("guest", "GET", "/fields/api/dmail")).status, 401);
  guest.set({ areas: ["ceremonies"] });
  assert.equal((await call("guest", "GET", "/api/workspace/mail")).status, 401);
  guest.set({ areas: ["ceremonies", "workspace"] });
});

// ---- kept -----------------------------------------------------------------------------------------------------------------
test("a yes is kept over a restart, with who and when; marks that can't be read shut everything", () => {
  const kept = JSON.parse(readFileSync(file, "utf8"));
  assert.deepEqual(Object.keys(kept.opens[ONE]).sort(), ["art", "game"]);
  assert.match(kept.opens[ONE].art.at, /^20\d\d-/);
  assert.doesNotMatch(readFileSync(file, "utf8"), /pier is|dries by/i);
  assert.deepEqual(new Agreed(file).missing(ONE, ["art", "game"], kept.opens[ONE].art.of), []);
  const bad = join(root, "bad.json"); writeFileSync(bad, "{");
  const b = new Agreed(bad);
  assert.deepEqual([b.broken, b.held(ONE), b.missing(ONE, ["art"], "x")], [true, true, ["art"]]);
  assert.throws(() => b.yes(ONE, "art", "x"), /can't be read/);
  assert.equal(readFileSync(bad, "utf8"), "{");
});

test("with no letters to read, a guest is told only that it is locked", () => {
  const r = new LetterReader(join(root, "no-such.db"));
  assert.equal(r.all(), null);
});

// ---- found by the other session's test ----------------------------------------------------------------------------------------
const PAIR = `oneones:${CY}-hub-app`;
const both = async () => { await sayOne("key-hub", PAIR, true); return (await sayOne("key-app", PAIR, true)).body.guests?.read; };
test("a yes covers all that a guest is given of a 1:1, its voice too", async () => {
  put("hub-app.json", one("hub", "app")); put("hub-app.mp3", "ID3 one"); assert.equal(await both(), "all");
  for (const more of [{ long: "With Marigold" }, { date: "Marigold" }, { day: "Marigold" }, { week: 2 }, { group: "NAVIGATORS" }, { cycle: "Marigold" }, { commitments: [] }, { audio: "marigold.mp3" }]) {
    put("hub-app.json", one("hub", "app", undefined, more));
    assert.equal((await see("hub-app")).status, 404, JSON.stringify(more));
    assert.doesNotMatch((await call("guest", "GET", "/api/ceremonies/oneones")).text, /marigold/i);
  }
  put("hub-app.json", one("hub", "app", undefined, { long: "With Marigold" })); assert.equal((await sayOne("key-hub", PAIR, true)).status, 409);
  put("hub-app.json", one("hub", "app")); await both(); assert.equal((await see("hub-app")).status, 200);
  put("hub-app.mp3", "ID3 two");
  assert.deepEqual([(await see("hub-app")).status, (await call("guest", "GET", `/api/oneone/${CY}/hub-app.mp3`)).status], [404, 404]);
  await both(); assert.equal((await call("guest", "GET", `/api/oneone/${CY}/hub-app.mp3`)).text, "ID3 two");
});

test("a 1:1's file that is not as it should be is shut, and takes nothing else down", async () => {
  for (const odd of [{ lines: [null] }, { lines: "x" }, { commitments: "paint it" }, { commitments: [null] }, { about: {} }, { long: null }, { lines: [{ speaker: "hub", text: 5 }] }, { manager: "art" }]) {
    put("hub-app.json", one("hub", "app", undefined, odd));
    const said = JSON.stringify(odd);
    assert.equal((await see("hub-app")).status, 404, said);
    assert.equal((await see("hub-app", "admin")).status, 200, said);
    for (const p of ["/api/ceremonies", "/api/ceremonies/oneones"]) assert.equal((await call("guest", "GET", p)).status, 200, said);
    assert.equal((await sayOne("key-hub", PAIR, true)).status, 404, said);
  }
  put("hub-app.json", one("hub", "app"));
});

test("a 1:1 tells a guest no number of ours, on the page or aloud", async () => {
  put("hub-app.json", one("hub", "app", "DOC-7 is done.")); await both();
  const r = await see("hub-app");
  assert.equal(r.body.oneone.lines[0].text, "a doc is done."); assert.equal(r.body.oneone.audio, undefined);
  assert.equal((await call("guest", "GET", `/api/oneone/${CY}/hub-app.mp3`)).status, 404);
});

const A = { who: "person:a", alone: true }, B = { who: "person:b", alone: true }, ok = () => null;
const told = (talk: object[]) => ({ one: one("navigator", "hub", "Hello.", { lines: [{ speaker: "hub", text: "The lamp is lit." }] }), talk: talk as any, voice: null });
test("only whoever said it opens what was said as the project lead", () => {
  const f = join(root, "data", "lead.json"); let lead: typeof A | null = A;
  const make = () => new OneOneGuests(new Agreed(f), () => lead), agree = (g: OneOneGuests, t: any, who: string) => { g.say(LIVE, t, { who: "hub", admin: false }, true, ok); g.say(LIVE, t, { who, admin: true }, true, ok); return !!g.view(LIVE, t, ok); };
  const old = told([{ said: "Is it bright?", answer: "Yes.", at: "2026-12-15T10:00:00.000Z" }]);
  let g = make(); assert.equal(agree(g, old, A.who), true);
  lead = B; assert.equal(g.view(LIVE, old, ok), null);
  assert.throws(() => agree(g, old, B.who), /open/); g = make(); assert.throws(() => agree(g, old, B.who), /open/, "after a restart too");
  assert.equal(agree(g, told([]), B.who), true, "nothing of a person's in it");
  assert.equal(agree(g, told([{ said: "Mine.", answer: "Yes.", at: new Date(Date.now() + 1000).toISOString() }]), B.who), true);
  assert.equal(agree(g, told([{ said: "Mine.", answer: "Yes.", at: "2026-12-15T10:00:00.000Z", by: "b" }]), B.who), true, "it is kept who said it");
  assert.throws(() => agree(g, told([{ said: "Not mine.", answer: "Yes.", at: new Date(Date.now() + 1000).toISOString(), by: "a" }]), B.who), /open/);
  lead = { ...B, alone: false };
  assert.throws(() => agree(g, told([{ said: "Whose?", answer: "Yes.", at: new Date(Date.now() + 1000).toISOString() }]), B.who), /open/, "with two admins nobody can tell");
  assert.equal(agree(g, told([{ said: "Mine.", answer: "Yes.", at: "2026-12-15T10:00:00.000Z", by: "b" }]), B.who), true);
});

test("a letter written as the project lead is only theirs to open; a daemon's that reached them needs whoever leads now", () => {
  const L0 = { id: 1, thread: 1, from: null, to: "hub", up: false, kind: "request", subject: "The lamp", body: "Is it lit?", tickets: [], at: "2026-12-15T10:00:00.000Z", lead: true, email: false };
  let lead = A; const all = [L0, { ...L0, id: 2, thread: 2, from: "hub", to: null }], g = new LetterGuests({ all: () => all } as any, new Agreed(null), () => lead);
  const agree = (id: number, who: string) => { g.say({ who: "hub", admin: false }, id, true, ok); return g.say({ who, admin: true }, id, true, ok).read; };
  assert.deepEqual([agree(1, A.who), agree(2, A.who)], ["all", "all"]);
  lead = B; assert.equal(g.view(ok).threads.length, 0);
  assert.throws(() => agree(1, B.who), /open/); assert.equal(agree(2, B.who), "all");
});

test("who spoke in a live 1:1 is kept, and another admin's words are not the lead's to open", async () => {
  put("navigator-app.json", one("navigator", "app", "Hello.", { lines: [{ speaker: "app", text: "Good day." }] }));
  const made = await call("admin", "POST", "/api/accounts", { name: "app", kind: "agent", avatar: 1 }); assert.equal(made.status, 201, made.text);
  assert.equal((await call("wren", "POST", "/api/oneone/say", { cycle: CY, pair: "navigator-app", said: "It is Wren's question." })).status, 200);
  const id = `oneones:${CY}-navigator-app`; assert.equal((await sayOne("admin", id, true)).status, 409); assert.equal((await see("navigator-app")).status, 404);
  assert.equal(live.of(`${CY}/navigator-app`).talk[0].by, accounts.byName("wren")!.id);
});
