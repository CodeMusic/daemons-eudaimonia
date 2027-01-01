// A CHANNEL'S OWN SETTINGS (E-149): its hours, FERMATA, limit, who it reports to and its session; and removing one, which
// loses nothing and can be undone.
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, test } from "node:test";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { Fields, homeOf, retiredNow, useFields } from "../src/company.ts";
import { CompanyLog } from "../src/company_log.ts";
import { WorkingHours } from "../src/hours.ts";
import { HrSettings } from "../src/hr.ts";
import { payday } from "../src/payday.ts";
import { px, type Db } from "../src/praxis.ts";
import { Presences } from "../src/presence.ts";
import { LANES, LATER, type Ticket } from "../src/redmine.ts";
import { chain, placeOf, Sends, sendTo } from "../src/routing.ts";
import { makeServer } from "../src/server.ts";

const WEEK = [false, true, true, true, true, true, false], dir = () => mkdtempSync(join(tmpdir(), "eud-channels-"));
const praxis = () => new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia" });
const edit = (b: object) => ({ do: "lane-edit", lane: "game", about: "", session: "", ...b });
const T = (o: object) => ({ id: "E-1", title: "t", status: "Ready for Development", lane: null, band: null, field: null, ...o }) as unknown as Ticket;
afterEach(() => useFields(new Fields()));

test("a channel's own hours, FERMATA, limit and Conductor are kept, and what is not said stays", () => {
  const file = join(dir(), "fields.json"), f = new Fields(file), n = () => new Fields(file).note("game");
  assert.deepEqual([n().hours, n().fermata, n().limit, n().reports], [null, false, null, ""]);
  f.act(edit({ hours: { days: WEEK, start: 9, end: 17 }, fermata: true, limit: { kind: "wakes", most: 3 }, reports: "story" }));
  assert.deepEqual([n().hours, n().fermata, n().limit, n().reports], [{ days: WEEK, start: 9, end: 17 }, true, { kind: "wakes", most: 3 }, "story"]);
  f.act(edit({ role: "Coder" }));
  assert.deepEqual([n().role, n().hours?.start, n().limit?.most], ["Coder", 9, 3]);
  f.act(edit({ hours: null, limit: null, fermata: false }));
  assert.deepEqual([n().hours, n().limit, n().fermata], [null, null, false]);
  for (const hours of [{ days: WEEK, start: 24, end: 1 }, { days: [true], start: 1, end: 2 }, "x"]) assert.throws(() => f.act(edit({ hours })), /seven ticks/);
  for (const limit of [{ kind: "money", most: 3 }, { kind: "usage", most: 100 }, { kind: "usage", most: 1.5 }]) assert.throws(() => f.act(edit({ limit })), /0 to 99/);
  assert.throws(() => f.act(edit({ fermata: "yes" })), /on or off/);
  assert.throws(() => f.act(edit({ reports: "ops" })), /its own Field/);
  assert.throws(() => f.act(edit({ reports: "game" })), /its own Field/);
  f.act(edit({ reports: "audio" }));
  f.act({ do: "lane-move", lane: "game", field: "field-3" });
  assert.equal(n().reports, "", "the Conductor it chose stays behind");
});

test("whether a channel is at work: its own hours, FERMATA above them, and the DUTY toggle above both", () => {
  const h = new WorkingHours(), at = (day: number, hour: number) => new Date(2027, 0, 3 + day, hour);   // 3 January 2027 is a Sunday
  const own = { hours: { days: WEEK, start: 9, end: 17 }, fermata: false }, none = { hours: null, fermata: false };
  assert.deepEqual([h.lane(own, at(1, 10)).on, h.lane(own, at(1, 18)).on, h.lane(own, at(0, 10)).on, h.lane(none, at(0, 3)).on], [true, false, false, true]);
  assert.equal(h.lane(own, at(0, 10)).why, "outside its own hours");
  h.set({ days: WEEK, start: 8, end: 12 });
  assert.deepEqual([h.lane(own, at(1, 15)).on, h.lane(none, at(1, 15)).on], [true, false], "open while the company is closed");
  assert.deepEqual([h.lane({ ...none, fermata: true }, at(0, 3)).on, h.lane({ ...own, fermata: true }, at(0, 3)).fermata], [true, true]);
  h.flip(false, "ada", at(1, 9));
  assert.deepEqual([h.lane(own, at(1, 10)), h.lane({ ...own, fermata: true }, at(1, 10)).on], [{ on: false, why: "sent home", fermata: false }, false]);
  h.flip(true, "ada", at(1, 9)); h.flip(true, "ada", at(1, 20));
  assert.equal(h.lane(own, at(1, 21)).on, true, "called in");
  const always = new WorkingHours(); always.set({ fermata: true });
  assert.equal(always.lane(own, at(0, 3)).on, true, "the company's FERMATA is for every channel");
});

