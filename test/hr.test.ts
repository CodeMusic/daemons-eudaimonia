// E-65: HR -- anyone reads profiles, the org and the good news; pay, reviews, 1:1s and a rung's rulings go to an admin alone.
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
import { Hr, HrSettings } from "../src/hr.ts";
import { makeServer } from "../src/server.ts";
import { LANES, LATER } from "../src/redmine.ts";

const U = "person:admin";
function make() {
  const dir = mkdtempSync(join(tmpdir(), "hr-")), file = join(dir, "x", "hr.json");
  const log = new CompanyLog(new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia" }));
  const hr = new Hr({ log, settings: new HrSettings(file), releases: () => [{ name: "v1.2.3", date: "2026-01-01 10:00", sealed: false }, { name: "v1.1.x", date: "2025-01-01", sealed: true }] });
  return { dir, file, log, hr };
}

test("what anyone reads holds nothing private, whatever the log holds", () => {
  const { log, hr } = make();
  log.selfReview("game", "SECRET self"); log.oneOnOne("game", "user", "SECRET talk"); log.askTimeOff("game", "2026-12-24", "2026-12-24", "SECRET why");
  log.requestRung("game", "open-tickets", "SECRET reason"); log.ruleRung(U, "game", "open-tickets", "granted", "SECRET word");
  log.requestRung("art", "open-tickets", "SECRET art"); log.ruleRung(U, "art", "open-tickets", "declined", "SECRET no");
  log.ruleRung(U, "ops", "open-tickets", "granted"); log.ruleRung(U, "ops", "open-tickets", "taken-back", "SECRET mistake");
  const feat = log.proposeFeat("game", "A door", "SECRET words"); log.proposeFeat("game", "SECRET proposal", "x"); log.ruleFeat(U, feat, "confirmed");
  log.setRole(U, "game", "resolution-conductor");
  const v = hr.view(false);
  assert.doesNotMatch(JSON.stringify(v), /SECRET|taken|declined|staters|salar/);
  const game = v.people.find((p) => p.lane === "game")!;
  assert.deepEqual([game.role, game.rungs, game.feats, game.private], ["resolution-conductor", ["open-tickets"], ["A door"], null]);
  assert.deepEqual(v.feed.map((f) => [f.lane, f.what]).sort(), [["game", "did a feat: A door"], ["game", "earned a rung: open tickets"], [null, "v1.2.3 was released"]].sort());
  assert.equal(v.fields[0].conductor, "game");
  const a = hr.view(true).people.find((p) => p.lane === "game")!.private!;
  assert.deepEqual([a.selfReviews[0].words, a.oneOnOnes[0].words, a.staters], ["SECRET self", "SECRET talk", 0]);
});

test("the dials: kept, within their bounds, and the first ones when the file is broken", () => {
  const { file, hr } = make(), s = hr.settings;
  assert.deepEqual([s.view().year, s.view().letters, s.view().salaries.engineer], [4, 5, 50]);
  s.set({ dial: "year", to: 6 }); s.set({ dial: "salary", role: "engineer", to: 55 });
  assert.deepEqual([new HrSettings(file).view().year, new HrSettings(file).view().salaries.engineer], [6, 55]);
  for (const b of [{ dial: "year", to: 0 }, { dial: "year", to: 1.5 }, { dial: "year", to: "5" }, { dial: "raise", to: 99 }, { dial: "salary", role: "king", to: 5 },
                   { dial: "constructor", to: 5 }, { to: 5 }, { dial: "letters", to: NaN }]) assert.throws(() => s.set(b));
  writeFileSync(file, '{"year":"many","salaries":{"engineer":-1}}');
  assert.deepEqual([s.view().year, s.view().salaries.engineer], [4, 50]);
  writeFileSync(file, "null");
  assert.equal(s.view().year, 4);
});

test("over HTTP: read by anyone, its private half and its dials by an admin", async () => {
  const { dir, log, hr } = make();
  writeFileSync(join(dir, "cards.json"), JSON.stringify({ type_colours: {}, cards: {} }));
  const accounts = new Accounts(null, 1 << 10);
  await accounts.open();
  const admin = accounts.byName("admin")!;
  delete admin.mustChange; delete admin.firstPassword;
  const agent = await accounts.make(admin, "game", "agent", false, null);
  log.selfReview("game", "my year");
  const server = makeServer({ accounts, avatars: new Avatars(join(dir, "cards.json"), dir), web: dir, log: () => {}, companyLog: log, hr });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`, url = base + "/api/hr";
  const get = async (h: Record<string, string> = {}) => (await (await fetch(url, { headers: h })).json()).hr;
  const post = (h: Record<string, string>) => fetch(url, { method: "POST", headers: { "content-type": "application/json", ...h }, body: JSON.stringify({ dial: "year", to: 5 }) });
  try {
    for (const h of [{}, { authorization: `Bearer ${agent.secret}` }] as Record<string, string>[]) {
      const v = await get(h);
      assert.deepEqual([v.people.length, v.people.every((p: { private: unknown }) => p.private === null), v.settings], [LANES.length - LATER.length, true, null]);
      assert.ok((await post(h)).status >= 401);
    }
    const signin = await fetch(base + "/api/signin", { method: "POST", headers: { "content-type": "application/json", origin: base }, body: JSON.stringify({ name: "admin", password: "admin" }) });
    const cookie = signin.headers.get("set-cookie")!.split(";")[0], v = await get({ cookie });
    assert.equal(v.people.find((p: { lane: string }) => p.lane === "game").private.selfReviews[0].words, "my year");
    assert.equal((await (await post({ cookie, origin: base })).json()).settings.year, 5);
    // T-777: only an admin, signed in, appoints
    const rule = (h: Record<string, string>, body: unknown) => fetch(base + "/api/company/log", { method: "POST", headers: { "content-type": "application/json", ...h }, body: JSON.stringify(body) });
    const role = { do: "role", lane: "game", role: "resolution-conductor" }, cadence = { do: "cadence", daemon: 25 };
    for (const b of [role, cadence]) for (const h of [{}, { origin: base }, { authorization: `Bearer ${agent.secret}` }] as Record<string, string>[]) assert.ok((await rule(h, b)).status >= 401);
    assert.deepEqual([log.role("game"), log.cadence()], ["engineer", null]);
    assert.equal((await rule({ cookie, origin: base }, cadence)).status, 400, "no such daemon here");
    assert.equal((await rule({ cookie, origin: base }, role)).status, 200);
    log.setCadence(U, 25);
    const now = await get();
    assert.deepEqual([now.fields[0].conductor, now.cadence], ["game", { daemon: 25, daemonName: null }]);
  } finally { server.close(); server.closeAllConnections(); }
});

test("WORK AND PAY and TIME OFF are an admin's alone (card A): wage, bank, days off, sick calls", () => {
  const { log, hr } = make();
  log.pay("game", 100, "salary R1C1F"); log.spend("game", 30, "a gold necklace", "n1");
  const a = log.askTimeOff("game", "2099-01-05", "2099-01-06", "SECRET why", "the coast");
  log.callInSick("art", "machine-down");
  const open = hr.view(false), mine = hr.view(true), game = mine.people.find((p) => p.lane === "game")!;
  assert.equal(open.timeOff, null);
  assert.equal(JSON.stringify(open).includes("SECRET"), false);
  assert.equal(open.people.some((p) => p.private !== null), false);
  assert.deepEqual(game.private!.work.bank, { paid: 100, spent: 30, balance: 70 });
  assert.equal(game.private!.work.wage, 50);
  assert.equal(game.private!.staters, 70);
  assert.equal(mine.people.find((p) => p.lane === "art")!.private!.work.sick, 1);
  assert.deepEqual(mine.timeOff!.map((t) => [t.kind, t.lane]).sort(), [["sick", "art"], ["vacation", "game"]]);
  assert.equal(mine.timeOff!.find((t) => t.id === a)!.where, "the coast");
});
