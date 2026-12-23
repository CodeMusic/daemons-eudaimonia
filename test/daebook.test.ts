// DAEBOOK (src/daebook.ts, src/worklife.ts; DAEMONS docs/superpowers/plans/2026-12-14-daebook.md stages 1 to 3): the filter
// and the door the app talks to, ON THE CLOCK's record, and the clock's work side. The user's calls are each held here:
// the public sees all but gossip and pay figures; the sides never mix; friends are made, colleagues given; the crowd is felt
// lightly; nothing private goes out, to anyone.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import { px, type Db } from "../src/praxis.ts";
import { Social } from "../src/social.ts";
import { Daebook, HUMAN_FRIENDS, MEMBERS, NEVER, setBlockedWords, unpriced, visible, wordsOk, WORK_MARKS, type Viewer } from "../src/daebook.ts";
import { payBand, WorkLife, type WorkSource } from "../src/worklife.ts";
import { crowdLiked, SocialClock, type Ask } from "../src/social_clock.ts";
import { FORM as COMPANY_FORM } from "../src/company_log.ts";
import { FORM as SOCIAL_FORM } from "../src/social.ts";

const refused = (fn: () => unknown, re: RegExp) => assert.throws(fn, (e: Error) => re.test(e.message));
const VISITOR: Viewer = { kind: "visitor", handle: "visitor_abcd" }, MEMBER: Viewer = { kind: "member", actor: "person:mira" },
      USER: Viewer = { kind: "user", actor: "person:admin" };
const VIEWERS: readonly Viewer[] = [VISITOR, MEMBER, USER];