test("a channel removed is in no Field, is woken no more and is not paid; it comes back with everything it had", () => {
  const file = join(dir(), "fields.json"), f = new Fields(file), log = new CompanyLog(praxis(), { daemonOf: (l) => LANES.indexOf(l as "game") + 1 });
  useFields(f);
  f.act(edit({ role: "Coder", limit: { kind: "wakes", most: 3 } }));
  f.act({ do: "lane-remove", lane: "game" });
  const again = new Fields(file);
  assert.deepEqual([again.view().some((x) => x.lanes.includes("game")), again.retired().map((r) => [r.lane, r.field])], [false, [["game", "field-1"]]], "and it isn't put back as a lost one is");
  assert.deepEqual([retiredNow("game"), homeOf("game").id, log.available().game], [true, "field-1", { on: false, why: "retired" }]);
  assert.doesNotThrow(() => log.view("user"));
  assert.equal(payday(log, new HrSettings(join(dir(), "hr.json")), [{ name: "R1C2F", weeks: 1, end: "2026-12-13" }], () => "2026-11-17"), LANES.length - LATER.length - 1);
  log.setPlace("person:ada", { role: "navigator", band: "band-1", was: null, daemon: 1 });
  assert.deepEqual(log.navigators("band-1"), [], "its daemon has no channel to write from");
  assert.throws(() => f.act({ do: "lane-remove", lane: "game" }), /No such channel/);
  assert.throws(() => f.act({ do: "lane-add", field: "field-1", lane: "game", about: "" }), /has that name/);
  f.act({ do: "lane-restore", lane: "game" });
  assert.deepEqual([f.view()[0].lanes.at(-1), f.note("game").role, f.note("game").limit?.most, f.retired()], ["game", "Coder", 3, []]);
  f.act({ do: "lane-remove", lane: "game" });
  f.act({ do: "lane-restore", lane: "game", field: "field-2" });
  assert.equal(homeOf("game").id, "field-2");
  assert.throws(() => f.act({ do: "lane-restore", lane: "game" }), /No such retired/);
  f.act({ do: "lane-add", field: "field-1", lane: "maps", about: "" }); f.act({ do: "lane-remove", lane: "maps" });
  assert.deepEqual([f.view()[0].planned, f.retired()], [[], []], "one only planned is gone");
});

test("its tickets wait at its Field, can be sent on from there, and are its own again when it is back", async () => {
  const f = new Fields(), org = () => ({ bands: f.bands(), fields: f.view(), retired: f.retired() }), t = T({ lane: "game", status: "In progress" }), may = { all: true, field: null };
  f.act({ do: "lane-remove", lane: "game" });
  const at = placeOf(t, org());
  assert.deepEqual([at.stage, at.field, at.lane, at.held], ["field", "field-1", null, "game"]);
  assert.equal(chain([t], org()).bands[0].fields[0].waiting.count, 1);
  const to = sendTo(at, { lane: "story" }, org(), may), calls: string[] = [];
  const answer = async (url: string, o: { method?: string; body?: string } = {}) => {
    calls.push(`${o.method ?? "GET"} ${o.body ?? ""}`);
    return new Response(JSON.stringify(url.includes("memberships") ? { memberships: [{ user: { id: 9, name: "Lane story" } }] }
      : { issues: [{ id: 5, status: { name: "In progress" }, assigned_to: { name: "Lane game" }, custom_fields: [{ id: 1, name: "Ticket", value: "E-1" }, { id: 2, name: "Band", value: "" }, { id: 3, name: "Field", value: "" }] }] }), { status: 200, headers: { "content-type": "application/json" } });
  };
  await new Sends("http://door", "k", { fetch: answer as unknown as typeof fetch }).put("E-1", at, to, "n");
  assert.match(calls.at(-1)!, /PUT .*"assigned_to_id":9/, "work in hand with nobody to do it needs no second word");
  await assert.rejects(new Sends("http://door", "k", { fetch: answer as unknown as typeof fetch }).put("E-1", { ...at, held: "art" }, to, "n"), /look again/);
  f.act({ do: "lane-restore", lane: "game" });
  assert.equal(placeOf(t, org()).stage, "lane");
});

