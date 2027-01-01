// PLACES, STAND-INS AND NICKNAMES (E-147, E-148): how many Navigators a band and Conductors a Field has, who holds each,
// what TEMP does not get, and that a company set up before any of it loses nothing.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, test } from "node:test";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { Fields, lines, noteDaemonNow, standsIn, useFields } from "../src/company.ts";
import { CompanyLog } from "../src/company_log.ts";
import { HrSettings } from "../src/hr.ts";
import { payday } from "../src/payday.ts";
import { px, type Db } from "../src/praxis.ts";
import { LANES, LATER } from "../src/redmine.ts";
import { makeServer } from "../src/server.ts";
import { common } from "../web/company_bands.js";

const U = "person:ada", CONDUCTOR = "resolution-conductor";
const dir = () => mkdtempSync(join(tmpdir(), "eud-places-"));
const praxis = () => new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia" });
/** each of the twelve channels with a daemon of its own number: game 1, story 2, audio 3, art 4 and so on */
const seated = () => new Map<string, number | null>(LANES.map((l, i) => [l, i + 1]));
function company(file: string | null = null) {
  const fields = new Fields(file), seats = seated(), p = praxis();
  useFields(fields);
  const log = new CompanyLog(p, { daemonOf: (l) => seats.get(l) ?? null, temp: (l) => standsIn(l, seats.get(l) ?? null) });
  const worlds = fields.view()[0], put = (b: object) => log.setPlace(U, { role: CONDUCTOR, field: worlds.id, was: null, temp: false, ...b });
  const more = (n: number) => fields.act({ do: "field-edit", field: worlds.id, name: worlds.name, about: worlds.about, conductors: n });
  return { fields, seats, log, p, worlds, put, more, who: () => LANES.filter((l) => log.role(l) === CONDUCTOR) };
}
afterEach(() => useFields(new Fields()));

test("a company kept before places had none of them: one of each, and nothing else changes", () => {
  const file = join(dir(), "fields.json"), old = { v: 2, bands: [{ id: "band-1", name: "Engineering", about: "x", icon: "🛠" }], providers: [],
    fields: [{ id: "field-1", name: "Worlds", about: "y", icon: "", band: "band-1", lanes: [...LANES], planned: [{ lane: "maps", about: "z" }] }], notes: { game: { title: "Pip", role: "Coder", about: "a", session: "", worker: "claude" } } };
  writeFileSync(file, JSON.stringify(old));
  const f = new Fields(file);
  assert.deepEqual([f.bands()[0].navigators, f.view()[0].conductors, f.note("game").title, f.note("game").temp, f.view()[0].planned.length], [1, 1, "Pip", 0, 1]);
  f.act({ do: "band-edit", band: "band-1", name: "Engineering", about: "x", navigators: 3 });
  f.act({ do: "nickname", daemon: 25, name: " Bo " });
  f.act({ do: "lane-temp", lane: "game", temp: 25 });
  const again = new Fields(file);
  assert.deepEqual([again.bands()[0].navigators, again.nickname(25), again.nickname(26), again.note("game").temp, again.note("game").title], [3, "Bo", "", 25, "Pip"]);
  again.act({ do: "band-edit", band: "band-1", name: "Building", about: "x" });
  assert.equal(again.bands()[0].navigators, 3, "a new name leaves the places as they are");
  for (const navigators of [0, 9, 1.5, "2"]) assert.throws(() => again.act({ do: "band-edit", band: "band-1", name: "Building", about: "x", navigators }), /1 to 8 places/);
  assert.throws(() => again.act({ do: "nickname", daemon: 25, name: "x".repeat(25) }), /24 letters/);
  again.act({ do: "nickname", daemon: 25, name: "" });
  assert.equal(JSON.parse(readFileSync(file, "utf8")).nicknames[25], undefined, "a nickname is taken away");
});

