// E-100: PARALLAX -- the rows and the plan read from DAEMONS' FRM folders; the user's swaps and drops kept here and laid on
// the plan; a live one with a person; a spark offered as an IDEA in WAITING ON YOU, ruled on and filed by its lane.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { AddressInfo } from "node:net";
import { px, type Db } from "../src/praxis.ts";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { Ceremonies } from "../src/ceremonies.ts";
import { CompanyLog } from "../src/company_log.ts";
import { Notices } from "../src/notices.ts";
import { LiveOneOnes } from "../src/oneones.ts";
import { applyChanges, PlanChanges, yearView } from "../src/parallax.ts";
import { makeServer } from "../src/server.ts";
import { Speaker } from "../src/speak.ts";

const SLOTS = [{ a: "art", b: "hub", period: "December 2026", date: "2026-12-15" }, { a: "app", b: "game", period: "December 2026", date: "2026-12-16" },
               { a: "docs", b: "story", period: "January 2027", date: "2027-01-05" }];

function daemons() {
  const root = mkdtempSync(join(tmpdir(), "eud-px-"));
  const put = (p: string, s: string) => { mkdirSync(join(root, p, ".."), { recursive: true }); writeFileSync(join(root, p), s); };
  const one = (a: string, b: string, live: boolean) => JSON.stringify({ draft: true, cycle: "R1C3H", long: "Revolution 1, Cycle 3 (Horizon)", week: 1, day: 1,
    date: "2026-12-14", a, b, group: live ? "NAVIGATORS <-> WORLDS" : "COMPANIONS <-> WORLDS", live, questions: ["q1", "q2", "q3"],
    briefs: { [a]: `The ${a} lane's own work. In progress: T-1 the pier.`, [b]: "x" }, lines: [{ speaker: a, text: "The harbour surprised me.", face: "neutral" }],
    about: live ? "" : "night work, morning eyes", carry: live ? [] : [{ who: a, text: "a nightly build" }], sparked: live ? null : true });
  put("FRM/R1C3H Horizon/parallax/app-game.json", one("app", "game", false));
  put("FRM/R1C3H Horizon/parallax/app-game.mp3", "ID3");
  put("FRM/R1C3H Horizon/parallax/game-navigator.json", one("game", "navigator", true));
  put("FRM/R1C3H Horizon/parallax/Not A Pair.json", one("app", "game", false));
  put("FRM/parallax/plan.json", JSON.stringify({ frequency: "month", made: "2026-12-14", from: "2026-12-01", until: "2027-11-30", dose: 2, pairs: 3,
    periods: [{ name: "December 2026", from: "2026-12-01", to: "2026-12-31" }], slots: SLOTS, uncovered: [] }));
  return root;
}
const fresh = () => new CompanyLog(new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia" }));

test("the rows, the plan, and nothing but a pair's own files", () => {
  const c = new Ceremonies({ root: daemons() }), rows = c.rows("parallax") as any[];
  assert.deepEqual(rows.map((r) => [r.id, r.a, r.b, r.live, r.sparked]).sort(),
    [["parallax:R1C3H-app-game", "app", "game", false, true], ["parallax:R1C3H-game-navigator", "game", "navigator", true, null]]);
  assert.equal(rows.find((r) => r.pair === "app-game").href, "#parallax=R1C3H/app-game");
  assert.equal(c.parallax("R1C3H", "../parallax/app-game"), null);
  assert.ok(c.parallaxAudio("R1C3H", "app-game.mp3"));
  assert.equal(c.parallaxAudio("R1C3H", "../app-game.mp3"), null);
  assert.equal(c.plan()?.slots.length, 3);
});

test("the user's changes: a drop is gone and can come back; a swap trades days; nonsense is refused; kept across a restart", () => {
  const file = join(mkdtempSync(join(tmpdir(), "eud-pxc-")), "c.json"), ch = new PlanChanges(file);
  ch.drop(["hub", "art"]);
  ch.swap(["app", "game"], ["story", "docs"]);
  const got = applyChanges(SLOTS, new PlanChanges(file).view());
  assert.deepEqual(got.map((s) => [s.a, s.b, s.date, s.period]), [["docs", "story", "2026-12-16", "December 2026"], ["app", "game", "2027-01-05", "January 2027"]]);
  ch.restore(["art", "hub"]);
  assert.equal(applyChanges(SLOTS, ch.view()).length, 3);
  for (const bad of [["a"], ["x", "x"], ["../a", "b"], "ab", null]) assert.throws(() => ch.drop(bad));
  assert.throws(() => ch.swap(["a", "b"], ["b", "a"]));
  const v = yearView({ frequency: "month", made: "", from: "", until: "", dose: 2, pairs: 3, periods: [], slots: SLOTS, uncovered: [] },
                     { dropped: [["art", "hub"]], swapped: [] }, new Set(["app-game"]), "2026-12-15")!;
  assert.deepEqual(v.coming.map((s) => s.a), ["docs"]);   // dropped, and held, are not still to come
});

test("an IDEA: offered by its lane, in WAITING ON YOU; taken, filed by that lane only; not now, it goes", () => {
  const c = fresh(), n = new Notices({ log: c });
  c.asLane("game", { do: "idea", title: "a nightly playtest build", words: "From a Parallax with hub" });
  const [it] = n.view("me").standing;
  assert.deepEqual([it.lane, it.title, it.rulings.map((r) => r.label)], ["game", "offers an idea for the next ThinkUp: a nightly playtest build", ["TAKE IT", "NOT NOW"]]);
  const id = (it.rulings[0].send as { id: string }).id;
  assert.throws(() => c.asLane("game", { do: "filed-idea", id, ticket: "T-9" }), /Only an idea the user took/);
  c.asUser("person:admin", it.rulings[0].send);
  assert.equal(n.view("me").standing.length, 0);
  assert.throws(() => c.asLane("hub", { do: "filed-idea", id, ticket: "T-9" }), /another channel's/);
  assert.throws(() => c.asLane("game", { do: "filed-idea", id, ticket: "rm -rf" }), /like T-123/);
  c.asLane("game", { do: "filed-idea", id, ticket: "T-901" });
  assert.match(n.view("me").fading[0].title, /filed its idea in the Backlog as T-901/);
  c.asLane("art", { do: "idea", title: "a quieter idea", words: "x" });
  c.asUser("person:admin", n.view("me").standing[0].rulings[1].send);
  assert.equal(n.view("me").standing.length, 0);
});

test("over HTTP: seen when signed in; changed, held live and asked for by an admin; a lane reads the changes", async () => {
  const root = daemons(), web = mkdtempSync(join(tmpdir(), "eud-px-web-"));
  mkdirSync(join(root, "gfx/daemons"), { recursive: true }); writeFileSync(join(root, "gfx/daemons/bootrom_front.png"), "png");
  writeFileSync(join(web, "cards.json"), JSON.stringify({ type_colours: {}, cards: { 7: { name: "BOOTROM", number: "007", types: ["A"], category: "x", art: { front: "gfx/daemons/bootrom_front.png" } } } }));
  const accounts = new Accounts(null, 1 << 10);
  await accounts.open();
  const admin = accounts.byName("admin")!;
  delete admin.mustChange; delete admin.firstPassword;
  const agent = await accounts.make(admin, "game", "agent", false, 7);
  const asked: any[] = [], ran: string[][] = [], log = fresh();
  const speaker = new Speaker({ hub: null, lane: async () => null, waiting: async () => [], daemon: () => null,
    ask: async (_m, path, body) => { asked.push({ path, ...JSON.parse(body) }); return new Response(JSON.stringify({ answer: "The harbour, at night." })); } });
  const server = makeServer({ accounts, avatars: new Avatars(join(web, "cards.json"), root), web, ceremonies: new Ceremonies({ root }), speaker, companyLog: log,
                              live: new LiveOneOnes(join(web, "live.json")), planChanges: new PlanChanges(join(web, "changes.json")),
                              parallaxPy: async (a) => { ran.push(a); return "wrote it"; }, laneOf: async (k) => (k === "ops-key" ? "ops" : null), log: () => {} });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const cookie = (await fetch(base + "/api/signin", { method: "POST", headers: { "content-type": "application/json", origin: base }, body: JSON.stringify({ name: "admin", password: "admin" }) }))
    .headers.get("set-cookie")!.split(";")[0];
  const bot = { authorization: `Bearer ${agent.secret}` };
  const post = (p: string, b: object, h: Record<string, string> = { cookie }) => fetch(base + p, { method: "POST", headers: { "content-type": "application/json", origin: base, ...h }, body: JSON.stringify(b) });
  try {
    assert.equal((await fetch(base + "/api/parallax/R1C3H/app-game")).status, 401);
    const seen = (await (await fetch(base + "/api/parallax/R1C3H/app-game", { headers: bot })).json()).parallax;
    assert.equal(seen.briefs, undefined, "a brief is an admin's");
    assert.deepEqual(seen.carry, [{ who: "app", text: "a nightly build" }]);
    const mine = (await (await fetch(base + "/api/parallax/R1C3H/game-navigator", { headers: { cookie } })).json()).parallax;
    assert.deepEqual([mine.who.a.name, mine.who.a.sprite, mine.live], ["BOOTROM", 7, true]);
    assert.equal(await (await fetch(base + "/api/parallax/R1C3H/app-game.mp3", { headers: { cookie } })).text(), "ID3");

    const plan = (await (await fetch(base + "/api/parallax/plan", { headers: bot })).json()).plan;
    assert.ok(!plan.coming.some((s: { a: string }) => s.a === "app"), "held already");
    assert.equal((await post("/api/parallax/plan", { do: "drop", pair: ["art", "hub"] }, bot)).status, 403);
    const after = (await (await post("/api/parallax/plan", { do: "drop", pair: ["hub", "art"] })).json()).plan;
    assert.deepEqual(after.dropped, [["art", "hub"]]);
    assert.equal((await post("/api/parallax/plan", { do: "burn", pair: ["art", "hub"] })).status, 400);
    assert.equal((await fetch(base + "/api/parallax/changes", { headers: { "x-redmine-key": "ops-key" } })).status, 200);
    assert.deepEqual((await (await fetch(base + "/api/parallax/changes", { headers: { "x-redmine-key": "ops-key" } })).json()).dropped, [["art", "hub"]]);
    assert.equal((await fetch(base + "/api/parallax/changes", { headers: { "x-redmine-key": "nobody" } })).status, 403);

    assert.equal((await post("/api/parallax/say", { cycle: "R1C3H", pair: "app-game", said: "hi" })).status, 409);   // made ahead
    assert.equal((await post("/api/parallax/say", { cycle: "R1C3H", pair: "game-navigator", said: "hi" }, bot)).status, 403);
    const r = await (await post("/api/parallax/say", { cycle: "R1C3H", pair: "game-navigator", said: "What surprised you?" })).json();
    assert.equal(r.text, "The harbour, at night.");
    assert.match(asked[0].how, /PARALLAX with a person from another part of the company/);
    assert.match(asked[0].about, /T-1 the pier/);
    const end = await (await post("/api/parallax/end", { cycle: "R1C3H", pair: "game-navigator", notes: "try night playtests", sparked: true })).json();
    assert.equal(end.offered, true);
    const idea = log.view("user").entries.find((e) => e.kind === "IDEA")!;
    assert.deepEqual([idea.fields.lane, idea.title, idea.state], ["game", "try night playtests", "offered"]);

    assert.equal((await post("/api/parallax/request", { a: "art", b: "hub" })).status, 202);
    assert.deepEqual(ran[0], ["--request", "art", "--with", "hub", "--write", "--again", "--voice"]);
    assert.equal((await post("/api/parallax/request", { a: "art" })).status, 202);
    assert.deepEqual(ran[1].slice(0, 4), ["--request", "art", "--with", "navigator"]);
    assert.equal((await post("/api/parallax/request", { a: "art", b: "art" })).status, 400);
  } finally { server.close(); }
});

test("E-101 over HTTP: a person calls a meeting; it is read back as a SyncUp; RAISE HAND reaches its seats", async () => {
  const root = mkdtempSync(join(tmpdir(), "eud-ah-")), web = mkdtempSync(join(tmpdir(), "eud-ah-web-"));
  mkdirSync(join(root, "FRM/R1C3H Horizon/adhoc"), { recursive: true });
  const seat = { lane: "game", daemon: null, conductor: false, working: [{ id: "T-1", title: "the pier" }], finished: [], blocked: [], lines: [{ speaker: "game", text: "I'm working on the pier." }] };
  writeFileSync(join(root, "FRM/R1C3H Horizon/adhoc/20261214-the-pier-ab12.json"), JSON.stringify({ draft: true, field: "AD-HOC", topic: "the pier", ticket: "T-1", by: "admin",
    invited: ["game"], question: "Is it the boards?", cycle: "R1C3H", long: "Revolution 1, Cycle 3 (Horizon)", week: 1, day: 1, date: "2026-12-14", since: "2026-12-07",
    seats: [seat], hands: [{ presenter: "game", by: "admin", kind: "question", about: "T-1", at: 0, why: "Is it the boards?", rounds: [[{ speaker: "admin", text: "Is it the boards?" }]], parked: false, caller: true }] }));
  writeFileSync(join(root, "FRM/R1C3H Horizon/adhoc/20261214-the-pier-ab12-hand1.mp3"), "ID3");
  writeFileSync(join(web, "cards.json"), JSON.stringify({ type_colours: {}, cards: { 7: { name: "BOOTROM", number: "007", types: ["A"], category: "x", art: { front: "x.png" } } } }));
  const accounts = new Accounts(null, 1 << 10);
  await accounts.open();
  const admin = accounts.byName("admin")!;
  delete admin.mustChange; delete admin.firstPassword;
  const agent = await accounts.make(admin, "game", "agent", false, 7);
  const ran: string[][] = [], asked: any[] = [];
  const speaker = new Speaker({ hub: null, lane: async () => null, waiting: async () => [], daemon: () => null,
    ask: async (_m, path, body) => { asked.push({ path, ...JSON.parse(body) }); return new Response(JSON.stringify({ answer: "The boards." })); } });
  const c = new Ceremonies({ root });
  assert.deepEqual(c.rows("adhoc").map((r: any) => [r.id, r.covers, r.by, r.ticket]), [["adhoc:R1C3H-20261214-the-pier-ab12", "the pier", "admin", "T-1"]]);
  assert.equal(c.adhoc("R1C3H", "../adhoc/x"), null);
  assert.ok(c.adhocAudio("R1C3H", "20261214-the-pier-ab12-hand1.mp3"));
  const server = makeServer({ accounts, avatars: new Avatars(join(web, "cards.json"), root), web, ceremonies: c, speaker, adhocPy: async (a) => { ran.push(a); return "wrote it"; }, log: () => {} });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const cookie = (await fetch(base + "/api/signin", { method: "POST", headers: { "content-type": "application/json", origin: base }, body: JSON.stringify({ name: "admin", password: "admin" }) }))
    .headers.get("set-cookie")!.split(";")[0];
  const post = (p: string, b: object, h: Record<string, string> = { cookie }) => fetch(base + p, { method: "POST", headers: { "content-type": "application/json", origin: base, ...h }, body: JSON.stringify(b) });
  try {
    const got = (await (await fetch(base + "/api/adhoc/R1C3H/20261214-the-pier-ab12", { headers: { authorization: `Bearer ${agent.secret}` } })).json()).adhoc;
    assert.deepEqual([got.topic, got.seats[0].daemon, got.seats[0].sprite], ["the pier", "BOOTROM", 7]);
    assert.equal(await (await fetch(base + "/api/adhoc/R1C3H/20261214-the-pier-ab12-hand1.mp3", { headers: { cookie } })).text(), "ID3");
    const r = await (await post("/api/syncup/ask", { cycle: "R1C3H", adhoc: "20261214-the-pier-ab12", lane: "game", question: "And the bridge?" })).json();
    assert.equal(r.text, "The boards.");
    assert.match(asked[0].about, /I'm working on the pier/);

    const called = await post("/api/adhoc/call", { topic: "  The pier's  lag ", question: "--write the boards?", invite: ["Worlds", "hub"], ticket: "t-1" });
    assert.equal(called.status, 202);
    const id = (await called.json()).called;
    assert.match(id, /^\d{8}-the-pier-s-lag-[a-z0-9]{1,4}$/);
    assert.deepEqual(ran[0], [`--id=${id}`, "--topic=The pier's lag", "--question=--write the boards?", "--invite=Worlds,hub", "--ticket=T-1", "--by=admin", "--write", "--voice"]);
    for (const bad of [{ topic: "", question: "q", invite: ["game"] }, { topic: "t", question: "q", invite: [] }, { topic: "t", question: "q", invite: ["../x"] },
                       { topic: "t", question: "q", invite: ["game"], ticket: "rm" }, { topic: "t", question: "", invite: ["game"] }])
      assert.equal((await post("/api/adhoc/call", bad)).status, 400, JSON.stringify(bad));
    assert.equal((await post("/api/adhoc/call", { topic: "t", question: "q", invite: ["game"] }, { authorization: `Bearer ${agent.secret}` })).status, 403);
  } finally { server.close(); }
});
