// E-38: RUN MODES acted on -- a hybrid tenancy's agent proposal waits, an all-AI one acts alone inside its walls, what
// leaves the walls is asked in every mode, a person in the hat rules, the SPELL CARD gate, and STOP per agent, per
// tenancy and for the site.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { AddressInfo } from "node:net";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { makeServer } from "../src/server.ts";
import { px, type Db, type Form } from "../src/praxis.ts";
import { Tenancies } from "../src/tenancies.ts";
import { Stops } from "../src/stop.ts";
import { blanks, cardOf, mustCard, route } from "../src/run_modes.ts";

const fresh = () => new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia" });
const type = (mode: string): Form => ({
  name: `recipes-${mode}`, version: 1,
  tenancy: { type: `Recipes ${mode}`, levels: ["Kitchen", "Month"], mode: mode as "hybrid", components: ["board"] },
  kinds: { recipe: { title: "Recipe", states: [{ name: "idea", phase: "open", title: "Idea" }, { name: "tested", phase: "done", title: "Tested" }] } },
});
const ALICE = "person:alice", BOT = "agent:playground";

function made(mode: string, o: { halted?: (a: string, t: string) => string | null } = {}) {
  const t = new Tenancies(fresh(), o);
  t.saveType(ALICE, type(mode), true);
  const root = t.make(ALICE, { type: `Recipes ${mode}`, title: "Our kitchen", prefix: `K${mode.toUpperCase().slice(0, 3)}` });
  return { t, root };
}

test("the route: a person acts; an agent acts in all AI, proposes otherwise, and asks whatever leaves the walls", () => {
  assert.equal(route("human", ALICE), "act");
  assert.equal(route("human", BOT), "propose");
  assert.equal(route("hybrid", BOT), "propose");
  assert.equal(route("ai", BOT), "act");
  for (const m of ["human", "hybrid", "ai"]) assert.equal(route(m, BOT, "money"), "ask");
});

