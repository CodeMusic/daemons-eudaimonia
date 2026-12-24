// E-164: what a guest reads of the ceremonies: the daemons' words, unless their daemon locked them or they name a member;
// never a person's, nor a meeting they called, until they open it. Voices and the cycle pages follow the same rule.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { Ceremonies } from "../src/ceremonies.ts";
import { CeremonyGuests, pageWords } from "../src/ceremony_guests.ts";
import { Frm } from "../src/frm.ts";
import { Guest } from "../src/guest.ts";
import { tells } from "../src/guest_safe.ts";
import { makeServer } from "../src/server.ts";

const PW = "a good long secret", CY = "R1C3H", MEET = "20261222-the-quiet-orchard-ab12", OWN = "20261222-lane-called-cd34";
let site: Server, base = "", accounts: Accounts, root = "", file = "", answer = "The pier is dry.";
const cookies: Record<string, string> = {};
async function call(who: string | null, method: string, path: string, body?: unknown, key?: string) {
  const r = await fetch(base + path, { method, redirect: "manual", headers: { Origin: base, ...(who ? { Cookie: `eudaimonia=${encodeURIComponent(cookies[who] ?? "")}` } : {}), ...(key ? { "x-redmine-key": key } : {}),
    ...(body === undefined ? {} : { "Content-Type": "application/json" }) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const s = await r.text(); let b: any = s; try { b = JSON.parse(s); } catch { /* a page or a voice */ }
  return { status: r.status, body: b, text: s, cache: r.headers.get("cache-control") ?? "" };
}
const seat = (lane: string, text: string, title = "the pier", file_ = "W1D2") => ({ lane, daemon: lane.toUpperCase(), conductor: false, working: [{ id: "T-1", title }], finished: [], blocked: [],
  lines: [{ speaker: lane, text, start: 0, end: 2 }], audio: `${file_}-${lane}.mp3`, duration: 2, private_note: "never sent" });
const hand = (presenter: string, by: string, why: string, k = 0, at = "W1D2") => ({ presenter, by, kind: "question", about: "T-1", at: 0, why, parked: false, audio: `${at}-hand${k}.mp3`,
  rounds: [[{ speaker: by, text: why }, { speaker: presenter, text: "It dries by noon." }]] });
const when = { cycle: CY, long: "Revolution 1, Cycle 3", week: 1, day: 2, date: "2026-12-15", since: "2026-12-14" };
const put = (p: string, v: unknown) => { mkdirSync(join(root, p, ".."), { recursive: true }); writeFileSync(join(root, p), typeof v === "string" ? v : JSON.stringify(v)); };

before(async () => {
  root = mkdtempSync(join(tmpdir(), "eud-cg-")); file = join(root, "data", "ceremony-guests.json");
  const F = `FRM/${CY} Horizon`;
  put(`${F}/syncups/Worlds/W1D2.json`, { ...when, field: "Worlds", seats: [seat("game", "The pier is dry."), seat("story", "A new verse."), seat("art", "Paint.", "Marigold's portrait")],
    hands: [hand("game", "story", "Is it cold?"), hand("game", "wren", "A person asked this", 1)] });
  for (const l of ["game", "story", "art", "hand0", "hand1"]) put(`${F}/syncups/Worlds/W1D2-${l}.mp3`, `ID3 ${l}`);
  put(`${F}/syncups/Worlds/W1D3.json`, { ...when, day: 3, field: "Worlds", seats: [seat("art", "Marigold came by.", "x", "W1D3")], hands: [] });
  const meet = (by: string, topic: string) => ({ ...when, field: "AD-HOC", topic, ticket: "", by, invited: ["game"], question: `About ${topic}?`, seats: [seat("game", `On ${topic}.`)], hands: [{ ...hand("game", by, `About ${topic}?`), caller: true }] });
  put(`${F}/adhoc/${MEET}.json`, meet("wren", "the quiet orchard")); put(`${F}/adhoc/${MEET}-game.mp3`, "ID3 m");
  put(`${F}/adhoc/${OWN}.json`, meet("hub", "the lamp"));
  const px = (a: string, b: string, live = false) => ({ ...when, a, b, group: "WORLDS <-> PLATFORM", live, questions: ["q"], briefs: { [a]: "a private brief" }, lines: [{ speaker: a, text: "The harbour." }], about: live ? "" : "tides", carry: [], sparked: false, audio: `${a}-${b}.mp3` });
  put(`${F}/parallax/app-hub.json`, px("app", "hub")); put(`${F}/parallax/app-hub.mp3`, "ID3 p");
  put(`${F}/parallax/game-navigator.json`, px("game", "navigator", true));
  put("FRM/R1C1F Forward/demo.html", "<html><head></head><body><p>The pier</p></body></html>"); put("FRM/R1C1F Forward/T-1.mp3", "ID3 d");
  put("FRM/R1C1F Forward/T-1.json", { name: "The pier", lane: "game", lead: "GAME", tickets: ["T-1"] });
  put("FRM/R1C1F Forward/retro.html", "<html><head></head><body><p title='Marigold said'>Keep</p></body></html>");
  put("FRM/R1C2F Forward/demo.html", "<html><head></head><body><p>Thanks to &#77;arigold</p></body></html>"); put("FRM/R1C2F Forward/T-2.mp3", "ID3 d");
  put("cards.json", { type_colours: {}, cards: { 1: { name: "GAME" } } });
  accounts = new Accounts(null, 1 << 10); await accounts.open();
  cookies.admin = (await accounts.changePassword(accounts.byName("admin")!, "admin", PW)).session;
  for (const n of ["wren", "marigold"]) { await accounts.register(n, PW); accounts.approve(accounts.byName("admin")!, accounts.waiting()[0].id, "contributor"); cookies[n] = (await accounts.signIn(n, PW, false)).session; }
  const guest = new Guest(null); guest.set({ on: true, areas: ["ceremonies"] }); await accounts.setGuest(accounts.byName("admin")!, true, "guest");
  const speaker = { answer: async () => ({ id: "a".repeat(24), text: answer, voice: "none" }) };
  const avatars = new Avatars(join(root, "cards.json"), root); (avatars as any).byName = () => ({ id: 1, name: "GAME" });
  site = makeServer({ accounts, guest, ceremonies: new Ceremonies({ root }), ceremonyGuests: new CeremonyGuests(file), frm: new Frm({ root }), speaker, avatars, web: join(import.meta.dirname, "..", "web"), art: root,
    laneOf: async (k: string) => (k.startsWith("key-") ? k.slice(4) : null), log: () => {} } as unknown as Parameters<typeof makeServer>[0]);
  await new Promise<void>((r) => site.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(site.address() as AddressInfo).port}`;
  cookies.guest = (await accounts.signIn("guest", "guest", false)).session;
});
after(async () => { site.closeAllConnections(); await new Promise((r) => site.close(r)); });
const flag = (who: string, id: string, read: unknown) => (who.startsWith("key-") ? call(null, "POST", "/api/ceremonies/guests", { id, read }, who) : call(who, "POST", "/api/ceremonies/guests", { id, read }));
const S = `syncups:${CY}-Worlds-W1D2`, M = `adhoc:${CY}-${MEET}`, SY = `/api/syncup/${CY}/Worlds/W1D2`;
const lanes = async () => (await call("guest", "GET", SY)).body.syncup?.seats.map((s: any) => s.lane);

test("a guest reads the daemons' seats; one naming a member, and a person's hand, are not sent, nor their voices", async () => {
  const r = await call("guest", "GET", SY);
  assert.deepEqual([r.body.syncup.seats.map((s: any) => s.lane), r.body.syncup.hands.map((h: any) => h.by), r.body.syncup.locked], [["game", "story"], ["story"], true]);
  assert.doesNotMatch(r.text, /marigold|wren|person asked|private_note|"art"/i);
  const heard = async (who: string) => Promise.all(["game", "story", "art", "hand0", "hand1"].map(async (l) => (await call(who, "GET", `/api/syncup/${CY}/Worlds/W1D2-${l}.mp3`)).status));
  assert.deepEqual(await heard("guest"), [200, 200, 404, 200, 404]);
  assert.deepEqual(await heard("wren"), [200, 200, 200, 200, 200]);
  assert.match((await call("guest", "GET", `/api/syncup/${CY}/Worlds/W1D2-game.mp3`)).cache, /no-store/);
  assert.equal((await call("wren", "GET", SY)).body.syncup.seats.length, 3);
});

test("a guest's lists hold what they may open, and say something is locked, never how much or what", async () => {
  const all = await call("guest", "GET", "/api/ceremonies"), of = (k: string) => all.body.items.find((i: any) => i.kind === k);
  assert.deepEqual(["syncups", "adhoc", "parallax", "showcases", "feedback"].map((k) => [of(k).count, of(k).locked]), [[1, true], [1, true], [1, true], [1, true], [0, true]]);
  const l = await call("guest", "GET", "/api/ceremonies/syncups");
  assert.deepEqual(l.body.rows.map((r: any) => [r.id, r.covers]), [[S, "2 of 2 lanes reported, 1 hand raised"]]);
  for (const k of ["syncups", "adhoc", "parallax", "showcases", "feedback"]) assert.doesNotMatch((await call("guest", "GET", `/api/ceremonies/${k}`)).text, /orchard|wren|marigold|navigator/i, k);
  assert.equal((await call("wren", "GET", "/api/ceremonies/syncups")).body.rows.length, 2);
  assert.equal((await call("wren", "GET", "/api/ceremonies/syncups")).body.locked, undefined);
  assert.deepEqual([of("oneones").count, of("oneones").locked], [0, false]);   // none here; agreed_guest.test.ts has some
});

test("a daemon locks and frees its own part, and nobody else's; an admin locks the whole of it, and never frees a daemon's", async () => {
  assert.deepEqual(await lanes(), ["game", "story"]);
  assert.equal((await flag("key-game", S, false)).status, 200);
  assert.deepEqual(await lanes(), ["story"]);   // and the hand raised at it goes with it
  assert.deepEqual((await call("guest", "GET", SY)).body.syncup.hands, []);
  assert.deepEqual([(await flag("key-hub", S, false)).status, (await flag("key-story", S, true)).status, (await flag("wren", S, false)).status, (await flag("guest", S, true)).status, (await flag("key-game", "syncups:R9C1F-x-W1D1", false)).status], [403, 200, 403, 403, 404]);
  assert.equal((await flag("admin", S, true)).status, 200);
  assert.deepEqual(await lanes(), ["story"]);
  assert.equal((await flag("key-game", S, true)).status, 200);
  assert.deepEqual(await lanes(), ["game", "story"]);
  assert.equal((await flag("admin", S, false)).status, 200);
  assert.equal((await call("guest", "GET", SY)).status, 404);
  assert.equal((await flag("key-game", S, true)).status, 200);
  assert.equal((await call("guest", "GET", SY)).status, 404);
  assert.equal((await flag("admin", S, true)).status, 200);
  assert.deepEqual(await lanes(), ["game", "story"]);
});

test("a meeting a person called is locked whole until they open it, and shut again when its words change", async () => {
  const at = `/api/adhoc/${CY}/${MEET}`, g = async () => (await call("guest", "GET", at)).status;
  assert.deepEqual([await g(), (await call("guest", "GET", `/api/adhoc/${CY}/${MEET}-game.mp3`)).status, (await call("wren", "GET", at)).status], [404, 404, 200]);
  assert.deepEqual([(await flag("marigold", M, true)).status, (await flag("admin", M, true)).status, (await flag("key-game", M, true)).status], [403, 403, 200]);
  assert.equal(await g(), 404);
  assert.equal((await flag("wren", M, true)).status, 200);
  const r = await call("guest", "GET", at);
  assert.deepEqual([r.status, r.body.adhoc.by, r.body.adhoc.hands[0].by, r.body.adhoc.hands[0].rounds[0][0].speaker, r.body.adhoc.topic], [200, "A member", "A member", "A member", "the quiet orchard"]);
  assert.doesNotMatch(r.text, /wren/i);
  assert.equal((await flag("admin", M, false)).status, 200);
  assert.deepEqual([await g(), (await flag("wren", M, true)).status], [404, 403]);
  assert.equal((await flag("admin", M, true)).status, 200);
  assert.equal(await g(), 200);
  const p = join(root, `FRM/${CY} Horizon/adhoc/${MEET}.json`), was = readFileSync(p, "utf8");
  writeFileSync(p, was.replace("On the quiet", "Under the quiet")); assert.equal(await g(), 404);
  writeFileSync(p, was); assert.equal(await g(), 200);
  assert.equal((await flag("wren", M, false)).status, 200); assert.equal(await g(), 404);
});

test("a person can't open a meeting that names a member, and is told why without the name", async () => {
  const id = "20261222-names-ef56", p = `FRM/${CY} Horizon/adhoc/${id}.json`;
  put(p, { ...when, field: "AD-HOC", topic: "Marigold's plan", ticket: "", by: "wren", invited: [], question: "?", seats: [seat("game", "x")], hands: [] });
  const r = await flag("wren", `adhoc:${CY}-${id}`, true);
  assert.equal(r.status, 409); assert.doesNotMatch(r.text, /marigold/i); assert.match(r.text, /names a member/);
});

test("a caller's yes opens their own words, never another person's hand at the same meeting", async () => {
  const id = "20261222-two-hands-ab34";
  put(`FRM/${CY} Horizon/adhoc/${id}.json`, { ...when, field: "AD-HOC", topic: "The gate", ticket: "", by: "wren", invited: ["game"], question: "Who shuts it?", seats: [seat("game", "I do.")],
    hands: [{ ...hand("game", "wren", "Who shuts it?"), caller: true }, hand("game", "a visitor", "Someone else asked this", 1)] });
  assert.equal((await flag("wren", `adhoc:${CY}-${id}`, true)).status, 200);
  const r = await call("guest", "GET", `/api/adhoc/${CY}/${id}`);
  assert.deepEqual([r.status, r.body.adhoc.hands.length, r.body.adhoc.locked], [200, 1, true]);
  assert.doesNotMatch(r.text, /Someone else|a visitor/);
});

test("a Parallax: either daemon locks it; one with a person in it stays shut to everybody's yes; no brief is sent", async () => {
  const at = `/api/parallax/${CY}/app-hub`, id = `parallax:${CY}-app-hub`, live = `parallax:${CY}-game-navigator`;
  const r = await call("guest", "GET", at);
  assert.equal(r.status, 200); assert.doesNotMatch(r.text, /private brief/);
  await flag("key-hub", id, false); await flag("key-app", id, true);
  assert.deepEqual([(await call("guest", "GET", at)).status, (await call("guest", "GET", `/api/parallax/${CY}/app-hub.mp3`)).status], [404, 404]);
  await flag("key-hub", id, true);
  assert.deepEqual([(await call("guest", "GET", at)).status, (await call("guest", "GET", `/api/parallax/${CY}/app-hub.mp3`)).status], [200, 200]);
  assert.equal((await flag("admin", live, true)).status, 403);
  assert.equal((await call("guest", "GET", `/api/parallax/${CY}/game-navigator`)).status, 404);
});

test("the cycle pages: one that names a member, or that a daemon in it locked, is for the signed in, with its voices", async () => {
  const D = "/frm/FRM/R1C1F%20Forward/", see = async (who: string | null, p: string) => (await call(who, "GET", D + p)).status;
  assert.deepEqual([await see(null, "demo.html"), await see(null, "T-1.mp3"), await see(null, "retro.html"), await see("wren", "retro.html")], [200, 200, 302, 200]);
  const two = "/frm/FRM/R1C2F%20Forward/";
  assert.deepEqual([(await call(null, "GET", two + "demo.html")).status, (await call(null, "GET", two + "T-2.mp3")).status, (await call("wren", "GET", two + "T-2.mp3")).status], [302, 404, 200]);
  assert.match((await call(null, "GET", D + "T-1.mp3")).cache, /no-cache|no-store/);
  assert.deepEqual([(await flag("key-art", "showcases:R1C1F", false)).status, (await flag("key-game", "showcases:R1C1F", false)).status], [403, 200]);
  assert.deepEqual([await see(null, "demo.html"), await see("guest", "demo.html"), await see(null, "T-1.mp3"), await see("wren", "demo.html")], [302, 302, 404, 200]);
  const ask = (who: string | null) => call(who, "POST", "/api/frm/ask", { cycle: "R1C1F", feature: "T-1", question: "Who?" });
  assert.equal((await ask(null)).status, 404);
  await flag("key-game", "showcases:R1C1F", true);
  assert.equal((await ask(null)).status, 200);
  answer = "Marigold made it.";
  const r = await ask(null); assert.notEqual(r.status, 200); assert.doesNotMatch(r.text, /marigold/i);
  assert.equal((await ask("wren")).status, 200);
});

test("a page is read as it is sent, not only as it shows", () => {
  const check = tells({ names: ["wren", "marigold", "jose"] }), says = (h: string) => check(pageWords(`<html><body>${h}</body></html>`));
  for (const h of ["<!-- ask wren > -->", "<script>const who = 'wren'</script>", "<p data-who=wren>x</p>", '<a href="/wall/Marigold">x</a>', "<img alt=wren>", "<p>W<b>ren</b></p>", "<p>W<!-- x -->ren</p>",
    "<p>Mari&shy;gold</p>", "<p>Mari<wbr>gold</p>", "<p>Jos&eacute;</p>", "<p>&#77arigold</p>", "<script>x = '\\u0077ren'</script>", "<style>.wren{}</style>"]) assert.ok(says(h), h);
  for (const h of ["<p>The pier is dry.</p>", '<img src="data:image/png;base64,iVB0+wren/9jose+wren==">', "<td>W</td><td>ren</td>"]) assert.equal(says(h), null, h);
  const t = performance.now(); pageWords("<".repeat(100_000) + "<b ".repeat(30_000)); assert.ok(performance.now() - t < 2000, "unclosed tags are read quickly");
  const house = tells({ names: ["codemusic"] }), at = (h: string) => house(pageWords(h));
  for (const h of ['<a href="https://dashboard.daemons.codemusic.ca/#ticket=T-1">T-1</a>', "<a href='https://github.com/CodeMusic/daemons-site'>x</a>"]) assert.equal(at(h), null, h);
  for (const h of ["<p>CodeMusic said so</p>", '<a href="https://daemons.codemusic.ca/wall/codemusic">x</a>', '<a href="https://codemusic.ca.example/">x</a>']) assert.ok(at(h), h);
});

test("members are told what a guest reads, and who may change it", async () => {
  const of = async (who: string, p: string, k: string) => (await call(who, "GET", p)).body[k].guests;
  assert.deepEqual(await of("wren", SY, "syncup"), { id: S, read: "part", may: false });
  assert.deepEqual(await of("admin", SY, "syncup"), { id: S, read: "part", may: true });
  assert.deepEqual(await of("wren", `/api/adhoc/${CY}/${MEET}`, "adhoc"), { id: M, read: "none", may: true });
  assert.deepEqual(await of("admin", `/api/adhoc/${CY}/${MEET}`, "adhoc"), { id: M, read: "none", may: false });
  assert.equal((await call("guest", "GET", SY)).body.syncup.guests, undefined);
});

test("marks are kept over a restart, and marks that can't be read shut everything", () => {
  assert.ok(existsSync(file));
  assert.doesNotMatch(readFileSync(file, "utf8"), /orchard's|quiet orchard/);
  writeFileSync(file, "{"); assert.equal(new CeremonyGuests(file).broken, true);
});

test("two words of grammar joined are nobody's name, and the time of day isn't a number called", () => {
  assert.equal(tells({ names: ["andthe"] })("the bell and the door"), null);
  assert.equal(tells({ names: ["30"] })("at 10:30 the bell"), null);
  assert.ok(tells({ names: ["30"] })("ask @30"));
});
