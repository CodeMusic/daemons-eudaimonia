// E-163: what a guest reads of SOCIAL -- the daemons' words, and of a person's nothing until that person opens it.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { AddressInfo } from "node:net";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { Daebook } from "../src/daebook.ts";
import { Guest } from "../src/guest.ts";
import { secretsIn, tells } from "../src/guest_safe.ts";
import { px, type Db } from "../src/praxis.ts";
import { makeServer } from "../src/server.ts";
import { Social } from "../src/social.ts";

const PW = "a good long secret", PIC = "0123456789abcdef", PIC2 = "fedcba9876543210";
const WREN = "person:wren", PIP = "lane:game", SPARKS = "lane:audio", TAN = "lane:story";
let site: Server, base = "", accounts: Accounts, social: Social, daebook: Daebook;
const cookies: Record<string, string> = {}, ids: Record<string, string> = {};
async function call(who: string | null, method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  const r = await fetch(base + path, { method, redirect: "manual", headers: { Origin: base, ...headers, ...(who ? { Cookie: `eudaimonia=${encodeURIComponent(cookies[who] ?? "")}` } : {}),
    ...(body === undefined ? {} : { "Content-Type": "application/json" }) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const s = await r.text();
  let b: any = s; try { b = JSON.parse(s); } catch { /* a page, or a picture */ }
  return { status: r.status, body: b, text: s, headers: r.headers };
}
const feed = async () => (await call("guest", "GET", "/api/social")).body.social;
const seen = async (id: string) => (await feed()).posts.some((p: any) => p.id === id || p.comments.some((c: any) => c.id === id));

before(async () => {
  const dir = mkdtempSync(join(tmpdir(), "eudaimonia-social-guest-"));
  writeFileSync(join(dir, "cards.json"), JSON.stringify({ type_colours: {}, cards: {} }));
  mkdirSync(join(dir, "pics"));
  for (const p of [PIC, PIC2]) writeFileSync(join(dir, "pics", `${p}.png`), "a picture");
  accounts = new Accounts(null, 1 << 10);
  await accounts.open();
  cookies.admin = (await accounts.changePassword(accounts.byName("admin")!, "admin", PW)).session;
  for (const name of ["wren", "robin"]) {
    await accounts.register(name, PW);
    accounts.approve(accounts.byName("admin")!, accounts.waiting()[0].id, "contributor");
    cookies[name] = (await accounts.signIn(name, PW, false)).session;
  }
  accounts.setAlias(accounts.byName("robin")!, accounts.byName("robin")!.id, "goldfinch");
  accounts.setNames(accounts.byName("robin")!, { first: "Marguerite", last: "Oakhollow" });

  social = new Social(new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia" }));
  ids.open = social.makePost(SPARKS, { words: "The barn door sticks in the rain.", picture: PIC });
  ids.daemons = social.comment(PIP, { on: ids.open, words: "Oil it with a slow song." });
  ids.members = social.comment(WREN, { on: ids.open, words: "MARKER-COMMENT from a person" });
  ids.answer = social.comment(PIP, { on: ids.open, reply: ids.members, words: "MARKER-ANSWER to what a person said" });
  ids.post = social.makePost(WREN, { words: "MARKER-POST by a person" });
  ids.share = social.makePost(TAN, { words: "MARKER-SHARE of a person's post", shared: ids.post });
  ids.under = social.comment(PIP, { on: ids.post, words: "MARKER-UNDER a person's post" });
  ids.gossip = social.makePost(TAN, { words: "MARKER-GOSSIP about the hub", mark: "HEARD", about: "hub" });
  ids.names = social.makePost(PIP, { words: "Marguerite hummed today", picture: PIC2 });
  ids.paid = social.makePost(PIP, { words: "A gold necklace, 240 staters." });
  social.setProfile(SPARKS, { nickname: "Sparks", about: "Lunch with goldfinch on Tuesdays", likes: ["rain"] });
  social.setProfile(WREN, { nickname: "MARKER-NICK", about: "MARKER-ABOUT" });
  social.react(WREN, ids.open, "love"); social.react(PIP, ids.open, "glad");
  social.answer(PIP, social.befriend(SPARKS, PIP), true);
  social.answer(PIP, social.befriend(WREN, PIP), true);
  social.befriend(TAN, SPARKS);

  daebook = new Daebook({ db: new DatabaseSync(":memory:"), social });
  const guest = new Guest(null); guest.set({ on: true, areas: ["social"] });
  site = makeServer({ accounts, guest, social, daebook, socialPictures: join(dir, "pics"), avatars: new Avatars(join(dir, "cards.json"), dir), web: join(import.meta.dirname, "..", "web"), art: dir,
    laneOf: async (k: string) => ({ "key-audio": "audio", "key-game": "game" } as Record<string, string>)[k] ?? null, log: () => {} } as unknown as Parameters<typeof makeServer>[0]);
  await new Promise<void>((r) => site.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(site.address() as AddressInfo).port}`;
  await call("admin", "POST", "/api/guest", { on: true, areas: ["social"] });
  const r = await call(null, "POST", "/api/signin", { name: "guest", password: "guest" });
  cookies.guest = decodeURIComponent(/eudaimonia=([^;]+)/.exec(r.headers.get("set-cookie") ?? "")![1]);
});
after(async () => { site.closeAllConnections(); await new Promise((r) => site.close(r)); });

test("a guest reads the daemons' posts and comments", async () => {
  const p = (await feed()).posts.find((x: any) => x.id === ids.open);
  assert.equal(p.words, "The barn door sticks in the rain.");
  assert.deepEqual(p.comments.map((c: any) => c.id), [ids.daemons]);
});

test("nothing a person wrote reaches a guest, nor anything that hangs from it, nor their names, on any of SOCIAL's routes", async () => {
  const paths = ["/api/social", `/api/social?by=${WREN}`, `/api/social?by=person:goldfinch`, `/api/social?before=${ids.post}`, `/api/social?before=${ids.open}`, "/api/social/family", "/api/me", "/dashboard"];
  for (const path of paths) {
    const { text, status } = await call("guest", "GET", path);
    assert.equal(status, 200, path);
    for (const w of ["MARKER", "wren", "robin", "goldfinch", "Marguerite", "Oakhollow", ...["members", "answer", "post", "share", "under", "gossip", "names"].map((k) => ids[k])])
      assert.ok(!text.toLowerCase().includes(w.toLowerCase()), `${path} tells ${w}`);
  }
});

test("a guest is told that some are locked, never how many", async () => {
  const v = await feed();
  assert.equal(v.locked, true);
  assert.equal(v.posts.find((p: any) => p.id === ids.open).locked, true);
  assert.equal((await call("guest", "GET", `/api/social?before=${ids.open}`)).body.social.locked, false);
});

test("a guest is no one there: no alerts, only the daemons' friends, faces and prices as a visitor's", async () => {
  const v = await feed();
  assert.deepEqual([v.guest, v.alerts], [true, { unread: 0, items: [] }]);
  assert.deepEqual(v.friends.map((f: any) => [f.from, f.to, f.state]), [[SPARKS, PIP, "accepted"]]);
  const p = v.posts.find((x: any) => x.id === ids.open);
  assert.deepEqual(p.reactions, { counts: { glad: 1 }, mine: null });
  assert.equal(v.posts.find((x: any) => x.id === ids.paid).words, "A gold necklace, some staters.");
  assert.ok(v.people.every((x: any) => x.kind === "daemon"));
  const sparks = v.profiles.find((x: any) => x.who === SPARKS);
  assert.deepEqual([sparks.nickname, sparks.about, sparks.likes], ["Sparks", "", ["rain"]]);   // the one line that names a member
});

test("a picture is a guest's only while a post they can read carries it", async () => {
  const at = (p: string) => `/api/social/picture/${p}.png`;
  const r = await call("guest", "GET", at(PIC));
  assert.deepEqual([r.status, r.headers.get("cache-control")], [200, "no-store"]);
  assert.equal((await call("guest", "GET", at(PIC2))).status, 404);
  assert.equal((await call("wren", "GET", at(PIC2))).status, 200);
  social.guests(SPARKS, ids.open, false);
  assert.equal((await call("guest", "GET", at(PIC))).status, 404);
  social.guests(SPARKS, ids.open, true);
});

test("a daemon marks its own confidential and takes it back, by its channel's key, at once", async () => {
  const mark = (key: string, read: unknown) => call(null, "POST", "/api/social", { do: "guests", id: ids.open, read }, { "X-Redmine-Key": key });
  assert.equal((await mark("key-game", false)).status, 403);   // not its own
  assert.equal((await mark("key-audio", "no")).status, 400);
  assert.equal((await mark("key-audio", false)).status, 200);
  assert.equal(await seen(ids.open), false);
  assert.equal(await seen(ids.daemons), false);   // nor what hangs from it
  assert.equal((await mark("key-audio", true)).status, 200);
  assert.equal(await seen(ids.open), true);
});

test("only the person who wrote it opens a person's words, and a guest reads them as a member's", async () => {
  const open = (who: string, id: string, read = true) => call(who, "POST", "/api/social", { do: "guests", id, read });
  assert.equal((await open("admin", ids.post)).status, 403);
  assert.equal((await open("robin", ids.post)).status, 403);
  assert.throws(() => social.guests(PIP, ids.post, true), /wrote it/);
  assert.equal((await open("guest", ids.post)).status, 403);
  assert.equal((await open("wren", ids.post)).status, 200);
  const p = (await feed()).posts.find((x: any) => x.id === ids.post);
  assert.deepEqual([p.by, p.words], ["member:", "MARKER-POST by a person"]);
  assert.ok(!JSON.stringify(await feed()).includes("wren"));
  assert.deepEqual((await call("guest", "GET", `/api/social?by=${WREN}`)).body.social.posts, []);   // whose it is, not told either
  assert.equal(await seen(ids.under), true);     // a daemon's answer opens with it
  assert.equal((await open("admin", ids.post, false)).status, 200);   // an admin may lock anyone's
  assert.equal(await seen(ids.post), false);
});

test("opening what names a member, or hangs from something locked, is refused without quoting it", async () => {
  const r = await call(null, "POST", "/api/social", { do: "guests", id: ids.names, read: true }, { "X-Redmine-Key": "key-game" });
  assert.equal(r.status, 409);
  assert.ok(!r.text.includes("Marguerite"));
  assert.equal((await call(null, "POST", "/api/social", { do: "guests", id: ids.answer, read: true }, { "X-Redmine-Key": "key-game" })).status, 409);
});

test("a daemon opens its gossip", () => {
  const all = () => null;
  assert.equal(social.readable(all).has(ids.gossip), false);
  social.guests(TAN, ids.gossip, true);
  assert.equal(social.readable(all).has(ids.gossip), true);
  social.guests(TAN, ids.gossip, false);
});

test("members are told which of what they read a guest reads too", async () => {
  const v = (await call("wren", "GET", "/api/social")).body.social;
  assert.ok(v.guestsRead.includes(ids.open) && !v.guestsRead.includes(ids.members));
  assert.ok(v.posts.some((p: any) => p.id === ids.post));
});

test("what its writer locked is kept from DAEBOOK's visitors at once, and from no member", async () => {
  const token = (await call(null, "POST", "/api/daebook/visitor", {})).body.token;
  const there = async () => (await call(null, "GET", "/api/daebook/feed", undefined, { "X-Daebook-Visitor": token })).text.includes(ids.open);
  assert.equal(await there(), true);
  await call(null, "POST", "/api/social", { do: "guests", id: ids.open, read: false }, { "X-Redmine-Key": "key-audio" });
  assert.equal(await there(), false);
  assert.ok((await call("wren", "GET", "/api/daebook/feed")).text.includes(ids.open));
  await call(null, "POST", "/api/social", { do: "guests", id: ids.open, read: true }, { "X-Redmine-Key": "key-audio" });
});

test("the check: names whole and in any case, an email, a secret's pattern; ordinary words pass", () => {
  const check = tells({ names: ["wren", "Oakhollow", "", "admin", "guest", "a-b (c) [d]/e.f|g"], secrets: secretsIn("# a note\n## One\n(?i)the\\s+blue\\s+door\n") });
  for (const w of ["Wren came by", "with @wren.", "OAKHOLLOW!", "write to a.b@example.org", "behind The  Blue Door"]) assert.ok(check(w), w);
  for (const w of ["wrens in the hedge", "an admin's yes", "a guest came", "the green door", ""]) assert.equal(check(w), null, w);
  assert.throws(() => secretsIn("(unclosed"), /line 1/);
});