test("hybrid: an agent's item waits in WAITING ON YOU, and is made once the person in the hat takes it", () => {
  const { t, root } = made("hybrid");
  const a = t.act(BOT, root.id, { do: "make", title: "Lentil soup" });
  assert.equal(a.route, "propose");
  assert.equal(a.handle, null);
  assert.equal(t.px.items(root.id).length, 0, "nothing made yet");
  const w = t.waiting();
  assert.equal(w.length, 1);
  assert.match(w[0].what, /Recipe: Lentil soup/);
  assert.equal(w[0].hat, ALICE);
  assert.equal(w[0].tenancy.prefix, root.prefix);
  assert.throws(() => t.rule(BOT, w[0].proposal, true), /never rules/);
  assert.throws(() => t.rule("person:bob", w[0].proposal, true), /hat is someone else's/);
  t.rule(ALICE, w[0].proposal, true);
  assert.deepEqual(t.px.items(root.id).map((i) => i.title), ["Lentil soup"]);
  assert.equal(t.waiting().length, 0);
});

test("all AI: an agent acts alone inside its walls -- made, moved and noted, nothing waits", () => {
  const { t, root } = made("ai");
  const a = t.act(BOT, root.id, { do: "make", title: "Bread" });
  assert.equal(a.route, "act");
  assert.ok(a.handle);
  t.act(BOT, root.id, { do: "state", item: a.handle, state: "tested" });
  t.act(BOT, root.id, { do: "note", item: a.handle, text: "Rose well." });
  assert.equal(t.px.items(root.id)[0].state, "tested");
  assert.equal(t.waiting().length, 0);
});

test("every mode: what leaves the walls is asked, even in all AI; declined, nothing is noted", () => {
  const { t, root } = made("ai");
  const { handle } = t.act(BOT, root.id, { do: "make", title: "Flour order" });
  const a = t.act(BOT, root.id, { do: "ask", item: handle, outward: "money", what: "buy 10 kg of flour, $14" });
  assert.equal(a.route, "ask");
  const [w] = t.waiting();
  assert.equal(w.outward, "money");
  assert.match(w.what, /LEAVES THE WALLS \(money\): buy 10 kg/);
  t.rule(ALICE, w.proposal, false);
  assert.equal(t.waiting().length, 0);
  assert.throws(() => t.act(BOT, root.id, { do: "ask", item: handle, outward: "rockets", what: "x" }), /one of: money/);
});

test("a level's own mode is the one acted on: all AI under a hybrid root", () => {
  const { t, root } = made("hybrid");
  const month = t.addLevel(ALICE, root.id, { title: "January", prefix: "JANK" });
  t.reword(ALICE, month.id, { mode: "ai" });
  assert.equal(t.act(BOT, month.id, { do: "make", title: "Stew" }).route, "act");
  assert.equal(t.act(BOT, root.id, { do: "make", title: "Pie" }).route, "propose");
  assert.equal(t.waiting()[0].level.prefix, root.prefix);
});

test("an item's own level's mode holds, whichever level's /act it is sent through", () => {
  const { t, root } = made("hybrid");
  const month = t.addLevel(ALICE, root.id, { title: "January", prefix: "JANB" });
  t.reword(ALICE, month.id, { mode: "ai" });
  const pie = t.act(ALICE, root.id, { do: "make", title: "Pie" }).handle!;
  const a = t.act(BOT, month.id, { do: "state", item: pie, state: "tested" });
  assert.equal(a.route, "propose");
  assert.equal(a.mode, "hybrid");
  const stew = t.act(BOT, month.id, { do: "make", title: "Stew" }).handle!;
  assert.equal(t.act(BOT, root.id, { do: "note", item: stew, text: "salt" }).route, "act");
});

test("all human: an agent's help is a proposal, and a person's change is done at once", () => {
  const { t, root } = made("human");
  assert.equal(t.act(ALICE, root.id, { do: "make", title: "Soup" }).route, "act");
  const h = t.px.items(root.id)[0].handle;
  assert.equal(t.act(BOT, root.id, { do: "set", item: h, field: "title", value: "Better soup" }).route, "propose");
  t.rule(ALICE, t.waiting()[0].proposal, true);
  assert.equal(t.px.items(root.id)[0].title, "Better soup");
});

test("E-80: a second person's act in another's tenancy is not done -- it waits for the hat; its maker and the house act", () => {
  const { t, root } = made("ai");
  const pie = t.act(ALICE, root.id, { do: "make", title: "Pie" }).handle!;
  const BOB = "person:bob";
  const m = t.act(BOB, root.id, { do: "make", title: "Bob's" });
  assert.equal(m.route, "propose");
  assert.equal(t.act(BOB, root.id, { do: "state", item: pie, state: "tested" }).route, "propose");
  assert.equal(t.px.items(root.id).length, 1, "nothing of Bob's made");
  assert.equal(t.px.item(t.px.items(root.id)[0].id)!.state, "idea", "nor moved");
  assert.equal(t.waiting().length, 2);
  assert.ok(t.waiting().every((w) => w.hat === ALICE));
  assert.equal(t.act("person:admin", root.id, { do: "note", item: pie, text: "ok" }, true).route, "act", "the house acts");
  // a level Bob may not reach through: an item of Alice's level, by way of a level of his own
  const own = t.addLevel(BOB, root.id, { title: "January", prefix: "JANE" }, true);   // an admin let Bob make it
  assert.equal(t.act(BOB, own.id, { do: "note", item: pie, text: "salt" }).route, "propose");
});

test("STOP: for the site, for an agent's lane and for one tenancy -- an agent is refused, a person is not", () => {
  const dir = mkdtempSync(join(tmpdir(), "stop-")), stops = new Stops(dir);
  const { t, root } = made("ai", { halted: (a, p) => stops.halted(a, p) });
  assert.equal(t.act(BOT, root.id, { do: "make", title: "One" }).route, "act");
  stops.set(`tenancy:${root.prefix}`, true, "alice");   // a tenancy's STOP works without THE METRONOME here
  assert.deepEqual(Object.keys(stops.view().tenancies), [root.prefix]);
  assert.throws(() => t.act(BOT, root.id, { do: "make", title: "Two" }), /STOP is on for KAI-/);
  assert.equal(t.act(ALICE, root.id, { do: "make", title: "Mine" }).route, "act");
  stops.set(`tenancy:${root.prefix}`, false, "alice");
  writeFileSync(join(dir, "STOP-playground"), "x");
  assert.throws(() => t.act(BOT, root.id, { do: "make", title: "Three" }), /STOP is on for playground/);
  assert.equal(t.act("agent:art", root.id, { do: "make", title: "Art's" }).route, "act", "another agent goes on");
  writeFileSync(join(dir, "STOP"), "x");
  assert.throws(() => t.act("agent:art", root.id, { do: "make", title: "No" }), /everything/);
  assert.throws(() => stops.set("all", true, "x"), /doesn't run on this machine/, "the others still need THE METRONOME here");
  assert.throws(() => stops.set("tenancy:bad prefix", true, "x"), /prefix/);
});

test("the SPELL CARD: nothing switches on with 'done when' or 'watched by' blank", () => {
  const card = { trigger: "every Monday", task: "check the supplier's price", for: "the flour budget", doneWhen: "", watchedBy: "" };
  assert.deepEqual(blanks(cardOf(card)), ["done when", "watched by"]);
  assert.throws(() => mustCard(card), /"done when" and "watched by" blank/);
  assert.throws(() => mustCard({ ...card, doneWhen: "a price is read" }), /"watched by" blank/);
  assert.equal(mustCard({ ...card, doneWhen: "a price is read", watchedBy: "alice" }).watchedBy, "alice");
  assert.throws(() => mustCard({ doneWhen: "x", watchedBy: "y" }), /says what it does/);
  assert.throws(() => cardOf({ task: "x".repeat(401) }), /at most 400/);
});

test("over HTTP: an agent's act is proposed, waits for anyone signed in to see, and the admin takes it", async () => {
  const web = mkdtempSync(join(tmpdir(), "eud-runmodes-")), d = mkdtempSync(join(tmpdir(), "eud-runmodes-stop-"));
  writeFileSync(join(web, "cards.json"), JSON.stringify({ type_colours: {}, cards: {} }));
  const accounts = new Accounts(null, 1 << 10);
  await accounts.open();
  const admin = accounts.byName("admin")!;
  delete admin.mustChange; delete admin.firstPassword;
  const stops = new Stops(d);
  const t = new Tenancies(fresh(), { halted: (a, p) => stops.halted(a, p) });
  const server = makeServer({ accounts, avatars: new Avatars(join(web, "cards.json"), web), web, tenancies: t, stops, log: () => {} });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const agent = await accounts.make(admin, "game", "agent", false, null), key = { authorization: `Bearer ${agent.secret}` };
  const post = (path: string, b: unknown, h: Record<string, string>) => fetch(base + path, { method: "POST", headers: { "content-type": "application/json", origin: base, ...h }, body: JSON.stringify(b) });
  try {
    const cookie = (await post("/api/signin", { name: "admin", password: "admin" }, {})).headers.get("set-cookie")!.split(";")[0];
    assert.equal((await post("/api/types", { form: type("hybrid") }, { cookie })).status, 201);
    const { tenancy } = await (await post("/api/tenancies", { type: "Recipes hybrid", title: "Kitchen", prefix: "KHTTP" }, { cookie })).json();
    const r = await post(`/api/tenancy/${tenancy.id}/act`, { do: "make", title: "Soup" }, key);
    assert.equal(r.status, 202);
    assert.equal((await r.json()).acted.route, "propose");
    assert.equal((await fetch(base + "/api/tenancies/waiting")).status, 401);
    const seen = await (await fetch(base + "/api/tenancies/waiting", { headers: key })).json();
    assert.equal(seen.waiting.length, 1);
    assert.equal(seen.waiting[0].canRule, false, "an agent sees it, and never rules");
    assert.equal((await post("/api/tenancies/waiting", { proposal: seen.waiting[0].proposal, take: true }, key)).status, 403);
    const mine = await (await fetch(base + "/api/tenancies/waiting", { headers: { cookie } })).json();
    assert.equal(mine.waiting[0].canRule, true);
    assert.equal((await post("/api/tenancies/waiting", { proposal: mine.waiting[0].proposal, take: true }, { cookie })).status, 200);
    assert.deepEqual(t.px.items(tenancy.id).map((i) => i.title), ["Soup"]);
    assert.equal((await post(`/api/tenancy/${tenancy.id}/act`, { do: "make", title: "Stew" }, key)).status, 202);
    const carol = await accounts.make(admin, "carol", "person", true, null);
    const first = (await post("/api/signin", { name: "carol", password: carol.secret }, {})).headers.get("set-cookie")!.split(";")[0];
    const stew = t.waiting().find((w) => w.what.includes("Stew"))!;
    assert.equal((await post("/api/tenancies/waiting", { proposal: stew.proposal, take: true }, { cookie: first })).status, 403, "an admin on a first password rules on nothing");
    assert.ok(t.waiting().some((w) => w.proposal === stew.proposal), "and the proposal still waits");
    assert.deepEqual(t.px.items(tenancy.id).map((i) => i.title), ["Soup"]);
    assert.equal((await post("/api/stop", { which: "tenancy:KNONE", on: true }, { cookie })).status, 404);
    assert.equal((await post("/api/stop", { which: "tenancy:KHTTP", on: true }, { cookie })).status, 200);
    assert.equal((await post(`/api/tenancy/${tenancy.id}/act`, { do: "make", title: "More" }, key)).status, 423);
    const bob = await accounts.make(admin, "bob", "person", false, null);
    const limited = (await post("/api/signin", { name: "bob", password: bob.secret }, {})).headers.get("set-cookie")!.split(";")[0];
    assert.equal((await post(`/api/tenancy/${tenancy.id}/act`, { do: "make", title: "Bob's" }, { cookie: limited })).status, 403, "a limited account changes nothing");
  } finally { server.close(); server.closeAllConnections(); }
});