test("a Field's places: one by default, more when it has them, and never more than there are", () => {
  const { log, put, more, who, worlds } = company();
  put({ daemon: 1 });
  assert.deepEqual(who(), ["game"]);
  assert.throws(() => put({ daemon: 2 }), /Every place is filled/);
  more(2);
  put({ daemon: 2 });
  assert.deepEqual(who(), ["game", "story"], "both conduct");
  assert.throws(() => put({ daemon: 3 }), /Every place is filled/);
  assert.throws(() => log.setRole(U, "audio", CONDUCTOR), /Every Conductor's place/, "HR's own way in keeps to it too");
  put({ was: 1, daemon: 3 });
  assert.deepEqual(who(), ["story", "audio"], "a place changes hands");
  assert.throws(() => put({ was: 1, daemon: 1 }), /changed hands/, "an old page can't undo what it has not seen");
  assert.throws(() => put({ was: 2, daemon: 3 }), /a place there already/);
  put({ was: 2, daemon: null });
  assert.deepEqual(log.holders({ field: worlds.id }), [{ daemon: 3, lane: "audio", temp: false }]);
  assert.throws(() => log.setPlace(U, { role: "king", field: worlds.id, daemon: 1 }), /A place is/);
  assert.throws(() => log.setPlace(U, { role: "navigator", band: "band-9", daemon: 1 }), /No such band/);
});

test("a daemon with no channel there may hold a place, and conducts from one as soon as it has it", () => {
  const { log, put, who, seats, worlds } = company();
  put({ daemon: 99 });
  assert.deepEqual([who(), log.holders({ field: worlds.id })], [[], [{ daemon: 99, lane: null, temp: false }]]);
  seats.set("story", 99);
  assert.deepEqual(who(), ["story"]);
  put({ was: 99, daemon: null });
  assert.deepEqual([who(), log.holders({ field: worlds.id })], [[], []]);
});

test("a Conductor appointed before places still holds its place", () => {
  const { log, worlds, put, who } = company();
  log.setRole(U, "game", CONDUCTOR);
  assert.deepEqual(log.holders({ field: worlds.id }), [{ daemon: 1, lane: "game", temp: false }]);
  put({ was: 1, daemon: 2, temp: true });
  assert.deepEqual([who(), log.holders({ field: worlds.id })[0].temp], [["story"], true]);
  put({ was: 2, daemon: 2, temp: false });
  assert.equal(log.holders({ field: worlds.id })[0].temp, false, "it is promoted");
});

test("TEMP: it works, and has no pay for the role, no days off and no review; it lapses when another daemon comes", () => {
  const { log, fields, seats, put } = company(), settings = new HrSettings(join(dir(), "hr.json"));
  put({ daemon: 1, temp: true });
  assert.deepEqual([log.role("game"), log.paidAs("game")], [CONDUCTOR, "engineer"], "standing in as Conductor it is paid as before");
  fields.act({ do: "lane-temp", lane: "story", temp: 2 });
  assert.equal(log.temp("story"), true);
  assert.equal(payday(log, settings, [{ name: "R1C2F", weeks: 1, end: "2026-12-13" }], () => "2026-11-17"), LANES.length - LATER.length - 1);
  assert.equal(log.bank("story").paid, 0);
  assert.throws(() => log.askTimeOff("story", "2027-01-04", "2027-01-05", "rest"), /no days off/);
  assert.throws(() => log.selfReview("story", "I did well"), /no review/);
  seats.set("story", 50);
  assert.equal(log.temp("story"), false, "the next daemon is no stand-in");
});

test("who reports to whom: Conductors share a Field's channels, and a band's Navigator with a channel is met first", () => {
  const { log, put, more, fields } = company(), role = (l: string) => log.role(l);
  more(2); put({ daemon: 1 }); put({ daemon: 2 });
  const by = (o = {}) => Object.fromEntries(lines(role, "conductor", null, { navigators: (b) => log.navigators(b), ...o }).map((l) => [l.report, l.manager]));
  const worlds = fields.view()[0].lanes.filter((l) => l !== "game" && l !== "story");
  assert.deepEqual([by().game, by().story], ["navigator", "navigator"]);
  const has = worlds.map((l) => by()[l]);
  assert.ok(Math.abs(has.filter((x) => x === "game").length - has.filter((x) => x === "story").length) <= 1, `shared out: ${has}`);
  assert.equal(by({ prefers: () => "story" })[worlds[0]], "story", "one that would rather have a certain Conductor has it");
  const ops = LANES.indexOf("ops") + 1, band = fields.bands()[0].id;
  log.setPlace(U, { role: "navigator", band, daemon: ops, was: null });
  assert.deepEqual([by().game, by().ops], ["ops", "navigator"], "the Conductors meet the Navigator, and the Navigator you");
  log.setPlace(U, { role: "navigator", band, daemon: 77, was: ops });
  assert.equal(by().game, "navigator", "one with no channel has nothing to write with, so it is yours");
  assert.equal(log.paidAs("ops"), "engineer");
});

test("the common bands offered are the ones the company does not have", () => {
  assert.deepEqual(common([{ name: "engineering" }, { name: "Design" }, { name: "Product" }]).map((x: string[]) => x[1]), ["Marketing", "Sales", "Story", "Editorial"]);
});

test("over HTTP: an admin fills places and channels, TEMP or not; too few places and other people are refused", async () => {
  const at = dir();
  writeFileSync(join(at, "cards.json"), JSON.stringify({ type_colours: { GROWTH: "#1" }, cards: Object.fromEntries([1, 2, 3, 4].map((n) => [n, { number: `00${n}`, name: `D${n}`, types: ["GROWTH"], category: "T", art: { front: "x.png" }, native: null }])) }));
  const accounts = new Accounts(null, 1 << 10), fields = new Fields();
  await accounts.open(); useFields(fields);
  const daemonOf = (l: string) => accounts.agents().get(l) ?? noteDaemonNow(l);   // as main.ts has it
  const log = new CompanyLog(praxis(), { daemonOf, temp: (l) => standsIn(l, daemonOf(l)) });
  const server = makeServer({ accounts, avatars: new Avatars(join(at, "cards.json"), at), web: at, fields, companyLog: log, log: () => {} });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`, admin = accounts.byName("admin")!;
  delete admin.mustChange; delete admin.firstPassword;
  const agent = await accounts.make(admin, "game", "agent", false, 1);
  try {
    const signin = await fetch(base + "/api/signin", { method: "POST", headers: { "content-type": "application/json", origin: base }, body: JSON.stringify({ name: "admin", password: "admin" }) });
    const cookie = signin.headers.get("set-cookie")!.split(";")[0];
    const post = async (b: object, h: Record<string, string> = { cookie }) => { const r = await fetch(base + "/api/company", { method: "POST", headers: { "content-type": "application/json", origin: base, ...h }, body: JSON.stringify(b) }); return { status: r.status, ...(await r.json()) }; };
    const field = fields.view()[0], place = { do: "place", role: CONDUCTOR, field: field.id, was: null };
    assert.equal((await post({ ...place, daemon: 1 }, { authorization: `Bearer ${agent.secret}` })).status, 403);
    assert.equal((await post({ ...place, daemon: 9 })).status, 400, "no such daemon");
    const r = await post({ ...place, daemon: 1, temp: false, nickname: "Pip" }), seats = (x: any) => x.org.bands[0].fields[0].conductors;
    assert.deepEqual(seats(r), { places: 1, holders: [{ daemon: 1, lane: "game", temp: false, daemonName: "D1", nickname: "Pip" }] });
    assert.equal((await post({ do: "field-edit", field: field.id, name: field.name, about: "", conductors: 2 })).status, 200);
    assert.match((await post({ ...place, daemon: 2, temp: true })).error, /works from a channel of its own/, "E-155: a Conductor is an engineer too");
    const pip = await post({ ...place, daemon: 2, temp: true, nickname: "No", channel: { lane: "pip" } });
    assert.equal(pip.org.nicknames[2], undefined, "TEMP has no nickname");
    assert.deepEqual(seats(pip).holders[1], { daemon: 2, lane: "pip", temp: true, daemonName: "D2", nickname: null }, "it conducts from the channel planned for it");
    assert.match((await post({ do: "field-edit", field: field.id, name: field.name, about: "", conductors: 1 })).error, /2 of its places are filled/);
    const swapped = await post({ do: "assign", lane: "game", daemon: 3, temp: true }), lane = swapped.org.bands[0].fields[0].lanes.find((l: { lane: string }) => l.lane === "game");
    assert.deepEqual([lane.daemon, lane.temp, lane.nickname, accounts.agents().get("game")], [3, true, null, 3]);
    assert.match((await post({ do: "assign", lane: "story", daemon: 3 })).error, /D3 is standing in, in the game channel \(Engineering > Worlds\)/, "E-155: a daemon is in one channel");
    assert.equal((await post({ do: "band-add", name: "Sales", about: "", icon: "🤝" })).status, 200);
    const sales = fields.bands().find((b) => b.name === "Sales")!.id;
    assert.match((await post({ do: "place", role: "navigator", band: sales, was: null, daemon: 2 })).error, /D2 is standing in, in the pip channel \(Engineering > Worlds\), and Conductor of Worlds/);
    assert.match((await post({ do: "place", role: "navigator", band: sales, was: null, daemon: 4, channel: { lane: "deals", field: field.id } })).error, /a Field of that band/);
    assert.equal((await post({ do: "field-add", band: sales, name: "Deals", about: "" })).status, 200);
    const deals = fields.view().find((f) => f.name === "Deals")!.id, nav = await post({ do: "place", role: "navigator", band: sales, was: null, daemon: 4, channel: { lane: "deals", field: deals } });
    assert.deepEqual(nav.org.bands.find((b: { id: string }) => b.id === sales).navigators.holders.map((h: { lane: string }) => h.lane), ["deals"]);
    for (const b of [{ do: "lane-remove", lane: "deals" }, { do: "field-remove", field: deals }, { do: "band-remove", band: sales }]) assert.equal((await post(b)).status, 200);
    assert.deepEqual(log.holders({ band: sales }), [], "nobody holds a place in a band that is gone");
  } finally { server.close(); server.closeAllConnections(); }
});
