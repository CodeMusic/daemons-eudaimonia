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
  writeFileSync(join(root, "cards.json"), JSON.stringify({ type_colours: {}, cards: { 1: { name: "GAME" } } }));
  accounts = new Accounts(null, 1 << 10); await accounts.open();
  cookies.admin = (await accounts.changePassword(accounts.byName("admin")!, "admin", PW)).session;
  for (const [n, level] of [["wren", "admin"], ["marigold", "contributor"]] as const) { await accounts.register(n, PW); accounts.approve(accounts.byName("admin")!, accounts.waiting()[0].id, level); cookies[n] = (await accounts.signIn(n, PW, false)).session; }
  guest = new Guest(null); guest.set({ on: true, areas: ["ceremonies", "workspace"] }); await accounts.setGuest(accounts.byName("admin")!, true, "guest");
  letters = new Letters(join(root, "fields.db")); live = new LiveOneOnes(null); agreed = new Agreed(file);
  site = makeServer({ accounts, guest, ceremonies: new Ceremonies({ root }), agreed, letters: new LetterReader(join(root, "fields.db")), live, avatars: new Avatars(join(root, "cards.json"), root), web: join(import.meta.dirname, "..", "web"), art: root,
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
  assert.deepEqual([(await sayOne("key-hub", ONE, true)).status, (await sayOne("marigold", ONE, false)).status, (await sayOne("guest", ONE, true)).status, (await sayOne("key-art", "oneones:R9C1F-art-game", true)).status, (await sayOne("key-art", ONE, "yes")).status], [403, 403, 403, 404, 400]);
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
  live.say(`${CY}/navigator-hub`, { said: "Is it bright?", answer: "Bright enough.", at: "2026-12-15T10:00:00Z", id: "f".repeat(24) });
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
  live.say(`${CY}/navigator-hub`, { said: "One more.", answer: "Yes.", at: "2026-12-15T10:01:00Z" });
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
  const a = letters.fromUser(["hub"], { to: "hub", subject: "From above", body: "How is the lamp?" });
  await sayMail("key-hub", a, true);
  assert.ok(!(await subjects()).includes("From above"));
  await sayMail("admin", a, true);
  const t = (await mail()).threads.find((x: any) => x.subject === "From above");
  assert.deepEqual([t.letters[0].from, t.letters[0].to], ["a member", "hub"]);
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
  assert.doesNotMatch(readFileSync(file, "utf8"), /pier|dry/i);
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
