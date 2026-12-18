// E-131: who is building a Campaign or a Quest: where each Challenge rests, and the form that grows from the finished ones.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { Fields } from "../src/company.ts";
import { pieces, seats } from "../src/form.ts";
import { Goals } from "../src/goals.ts";
import type { Ticket } from "../src/redmine.ts";
import { makeServer } from "../src/server.ts";
import { builtOf, PIECES_MOST, shapeOf } from "../web/form_model.js";

const t = (id: string, status: string, o: Partial<Ticket> = {}): Ticket =>
  ({ id, project: "daemons", title: id, status, lane: null, updated: "2026-12-18T00:00:00Z", closed: status === "Done" ? "2026-12-18T00:00:00Z" : null, ...o }) as Ticket;

test("each Challenge rests where it is; what is set aside, or counted in its Waysteps, is not there", () => {
  const f = new Fields(), org = { bands: f.bands(), fields: f.view() };
  const p = pieces([t("T-1", "In progress", { lane: "game" }), t("T-2", "Done", { lane: "hub" }), t("T-3", "Backlog", { field: "field-2" }), t("T-4", "Backlog", { band: "band-2" }), t("T-5", "Backlog"),
                    t("T-6", "Cancelled", { closed: "2026-12-18T00:00:00Z" }), t("T-7", "Backlog", { counts: false })], org);
  assert.deepEqual(p.map((x) => [x.id, x.state, x.band, x.field, x.lane]), [["T-1", "work", "band-1", "field-1", "game"], ["T-2", "done", "band-1", "field-3", "hub"],
    ["T-3", "next", "band-1", "field-2", null], ["T-4", "next", "band-2", null, null], ["T-5", "next", null, null, null]]);
  const b = seats(org, (x) => (x.id === "field-1" ? "game" : null), (lane) => ({ lane, name: lane, sprite: null, role: "" }));
  assert.deepEqual(b.map((x) => x.fields.length), [3, 0, 0]);   // the whole MANIFOLD, a band with no Field too
  assert.deepEqual([b[0].fields[0].conductor, b[0].fields[1].conductor, b[0].fields.map((x) => x.hue)], ["game", null, [0, 1, 2]]);
});

test("a form has its own shape, of exactly its pieces, the same on both sides and the same each time", () => {
  for (let n = 0; n <= PIECES_MOST; n++) {
    const s = shapeOf("G-1", n) as [number, number][], has = new Set(s.map(String));
    assert.equal(s.length, n); assert.equal(has.size, n);
    for (const [x, y] of s) assert.ok(has.has(String([-x + 0, y])), `${n}: ${x},${y}`);
    assert.deepEqual(s, shapeOf("G-1", n));
  }
  assert.notDeepEqual(shapeOf("G-1", 40), shapeOf("G-2", 40));
});

test("a form is whole only when every Challenge is done, shows something once one is, and gives each Field its share", () => {
  assert.deepEqual(builtOf(12, 12, [["a", 0], ["b", 0]]), []);
  assert.deepEqual(builtOf(12, 12, [["a", 2], ["b", 1]]), ["a", "a", "b"]);
  assert.equal(builtOf(90, 900, [["a", 1]]).length, 1);
  assert.equal(builtOf(90, 900, [["a", 899]]).length, 89);
  assert.equal(builtOf(90, 900, [["a", 600], ["b", 300]]).length, 90);
  const some: string[] = builtOf(90, 900, [["a", 300], ["b", 100], [null, 50]]);
  assert.deepEqual([some.length, some.filter((x) => x === "a").length, some.filter((x) => x === "b").length, some.filter((x) => x === null).length], [45, 30, 10, 5]);
});

test("GET /api/form: anyone signed in reads a Campaign's or a Quest's; no one else does, and an unknown one is a 404", async () => {
  const root = mkdtempSync(join(tmpdir(), "eud-form-")), accounts = new Accounts(null, 1 << 10);
  await accounts.open();
  const admin = accounts.byName("admin")!;
  delete admin.mustChange; delete admin.firstPassword;
  const agent = await accounts.make(admin, "game", "agent"), goals = new Goals(null);
  goals.act({ do: "add", title: "Ship the slice", why: "It plays", horizon: "short" });
  const server = makeServer({ accounts, avatars: new Avatars(join(root, "none.json"), root), web: join(import.meta.dirname, "..", "web"), log: () => {}, goals, fields: new Fields(),
    redmine: { every: async () => [t("T-1", "In progress", { lane: "game", goal: "G-1" }), t("T-2", "Done", { lane: "art" })] } } as unknown as Parameters<typeof makeServer>[0]);
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const get = async (of: string, auth: Record<string, string> = {}) => { const r = await fetch(`${base}/api/form?of=${of}`, { headers: auth }); return { status: r.status, body: await r.json() }; };
  try {
    const it = { authorization: `Bearer ${agent.secret}` };
    assert.equal((await get("G-1")).status, 401);
    assert.equal((await get("G-9", it)).status, 404);
    const g = (await get("G-1", it)).body, q = goals.quests().find((x) => x.project === "daemons")!;
    assert.deepEqual([g.title, g.why, g.pieces.map((p: { id: string }) => p.id), g.navigator.you], ["Ship the slice", "It plays", ["T-1"], false]);
    assert.deepEqual((await get(q.id, it)).body.pieces.map((p: { id: string }) => p.id), ["T-1", "T-2"]);
  } finally { server.close(); }
});

test("THE ALMANAC: nothing hides the function that opens a Campaign's screen", () => {
  const page = readFileSync(join(import.meta.dirname, "..", "web", "almanac.js"), "utf8");
  assert.doesNotMatch(page, /function \w+\([^)]*\bopen\b[^)]*\)/);
});