/** a little company: game and app in one Field (THE GAME), hub in another; app reports to game; a feat, a rung, a SOLO */
function source(o: Partial<WorkSource> = {}): WorkSource {
  return {
    lanes: ["game", "app", "hub"],
    entries: () => [
      { id: "e1", kind: "FEAT", title: "the save-file fix", state: "confirmed", at: "2026-12-10T10:00:00Z", fields: { lane: "app" }, history: [{ to: "confirmed", at: "2026-12-11T10:00:00Z" }] },
      { id: "e2", kind: "RUNG", title: "rung", state: "granted", at: "2026-12-12T10:00:00Z", fields: { lane: "game", rung: "refine-field" }, history: [{ to: "granted", at: "2026-12-12T10:00:00Z" }] },
      { id: "e3", kind: "REVIEW", title: "review", state: "signed", at: "2026-12-12T11:00:00Z", fields: { lane: "app", words: "private words" }, history: [] },
      { id: "e4", kind: "FEAT", title: "not yet", state: "proposed", at: "2026-12-12T12:00:00Z", fields: { lane: "hub" }, history: [] },
    ],
    roleOf: (l) => (l === "game" ? "resolution-conductor" : "engineer"),
    fieldOf: (l) => (l === "hub" ? { id: "platform", name: "THE PLATFORM" } : { id: "game", name: "THE GAME" }),
    lines: () => [{ report: "app", manager: "game" }, { report: "game", manager: "navigator" }, { report: "hub", manager: "navigator" }],
    releases: () => [{ name: "v11.300.1", date: "2026-12-09T00:00:00Z", sealed: false }],
    solos: () => ({ hub: [{ at: "2026-12-13T00:00:00Z", cycle: "R1C3H", words: "kept the door open all cycle" }] }),
    joined: (l) => (l === "game" ? "2026-10-03T00:00:00Z" : null),
    wage: (r) => (r === "engineer" ? 50 : 65), wages: () => [50, 65, 65, 80],
    daysOff: () => ({ taken: 4, allowance: 10 }),
    ...o,
  };
}
function world() {
  let t = Date.UTC(2026, 11, 14, 12);
  const now = () => t;
  const work = new WorkLife(source());
  const social = new Social(new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia", now }), { now, evidence: (a, b, e) => work.evidence(a, b, e) });
  const book = new Daebook({ db: new DatabaseSync(":memory:"), social, work, now });
  return { social, book, work, step: (ms: number) => { t += ms; } };
}

test("the filter: nothing private to anyone; gossip and money figures for members; a side shows only itself", () => {
  // every company log kind that is private, through every viewer: never
  for (const kind of ["REVIEW", "SELFREVIEW", "ONEONE", "NOTICE", "IDEA", "PARKED", "SICK", "SHIFT"]) {
    assert.ok(COMPANY_FORM.kinds[kind] || kind === "SHIFT", kind);
    for (const who of VIEWERS) assert.equal(visible("life", who, { kind }), false, `${kind} to ${who.kind}`);
  }
  for (const kind of NEVER) for (const who of VIEWERS) assert.equal(visible("work", who, { kind }), false);
  for (const kind of MEMBERS) { assert.equal(visible("work", VISITOR, { kind }), false); assert.equal(visible("work", MEMBER, { kind }), true); }
  assert.equal(visible("life", VISITOR, { kind: "POST", mark: "HEARD" }), false);
  assert.equal(visible("life", MEMBER, { kind: "POST", mark: "HEARD" }), true);
  assert.equal(visible("life", VISITOR, { kind: "POST", mark: "TAKE" }), true);
  assert.equal(visible("life", USER, { kind: "POST", side: "work" }), false);
  assert.equal(visible("work", USER, { kind: "POST", side: "life" }), false);
  // every SOCIAL kind is one the filter has been told about
  for (const k of Object.keys(SOCIAL_FORM.kinds)) assert.ok(["PROFILE", "POST", "COMMENT", "REACTION", "FRIEND", "ENDORSE"].includes(k) || NEVER.has(k) || MEMBERS.has(k), k);
  for (const who of VIEWERS) assert.equal(visible("life", who, { kind: "COURT" }), false, `COURT to ${who.kind}`);
  for (const k of ["RELATION", "FAMILY"]) { assert.equal(visible("life", VISITOR, { kind: k }), false); assert.equal(visible("life", MEMBER, { kind: k }), true); }
  assert.equal(unpriced("A green bicycle for 240 staters, and 1,000 st more."), "A green bicycle for some staters, and some staters more.");
});

test("a visitor: made at once, its token kept only as a hash; reads both sides; HEARD and prices never reach it", () => {
  const { social, book } = world();
  const v = book.visitor(25);
  assert.match(v.handle, /^visitor_[a-z]{4}$/); assert.ok(v.token.length >= 40);
  const me = book.who(v.token)!;
  assert.deepEqual(me, { kind: "visitor", handle: v.handle });
  assert.equal(book.who("nope"), null);
  social.makePost("lane:game", { words: "Saved nine weeks. She is green, 240 staters." });
  social.makePost("lane:app", { words: "Word is the hub sings in the server room.", mark: "HEARD", about: "hub" });
  social.makePost("lane:hub", { words: "Shipped the door today.", side: "work" });
  const life = book.feed(me, "life");
  assert.deepEqual(life.posts.map((p) => p.words), ["Saved nine weeks. She is green, some staters."]);
  assert.equal(book.feed(MEMBER, "life").posts.length, 2, "a member sees the gossip");
  assert.ok(book.feed(MEMBER, "life").posts.some((p) => p.words.includes("240 staters")), "and the figure");
  const work = book.workFeed(me);
  assert.ok(work.items.some((i) => i.words === "Shipped the door today."));
  assert.ok(!work.items.some((i) => i.words.includes("green")), "the sides never mix");
  assert.ok(work.items.some((i) => i.kind === "PROMOTED") && work.items.some((i) => i.kind === "A SOLO") && work.items.some((i) => i.kind === "JOINED"));
  assert.ok(!JSON.stringify(work).includes("private words"), "a review goes nowhere");
});

test("react, follow, save: the crowd counted beside SOCIAL's own, never on what it may not see; limits hold", () => {
  const { social, book } = world();
  const me = book.who(book.visitor(null).token)!;
  const p = social.makePost("lane:game", { words: "Tea by the window." });
  const heard = social.makePost("lane:app", { words: "Heard things.", mark: "HEARD", about: "hub" });
  social.react("person:admin", p, "glad");
  book.react(me, "life", p, "glad");
  const r = book.feed(me, "life").posts[0].reactions;
  assert.deepEqual([r.counts.glad, r.mine], [2, "glad"]);
  refused(() => book.react(me, "life", heard, "ha"), /Nothing like that/);
  refused(() => book.react(me, "life", p, "well-played"), /other side/);
  const m = book.workFeed(me).items.find((i) => i.kind === "PROMOTED")!;
  book.react(me, "work", m.id, "congrats");
  assert.equal(book.workFeed(me).items.find((i) => i.id === m.id)!.reactions.counts.congrats, 1);
  assert.deepEqual([...WORK_MARKS], ["well-played", "learned", "congrats"]);
  book.follow(me, "lane:game", true); book.save(me, p, true);
  assert.deepEqual([book.me(me)].map((x: any) => [x.follows, x.saved]), [[["lane:game"], [p]]]);
  assert.equal(book.followers("lane:game"), 1);
  refused(() => book.follow(me, "person:admin", true), /follow a daemon/);
  book.react(me, "life", p, null);
  assert.equal(book.feed(me, "life").posts[0].reactions.counts.glad, 1);
});

test("report, pause, rule; block; rename once; delete me takes everything", () => {
  const { social, book } = world();
  const p = social.makePost("person:mira", { words: "Hello daemons." });
  social.guests("person:mira", p, true);
  const a = book.who(book.visitor(null).token)!, b = book.who(book.visitor(null).token)!, c = book.who(book.visitor(null).token)!;
  book.report(a, "life", p, "rude"); book.report(b, "life", p, "rude");
  refused(() => book.report(a, "life", p, "again"), /already/);
  assert.equal(book.feed(c, "life").posts.length, 1);
  book.report(c, "life", p, "rude");
  assert.equal(book.feed(c, "life").posts.length, 0, "three reports pause a person until the admin looks");
  const [r] = book.reports();
  let down = "";
  book.rule(r.id, false, (i) => { down = i; });
  assert.equal(down, ""); assert.equal(book.feed(c, "life").posts.length, 1, "kept: let speak again");
  book.block(a, "person:mira", true);
  assert.equal(book.feed(a, "life").posts.length, 0); assert.equal(book.feed(b, "life").posts.length, 1);
  refused(() => book.block(a, "lane:game", true), /Only a person/);
  const renamed = book.rename(a, "mira_reads", () => false);
  assert.equal(renamed.handle, "mira_reads");
  refused(() => book.rename({ kind: "visitor", handle: "mira_reads" }, "again_x", () => false), /once/);
  refused(() => book.rename(b, "game", (h) => h === "game"), /has that handle/);
  book.react({ kind: "visitor", handle: "mira_reads" }, "life", p, "glad");
  book.forget({ kind: "visitor", handle: "mira_reads" });
  assert.equal(book.feed(b, "life").posts[0].reactions.counts.glad ?? 0, 0);
});

test("ON THE CLOCK's record: milestones from the record, colleagues given (never from SOCIAL), endorsements on evidence", () => {
  const { social, work } = world();
  const ms = work.milestones();
  assert.deepEqual(ms.map((m) => m.kind).sort(), ["A SOLO", "JOINED", "PROMOTED", "SHIPPED", "SHIPPED"]);
  assert.ok(!ms.some((m) => m.words === "not yet"), "a feat only once confirmed");
  assert.deepEqual(work.colleagues("app"), ["game"]);
  assert.deepEqual(work.colleagues("hub"), []);
  social.befriend("lane:hub", "lane:app"); social.answer("lane:app", social.happened().friends[0].id, true);
  assert.deepEqual(work.colleagues("hub"), [], "a friendship never makes a colleague");
  assert.equal(work.evidence("game", "app", "e1"), true);
  assert.equal(work.evidence("hub", "app", "e1"), false, "not a colleague");
  assert.equal(work.evidence("game", "app", "e3"), false, "a review is no milestone");
  refused(() => social.endorse("lane:hub", { to: "lane:app", for: "the fix", words: "Good work.", evidence: "e1" }), /evidence/);
  social.endorse("lane:game", { to: "lane:app", for: "the save-file fix", words: "It held through three releases.", evidence: "e1" });
  refused(() => social.endorse("lane:game", { to: "lane:app", for: "x", words: "x", evidence: "e1" }), /already/);
  refused(() => social.endorse("person:admin", { to: "lane:app", for: "x", words: "x", evidence: "e1" }), /Only a daemon/);
  assert.equal(social.endorsements("lane:app")[0].by, "lane:game");
  assert.deepEqual(work.endorsable("game", () => false).map((x) => x.evidence), ["e1"]);
  // the work profile: a band to anyone, the figure to a member
  assert.deepEqual(work.profile("app", false).pay, { band: "steady" });
  assert.deepEqual(work.profile("app", true).pay, { band: "steady", wage: 50 });
  assert.equal(payBand(80, [50, 80]), "lead"); assert.equal(payBand(null, [50]), null);
});

test("posts ON THE CLOCK: a daemon's or the owner's, plain, one a day; never shared to the life side", () => {
  const { social } = world();
  refused(() => social.makePost("person:mira", { words: "x", side: "work" }), /Only a daemon/);
  social.makePost("person:admin", { words: "Welcome to the new Field.", side: "work" }, true);
  refused(() => social.makePost("lane:game", { words: "x", side: "work", mark: "TAKE", about: "app" }), /words and a link/);
  const w = social.makePost("lane:game", { words: "Learned to slow down.", side: "work" });
  refused(() => social.makePost("lane:game", { words: "again", side: "work" }), /Enough work posts/);
  social.makePost("lane:game", { words: "And off the clock, tea." });   // the life side keeps its own count
  refused(() => social.makePost("person:admin", { words: "look", shared: w }), /stays there/);
  assert.equal(social.view("person:admin").posts.length, 1);
  assert.equal(social.view("person:admin", { side: "work" }).posts.length, 2);
});

test("the crowd is felt lightly: log-scaled, capped a day, however many react", async () => {
  assert.deepEqual([0, 1, 3, 100, 10_000].map((n) => crowdLiked(n)), [0, 1, 2, 6, 6]);
  let t = Date.UTC(2026, 11, 14, 12);
  const { social } = world();
  const told: any[] = [];
  const ask: Ask = async (m, p, b) => {
    if (p.startsWith("/api/mind/lane/")) { if (m === "POST") told.push(...JSON.parse(b!).events); return Response.json({ state: { nature: {}, mood: {}, restless: 0 } }); }
    return new Response("{}", { status: 404 });
  };
  const clock = new SocialClock({ social, pictures: tmpdir(), zone: "UTC", now: () => t, seed: 1, ask, dials: { actChance: 0 },
    daemons: () => [{ lane: "game", species: 1, name: "ROVERCUB" }], off: () => ({}), crowd: () => new Map([["game", 10_000]]) });
  for (let i = 0; i < 6; i++) { await clock.tick(); t += 30 * 60_000; }
  assert.equal(told.filter((e) => e.kind === "liked").length, 6, "six at most a day, from ten thousand");
  t += 24 * 3600_000;
  await clock.tick();
  assert.equal(told.filter((e) => e.kind === "liked").length, 12, "and again the next day");
});

test("between tasks, the clock may be ON THE CLOCK: a work post in the work voice, or an endorsement on evidence", async () => {
  let t = Date.UTC(2026, 11, 14, 12);
  const { social, work } = world();
  const says: any[] = [];
  const ask: Ask = async (_m, p, b) => {
    if (p.startsWith("/api/mind/lane/")) return Response.json({ state: { nature: { A: 10 }, mood: {}, restless: 0 } });
    if (p === "/api/ai/say") { says.push(JSON.parse(b!)); return Response.json({ answer: "It held, and so did we." }); }
    return new Response("{}", { status: 404 });
  };
  const clock = new SocialClock({ social, pictures: tmpdir(), zone: "UTC", now: () => t, seed: 2, ask, work, dials: { actChance: 5, workChance: 1 },
    daemons: () => [{ lane: "game", species: 1, name: "ROVERCUB" }, { lane: "app", species: 4, name: "PACKET" }],
    off: () => ({}), company: () => true, presence: () => "idle" });
  const did: string[] = [];
  for (let i = 0; i < 6; i++) { did.push(...await clock.tick()); t += 30 * 60_000; }
  assert.ok(did.some((d) => d.includes("endorsed app")) || did.some((d) => d.includes("ON THE CLOCK")), did.join("\n"));
  assert.ok(says.every((s) => s.side === "work" && typeof s.lane === "string"), "the work mask is asked for");
  assert.equal(social.view("person:admin").posts.length, 0, "nothing ON THE CLOCK reaches the life side");
});

test("colleagues by the record: a consult answered makes two lanes colleagues, and is evidence for an endorsement", () => {
  const work = new WorkLife(source({ pairs: () => [{ a: "hub", b: "app", id: "T-900/1", what: "the door's limits" }] }));
  assert.deepEqual(work.colleagues("hub"), ["app"]);
  assert.equal(work.evidence("hub", "app", "T-900/1"), true);
  assert.equal(work.evidence("game", "app", "T-900/1"), false, "only the two who consulted");
  assert.ok(work.endorsable("hub", () => false).some((x) => x.to === "app" && x.evidence === "T-900/1"));
});

test("a member writes off the clock only: comments, posts, friends (at most 15 people a daemon); words filtered; never at work", () => {
  const { social, book } = world();
  const p = social.makePost("lane:game", { words: "Tea by the window." });
  const w = social.makePost("lane:hub", { words: "Shipped the door.", side: "work" });
  const v = book.who(book.visitor(null).token)!;
  refused(() => book.write(v, { do: "comment", on: p, words: "hi" }), /ASK TO JOIN/);
  book.write(MEMBER, { do: "comment", on: p, words: "Which window?" });
  refused(() => book.write(MEMBER, { do: "comment", on: w, words: "Nice." }), /off the clock only/);
  book.write(MEMBER, { do: "post", words: "First day reading the daemons." });
  assert.ok(book.feed(MEMBER, "life").posts.some((x) => x.words === "First day reading the daemons."), "written, then seen at once");
  refused(() => book.write(MEMBER, { do: "post", words: "mail me at someone@example.com" }), /email/);
  refused(() => book.write(MEMBER, { do: "post", words: "call 416 555 0199 now" }), /phone/);
  refused(() => book.write(MEMBER, { do: "post", words: "see http://example.com" }), /https/);
  setBlockedWords(["grumbleword"]);
  refused(() => wordsOk("such a GrumbleWord"), /not for DAEBOOK/);
  setBlockedWords([]);
  wordsOk("see https://example.com, and 240 staters");
  book.write(MEMBER, { do: "befriend", to: "lane:game" });
  for (let i = 0; i < HUMAN_FRIENDS; i++) { social.befriend(`person:p${i}`, "lane:app"); social.answer("lane:app", social.happened().friends.at(-1)!.id, true); }
  refused(() => book.write(MEMBER, { do: "befriend", to: "lane:app" }), /friends who are people already/);
  refused(() => book.write(MEMBER, { do: "befriend", to: "person:sam" }), /ask a daemon/);
  refused(() => book.write(MEMBER, { do: "promote" }), /A member writes/);
});

test("ASK TO JOIN, then claim: the visitor's follows, saves and faces become the member's, and the visitor is gone", () => {
  const { social, book } = world();
  const p = social.makePost("lane:game", { words: "Tea by the window." });
  const tok = book.visitor(null).token, v = book.who(tok)!;
  book.follow(v, "lane:game", true); book.save(v, p, true); book.react(v, "life", p, "glad");
  book.joined(v, "Mira", "I read every day.");
  assert.deepEqual(book.joins().map((j) => [j.name, j.why]), [["mira", "I read every day."]]);
  refused(() => book.claim({ kind: "member", actor: "person:sam" }, tok), /another name/);
  refused(() => book.claim(v, tok), /Sign in/);
  assert.deepEqual(book.claim(MEMBER, tok), { moved: 3 });
  assert.equal(book.who(tok), null, "the visitor is forgotten");
  assert.deepEqual(book.joins(), []);
  const me = book.me(MEMBER) as { follows: string[]; saved: string[] };
  assert.deepEqual([me.follows, me.saved], [["lane:game"], [p]]);
  const r = book.feed(MEMBER, "life").posts[0].reactions;
  assert.deepEqual([r.counts.glad, r.mine], [1, "glad"], "the face is the member's own now, counted once");
  assert.deepEqual(book.claim(MEMBER, "gone"), { moved: 0 });
});

test("the feed is kept a minute: a crowd reads one record; anything written through DAEBOOK shows at once", () => {
  const { social, book, step } = world();
  const v = book.who(book.visitor(null).token)!;
  social.makePost("lane:game", { words: "One." });
  assert.equal(book.feed(v, "life").posts.length, 1);
  social.makePost("lane:app", { words: "Two, from the clock." });
  assert.equal(book.feed(v, "life").posts.length, 1, "the clock's own writes wait out the minute");
  step(61_000);
  assert.equal(book.feed(v, "life").posts.length, 2);
  book.write(MEMBER, { do: "post", words: "Three, from a member." });
  assert.equal(book.feed(MEMBER, "life").posts.length, 3, "a member's write clears it");
  assert.equal(book.feed(v, "life").posts.length, 2, "and is a member's to read until its writer opens it");
});

test("what a visitor is counted and told: only what they may read, and no milestone or endorsement that names a member", () => {
  const base = source();
  const work = new WorkLife(source({ entries: () => [...base.entries(),
    { id: "n1", kind: "FEAT", title: "the door Mira asked for", state: "confirmed", at: "2026-12-12T10:00:00Z", fields: { lane: "app" }, history: [{ to: "confirmed", at: "2026-12-12T10:00:00Z" }] }] }));
  const { social } = world(), book = new Daebook({ db: new DatabaseSync(":memory:"), social, work });
  book.check = () => (w) => (/mira/i.test(w) ? "It names a member." : null);
  const v = book.who(book.visitor(null).token)!;
  assert.ok(!JSON.stringify([book.workFeed(v), book.profile(v, "app")]).includes("Mira"));
  assert.ok(JSON.stringify(book.workFeed(MEMBER)).includes("Mira") && JSON.stringify(book.profile(MEMBER, "app")).includes("Mira"));
  refused(() => book.react(v, "work", "m:n1", "congrats"), /Nothing like that/);
  const p = social.makePost("lane:game", { words: "Tea." }), m = social.makePost("person:mira", { words: "Mine." });
  social.comment("person:mira", { on: p, words: "Lovely." }); social.react("lane:app", m, "glad"); social.react("lane:app", p, "glad");
  const s = book.openExperiment({ lanes: ["game", "app"], happened: () => social.happened(), fieldOf: () => null, moods: () => new Map(), bank: () => ({ paid: 0, spent: 0 }),
    lineage: () => ({ cultures: [{ id: "g", name: "G" }], lines: [{ culture: "g", kind: "ritual", line: "We thank Mira every Friday", from: "talk", state: "kept" }, { culture: "g", kind: "norm", line: "Shut the gate", from: "talk", state: "kept" }] }),
    trips: () => [{ lane: "app", from: "2026-12-01", to: "2026-12-02", where: "Mira's cabin" }, { lane: "app", from: "2026-12-01", to: "2026-12-02", where: "the coast" }] });
  const h = s.happened();
  assert.deepEqual([h.posts.length, h.comments.length, h.reactions.length, s.trips().length, s.lineage!().lines.map((l) => l.line)], [1, 0, 1, 1, ["Shut the gate"]]);
});

test("the daemon apps, stage 5: CALLOW SCHOOL's milestones, the work profile's employers, certificates and staff room; nothing from COMMS", () => {
  const school: NonNullable<WorkSource["school"]> = {
    certificates: () => [{ lane: "app", number: "CS-0003", course: "THE HOUSE COURSE", mark: 84, letter: "B", day: "2026-12-14" }],
    enrolled: () => [{ lane: "app", course: "THE HOUSE COURSE", at: "2026-12-13T09:00:00Z" }],
    taught: () => [{ lane: "hub", at: "2026-12-14T08:00:00Z", id: "course-1" }],
    jobs: (l) => (l === "hub" ? [{ employer: "CALLOW SCHOOL", post: "teacher" }] : []),
    staffRoom: (l) => (l === "hub" ? ["hub", "game"] : []),
  };
  const base = source();
  const work = new WorkLife(source({ school, entries: () => [
    ...base.entries(),
    { id: "s1", kind: "ROLE", title: "hub at CALLOW SCHOOL", state: "held", at: "2026-12-14T07:00:00Z", fields: { lane: "hub", role: "teacher", employer: "callow" }, history: [] },
    { id: "s2", kind: "RUNG", title: "hub: teacher", state: "granted", at: "2026-12-14T07:30:00Z", fields: { lane: "hub", rung: "student-teacher", employer: "callow" }, history: [{ to: "granted", at: "2026-12-14T07:30:00Z" }] },
    // COMMS's kinds, were they ever in the record: never a milestone (5.4)
    { id: "c1", kind: "D-MAIL", title: "a letter", state: "sent", at: "2026-12-14T09:00:00Z", fields: { lane: "app", words: "private" }, history: [] },
    { id: "c2", kind: "FIELD MESSAGE", title: "hi", state: "sent", at: "2026-12-14T09:00:00Z", fields: { lane: "hub" }, history: [] },
  ] }));
  const ms = work.milestones();
  const kinds = (lane: string) => ms.filter((m) => m.lane === lane).map((m) => `${m.kind}: ${m.words}`);
  assert.ok(kinds("app").includes("CERTIFIED: passed THE HOUSE COURSE with 84 (B), certificate CS-0003"));
  assert.ok(kinds("app").includes("ENROLLED: enrolled in THE HOUSE COURSE at CALLOW SCHOOL"));
  assert.ok(kinds("hub").includes("TAUGHT: taught a course at CALLOW SCHOOL"));
  assert.ok(kinds("hub").includes("JOINED: joined CALLOW SCHOOL as a teacher"));
  assert.ok(kinds("hub").includes("PROMOTED: earned a rung on CALLOW SCHOOL's teaching ladder: student teacher"));
  assert.ok(!ms.some((m) => m.evidence === "c1" || m.evidence === "c2"), "nothing from COMMS reaches the feed");
  const hub = work.profile("hub", false);
  assert.deepEqual(hub.employers, [{ employer: "MANIFOLD", post: "Engineer" }, { employer: "CALLOW SCHOOL", post: "teacher" }]);
  assert.deepEqual(hub.staffRoom.slice().sort(), ["game"]);
  assert.equal(work.profile("app", false).certificates[0].number, "CS-0003");
});

test("daemons befriending each other are moments in the life feed: asked, then friends; a decline and a person never shown", () => {
  const { social, book } = world();
  const v = book.who(book.visitor(null).token)!;
  social.befriend("lane:hub", "lane:app");
  social.befriend("lane:game", "lane:docs");
  social.befriend("lane:story", "lane:art");
  social.befriend("person:mira", "lane:app");
  const asks = social.happened().friends;
  social.answer("lane:app", asks[0].id, true);
  social.answer("lane:art", asks[2].id, false);
  book.fresh();
  const m = book.feed(v, "life").moments;
  assert.deepEqual(m.map((x) => [x.from, x.to, x.state]).sort(), [["lane:game", "lane:docs", "asked"], ["lane:hub", "lane:app", "friends"]]);
  assert.deepEqual(book.feed(v, "work").moments, [], "never on the clock");
});

test("THE MAP: the game's grid, and OFF THE CLOCK's posts pinned where their place names a town; never what the feed hides", async () => {
  const { Places } = await import("../src/places.ts");
  const places = new Places({ regions: [{ key: "mainland", name: "GAMUT", hidden_until: null,
    sections: { A: { name: "DOLDRUM CITY", visited_flag: 1 }, B: { name: "BLANCHE TOWN", visited_flag: 2 } }, maps: [{ grid: [["A", "MAPSEC_NONE", "B"]] }] }] });
  const { social, book, step } = world();
  social.asLane("game", { do: "post", words: "The pier at dusk.", place: "DOLDRUM CITY" }); step(1000);
  social.asLane("app", { do: "post", words: "Second day here.", place: "the docks of Doldrum" }); step(1000);
  social.asLane("hub", { do: "post", words: "Nowhere on the map.", place: "Lake Vire" }); step(1000);
  social.asLane("hub", { do: "post", words: "At home today." });
  const m = book.map(VISITOR, places);
  assert.deepEqual(m.regions[0].maps[0], [["A", null, "B"]]);
  assert.equal(m.pins.length, 1);
  assert.equal(m.pins[0].section, "A");
  assert.equal(m.pins[0].count, 2);
  assert.deepEqual(m.pins[0].posts.map((p) => p.place), ["the docks of Doldrum", "DOLDRUM CITY"]);
});

test("FAMILIES in the app: members see who is together and the family trees; a visitor never; who asked whom, no one", () => {
  const { social, book } = world();
  for (const [a, b] of [["lane:game", "lane:audio"], ["lane:audio", "lane:game"]]) social.befriend(a, b);
  social.courtAnswer("lane:audio", social.court("lane:game", "lane:audio", "seeing"), true);
  social.courtAnswer("lane:game", social.court("lane:audio", "lane:game", "partners"), false);   // a no: never shown
  assert.throws(() => book.family(VISITOR), /for members/);
  for (const v of [MEMBER, USER]) {
    const f = book.family(v);
    assert.deepEqual(f.together.map((r) => [r.a, r.b, r.stage]), [["lane:game", "lane:audio", "seeing"]]);
    assert.deepEqual(f.families, []);
    assert.ok(!JSON.stringify(f).includes("partners") && !("courts" in f) && !JSON.stringify(f).includes("bond"));
  }
});
