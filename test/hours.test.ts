// E-88: THE COMPANY's working hours and FERMATA: kept, checked, read by THE METRONOME as a lane, set by an admin only.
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
import { Fields } from "../src/company.ts";
import { WorkingHours } from "../src/hours.ts";
import { makeServer } from "../src/server.ts";

// 2026-12-09 is a Wednesday; these are this machine's own time, as the hours are
const at = (day: number, hour: number) => new Date(2026, 11, 9 + day - 3, hour, 30);

test("nothing set: every day and every hour, as before", () => {
  const h = new WorkingHours(join(mkdtempSync(join(tmpdir(), "eud-hours-")), "hours.json"));
  assert.deepEqual(h.view(), { days: [true, true, true, true, true, true, true], start: 0, end: 0, fermata: false, usageCap: 95, creditCap: 95 });
  for (let d = 0; d < 7; d++) for (const hr of [0, 3, 12, 23]) assert.equal(h.now(at(d, hr)).on, true);
});

test("days and hours: on inside them, off outside with the reason", () => {
  const h = new WorkingHours();
  h.set({ days: [false, true, true, true, true, true, false], start: 9, end: "17" });
  assert.deepEqual(h.now(at(3, 9)), { on: true, why: null, fermata: false });
  assert.equal(h.now(at(3, 16)).on, true);
  assert.deepEqual(h.now(at(3, 17)), { on: false, why: "outside working hours", fermata: false });
  assert.equal(h.now(at(3, 8)).on, false);
  assert.equal(h.now(at(0, 12)).on, false);   // Sunday
  assert.equal(h.now(at(6, 12)).on, false);   // Saturday
});

test("past midnight: the small hours belong to the day the work began", () => {
  const h = new WorkingHours();
  h.set({ days: [false, false, false, false, false, true, false], start: 22, end: 4 });   // Fridays only
  assert.equal(h.now(at(5, 23)).on, true);    // Friday night
  assert.equal(h.now(at(6, 2)).on, true);     // Saturday 02:30 is Friday's
  assert.equal(h.now(at(5, 2)).on, false);    // Friday 02:30 is Thursday's
  assert.equal(h.now(at(6, 4)).on, false);
});

test("FERMATA holds the clock: on whatever the day or hour, and the rest is kept for when it is let go", () => {
  const h = new WorkingHours();
  h.set({ days: [false, false, false, false, false, false, false], start: 9, end: 10 });
  assert.equal(h.now(at(3, 12)).on, false);
  h.set({ fermata: true });
  assert.deepEqual(h.now(at(3, 12)), { on: true, why: null, fermata: true });
  assert.equal(h.set({ fermata: false }).start, 9);
  assert.equal(h.now(at(3, 12)).on, false);
});

test("a bad value is refused and changes nothing; a file that can't be read is every hour", () => {
  const file = join(mkdtempSync(join(tmpdir(), "eud-hours-")), "hours.json"), h = new WorkingHours(file);
  h.set({ start: 8, end: 18 });
  for (const b of [{ start: 24 }, { start: -1 }, { end: "100" }, { end: 9.5 }, { start: "" }, { start: "1a" }, { days: [true] },
                   { days: [1, 1, 1, 1, 1, 1, 1] }, { fermata: "yes" }, { start: 9, end: 99 }])
    assert.throws(() => h.set(b as Record<string, unknown>));
  assert.deepEqual(new WorkingHours(file).view(), { days: [true, true, true, true, true, true, true], start: 8, end: 18, fermata: false, usageCap: 95, creditCap: 95 });
  writeFileSync(file, "broken");
  assert.equal(new WorkingHours(file).view().end, 0);
});

