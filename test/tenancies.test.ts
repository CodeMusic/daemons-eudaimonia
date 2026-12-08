// E-35: TYPES and TENANCIES on EUDAIMONIA -- a type made on the site (its item called Recipe, its states picked, its
// levels and run mode), a tenancy two levels deep made from it, a level's own words carried down; signed in only.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { px, type Db, type Form } from "../src/praxis.ts";
import { Tenancies } from "../src/tenancies.ts";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { makeServer } from "../src/server.ts";

const fresh = () => new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia" });

const RECIPES: Form = {
  name: "recipes-mine", version: 1,
  tenancy: { type: "Recipe Management", levels: ["Kitchen", "Collection", "Month"], mode: "hybrid", components: ["board", "points"] },
  kinds: { recipe: { title: "Recipe", prefix: "RECIPE", points: 3,
    states: [{ name: "idea", phase: "open", title: "Idea" }, { name: "cooking", phase: "doing", title: "Cooking" },
             { name: "tested", phase: "done", title: "Tested" }] } },
};

test("the types: the starters until one is kept under the same name, and every state in use", () => {
  let changed = 0;
  const t = new Tenancies(fresh(), { changed: () => changed++ });
  const names = () => t.types().map((x) => [x.name, x.starter]);
  assert.ok(names().some(([n, s]) => n === "Recipe Management" && s === true));
  t.saveType("person:admin", RECIPES, true);
  assert.ok(names().some(([n, s]) => n === "Recipe Management" && s === false));
  assert.equal(names().filter(([n]) => n === "Recipe Management").length, 1, "kept, not twice");
  assert.equal(t.states().find((s) => s.name === "cooking")?.count, 1, "the kept one hides the starter of its name");
  assert.ok(t.states().some((s) => s.name === "backlog"), "and the other starters' states are offered");
  assert.throws(() => t.saveType("person:admin", { ...RECIPES, tenancy: undefined }), /tenancy/);
  assert.throws(() => t.saveType("person:admin", null), /Send \{form\}/);
  assert.ok(changed >= 1);
});

test("a tenancy two levels deep, a level's words carried down, and refusals said plainly", () => {
  const t = new Tenancies(fresh());
  t.saveType("person:admin", RECIPES, true);
  const kitchen = t.make("person:admin", { type: "Recipe Management", title: "Our kitchen", prefix: "kit" });
  assert.deepEqual([kitchen.prefix, kitchen.levelName, kitchen.mode], ["KIT", "Kitchen", "hybrid"]);
  const dinners = t.addLevel("person:admin", kitchen.id, { title: "Weeknight dinners", prefix: "DIN" });
  const month = t.addLevel("person:admin", dinners.id, { title: "This month" });
  assert.deepEqual([dinners.level, dinners.levelName, month.level, month.levelName, month.prefix], [1, "Collection", 2, "Month", "THISMONTH"]);
  assert.throws(() => t.addLevel("person:admin", month.id, { title: "Deeper" }), /3 levels/);
  assert.throws(() => t.make("person:admin", { type: "Recipe Management", title: "Again", prefix: "KIT" }), /taken/);
  assert.throws(() => t.make("person:admin", { type: "Recipe Management", title: "Mirror", prefix: "T" }), /taken/);
  assert.throws(() => t.make("person:admin", { type: "Nothing", title: "x" }), /No type Nothing/);

  const re = t.reword("person:admin", dinners.id, { mode: "ai", words: { kinds: { recipe: "Dish" } } });
  assert.deepEqual([re.mode, re.kinds[0].title], ["ai", "Dish"]);
  const tree = t.list()[0];
  assert.deepEqual([tree.mode, tree.kinds[0].title], ["hybrid", "Recipe"], "not carried up");
  assert.deepEqual([tree.children[0].children[0].mode, tree.children[0].children[0].kinds[0].title], ["ai", "Dish"], "carried down");
  assert.throws(() => t.reword("person:admin", dinners.id, { words: { kinds: { soup: "Soup" } } }), /no kind soup/);
  assert.equal(t.ids().length, 4, "the types' space and the three levels go to the replica");
});

const servers: Server[] = [];
after(() => Promise.all(servers.map((x) => new Promise<void>((r) => { x.closeAllConnections(); x.close(() => r()); }))));

test("the API: signed in only, and the whole way from a type to a reworded level", async () => {
  const dir = mkdtempSync(join(tmpdir(), "eud-tenancies-"));
  writeFileSync(join(dir, "cards.json"), JSON.stringify({ type_colours: {}, cards: {} }));
  const accounts = new Accounts(null, 1 << 10);
  await accounts.open();
  const { secret: key } = await accounts.make(accounts.byName("admin")!, "ops", "agent") as { secret: string };
  const server = makeServer({ accounts, avatars: new Avatars(join(dir, "cards.json"), dir), web: join(import.meta.dirname, "..", "web"),
                              log: () => {}, tenancies: new Tenancies(fresh()) });
  servers.push(server);
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const agent = { Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
  const post = (path: string, body: unknown) => fetch(base + path, { method: "POST", headers: agent, body: JSON.stringify(body) });

  assert.equal((await fetch(base + "/api/types")).status, 401);
  assert.equal((await fetch(base + "/api/tenancies")).status, 401);
  const types = await (await fetch(base + "/api/types", { headers: agent })).json();
  assert.deepEqual(types.modes, ["human", "hybrid", "ai"]);
  assert.ok(types.types.length >= 6 && types.states.length > 0);

  assert.equal((await post("/api/types", { form: RECIPES })).status, 201);
  const made = await post("/api/tenancies", { type: "Recipe Management", title: "Our kitchen", prefix: "KIT" });
  assert.equal(made.status, 201);
  const { tenancy } = await made.json();
  const lvl = await post(`/api/tenancy/${tenancy.id}/levels`, { title: "Weeknight dinners", prefix: "DIN" });
  assert.equal(lvl.status, 201);
  const { level } = await lvl.json();
  const words = await (await post(`/api/tenancy/${level.id}/words`, { words: { states: { recipe: { cooking: "On the stove" } } } })).json();
  assert.equal(words.level.kinds[0].states.find((s: { name: string }) => s.name === "cooking").title, "On the stove");
  assert.equal((await post(`/api/tenancy/${level.id}/words`, { mode: "robot" })).status, 400);
  const list = await (await fetch(base + "/api/tenancies", { headers: agent })).json();
  assert.deepEqual(list.tenancies.map((x: { prefix: string; children: unknown[] }) => [x.prefix, x.children.length]), [["KIT", 1]]);
});
