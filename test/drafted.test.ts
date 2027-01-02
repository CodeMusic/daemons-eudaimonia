// E-42: a type from a sentence, an agent from a role; nothing exists until a person takes it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Accounts, Refused } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { px } from "../src/praxis.ts";
import { agentFrom, draftAgent, draftType, freeDaemon, Hires, SITE_MIND, typeFrom, type Think } from "../src/drafted.ts";

const refused = (status: number) => (e: unknown) => e instanceof Refused && e.status === status;
const says = (answer: unknown): Think => async () => (typeof answer === "string" ? answer : "Here it is:\n```json\n" + JSON.stringify(answer) + "\n```");

function avatars() {
  const root = mkdtempSync(join(tmpdir(), "eud-drafted-"));
  const card = (name: string, type: string) => ({ number: name.slice(0, 3), name, types: [type], category: "X", art: { front: `gfx/daemons/${name}.png` } });
  writeFileSync(join(root, "cards.json"), JSON.stringify({ type_colours: { BUG: "#0a0", GRASS: "#0f0", FIRE: "#f00" },
    cards: { 1: card("SPROUT", "GRASS"), 2: card("MOSS", "GRASS"), 3: card("EMBER", "FIRE"), 4: card("MITE", "BUG") } }));
  return new Avatars(join(root, "cards.json"), root);
}

test("a sentence becomes a type the engine accepts, and nothing is kept", async () => {
  const d = await draftType("I want to track my garden", says({
    type: "Garden Management", levels: ["Garden", "Bed"], mode: "human", components: ["calendar", "nonsense"],
    kinds: [{ title: "Plant", states: [{ title: "Planned", phase: "open" }, { title: "Growing", phase: "doing" }, { title: "Harvested", phase: "done" }, { title: "Died", phase: "failed" }],
              fields: [{ title: "Sown on", type: "date" }, { title: "Bed", type: "choice", choices: [] }, { title: "Secret", type: "blob" }] }],
  }));
  assert.deepEqual(px.checkType(d.form), []);
  assert.equal(d.form.tenancy!.type, "Garden Management");
  assert.deepEqual(d.form.tenancy!.components, ["calendar"]);
  assert.deepEqual(d.form.kinds.plant.states.map((s) => s.phase), ["open", "doing", "done"]);   // never failed
  assert.deepEqual(d.form.kinds.plant.fields, { sown_on: { type: "date", title: "Sown on" }, bed: { type: "text", title: "Bed" }, secret: { type: "text", title: "Secret" } });
  assert.deepEqual(d.guesses, []);
});

test("what the model left out is filled in plainly, and each guess said", () => {
  const d = typeFrom({ kinds: [{ title: "Chore", states: [{ title: "Doing", phase: "doing" }] }] }, "I want to track my chores", [{ title: "Someday", phase: "open" }]);
  assert.deepEqual(px.checkType(d.form), []);
  assert.equal(d.form.tenancy!.type, "track my chores Management");
  assert.deepEqual(d.form.tenancy!.levels, ["Space", "Project"]);
  assert.equal(d.form.tenancy!.mode, "human");
  assert.deepEqual(d.form.kinds.chore.states.map((s) => [s.title, s.phase]), [["Doing", "doing"], ["Someday", "open"], ["Done", "done"]]);
  assert.ok(d.guesses.length >= 4);
  const none = typeFrom(null, "I want to track my garden");
  assert.deepEqual(Object.keys(none.form.kinds), ["item"]);
});

test("a sentence too short, too long or with markup is refused before the model is asked", async () => {
  let asked = 0; const think: Think = async () => { asked++; return "{}"; };
  await assert.rejects(draftType("hi", think), refused(400));
  await assert.rejects(draftType("x".repeat(301), think), refused(400));
  await assert.rejects(draftType("<script>track</script>", think), refused(400));
  assert.equal(asked, 0);
});

