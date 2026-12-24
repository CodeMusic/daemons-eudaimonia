// E-165: what a guest reads of THE MANIFOLD WORKSPACE: only what its maker opened, as it stood then; a person's words in it
// only when they agree too; nothing that names a member; and of the rest only that there is some.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import { mkdtempSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { Decks } from "../src/decks.ts";
import { Docs } from "../src/docs.ts";
import { Drive } from "../src/drive.ts";
import { Guest } from "../src/guest.ts";
import { px, type Db } from "../src/praxis.ts";
import { makeServer } from "../src/server.ts";
import type { Viewer } from "../src/share.ts";
import { Sheets } from "../src/sheets.ts";
import { TABS, tabsForGuest } from "../src/workspace.ts";

const PW = "a good long secret", ALL = { everyone: true };
let site: Server, base = "", docs: Docs, sheets: Sheets, decks: Decks, drive: Drive, charter = "<p>The pier is swept at dusk</p>";
const cookies: Record<string, string> = {}, logs: string[] = [], hoard = new Map<string, Buffer>();
let slow: { asked: () => void; until: Promise<void> } | null = null;   // THE HOARD, taking its time
const lane = (l: string): Viewer => ({ actor: `agent:${l}`, admin: false, fields: [], bands: [], employers: [] });
const person = (n: string, admin = false): Viewer => ({ actor: `person:${n}`, admin, fields: [], bands: [], employers: [] });

