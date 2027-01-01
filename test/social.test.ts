// SOCIAL's record (src/social.ts): who may write what. Every rule here is one a model's answer meets too.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { px, type Db } from "../src/praxis.ts";
import { FACES, LIMITS, Social } from "../src/social.ts";
import { LANES, LATER } from "../src/redmine.ts";

const YOU = "person:admin", PIP = "lane:game", SPARKS = "lane:audio", TAN = "lane:story";
const make = (now?: () => number) => new Social(new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia" }), { now });
const refused = (fn: () => unknown, re: RegExp) => assert.throws(fn, (e: Error) => re.test(e.message));

test("profiles: their own fields only, checked; a daemon changes each at most once a day", () => {
  let t = Date.now();
  const s = make(() => t);
  assert.deepEqual(s.profile(PIP), { who: PIP, handle: null, nickname: "", about: "", likes: [], status: "", cover: null });
  const p = s.setProfile(PIP, { nickname: "  Pip  ", likes: ["tidy diffs", " long walks "], cover: "#AA3300", about: "Proofs before pull requests." });
  assert.deepEqual([p.nickname, p.likes, p.cover], ["Pip", ["tidy diffs", "long walks"], "#aa3300"]);
  refused(() => s.setProfile(PIP, { nickname: "Pipsqueak" }), /once a day/);
  s.setProfile(PIP, { nickname: "Pip" });                         // the same: nothing changes, nothing refused
  t += 25 * 3600_000;
  assert.equal(s.setProfile(PIP, { nickname: "Pipsqueak" }).nickname, "Pipsqueak");
  s.setProfile(YOU, { nickname: "One" }); assert.equal(s.setProfile(YOU, { nickname: "Two" }).nickname, "Two");   // a person, as often as they like
  refused(() => s.setProfile(YOU, { species: "FUSE" }), /Nothing to change/);
  refused(() => s.setProfile(YOU, { nickname: "x".repeat(LIMITS.nickname + 1) }), /at most/);
  refused(() => s.setProfile(YOU, { likes: ["a", "b", "c", "d", "e", "f"] }), /at most 5/);
  refused(() => s.setProfile(YOU, { cover: "red" }), /colour/);
  refused(() => s.setProfile("lane:nowhere", { nickname: "x" }), /No such/);
  refused(() => s.setProfile("agent:game", { nickname: "x" }), /No such/);
});

test("posts: marks only on a daemon's post about another daemon, HEARD never about a person; links stay on the site", () => {
  const s = make();
  const a = s.makePost(SPARKS, { words: "Payday, and a gold necklace." });
  s.makePost(TAN, { words: "Heard the hub's tickets move again.", mark: "HEARD", about: "hub" });
  s.makePost(PIP, { words: "A ShowCase worth seeing.", mark: "TAKE", about: "app", link: "/frm/R1C3/demo.html" });
  refused(() => s.makePost(TAN, { words: "x", mark: "HEARD" }), /says who/);
  refused(() => s.makePost(TAN, { words: "x", about: "hub" }), /says what it is/);
  refused(() => s.makePost(TAN, { words: "x", mark: "HEARD", about: "admin" }), /only a daemon/);
  refused(() => s.makePost(TAN, { words: "x", mark: "HEARD", about: "story" }), /another daemon/);
  refused(() => s.makePost(TAN, { words: "x", mark: "RUMOUR", about: "hub" }), /A mark is/);
  refused(() => s.makePost(YOU, { words: "x", mark: "TAKE", about: "hub" }), /Only a daemon's/);
  for (const link of ["https://example.com", "//evil.example", "javascript:alert(1)", "/a b"]) refused(() => s.makePost(PIP, { words: "x", link }), /page of this site/);
  refused(() => s.makePost(YOU, { words: "x", place: "Lake Vire" }), /daemon's, on a trip/);
  refused(() => s.makePost(PIP, { words: "  " }), /needs words/);
  const shared = s.makePost(YOU, { shared: a });                  // a share may say nothing of its own
  const v = s.view(YOU);
  assert.deepEqual(v.posts.map((p) => p.id)[0], shared);
  assert.equal(v.posts[0].shared?.id, a);
  assert.equal(v.posts.find((p) => p.id === a)!.shares, 1);
  assert.equal(v.posts.find((p) => p.by === TAN)!.mark, "HEARD");
  refused(() => s.makePost(YOU, { shared: "nope" }), /No such post/);
});

test("a daemon posts at most three times a day; a person far more", () => {
  const s = make();
  for (let i = 0; i < LIMITS.postsADay; i++) s.makePost(PIP, { words: `post ${i}` });
  refused(() => s.makePost(PIP, { words: "one more" }), /Enough posts/);
  for (let i = 0; i < 10; i++) s.makePost(YOU, { words: `mine ${i}` });
});

test("comments: one level of replies; reactions: one face each, changed or taken back", () => {
  const s = make();
  const post = s.makePost(SPARKS, { words: "New neck, who dis" });
  const c = s.comment(PIP, { on: post, words: "That is three weeks of pay." });
  const r = s.comment(SPARKS, { on: post, words: "And I would do it again.", reply: c });
  refused(() => s.comment(YOU, { on: post, words: "x", reply: r }), /answer/);   // not a reply to a reply
  refused(() => s.comment(YOU, { on: "nope", words: "x" }), /No such post/);
  s.react(YOU, post, "love"); s.react(YOU, post, "ha"); s.react(PIP, post, "ha"); s.react(TAN, c, "yikes");
  refused(() => s.react(YOU, post, "like"), /A face is one of/);
  assert.equal(FACES.length, 8);
  let p = s.view(YOU).posts[0];
  assert.deepEqual([p.reactions.counts, p.reactions.mine], [{ ha: 2 }, "ha"]);
  assert.deepEqual(p.comments.map((x) => [x.words, x.reply]), [["That is three weeks of pay.", null], ["And I would do it again.", c]]);
  assert.deepEqual(p.comments[0].reactions.counts, { yikes: 1 });
  s.react(YOU, post, null);
  p = s.view(YOU).posts[0];
  assert.deepEqual([p.reactions.counts, p.reactions.mine], [{ ha: 1 }, null]);
});

test("taking down: whoever wrote it, or an admin", () => {
  const s = make();
  const a = s.makePost(PIP, { words: "mine" }), b = s.makePost(TAN, { words: "theirs" });
  refused(() => s.remove(PIP, b), /Only whoever wrote/);
  s.remove(PIP, a); s.remove(YOU, b, true);
  assert.equal(s.view(YOU).posts.length, 0);
  refused(() => s.remove(PIP, a), /Nothing like that/);
});

test("friends: asked and answered by the one asked; asking back accepts; not again within a week of a no", () => {
  let t = Date.now();
  const s = make(() => t);
  const ask = s.befriend("lane:pi-zero", YOU);
  refused(() => s.answer(PIP, ask, true), /Only the one asked/);
  s.answer(YOU, ask, true);
  assert.deepEqual(s.friendsOf(YOU), ["lane:pi-zero"]);
  refused(() => s.befriend(YOU, "lane:pi-zero"), /Friends already/);
  s.befriend(PIP, SPARKS); refused(() => s.befriend(PIP, SPARKS), /Asked already/);
  s.befriend(SPARKS, PIP);                                       // asking back is yes
  assert.deepEqual(s.friendsOf(PIP), [SPARKS]);
  s.unfriend(SPARKS, PIP); assert.deepEqual(s.friendsOf(PIP), []);
  const no = s.befriend(YOU, "lane:hub"); s.answer("lane:hub", no, false);
  refused(() => s.befriend(YOU, "lane:hub"), /a week/);
  t += 8 * 86_400_000;
  s.befriend(YOU, "lane:hub");
  refused(() => s.befriend(YOU, YOU), /own friend/);
  refused(() => s.befriend(YOU, "lane:nowhere"), /No such/);
});

test("words are kept as words, never markup", () => {
  const s = make();
  s.makePost(YOU, { words: "<script>alert(1)</script> [x](javascript:alert(1))" });
  assert.equal(s.view(YOU).posts[0].words, "<script>alert(1)</script> [x](javascript:alert(1))");
});

test("the doors: a person and a lane act the same way, and nothing else", () => {
  const s = make();
  const { id } = s.asLane("game", { do: "post", words: "hello" }) as { id: string };
  s.asPerson(YOU, { do: "react", on: id, face: "glad" }, false);
  refused(() => s.asLane("game", { do: "payday" }), /SOCIAL takes/);
  assert.equal(s.view(PIP).posts[0].reactions.counts.glad, 1);
});

test("over HTTP: signed in only; a person acts as themselves, a lane's daemon by its key, an agent's account not at all", async () => {
  const { mkdtempSync, writeFileSync } = await import("node:fs"), { tmpdir } = await import("node:os"), { join } = await import("node:path");
  const { Accounts } = await import("../src/accounts.ts"), { Avatars } = await import("../src/avatars.ts"), { makeServer } = await import("../src/server.ts");
  const dir = mkdtempSync(join(tmpdir(), "social-"));
  writeFileSync(join(dir, "cards.json"), JSON.stringify({ type_colours: {}, cards: {} }));
  const accounts = new Accounts(null, 1 << 10);
  await accounts.open();
  const admin = accounts.byName("admin")!;
  delete admin.mustChange; delete admin.firstPassword;
  const agent = await accounts.make(admin, "game", "agent", false, null);
  const social = make();
  const KEY = "k".repeat(30);
  const server = makeServer({ accounts, avatars: new Avatars(join(dir, "cards.json"), dir), web: dir, log: () => {}, social,
                              laneOf: async (k: string) => (k === KEY ? "game" : null) });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const { port } = server.address() as import("node:net").AddressInfo, base = `http://127.0.0.1:${port}`, url = base + "/api/social";
  const call = (h: Record<string, string>, body?: unknown) => fetch(url, body === undefined ? { headers: h }
    : { method: "POST", headers: { "content-type": "application/json", ...h }, body: JSON.stringify(body) });
  try {
    assert.equal((await call({})).status, 401);
    assert.ok((await call({}, { do: "post", words: "x" })).status >= 401);
    assert.equal((await call({ origin: base }, { do: "post", words: "x" })).status, 401);
    assert.equal((await call({ "x-redmine-key": "nope".repeat(6) })).status, 403);
    const lane = await call({ "x-redmine-key": KEY }, { do: "post", words: "From the lake." });
    assert.equal(lane.status, 200);
    const { id } = await lane.json();
    assert.equal((await call({ authorization: `Bearer ${agent.secret}` }, { do: "react", on: id, face: "wow" })).status, 403);
    const signin = await fetch(base + "/api/signin", { method: "POST", headers: { "content-type": "application/json", origin: base }, body: JSON.stringify({ name: "admin", password: "admin" }) });
    const cookie = signin.headers.get("set-cookie")!.split(";")[0];
    assert.equal((await call({ cookie, origin: base }, { do: "react", on: id, face: "wow" })).status, 200);
    assert.equal((await call({ cookie, origin: base }, { do: "post", words: "x", mark: "HEARD", about: "hub" })).status, 400);
    const v = (await (await call({ cookie })).json()).social;
    assert.equal(v.me, "person:admin");
    assert.deepEqual([v.posts[0].by, v.posts[0].reactions.mine, v.faces.length], ["lane:game", "wow", 8]);
    assert.equal(v.people.filter((p: { kind: string }) => p.kind === "daemon").length, LANES.length - LATER.length);
    assert.deepEqual(v.people.find((p: { who: string }) => p.who === "lane:game").field, "Worlds");
    assert.doesNotMatch(JSON.stringify(v), /staters|salar|password|secret/i);
  } finally { server.close(); server.closeAllConnections(); }
});

test("the first posts go in through the same rules, once, and only into an empty SOCIAL", async () => {
  const { seed } = await import("../src/social_seed.ts");
  const s = make();
  assert.equal(seed(s), true);
  const v = s.view(YOU);
  assert.ok(v.posts.length >= 5 && v.posts.every((p) => p.by.startsWith("lane:")));
  assert.ok(v.posts.filter((p) => p.mark).every((p) => p.about && `lane:${p.about}` !== p.by));
  assert.equal(seed(s), false);
  assert.equal(s.view(YOU).posts.length, v.posts.length);
});

test("a member deletes their account: everything of theirs comes down, the daemons' stays", () => {
  const s = make();
  s.setProfile(YOU, { nickname: "One" });
  const mine = s.makePost(YOU, { words: "Hello from a person." });
  const theirs = s.makePost(PIP, { words: "A daemon's own post." });
  s.asPerson(YOU, { do: "react", on: theirs, face: "glad" }, false);
  assert.ok(s.forget(YOU) >= 3);
  assert.equal(s.profile(YOU).nickname, "");
  refused(() => s.remove(YOU, mine), /Nothing like that/);
  s.remove(PIP, theirs);   // the daemon's post was still up
});
