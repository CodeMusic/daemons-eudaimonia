// E-125: what a daemon is and does in SOCIAL and DAEBOOK is its own, not its lane's.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { CompanyLog } from "../src/company_log.ts";
import { Daebook } from "../src/daebook.ts";
import { px, type Db } from "../src/praxis.ts";
import { Social } from "../src/social.ts";

type Seats = Record<string, number | null>;
const NAMES: Record<number, string> = { 1: "PIP", 2: "SPARKS", 3: "TAN", 9: "ROO" };
const praxis = () => new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia" });
const of = (seats: Seats) => (who: string) => (who.startsWith("lane:") ? seats[who.slice(5)] ?? null : who.startsWith("daemon:") ? Number(who.slice(7)) : null);
const social = (seats: Seats, p = praxis()) => new Social(p, { names: (w) => NAMES[of(seats)(w) ?? 0] ?? null, species: of(seats), cap: () => 4, evidence: () => true, daemonOf: (l) => seats[l] ?? null });
const G = "lane:game", S = "lane:story", A = "lane:audio", U = "person:admin";

test("profile, posts, tags, friends and alerts go with the daemon; a newcomer starts with none (E-125)", () => {
  const seats: Seats = { game: 1, audio: 2 }, s = social(seats);
  s.setProfile(G, { nickname: "Pip" });
  s.account(A);
  const post = s.makePost(G, { words: "hello @sparks" });
  s.makePost(A, { words: "about it", mark: "TAKE", about: "game" });
  s.react(A, post, "glad"); s.comment(A, { on: post, words: "hi" });
  s.befriend(G, A); s.befriend(A, G);
  s.endorse(A, { to: G, for: "a thing", words: "good", evidence: "x" });
  seats.game = 9; seats.story = 1;
  assert.deepEqual([s.profile(G).nickname, s.profile(S).nickname, s.profile(S).handle], ["", "Pip", "pip"]);
  assert.deepEqual([s.friendsOf(G), s.friendsOf(S), s.friendsOf(A)], [[], [A], [S]]);
  assert.deepEqual([s.endorsements(G).length, s.endorsements(S).length], [0, 1]);
  const v = s.view(U);
  assert.deepEqual(v.posts.map((p) => [p.by, p.about]).sort(), [[A, "story"], [S, null]].sort());
  assert.deepEqual([s.inbox(G).items.length, s.inbox(S).items.map((x) => x.kind).sort()], [0, ["commented", "reacted"]]);
  assert.deepEqual([s.handles().get("pip"), s.account(G), s.handles().get("roo")], [S, "roo", G], "a handle stays its daemon's");
  assert.throws(() => s.remove(G, post), /Only whoever wrote it/);
  s.remove(S, post);
});

test("a daemon with no lane keeps its name, posts and friends, and nobody can act as it (E-125)", () => {
  const seats: Seats = { game: 1, audio: 2 }, s = social(seats);
  s.makePost(G, { words: "still here" }); s.befriend(G, A); s.befriend(A, G); s.befriend(U, G); s.befriend(G, U);
  seats.game = null;
  assert.equal(s.view(U).posts[0].by, "daemon:1");
  assert.equal(s.profile("daemon:1").handle, "pip");
  assert.deepEqual(s.friendsOf(A), ["daemon:1"]);
  assert.equal(s.everyone().includes("daemon:1"), false, "the clock does not think of it");
  assert.throws(() => s.makePost("daemon:1", { words: "no" }), /No such someone/);
  assert.throws(() => s.makePost(G, { words: "no" }), /No daemon works in that channel/);
  assert.throws(() => s.befriend(A, G), /No daemon works in that channel/);
  s.unfriend(U, "daemon:1");
  seats.game = 1;
  assert.deepEqual(s.friendsOf(G), [A], "back, it has its friends");
});

test("a couple, its child and its leave go with the daemons (E-125)", () => {
  const seats: Seats = { game: 1, audio: 2, art: 3 }, s = social(seats);
  const c = new CompanyLog(praxis(), { daemonOf: (l) => seats[l] ?? null, fork: (by, x) => void s.fork(by, true, x) });
  s.befriend(G, A); s.befriend(A, G);
  for (const step of ["seeing", "partners", "home"]) s.courtAnswer(A, s.court(G, A, step), true);
  const relation = s.family().relations[0].id;
  const ask = c.askChild("game", "audio", { relation, name: "Bit", species: 2, nature: "0 0 0 0 0", why: "we would like one" });
  seats.game = 9; seats.story = 1;
  assert.deepEqual([s.family().relations[0].a, s.family().relations[0].b], [S, A]);
  assert.throws(() => s.court(G, A, "seeing"), /Friends first/, "a newcomer inherits no partner");
  c.ruleChild(U, ask, "approved");
  assert.deepEqual(s.family().families[0].parents, [S, A]);
  assert.equal(s.kin(S, "kin:bit"), true); assert.equal(s.kin(G, "kin:bit"), false);
  assert.deepEqual(c.away().map((a) => a.lane).sort(), ["audio", "story"], "the parents' leave, not the newcomer's");
});

test("what SOCIAL and DAEBOOK kept by lane becomes the daemon's, once (E-125)", () => {
  const seats: Seats = { game: 1, audio: 2 }, p = praxis(), old = new Social(p), db = new DatabaseSync(":memory:");
  old.setProfile(G, { about: "my own words" }); old.account(A);
  const post = old.makePost(A, { words: `hi @${old.profile(G).handle}`, mark: "FACT", about: "game" });
  old.befriend(G, A); old.befriend(A, G);
  const was = new Daebook({ db, social: old }), v = was.who(was.visitor(1).token)!;
  was.follow(v, G, true); was.react(v, "life", old.makePost(G, { words: "mine" }), "glad"); was.react(v, "life", post, "ha");
  const s = social(seats, p), b = new Daebook({ db, social: s }), shown = JSON.stringify([s.profile(G), b.followers(G)]);
  assert.equal(b.followers(G), 0, "not yet the daemon's");
  const before = JSON.stringify(old.view(U));
  s.nameDaemons(); b.nameDaemons();
  const events = p.items(p.spaces()[0].id, {}).map((i) => p.log(i.id).length);
  s.nameDaemons(); b.nameDaemons();
  assert.deepEqual(p.items(p.spaces()[0].id, {}).map((i) => p.log(i.id).length), events, "the second time changes nothing");
  assert.equal(JSON.stringify(s.view(U)), before, "everyone reads what they read before");
  assert.ok(shown.includes("my own words"), "what a profile says about itself is left alone");
  assert.equal(s.profile(G).about, "my own words");
  assert.deepEqual([b.followers(G), [...b.crowdSince(0)].sort()], [1, [["audio", 1], ["game", 1]]]);
  seats.game = 9; seats.story = 1;
  assert.deepEqual([b.followers(G), b.followers(S), (b.me(v) as { follows: string[] }).follows], [0, 1, [S]]);
  assert.deepEqual([...b.crowdSince(0)].sort(), [["audio", 1], ["story", 1]]);
  b.follow(v, S, false);
  assert.equal(b.followers(S), 0);
});