test("the daemon is code's choice: free, of the types that fit, never one held", () => {
  const a = avatars();
  assert.equal(freeDaemon(a, new Map(), ["grass"])!.name, "MOSS");   // the groups sort by number: MOS before SPR
  assert.equal(freeDaemon(a, new Map([[2, "GARDENER"]]), ["GRASS"])!.name, "SPROUT");
  const other = freeDaemon(a, new Map([[1, "A"], [2, "B"]]), ["GRASS"])!;
  assert.equal(other.fitted, false);
  assert.equal(freeDaemon(a, new Map([[1, "A"], [2, "B"], [3, "C"], [4, "D"]]), []), null);
});

test("a role becomes a draft agent with walls only in tenancies that exist, and the site's mind", async () => {
  const a = avatars();
  const d = await draftAgent("someone to water the beds and log each harvest", says({ name: "gardener", role: "worker", does: "Waters and logs.",
    types: ["GRASS"], why: "It grows things.", tenancies: ["Our garden", "Nowhere"] }),
    { avatars: a, taken: new Map([[2, "OLD"]]), names: (n) => n === "gardener", tenancies: [{ title: "Our garden", prefix: "GDN" }] });
  assert.equal(d.name, "gardener-2");
  assert.equal(d.role, "WORKER");
  assert.equal(d.daemon.name, "SPROUT");
  assert.deepEqual(d.walls.tenancies, ["GDN"]);
  assert.ok(d.walls.always.includes("spends money") && d.walls.always.includes("merges code"));
  assert.equal(d.mind, SITE_MIND);
  const none = agentFrom({ types: ["FIRE"] }, "a reviewer of plans", { avatars: a, taken: new Map([[3, "X"]]), names: () => false, tenancies: [] });
  assert.equal(none.name, "a-reviewer");
  assert.equal(none.daemon.types[0] !== "FIRE", true);
  assert.equal(none.why, "");
  assert.throws(() => agentFrom({}, "x x", { avatars: a, taken: new Map([[1, ""], [2, ""], [3, ""], [4, ""]]), names: () => false, tenancies: [] }), refused(409));
});

test("only an admin's yes makes the agent, its daemon checked again, and its hire card kept", async () => {
  const a = avatars(), accounts = new Accounts(null, 1 << 10); await accounts.open();
  const admin = accounts.byName("admin")!;
  const { account: ana } = await accounts.make(admin, "Ana", "person");
  const file = join(mkdtempSync(join(tmpdir(), "eud-hires-")), "hires.json"), hires = new Hires(file);
  const draft = { name: "GARDENER", role: "WORKER", does: "Waters and logs.", daemon: { id: 1 }, voice: "SPROUT's own", walls: { tenancies: ["GDN", "FAKE"] } };
  await assert.rejects(hires.take(accounts.byName(ana.name)!, draft, accounts, { avatars: a, tenancies: [{ prefix: "GDN" }] }), refused(403));
  const r = await hires.take(admin, draft, accounts, { avatars: a, tenancies: [{ prefix: "GDN" }] });
  assert.equal(r.account.kind, "agent");
  assert.equal(r.account.avatar, 1);
  assert.ok(r.secret);
  assert.deepEqual(r.hire.walls.tenancies, ["GDN"]);
  assert.equal(r.hire.mind, SITE_MIND);
  assert.equal(r.hire.voice, "SPROUT's own, as the hub speaks for its kind");
  // the same daemon again: refused by the accounts, and no card kept
  await assert.rejects(hires.take(admin, { ...draft, name: "other" }, accounts, { avatars: a, tenancies: [] }), refused(409));
  assert.equal(hires.list().length, 1);
  assert.equal(new Hires(file).of(r.account.id)?.role, "WORKER");
  assert.equal(JSON.parse(readFileSync(file, "utf8")).length, 1);
});

test("the hire's voice is the chosen daemon's, whatever voice the draft sent", async () => {
  const a = avatars(), accounts = new Accounts(null, 1 << 10); await accounts.open();
  const admin = accounts.byName("admin")!, hires = new Hires(null);
  const r = await hires.take(admin, { name: "SCOUT", role: "WORKER", does: "Looks around.", daemon: { id: 1 }, voice: "ANOTHER's own, or any words at all" },
    accounts, { avatars: a, tenancies: [] });
  assert.equal(r.hire.voice, `${a.daemon(1)!.name}'s own, as the hub speaks for its kind`);
});