test("the usage caps: 95 each until set, a percent 0 to 99, kept, and never touched by FERMATA", () => {
  const file = join(mkdtempSync(join(tmpdir(), "eud-caps-")), "hours.json"), h = new WorkingHours(file);
  assert.deepEqual([h.view().usageCap, h.view().creditCap], [95, 95]);
  h.set({ usageCap: "90", creditCap: 5, fermata: true });
  for (const b of [{ usageCap: 100 }, { creditCap: -1 }, { usageCap: "9.5" }, { creditCap: "" }, { usageCap: null }])
    assert.throws(() => h.set(b as Record<string, unknown>));
  const again = new WorkingHours(file).view();
  assert.deepEqual([again.usageCap, again.creditCap, again.fermata], [90, 5, true]);
  // a file kept before the caps were: the caps are 95
  writeFileSync(file, JSON.stringify({ days: [true, true, true, true, true, true, true], start: 9, end: 17, fermata: false }));
  assert.deepEqual([new WorkingHours(file).view().usageCap, new WorkingHours(file).view().start], [95, 9]);
});

test("over HTTP: an admin sets them; a lane reads them with who is on; nobody else does either", async () => {
  const dir = mkdtempSync(join(tmpdir(), "eud-hours-http-"));
  writeFileSync(join(dir, "cards.json"), JSON.stringify({ type_colours: {}, cards: {} }));
  const accounts = new Accounts(null, 1 << 10);
  await accounts.open();
  const admin = accounts.byName("admin")!;
  delete admin.mustChange; delete admin.firstPassword;
  const agent = await accounts.make(admin, "game", "agent", false, null);
  const GAME = "g".repeat(40), hours = new WorkingHours();
  const server = makeServer({ accounts, avatars: new Avatars(join(dir, "cards.json"), dir), web: dir, log: () => {}, fields: new Fields(), hours,
                              companyLog: new CompanyLog(new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia" })),
                              laneOf: async (k) => (k === GAME ? "game" : null) });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    const signin = await fetch(base + "/api/signin", { method: "POST", headers: { "content-type": "application/json", origin: base },
                                                       body: JSON.stringify({ name: "admin", password: "admin" }) });
    const me = { cookie: signin.headers.get("set-cookie")!.split(";")[0] };
    assert.deepEqual((await (await fetch(base + "/api/company", { headers: me })).json()).hours.start, 0);
    const post = (h: Record<string, string>, b: unknown) => fetch(base + "/api/company", { method: "POST", headers: { "content-type": "application/json", origin: base, ...h }, body: JSON.stringify(b) });
    assert.equal((await post({ authorization: `Bearer ${agent.secret}` }, { hours: { fermata: true } })).status, 403);
    assert.equal((await post(me, { hours: { start: 30 } })).status, 400);
    assert.equal((await post(me, { hours: "on" })).status, 400);
    assert.equal(hours.view().fermata, false);
    assert.deepEqual((await (await post(me, { hours: { fermata: true, start: "7" } })).json()).hours,
                     { days: [true, true, true, true, true, true, true], start: 7, end: 0, fermata: true, usageCap: 95, creditCap: 95 });
    const r = await (await fetch(base + "/api/company/available", { headers: { "x-redmine-key": GAME } })).json();
    assert.deepEqual(r.hours, { on: true, why: null, fermata: true });
    assert.deepEqual(r.caps, { usage: 95, credit: 95 });
    assert.equal((await post(me, { hours: { usageCap: 100 } })).status, 400);
    await post(me, { hours: { usageCap: "80", creditCap: 0 } });
    assert.deepEqual((await (await fetch(base + "/api/company/available", { headers: { "x-redmine-key": GAME } })).json()).caps, { usage: 80, credit: 0 });
    assert.equal(r.lanes.game.on, true);
    assert.equal((await fetch(base + "/api/company/available", { headers: { "x-redmine-key": "x".repeat(40) } })).status, 403);
    // a Field is still renamed the way it was
    assert.equal((await (await post(me, { field: "field-1", name: "Games", about: "" })).json()).fields[0].name, "Games");
  } finally { server.close(); server.closeAllConnections(); }
});