async function call(who: string | null, method: string, path: string, body?: unknown) {
  const key = who?.startsWith("key-") ? who : null;
  const r = await fetch(base + path, { method, redirect: "manual", headers: { Origin: base, ...(who && !key ? { Cookie: `eudaimonia=${encodeURIComponent(cookies[who])}` } : {}), ...(key ? { "x-redmine-key": key } : {}),
    ...(body === undefined ? {} : { "Content-Type": "application/json" }) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const text = await r.text(); let b: any = text; try { b = JSON.parse(text); } catch { /* a page or a file */ }
  return { status: r.status, body: b, text, cache: r.headers.get("cache-control") ?? "", type: r.headers.get("content-type") ?? "", to: r.headers.get("location") };
}
const say = (who: string, id: string, read: unknown) => call(who, "POST", "/api/workspace/guests", { id, read });
const see = (path: string) => call("guest", "GET", `/api/workspace${path}`);
const doc = (by: Viewer, title: string, blocks: string[], share: object = ALL) => docs.make(by, { title, share, blocks: blocks.map((text) => ({ type: "paragraph", text })) });
/** the address a guest has for it */
const at = (h: string) => { const [k, n] = h.split("-"); return docs.p.numbered(docs.space().id, Number(n), k as "DOC")!.id; };
const blockOf = (h: string, n = 0) => docs.read(person("admin", true), h).blocks[n].id;

before(async () => {
  docs = new Docs(new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia" }));
  sheets = new Sheets(docs, { tables: { company: { name: "THE COMPANY", rows: () => [["LANE"], ["game"]] } } }); decks = new Decks(docs, { sheets });
  let n = 0;
  const fake = (async (url: string, init: RequestInit = {}) => {
    const u = new URL(url);
    if (u.pathname === "/api/hoard/upload") { const id = (++n).toString(16).padStart(16, "0"); hoard.set(id, init.body as Buffer); return Response.json({ file: { id, size: hoard.get(id)!.length } }); }
    if (u.pathname === "/api/hoard/files") return Response.json({ files: [...hoard.keys()].map((id) => ({ id, door: `/d/${id}` })) });
    if (slow) { slow.asked(); await slow.until; }
    return new Response(new Uint8Array(hoard.get(u.pathname.slice(3))!));
  }) as unknown as typeof fetch;
  drive = new Drive(docs, { hoard: { url: "http://hub", key: "k" }, fetch: fake, made: (s) => (s.startsWith("picture:") ? { bytes: Buffer.from("PNG"), mime: "image/png" } : s === "charter:x" ? { bytes: Buffer.from(charter), mime: "text/html; charset=utf-8" } : null) });
  const dir = mkdtempSync(join(tmpdir(), "eud-wg-")), accounts = new Accounts(null, 1 << 10); await accounts.open();
  cookies.admin = (await accounts.changePassword(accounts.byName("admin")!, "admin", PW)).session;
  for (const who of ["wren", "marigold"]) { await accounts.register(who, PW); accounts.approve(accounts.byName("admin")!, accounts.waiting()[0].id, "contributor"); cookies[who] = (await accounts.signIn(who, PW, false)).session; }
  const guest = new Guest(null); guest.set({ on: true, areas: ["workspace"] }); await accounts.setGuest(accounts.byName("admin")!, true, "guest");
  site = makeServer({ accounts, guest, docs, sheets, decks, drive, avatars: new Avatars(join(dir, "cards.json"), dir), web: join(import.meta.dirname, "..", "web"),
    laneOf: async (k: string) => k.slice(4), log: (l: string) => logs.push(l) } as unknown as Parameters<typeof makeServer>[0]);
  await new Promise<void>((r) => site.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(site.address() as AddressInfo).port}`;
  cookies.guest = (await accounts.signIn("guest", "guest", false)).session;
});
after(async () => { site.closeAllConnections(); await new Promise((r) => site.close(r)); });

test("everything is locked until its maker opens it, however widely it is shared; a guest is told only that there is some", async () => {
  const h = doc(person("wren"), "The secret pier", ["Planks"], { everyone: true, public: true });
  const l = await see("/docs");
  assert.deepEqual(l.body, { docs: [], locked: true });
  assert.equal(l.cache.includes("no-store"), true);
  const gone = await see("/docs/01900000-0000-7000-8000-000000000000"), shut = await see(`/docs/${at(h)}`);
  assert.deepEqual([shut.status, shut.text], [gone.status, gone.text], "a locked doc answers as one that isn't there");
  assert.deepEqual((await see("/home")).body.docs, []);
});

test("its daemon opens it, and only it; a guest reads the words, never the comments, suggestions, folder or share", async () => {
  const h = doc(lane("game"), "Pier notes", ["The planks cost 40 staters", "Swept at dusk"]);
  docs.rename(lane("game"), h, { folder: "WORLDS" });
  assert.equal((await say("key-story", h, true)).status, 403);
  assert.equal((await say("admin", h, true)).status, 403, "an admin can't open a daemon's");
  assert.equal((await say("guest", h, true)).status, 403);
  assert.equal((await say("key-game", h, "yes")).status, 400);
  assert.deepEqual((await say("key-game", h, true)).body, { guests: { read: "all", open: false, lock: true } });
  const { body, text } = await see(`/docs/${at(h)}`);
  assert.deepEqual(Object.keys(body.doc).sort(), ["id", "locked", "made", "maker", "parts", "title"]);
  assert.deepEqual(body.doc.parts, [{ type: "paragraph", text: "The planks cost some staters" }, { type: "paragraph", text: "Swept at dusk" }]);
  assert.equal(body.doc.maker, "agent:game");
  assert.ok(!text.includes("WORLDS") && !/DOC-\d/.test(text + (await see("/docs")).text), "a number would say how many there are");
  assert.notEqual((await see(`/docs/${h}`)).status, 200);
  docs.comment(person("wren"), h, blockOf(h), "A private thought");
  docs.suggest(person("wren"), h, blockOf(h), "Other words");
  const again = await see(`/docs/${at(h)}`);
  assert.equal(again.body.doc.locked, true);
  assert.ok(!/private thought|Other words|wren/i.test(again.text));
  assert.ok((await see("/docs")).body.docs.some((d: any) => d.id === at(h) && Object.keys(d).length === 4));
  assert.equal((await say("key-game", h, false)).body.guests.read, "none");
  assert.equal((await see(`/docs/${at(h)}`)).status, 404);
  assert.ok(logs.some((l) => l === `game opened ${h} for guests`) && !logs.some((l) => l.includes("Pier notes")));
});

test("any change shuts it: a word, a block more, one fewer, its title", async () => {
  const h = doc(lane("game"), "Tides", ["One", "Two"]), g = lane("game");
  for (const change of [() => docs.edit(g, h, blockOf(h), { text: "Uno" }), () => docs.add(g, h, { text: "Three" }), () => docs.remove(g, h, blockOf(h, 2)), () => docs.move(g, h, blockOf(h, 1), null), () => docs.rename(g, h, { title: "Tide" })]) {
    await say("key-game", h, true);
    assert.equal((await see(`/docs/${at(h)}`)).status, 200);
    change();
    assert.equal((await see(`/docs/${at(h)}`)).status, 404);
  }
});

test("a person's words in a daemon's doc are left out until that person opens them; nobody opens them for them", async () => {
  const h = doc(lane("game"), "Lamp notes", ["Trimmed daily", "Oil"]);
  const s = docs.suggest(person("wren"), h, blockOf(h, 1), "Whale oil, I think");
  docs.decide(lane("game"), h, s, true);
  assert.equal((await say("key-game", h, true)).body.guests.read, "part");
  let d = (await see(`/docs/${at(h)}`)).body.doc;
  assert.deepEqual([d.parts.map((p: any) => p.text), d.locked], [["Trimmed daily"], true]);
  assert.equal((await say("marigold", h, true)).status, 403);
  assert.equal((await say("admin", h, true)).status, 403);
  assert.deepEqual((await call("wren", "GET", `/api/workspace/docs/${h}`)).body.doc.guests, { read: "part", open: true, lock: false, words: true });
  await say("wren", h, true);
  d = (await see(`/docs/${at(h)}`)).body.doc;
  assert.deepEqual([d.parts.length, d.locked], [2, false]);
  await say("wren", h, false);
  assert.equal((await see(`/docs/${at(h)}`)).body.doc.parts.length, 1);
  // a title a person wrote keeps the whole of it shut
  const t = doc(lane("game"), "First name", ["Words"], { everyone: true, editors: ["person:wren"] });
  docs.rename(person("wren"), t, { title: "Hers" });
  assert.equal((await say("key-game", t, true)).body.guests.read, "none");
  assert.equal((await see(`/docs/${at(t)}`)).status, 404);
});

test("a person's own doc is theirs to open, and shows as A member's", async () => {
  const h = doc(person("wren"), "My garden", ["Beans"]);
  assert.equal((await say("admin", h, true)).status, 403);
  assert.equal((await say("wren", h, true)).status, 200);
  const r = await see(`/docs/${at(h)}`);
  assert.equal(r.body.doc.maker, "A member");
  assert.ok(!/wren/i.test(r.text + (await see("/docs")).text));
  const only = doc(person("wren"), "Alone", ["x"], {});
  assert.equal((await say("marigold", only, true)).status, 404, "a thing they can't open isn't there");
});

test("what names a member or holds an address is refused, with why and never what; and a name that comes later shuts it", async () => {
  for (const [title, words] of [["Thanks", "Marigold swept it"], ["For Marigold", "Swept"], ["Mail", "write to a.b@example.com"]]) {
    const r = await say("key-game", doc(lane("game"), title, [words]), true);
    assert.equal(r.status, 409);
    assert.ok(/names a member|email address/.test(r.body.error) && !/marigold|example/i.test(r.body.error));
  }
  const h = doc(lane("game"), "Birds", ["A kestrelle sang"]);
  await say("key-game", h, true);
  assert.equal((await see(`/docs/${at(h)}`)).status, 200);
  await call(null, "POST", "/api/register", { name: "Kestrelle", password: PW });
  assert.equal((await see(`/docs/${at(h)}`)).status, 200, "one who only asks to join is matched with a capital");
  const c = doc(lane("game"), "More birds", ["A Kestrelle sang"]);
  assert.equal((await say("key-game", c, true)).status, 409);
});

test("an admin locks anyone's over their yes, and lifting it gives back only what its maker said", async () => {
  const h = doc(lane("game"), "Harbour", ["Boats"]);
  await say("key-game", h, true);
  assert.equal((await say("marigold", h, false)).status, 403);
  assert.deepEqual((await say("admin", h, false)).body.guests, { read: "none", open: true, lock: false });
  assert.equal((await say("key-game", h, true)).status, 403);
  assert.equal((await see(`/docs/${at(h)}`)).status, 404);
  assert.equal((await say("admin", h, true)).body.guests.read, "all");
  const never = doc(lane("game"), "Cellar", ["Casks"]);
  await say("admin", never, false); await say("admin", never, true);
  assert.equal((await see(`/docs/${at(never)}`)).status, 404, "lifting a lock opens nothing its maker hadn't");
});

test("a sheet is whole or not at all: a person's cell, a live range, or a formula that spells a name keeps it shut", async () => {
  const make = (cells: Record<string, string>, share: object = ALL) => sheets.make(lane("audio"), { title: "Counts", share, cells });
  const h = make({ A1: "Bells", B1: "3", B2: "=B1*2" });
  await say("key-audio", h, true);
  const s = (await see(`/sheets/${at(h)}`)).body.sheet;
  assert.deepEqual([s.values.A1, s.values.B2, s.cells, s.share, s.held], ["Bells", 6, undefined, undefined, undefined]);
  const mixed = make({ A1: "x" }, { everyone: true, editors: ["person:wren"] });
  sheets.set(person("wren"), mixed, "A2", "hers");
  assert.equal((await say("key-audio", mixed, true)).body.guests.read, "none");
  const live = make({ A1: "x" }); sheets.place(lane("audio"), live, "C1", "company");
  assert.equal((await say("key-audio", live, true)).status, 409);
  const spelt = make({ A1: "Mari", A2: "gold", A3: '=A1&A2' });
  assert.equal(sheets.read(lane("audio"), spelt).values.A3, "Marigold");
  assert.equal((await say("key-audio", spelt, true)).status, 409);
});

test("a deck's picture and chart show only where their own file and sheet are open", async () => {
  drive.gather([{ source: "picture:00000000000000aa", maker: "agent:art", name: "pier.png", mime: "image/png", folder: "", share: { everyone: true } as any }]);
  const file = drive.list(lane("art"), "YOURS").files[0].handle;
  const sheet = sheets.make(lane("art"), { title: "Paint", share: ALL, cells: { A1: "red", B1: "2" } }); sheets.chart(lane("art"), sheet, [{ kind: "bar", range: "A1:B1", title: "Tins" }]);
  const h = decks.make(lane("art"), { title: "The pier, painted", share: ALL, slides: [{ kind: "title", title: "Paint" }, { kind: "picture", file }, { kind: "chart", sheet, chart: 0 }] });
  await say("key-art", h, true);
  let d = (await see(`/decks/${at(h)}`)).body.deck;
  assert.deepEqual([d.parts.map((p: any) => p.kind), d.locked], [["title"], true]);
  assert.equal((await see(`/drive/${at(file)}/open`)).status, 404);
  await say("key-art", file, true); await say("key-art", sheet, true);
  d = (await see(`/decks/${at(h)}`)).body.deck;
  assert.deepEqual([d.parts.map((p: any) => p.kind), d.locked], [["title", "picture", "chart"], false]);
  assert.equal(d.parts[2].drawn.values.B1, 2);
  assert.equal(d.parts[2].sheet, undefined);
  const p = await see(`/drive/${at(file)}/open`);
  assert.deepEqual([p.status, p.text, p.type, p.cache], [200, "PNG", "image/png", "no-store"]);
});

test("a file: text the site can read is checked, bytes and all; a kind it can't read stays shut", async () => {
  const put = (name: string, mime: string, bytes: Buffer | string, by = lane("hub")) => drive.put(by, { name, mime, share: ALL }, Buffer.from(bytes));
  const ok = await put("tides.txt", "text/plain", "High at noon");
  assert.equal((await say("key-hub", ok, true)).status, 200);
  assert.equal((await see(`/drive/${at(ok)}/open`)).text, "High at noon");
  assert.deepEqual(Object.keys((await see("/drive")).body).sort(), ["files", "locked"]);
  await put("tides.txt", "text/plain", "High at one");
  assert.equal((await see(`/drive/${at(ok)}/open`)).status, 404, "a new version is shut until it is opened again");
  for (const [name, mime, bytes] of [["a.txt", "text/plain", "for Marigold"], ["b.html", "text/html", "<p>Mari<b>gold</b></p>"], ["c.pdf", "application/pdf", "x"], ["d.txt", "text/plain", Buffer.from("M\0a\0r\0i\0", "latin1")],
                                   ["e.txt", "text/plain", Buffer.from([0xff, 0xfe, 0x41])], ["f.png", "image/png", "x"], ["g.svg", "image/svg+xml", "<svg/>"], ["i.json", "application/json", '{"a":"M\\u0061rigold"}'], ["j.xml", "text/xml", "<a>M&#97;rigold</a>"], ["h.txt", "text/plain", "x".repeat(1024 * 1024 + 1)]] as [string, string, Buffer | string][])
    assert.equal((await say("key-hub", await put(name, mime, bytes), true)).status, 409, name);
});

test("a member's own picture stays shut: it may hold where it was taken", async () => {
  drive.gather([{ source: "picture:00000000000000bb", maker: "person:wren", name: "mine.png", mime: "image/png", folder: "", share: { everyone: true } as any }]);
  const h = drive.list(person("wren"), "YOURS").files.find((f) => f.name === "mine.png")!.handle;
  assert.equal((await say("wren", h, true)).status, 409);
});

test("what the site itself made is an admin's to open, and shut when its page changes", async () => {
  drive.gather([{ source: "charter:x", maker: "eudaimonia", name: "WORLDS CHARTER.html", mime: "text/html", folder: "THE COMMONS", share: { everyone: true } as any }]);
  const h = drive.list(person("admin", true), "THE COMMONS").files[0].handle;
  assert.equal((await say("wren", h, true)).status, 403);
  assert.equal((await say("admin", h, true)).body.guests.read, "all");
  assert.equal((await see(`/drive/${at(h)}/open`)).text, charter);
  charter = "<p>Wren asked for this</p>";
  assert.equal((await see(`/drive/${at(h)}/open`)).status, 404);
  assert.ok(!(await see("/drive")).body.files.some((f: any) => f.id === at(h)));
});

test("a guest is given their own page and no other read of the workspace; with the area off, none at all", async () => {
  const page = await call("guest", "GET", "/workspace/");
  assert.ok(page.status === 200 && page.text.includes("workspace_guest.js"));
  assert.ok((await call("wren", "GET", "/workspace/")).text.includes("/workspace.js"));
  for (const p of ["/search?q=pier", "/sharing", "/calendar", "/docs/DOC-1/history", "/drive/FILE-1/versions", "/drive?folder=EVERYTHING&x"]) {
    const r = await see(p);
    if (p.startsWith("/drive?")) assert.deepEqual(Object.keys(r.body).sort(), ["files", "locked"]); else assert.ok(r.status === 401 || r.status === 404, `${p} ${r.status}`);
  }
  assert.ok([401, 404].includes((await call("guest", "GET", "/api/commons")).status));
  for (const [p, b] of [["/docs", { title: "x" }], ["/docs/DOC-1", { do: "comment", text: "x" }], ["/drive/upload", {}]] as const) assert.equal((await call("guest", "POST", `/api/workspace${p}`, b)).status, 403);
  assert.equal((await call(null, "GET", "/api/workspace/docs")).status, 401);
  assert.ok(!new Guest(null).areas.includes("workspace"), "off until an admin ticks it");
  const h = doc(lane("game"), "Shut again", ["Words"]);
  await say("key-game", h, true);
  await call("admin", "POST", "/api/guest", { areas: ["social"] });
  for (const p of ["/home", "/docs", `/docs/${at(h)}`, "/sheets", "/decks", "/drive"]) assert.equal((await see(p)).status, 401, p);
  assert.equal((await call("guest", "GET", "/workspace/")).status, 302);
  await call("admin", "POST", "/api/guest", { areas: ["workspace"] });
  assert.equal((await see(`/docs/${at(h)}`)).status, 200);
});

test("a guest's tabs: what is open leads to it, the rest to noise, and none is missing", () => {
  const t = tabsForGuest({ docs: true, sheets: true, decks: true, drive: true, commons: true, calendar: true }, false);
  assert.equal(t.length, TABS.length);
  assert.deepEqual(t.filter((x) => x.locked).map((x) => x.id), ["mail", "chat", "meet", "calendar", "commons"]);
  assert.ok(t.filter((x) => x.locked).every((x) => x.open === `/workspace/#locked=${x.id}`));
  assert.equal(tabsForGuest({}, true).find((x) => x.id === "meet")?.open, "/ceremonies");
});

test("a mark that can't be read keeps the thing shut", async () => {
  const h = doc(lane("game"), "Broken", ["Words"]), id = docs.p.numbered(docs.space().id, Number(h.slice(4)), "DOC")!.id;
  await say("key-game", h, true);
  docs.p.set(id, "guests", "{not json", { actor: "eudaimonia" });
  assert.equal((await see(`/docs/${at(h)}`)).status, 404);
  assert.equal((await say("key-game", h, true)).status, 403);
});

test("what is said while a file is being checked stands: an admin's lock, its maker's no, another's version", async () => {
  /** `ask` is made, THE HOARD holds its answer, `then` happens, and only then does it answer */
  const during = async <T>(ask: () => Promise<T>, then: () => Promise<unknown>) => {
    let go = () => {}, seen = () => {};
    const reached = new Promise<void>((r) => { seen = r; });
    slow = { asked: () => seen(), until: new Promise<void>((r) => { go = r; }) };
    const asked = ask(); await reached; await then(); go(); slow = null;
    return asked;
  };
  const put = (name: string) => drive.put(lane("hub"), { name, mime: "text/plain", share: ALL }, Buffer.from("High at noon"));
  const a = await put("race-a.txt");
  assert.equal((await during(() => say("key-hub", a, true), () => say("admin", a, false))).status, 409);
  assert.equal((await see(`/drive/${at(a)}/open`)).status, 404);
  assert.equal((await say("key-hub", a, true)).status, 403, "the admin's lock is still on");
  const b = await put("race-b.txt");
  assert.equal((await during(() => say("key-hub", b, true), () => say("key-hub", b, false))).status, 409);
  assert.equal((await see(`/drive/${at(b)}/open`)).status, 404);
  const c = await put("race-c.txt"); await say("key-hub", c, true);
  assert.equal((await during(() => see(`/drive/${at(c)}/open`), () => say("admin", c, false))).status, 404, "locked while a guest was being given it");
});

test("a name split over cells is found along the rows and down the columns, in whatever order they were written", async () => {
  for (const cells of [{ A1: "Mari", A2: "Ash", B1: "gold", B2: "tree" }, { A1: "Mari", B1: "x", A2: "gold" }, { A1: "Mari", C1: "gold", B2: "y" }] as Record<string, string>[]) {
    const h = sheets.make(lane("audio"), { title: "Names", share: ALL });
    for (const [ref, raw] of Object.entries(cells)) sheets.set(lane("audio"), h, ref, raw);
    assert.equal((await say("key-audio", h, true)).status, 409, JSON.stringify(cells));
  }
  const d = docs.make(lane("game"), { title: "A table", share: ALL, blocks: [{ type: "table", text: "| Mari | Ash |\n|---|---|\n| gold | tree |" }] });
  assert.equal((await say("key-game", d, true)).status, 409);
  const csv = await drive.put(lane("hub"), { name: "names.csv", mime: "text/csv", share: ALL }, Buffer.from('Mari,"Ash, the elder"\ngold,tree\n'));
  assert.equal((await say("key-hub", csv, true)).status, 409);
});

test("who it is shared with is part of how it stands; and anyone can always take their own yes back", async () => {
  const h = doc(lane("game"), "Shared then not", ["Mine"], { everyone: true, editors: ["person:wren"] });
  docs.add(person("wren"), h, { text: "A line of theirs" });
  await say("key-game", h, true); await say("wren", h, true);
  assert.equal((await see(`/docs/${at(h)}`)).body.doc.parts.length, 2);
  docs.share(lane("game"), h, {});
  assert.equal((await see(`/docs/${at(h)}`)).status, 404, "shared with nobody now");
  assert.equal((await say("key-game", h, true)).body.guests.read, "part", "its maker may still open a thing only they can see");
  assert.equal((await say("wren", h, true)).status, 404);
  const k = doc(lane("game"), "Taken back", ["Mine"], { everyone: true, editors: ["person:wren"] });
  docs.add(person("wren"), k, { text: "A line of theirs" });
  await say("key-game", k, true); await say("wren", k, true);
  docs.share(lane("game"), k, {});
  assert.equal((await say("wren", k, false)).status, 200);
  docs.share(lane("game"), k, { everyone: true, editors: ["person:wren"] });
  await say("key-game", k, true);
  assert.equal((await see(`/docs/${at(k)}`)).body.doc.parts.length, 1);
  // under an admin's lock too: lifting it doesn't bring back a yes its maker has taken back
  const m = doc(lane("game"), "Under a lock", ["Mine"]);
  await say("key-game", m, true); await say("admin", m, false);
  assert.equal((await say("key-game", m, false)).status, 200);
  await say("admin", m, true);
  assert.equal((await see(`/docs/${at(m)}`)).status, 404);
});

test("a deck is checked as it is given: a locked picture between two slides brings them together", async () => {
  drive.gather([{ source: "picture:00000000000000cc", maker: "agent:art", name: "shut.png", mime: "image/png", folder: "", share: { everyone: true } as any }]);
  const file = drive.list(lane("art"), "YOURS").files.find((f) => f.name === "shut.png")!.handle;
  const h = decks.make(lane("art"), { title: "Slides", share: ALL, slides: [{ kind: "title", title: "Mari" }, { kind: "picture", title: "between", file }, { kind: "title", title: "gold" }] });
  assert.equal((await say("key-art", h, true)).status, 409);
  await say("key-art", file, true);
  assert.equal((await say("key-art", h, true)).status, 200);
  await say("key-art", file, false);
  assert.equal((await see(`/decks/${at(h)}`)).status, 404);
});

test("no number reaches a guest: not in a doc's words, a title, a file, or a picture's block", async () => {
  const file = drive.list(lane("art"), "YOURS").files.find((f) => f.name === "pier.png")!.handle;
  const h = docs.make(lane("game"), { title: "After DOC-77", share: ALL, blocks: [{ type: "paragraph", text: "See SHEET-12 and deck-3" }, { type: "picture", text: file }] });
  await say("key-art", file, false);
  assert.equal((await say("key-game", h, true)).body.guests.read, "part");
  await say("key-art", file, true);
  const r = await see(`/docs/${at(h)}`);
  assert.deepEqual([r.body.doc.title, r.body.doc.parts], ["After a doc", [{ type: "paragraph", text: "See a sheet and a deck" }, { type: "picture", text: "", file: at(file) }]]);
  const f = await drive.put(lane("hub"), { name: "refs.txt", mime: "text/plain", share: ALL }, Buffer.from("From FILE-9"));
  await say("key-hub", f, true);
  assert.equal((await see(`/drive/${at(f)}/open`)).text, "From a file");
});

test("a name written in escapes, or something carried inside a file that can't be read, keeps the file shut", async () => {
  for (const [name, mime, bytes] of [["css.html", "text/html", "<style>p::after{content:'Mari\\67 old'}</style><p>x</p>"], ["b64.html", "text/html", '<a href="data:text/plain;base64,TWFyaWdvbGQ=">x</a>'],
                                   ["img.md", "text/markdown", "![x](data:image/jpeg;base64,AAAA)"], ["ent.md", "text/markdown", "M&#97;rigold"], ["hex.md", "text/markdown", "M&#x61;rigold"], ["json.txt", "text/plain", '{"a":"M\\u0061rigold"}']] as const)
    assert.equal((await say("key-hub", await drive.put(lane("hub"), { name, mime, share: ALL }, Buffer.from(bytes)), true)).status, 409, name);
  const plain = await drive.put(lane("hub"), { name: "log.txt", mime: "text/plain", share: ALL }, Buffer.from("data: 3, 4 in C:\\tides\\noon &amp; after"));
  assert.equal((await say("key-hub", plain, true)).status, 200);
});

test("an id is one string", async () => {
  const h = doc(lane("game"), "Listed", ["x"]);
  assert.equal((await call("key-game", "POST", "/api/workspace/guests", { id: [h], read: true })).status, 404);
});

test("the longest file is read in a moment, whatever is in it", { timeout: 20_000 }, async () => {
  const M = 1024 * 1024 - 8;
  for (const [name, mime, s] of [["wide.csv", "text/csv", ",".repeat(M / 2) + "\n".repeat(M / 2)], ["nums.txt", "text/plain", "1,".repeat(M / 2)], ["cmt.html", "text/html", "<!--".repeat(M / 4)], ["sty.html", "text/html", "<style>".repeat(M / 7)], ["tag.html", "text/html", "<p".repeat(M / 2)], ["quo.csv", "text/csv", '"'.repeat(M - 1) + ";"]] as const)
    assert.equal((await say("key-hub", await drive.put(lane("hub"), { name, mime, share: ALL }, Buffer.from(s)), true)).status, 200, name);
});

test("a table in a file is read down its columns, whichever mark parts them (E-166)", async () => {
  for (const [i, by] of [";", "\t"].entries()) {
    const h = await drive.put(lane("hub"), { name: `cols${i}.csv`, mime: "text/csv", share: ALL }, Buffer.from(["Mari", '"Ash, the elder"'].join(by) + "\n" + ["gold", "tree"].join(by) + "\n"));
    assert.equal((await say("key-hub", h, true)).status, 409, JSON.stringify(by));
  }
});

test("an HTML file's own code is left as it works, and still tells no number of ours and no pay (E-166)", async () => {
  const page = '<style>.file-1{color:red}</style><p class="file-1" title="DOC-21">See doc-3 for 240 staters, if a < b.</p><script>const file_1 = document.querySelector(".file-1"), n = "240 staters";</script><!-- doc-4 -->';
  const h = await drive.put(lane("hub"), { name: "code.html", mime: "text/html", share: ALL }, Buffer.from(page));
  assert.equal((await say("key-hub", h, true)).status, 200);
  assert.equal((await see(`/drive/${at(h)}/open`)).text,
    '<style>.file-1{color:red}</style><p class="file-1" title="a doc">See a doc for some staters, if a < b.</p><script>const file_1 = document.querySelector(".file-1"), n = "some staters";</script><!-- a doc -->');
});

test("an HTML file's words are read with their codes undone, in the page and in what a tag shows (E-166)", async () => {
  const h = await drive.put(lane("hub"), { name: "codes.html", mime: "text/html", share: ALL }, Buffer.from('<p id="doc-7" title="see doc-7">240&nbsp;staters for DOC&#45;7, 1 &lt; 2 &amp; so on.</p><p>Fish &amp; chips</p>'));
  assert.equal((await say("key-hub", h, true)).status, 200);
  assert.equal((await see(`/drive/${at(h)}/open`)).text, '<p id="doc-7" title="see a doc">some staters for a doc, 1 &lt; 2 &amp; so on.</p><p>Fish &amp; chips</p>');
});

test("rewording an HTML file changes only the words it means to, whatever codes stand round them (E-166)", async () => {
  const cases: [string, string][] = [
    ['<p title="x > DOC&#45;7 &quot; onmouseover=&quot;go()">z</p>', '<p title="x > a doc &quot; onmouseover=&quot;go()">z</p>'],
    ["<p title='x > DOC&#45;7 &#39; onmouseover=&#39;go()'>z</p>", "<p title='x > a doc &#39; onmouseover=&#39;go()'>z</p>"],
    ["<p>&copy; 2026 caf&eacute; &hearts; 240&nbsp;staters &lt;b&gt;</p>", "<p>&copy; 2026 caf&eacute; &hearts; some staters &lt;b&gt;</p>"],
    ['<script>a = \'<i title="DOC&#45;7 <b>">\';</script>', '<script>a = \'<i title="a doc <b>">\';</script>'],
    ['<input value="240&nbsp;staters"><p title=DOC&#45;7>z</p><!-- 240&nbsp;staters -->', '<input value="some staters"><p title=a&#32;doc>z</p><!-- some staters -->'],
    ["<p>DOC-7&eacute; D&shy;OC-7 &#50;40 staters, &amp;#45;</p>", "<p>a doc&eacute; a doc some staters, &amp;#45;</p>"],
    ['<p id="doc-7" class="file-1">plain</p>', '<p id="doc-7" class="file-1">plain</p>'],
  ];
  for (const [from, to] of cases) {
    const h = await drive.put(lane("hub"), { name: "codes.html", mime: "text/html", share: ALL }, Buffer.from(from));
    assert.equal((await say("key-hub", h, true)).status, 200, from);
    assert.equal((await see(`/drive/${at(h)}/open`)).text, to);
  }
});
