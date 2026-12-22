// E-63: NOTICES -- a standing one is there for exactly as long as the company log waits on the user, each ruling it hands
// out works, and a fading one goes once read or after a cycle.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { AddressInfo } from "node:net";
import { px, type Db } from "../src/praxis.ts";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { CompanyLog } from "../src/company_log.ts";
import { CYCLE_MS, Notices } from "../src/notices.ts";
import { makeServer } from "../src/server.ts";

const fresh = () => new CompanyLog(new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia" }));
const U = "person:admin";
/** rule on the one standing notice, by the button's label */
const rule = (c: CompanyLog, n: Notices, label: string, why?: string) => {
  const [it, ...more] = n.view("me").standing;
  assert.equal(more.length, 0);
  c.asUser(U, { ...it.rulings.find((r) => r.label === label)!.send, why });
};

test("a rung: asked for, granted, used for the first time, and each ruling takes its notice away", () => {
  const c = fresh(), n = new Notices({ log: c });
  assert.deepEqual(n.view("me"), { standing: [], fading: [] });
  c.requestRung("game", "open-tickets", "I find bugs");
  const asked = n.view("me").standing[0];
  assert.deepEqual([asked.lane, asked.title, asked.said, asked.rulings.map((r) => r.label)], ["game", "asks to be trusted to open tickets", "I find bugs", ["GRANT", "DECLINE"]]);
  rule(c, n, "DECLINE");
  assert.equal(n.view("me").standing.length, 0);
  c.requestRung("game", "open-tickets", "again");
  assert.notEqual(n.view("me").standing[0].id, asked.id, "asked again is told again");
  rule(c, n, "GRANT");
  c.usedRung("game", "open-tickets", "opened T-1");
  assert.deepEqual(n.view("me").standing[0].rulings.map((r) => [r.label, r.words]), [["KEEP", "no"], ["TAKE BACK", "may"], ["FEEDBACK", "must"]]);
  rule(c, n, "FEEDBACK", "well found");
  assert.equal(c.holds("game", "open-tickets"), true, "feedback keeps the rung");
  assert.equal(c.view({ lane: "game" }).entries[0].notes.at(-1)!.text, "well found", "and the daemon reads it");
  assert.equal(n.view("me").standing.length, 0);
  c.ruleRung(U, "game", "open-tickets", "suspended");
  assert.equal(n.view("me").standing.length, 0, "the user's own suspension asks them nothing");
});

test("taken back; time off and a feat, ruled on", () => {
  const c = fresh(), n = new Notices({ log: c });
  c.ruleRung(U, "ops", "open-tickets", "granted"); c.usedRung("ops", "open-tickets", "x");
  rule(c, n, "TAKE BACK", "not yet");
  assert.equal(c.holds("ops", "open-tickets"), false);
  c.askTimeOff("art", "2026-12-24", "2026-12-26", "rest");
  assert.equal(n.view("me").standing[0].title, "asks for time off, 2026-12-24 to 2026-12-26");
  rule(c, n, "APPROVE");
  c.proposeFeat("art", "A door", "it opens");
  rule(c, n, "CONFIRM");
  assert.equal(n.view("me").standing.length, 0);
});

test("a fading one goes once read, for that account alone, or after a cycle; a standing one is never read away", () => {
  const file = join(mkdtempSync(join(tmpdir(), "notices-")), "x", "n.json");
  let t = Date.now();
  const c = fresh(), n = () => new Notices({ log: c, file, now: () => t });
  c.selfReview("game", "my year"); c.oneOnOne("art", "user", "we spoke"); c.proposeFeat("art", "A door", "it opens");
  assert.deepEqual(n().view("me").fading.map((x) => x.title).sort(), ["held a 1:1 with you", "wrote its self-review"]);
  const v = n().view("me");
  n().markRead("me", [v.fading[0].id, v.standing[0].id, 7, "nothing"]);
  assert.deepEqual([n().view("me").fading.length, n().view("me").standing.length, n().view("other").fading.length], [1, 1, 2]);
  n().markRead("me", "not a list");
  assert.equal(n().view("me").fading.length, 1);
  t += CYCLE_MS + 1000;
  assert.deepEqual([n().view("other").fading.length, n().view("other").standing.length], [0, 1]);
});

test("over HTTP: an admin, signed in, and nobody else", async () => {
  const dir = mkdtempSync(join(tmpdir(), "eud-notices-"));
  writeFileSync(join(dir, "cards.json"), JSON.stringify({ type_colours: {}, cards: {} }));
  const accounts = new Accounts(null, 1 << 10);
  await accounts.open();
  const admin = accounts.byName("admin")!;
  delete admin.mustChange; delete admin.firstPassword;
  const agent = await accounts.make(admin, "game", "agent", false, null), c = fresh();
  const server = makeServer({ accounts, avatars: new Avatars(join(dir, "cards.json"), dir), web: dir, log: () => {}, companyLog: c, notices: new Notices({ log: c }) });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`, url = base + "/api/notices";
  try {
    c.selfReview("game", "my year"); c.requestRung("game", "open-tickets", "why");
    assert.equal((await fetch(url)).status, 401);
    assert.equal((await fetch(url, { headers: { authorization: `Bearer ${agent.secret}` } })).status, 403);
    const signin = await fetch(base + "/api/signin", { method: "POST", headers: { "content-type": "application/json", origin: base }, body: JSON.stringify({ name: "admin", password: "admin" }) });
    const cookie = signin.headers.get("set-cookie")!.split(";")[0];
    const v = await (await fetch(url, { headers: { cookie } })).json();
    assert.deepEqual([v.standing.length, v.fading.length], [1, 1]);
    const after = await fetch(url, { method: "POST", headers: { cookie, origin: base, "content-type": "application/json" }, body: JSON.stringify({ read: [v.fading[0].id] }) });
    assert.deepEqual((({ standing, fading }) => [standing.length, fading.length])(await after.json()), [1, 0]);
  } finally { server.close(); server.closeAllConnections(); }
});

test("E-64: a daemon's ladder as the user's switches: what can be done now, what waits and for what", () => {
  const c = fresh(), sw = (l: string) => c.switches(l).flat().map((r) => [r.rung, r.state, r.can, r.waits]);
  assert.deepEqual(sw("game"), [["open-tickets", "none", ["granted"], null],
    ["merge-own", "none", [], "waits for the locks on merging and publishing (T-781)"], ["merge-engine", "none", [], "waits for the locks on merging and publishing (T-781)"]]);
  c.requestRung("game", "open-tickets", "please");
  assert.deepEqual(c.switches("game")[0][0].can, ["granted", "declined"]);
  assert.deepEqual(c.switches("game")[0][0].notes, [{ by: "lane:game", text: "please" }]);
  for (const r of c.switches("game").flat()) for (const to of r.can) { const d = fresh(); d.requestRung("game", "open-tickets", "x"); d.ruleRung(U, "game", r.rung, to); }
  const open = new CompanyLog(new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia" }), { locked: true });
  assert.equal(open.switches("game")[0][1].waits, "waits for open-tickets");
  c.setRole(U, "game", "resolution-conductor"); c.ruleRung(U, "game", "refine-field", "granted"); c.setRole(U, "game", "engineer");
  const left = c.switches("game").at(-1)![0];
  assert.deepEqual([left.rung, left.held, left.can], ["refine-field", false, ["kept", "suspended", "taken-back"]]);
});