test("over HTTP: what THE METRONOME is told of each channel, and a Conductor is not removed", async () => {
  const at = dir(), key = { "x-redmine-key": "k-ops" };
  writeFileSync(join(at, "cards.json"), JSON.stringify({ type_colours: { GROWTH: "#1" }, cards: { 1: { number: "001", name: "D1", types: ["GROWTH"], category: "T", art: { front: "x.png" }, native: null } } }));
  const accounts = new Accounts(null, 1 << 10), fields = new Fields(), hours = new WorkingHours(), presence = new Presences();
  await accounts.open(); useFields(fields);
  const log = new CompanyLog(praxis(), { daemonOf: (l) => LANES.indexOf(l as "game") + 1 });
  const server = makeServer({ accounts, avatars: new Avatars(join(at, "cards.json"), at), web: at, fields, companyLog: log, hours, presence, laneOf: async (k: string) => (k === "k-ops" ? "ops" : null), log: () => {} });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`, admin = accounts.byName("admin")!;
  delete admin.mustChange; delete admin.firstPassword;
  try {
    const signin = await fetch(base + "/api/signin", { method: "POST", headers: { "content-type": "application/json", origin: base }, body: JSON.stringify({ name: "admin", password: "admin" }) });
    const cookie = signin.headers.get("set-cookie")!.split(";")[0];
    const post = async (b: object) => { const r = await fetch(base + "/api/company", { method: "POST", headers: { "content-type": "application/json", origin: base, cookie }, body: JSON.stringify(b) }); return { status: r.status, ...(await r.json()) as any }; };
    const told = async () => ((await (await fetch(base + "/api/company/available", { headers: key })).json()) as any).lanes;
    const link = "https://claude.ai/code/session_1";
    assert.deepEqual((await told()).game, { on: true, hours: { on: true, why: null, fermata: false } }, "as it was, where nothing is set");
    assert.equal((await post(edit({ session: link, limit: { kind: "usage", most: 40 }, fermata: true }))).status, 200);
    assert.deepEqual((await told()).game, { on: true, hours: { on: true, why: null, fermata: true }, limit: { kind: "usage", most: 40 } });
    presence.beat("game", "s1", "waiting");
    assert.equal((await told()).game.busy, "its linked session is still open");
    hours.set({ days: Array(7).fill(false), start: 0, end: 0 });
    await post(edit({ lane: "story", hours: { days: Array(7).fill(true), start: 0, end: 0 } }));
    const now = await told();
    assert.deepEqual(hours.view().days, Array(7).fill(false), "a channel's hours never touch the company's");
    assert.deepEqual([now.story.hours.on, now.story.on, now.audio.hours.on, now.audio.on], [true, true, false, true], "the company's hours are not a channel's own doing");
    await post(edit({ lane: "story", hours: { days: Array(7).fill(false), start: 0, end: 0 } }));
    assert.deepEqual([(await told()).story.on, (await told()).story.why], [false, "outside its own hours"]);
    await post(edit({ lane: "audio", worker: "tiiny" }));
    assert.match((await told()).audio.why, /worked by The Tiiny: it has no runner/);
    const gone = await post({ do: "lane-remove", lane: "audio" });
    assert.deepEqual([gone.org.retired.map((r: any) => [r.lane, r.field, r.worker]), (await told()).audio.why], [[["audio", "field-1", "tiiny"]], "retired"]);
    log.setRole("person:ada", "game", "resolution-conductor");
    assert.match((await post({ do: "lane-remove", lane: "game", field: "field-1" })).error, /Resolution Conductor/);
    assert.equal((await post({ do: "lane-restore", lane: "audio", field: "field-3" })).org.retired.length, 0);
  } finally { server.close(); server.closeAllConnections(); }
});

test("a channel named before anybody works it is in no Field, paid nothing and woken never, until it is seated in one", async () => {
  const file = join(dir(), "fields.json");
  writeFileSync(file, JSON.stringify({ v: 2, bands: [{ id: "band-1", name: "Editorial", about: "" }], fields: [{ id: "field-1", name: "Voices", about: "", band: "band-1", lanes: ["writer"], planned: [{ lane: "plates", about: "planned by hand" }] }] }));
  const f = new Fields(file), log = new CompanyLog(praxis(), { daemonOf: (l) => LANES.indexOf(l as "game") + 1 });
  useFields(f);
  assert.deepEqual([f.unseated(), f.retired(), f.view()[0].planned], [[...LATER], [], []]);
  assert.ok(f.view()[0].lanes.includes("game"), "one the file lost still goes back");
  assert.deepEqual([retiredNow("plates"), log.available().plates.on, retiredNow("writer")], [true, false, false]);
  assert.throws(() => f.act({ do: "lane-add", field: "field-1", lane: "plates", about: "" }), /NOT SEATED YET/);
  assert.throws(() => f.act({ do: "lane-restore", lane: "plates" }), /Field/);
  f.act({ do: "lane-restore", lane: "plates", field: "field-1" });
  const again = new Fields(file);
  assert.deepEqual([again.view()[0].lanes.includes("plates"), again.unseated().includes("plates")], [true, false]);
  again.act({ do: "lane-remove", lane: "plates" });
  assert.deepEqual([again.unseated().includes("plates"), again.retired().map((r) => r.lane)], [false, ["plates"]], "removed is not the same as never seated");
});

test("over HTTP: a channel is seated only once it has its account, which its daemon and key give it", async () => {
  const at = dir(), accounts = new Accounts(null, 1 << 10), fields = new Fields();
  writeFileSync(join(at, "cards.json"), JSON.stringify({ type_colours: { GROWTH: "#1" }, cards: { 1: { number: "001", name: "D1", types: ["GROWTH"], category: "T", art: { front: "x.png" }, native: null } } }));
  await accounts.open(); useFields(fields);
  const log = new CompanyLog(praxis(), { daemonOf: () => null });
  const server = makeServer({ accounts, avatars: new Avatars(join(at, "cards.json"), at), web: at, fields, companyLog: log, laneOf: async (k: string) => (k === "k-ops" ? "ops" : null), log: () => {} });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`, admin = accounts.byName("admin")!;
  delete admin.mustChange; delete admin.firstPassword;
  try {
    const signin = await fetch(base + "/api/signin", { method: "POST", headers: { "content-type": "application/json", origin: base }, body: JSON.stringify({ name: "admin", password: "admin" }) });
    const cookie = signin.headers.get("set-cookie")!.split(";")[0];
    const seat = async () => { const r = await fetch(base + "/api/company", { method: "POST", headers: { "content-type": "application/json", origin: base, cookie }, body: JSON.stringify({ do: "lane-restore", lane: "checker", field: "field-3" }) }); return { status: r.status, ...(await r.json() as any) }; };
    const told = async () => ((await (await fetch(base + "/api/company/available", { headers: { "x-redmine-key": "k-ops" } })).json()) as any).lanes.checker;
    const no = await seat();
    assert.deepEqual([no.status, /no daemon or key yet/.test(no.error), (await told()).on], [409, true, false]);
    await accounts.laneDaemon("checker", 1);
    const yes = await seat();
    assert.deepEqual([yes.status, yes.org.unseated.map((u: any) => u.lane), (await told()).on], [200, LATER.filter((l) => l !== "checker"), true]);
  } finally { server.close(); server.closeAllConnections(); }
});
