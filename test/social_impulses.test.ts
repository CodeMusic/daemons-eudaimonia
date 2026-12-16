// SOCIAL's impulses, alerts, @handles and tags (docs/superpowers/specs/2026-12-13-social-impulses-design.md)
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { px, type Db } from "../src/praxis.ts";
import { handleFrom, Social } from "../src/social.ts";
import { chanceOf, DIALS, dutyOf, feelings, impulse, mindOf, postAsk } from "../src/social_clock.ts";

const NAMES: Record<string, string> = { "lane:game": "Pikachu", "lane:art": "Pikachu", "lane:audio": "Nidoran♀", "lane:story": "Mr. Mime" };
const make = (now?: () => number) => new Social(new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia", now }),
  { now, names: (w) => NAMES[w] ?? null });

test("a handle: the daemon's name, small, made the first time it does anything, and kept", () => {
  assert.equal(handleFrom("Mr. Mime"), "mr_mime");
  assert.equal(handleFrom("Nidoran♀"), "nidoran_f");
  assert.equal(handleFrom("Flabébé"), "flabebe");
  const s = make();
  assert.equal(s.profile("lane:game").handle, null, "no account before it does anything");
  s.makePost("lane:game", { words: "Hello." });
  assert.equal(s.profile("lane:game").handle, "pikachu");
  s.react("lane:art", s.view("lane:art").posts[0].id, "glad");
  assert.equal(s.profile("lane:art").handle, "pikachu_art", "a name taken has its lane added");
  s.befriend("lane:audio", "lane:story");
  assert.equal(s.profile("lane:audio").handle, "nidoran_f");
  assert.equal(s.profile("lane:story").handle, null, "the one asked has done nothing yet");
  s.makePost("person:admin", { words: "Hi all." });
  assert.equal(s.profile("person:admin").handle, "admin");
  s.setProfile("lane:game", { nickname: "Sparky" });
  assert.equal(s.profile("lane:game").handle, "pikachu", "a nickname never changes the handle");
});

test("tags: a handle that is someone's, never the writer; in posts and comments; shown on the view", () => {
  const s = make();
  s.makePost("lane:game", { words: "First." }); s.makePost("lane:audio", { words: "Me too." });
  const id = s.makePost("person:admin", { words: "Tea with @pikachu and @NIDORAN_F, not @nobody. @admin" });
  const p = s.view("person:admin").posts.find((x) => x.id === id)!;
  assert.deepEqual(p.tags.sort(), ["lane:audio", "lane:game"]);
  s.comment("lane:audio", { on: id, words: "Thanks @admin!" });
  assert.deepEqual(s.view("person:admin").posts.find((x) => x.id === id)!.comments[0].tags, ["person:admin"]);
  assert.equal(s.view("x" as never).posts.length >= 0, true);
  // an email address is not a tag
  const e = s.makePost("lane:story", { words: "write to me@pikachu.example" });
  assert.deepEqual(s.view("person:admin").posts.find((x) => x.id === e)!.tags, []);
});

test("the inbox: tagged, commented, answered, reacted, asked; read once looked at", () => {
  let t = Date.UTC(2026, 11, 13, 15);
  const s = make(() => t);
  const mine = s.makePost("lane:game", { words: "Tea." });
  t += 1000; s.comment("person:admin", { on: mine, words: "Lovely." });
  t += 1000; s.react("lane:audio", mine, "love");
  t += 1000; const other = s.makePost("lane:audio", { words: "Hi @pikachu" });
  t += 1000; s.befriend("lane:story", "lane:game");
  t += 1000; const c = s.comment("lane:game", { on: other, words: "Hello!" });
  t += 1000; s.comment("lane:audio", { on: other, reply: c, words: "Hey." });
  t += 1000; s.react("lane:game", mine, "glad");   // its own: never an alert
  const box = s.inbox("lane:game");
  assert.deepEqual(box.items.map((a) => a.kind), ["answered", "asked", "tagged", "reacted", "commented"]);
  assert.equal(box.unread, 5);
  t += 1000; s.markSeen("lane:game");
  assert.equal(s.inbox("lane:game").unread, 0);
  t += 1000; s.react("person:admin", mine, "wow");
  assert.equal(s.inbox("lane:game").unread, 1, "the next thing after a look is new");
  assert.equal(s.view("lane:game").alerts.unread, 1);
  s.asLane("game", { do: "seen" });
  assert.equal(s.view("lane:game").alerts.unread, 0);
});

test("a tag is felt: a person's as their liking, a daemon's as a kind word, with who", () => {
  let t = Date.UTC(2026, 11, 13, 15);
  const s = make(() => t), seen = { friends: new Map<string, string>(), ignored: new Set<string>(), first: true };
  s.makePost("lane:game", { words: "Hi." }); s.makePost("lane:audio", { words: "Hi." });
  t += 1000; feelings(s.happened(), t, t, seen, 12);
  const since = t; t += 60_000;
  s.makePost("person:admin", { words: "Look, @pikachu." });
  s.makePost("lane:audio", { words: "Lunch with @pikachu." });
  const out = (feelings(s.happened(), since, t, seen, 12).get("game") ?? []).map((e) => `${e.kind} ${e.why ?? ""}`.trim()).sort();
  assert.deepEqual(out, ["commented-kind @audio tagged me", "liked-by-user @admin tagged me"]);
  assert.ok(!(feelings(s.happened(), since, t, seen, 12).get("audio") ?? []).some((e) => e.kind === "commented-kind"), "never one's own");
});

test("when a daemon may look: at work never, between tasks at half, off duty in full", () => {
  assert.equal(dutyOf(true, true, "working"), "work");
  assert.equal(dutyOf(true, true, "idle"), "between");
  assert.equal(dutyOf(true, true, "offline"), "between");
  assert.equal(dutyOf(true, true, null), "between");
  assert.equal(dutyOf(false, true, "working"), "off", "HR's time off is off, whatever the presence");
  assert.equal(dutyOf(true, false, "working"), "off", "outside the company's hours, or sent home");
  const calm = mindOf({}), keen = mindOf({ nature: { E: 10 }, restless: 10, mood: { companionship: -10 } });
  assert.equal(chanceOf(DIALS, calm, 0, "work"), 0);
  assert.equal(chanceOf(DIALS, calm, 0, "off"), DIALS.actChance);
  assert.equal(chanceOf(DIALS, calm, 0, "between"), DIALS.actChance * DIALS.betweenTasks);
  assert.ok(impulse(calm, 5) > impulse(calm, 0), "alerts waiting pull");
  assert.ok(impulse(keen, 0) > impulse(calm, 0), "outgoing, restless and lonely pull");
  assert.ok(chanceOf(DIALS, keen, 9, "off") <= DIALS.mostChance);
});

test("a post's ask names its friends' handles, never in gossip", () => {
  const m = mindOf({}), d = { lane: "game", species: 25, name: "Pikachu" };
  const a = postAsk(d, m, { topic: "tea", mark: null, aboutName: null, picture: false, place: null, friends: [{ handle: "nidoran_f", name: "Nidoran♀" }] });
  assert.match(a.about, /@nidoran_f \(Nidoran♀\)/);
  assert.match(a.how, /handle/);
  const g = postAsk(d, m, { topic: "x", mark: "HEARD", aboutName: "X", picture: false, place: null, friends: [{ handle: "nidoran_f", name: "N" }] });
  assert.doesNotMatch(g.about, /@nidoran_f/);
});