test("the API: a sentence drafted and nothing kept; only a fully signed-in admin hires, and once per daemon", async () => {
  const { after } = await import("node:test");
  const { DatabaseSync } = await import("node:sqlite");
  const { Tenancies } = await import("../src/tenancies.ts");
  const { makeServer } = await import("../src/server.ts");
  const a = avatars(), accounts = new Accounts(null, 1 << 10); await accounts.open();
  const PW = "a long enough password 42";
  const session = (await accounts.changePassword(accounts.byName("admin")!, "admin", PW)).session;
  const { secret: key } = await accounts.make(accounts.byName("admin")!, "ops", "agent") as { secret: string };
  const tenancies = new Tenancies(new px.Praxis(new DatabaseSync(":memory:") as any, { actor: "eudaimonia" }));
  const answers = [{ type: "Garden Management", levels: ["Garden"], mode: "human", kinds: [{ title: "Plant", states: [{ title: "Planned", phase: "open" }, { title: "Harvested", phase: "done" }] }] },
                   { name: "GARDENER", role: "WORKER", does: "Waters the beds.", types: ["GRASS"], tenancies: [] }];
  const tiiny = { think: async () => JSON.stringify(answers.shift()) };
  const server = makeServer({ accounts, avatars: a, web: join(import.meta.dirname, "..", "web"), log: () => {}, tenancies, tiiny, hires: new Hires(null) } as any);
  after(() => new Promise<void>((r) => { server.closeAllConnections(); server.close(() => r()); }));
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as import("node:net").AddressInfo).port}`;
  const as = (h: Record<string, string>) => async (method: string, path: string, body?: unknown) => {
    const r = await fetch(base + path, { method, headers: { Origin: base, "Content-Type": "application/json", ...h }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: r.status, body: await r.json() as any };
  };
  const admin = as({ Cookie: `eudaimonia=${encodeURIComponent(session)}` }), agent = as({ Authorization: `Bearer ${key}` });
  const done = async (ask: typeof admin, job: string) => {
    for (let i = 0; i < 50; i++) { const j = await ask("GET", `/api/drafts/job/${job}`); if (j.body.state !== "thinking") return j.body; await new Promise((r) => setTimeout(r, 10)); }
    throw new Error("the draft never came");
  };
  const typeBefore = (await agent("GET", "/api/types")).body.types.length;
  const t = await agent("POST", "/api/drafts/type", { sentence: "I want to track my garden" });
  assert.equal(t.status, 202);
  const drafted = await done(agent, t.body.job);
  assert.equal(drafted.result.type.form.tenancy.type, "Garden Management");
  assert.equal((await agent("GET", "/api/types")).body.types.length, typeBefore, "a draft keeps nothing");
  assert.equal((await admin("GET", `/api/drafts/job/${t.body.job}`)).status, 404, "a draft is its asker's alone");

  assert.equal((await agent("POST", "/api/drafts/agent", { role: "someone to water the beds" })).status, 403, "an agent hires nobody");
  const g = await admin("POST", "/api/drafts/agent", { role: "someone to water the beds" });
  assert.equal(g.status, 202);
  const agentDraft = (await done(admin, g.body.job)).result.agent;
  assert.equal(agentDraft.daemon.name, "MOSS");
  assert.equal(accounts.byName("gardener"), null, "not made until it is taken");
  const took = await admin("POST", "/api/drafts/agent/take", { draft: agentDraft });
  assert.equal(took.status, 201);
  assert.equal(took.body.account.avatar, agentDraft.daemon.id);
  assert.equal((await admin("POST", "/api/drafts/agent/take", { draft: { ...agentDraft, name: "other" } })).status, 409);
  assert.equal((await admin("GET", "/api/hires")).body.hires.length, 1);
  assert.equal((await agent("GET", "/api/hires")).status, 403);
});
