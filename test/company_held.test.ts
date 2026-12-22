// WHO HOLDS WHICH DAEMON (E-154, E-155): a planned channel takes its daemon; a daemon is in one channel and holds one place at
// most, a Conductor's or a Navigator's working from that channel; every picker greys the rest, and the server refuses them.
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, test } from "node:test";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { Fields, noteDaemonNow, standsIn, useFields } from "../src/company.ts";
import { CompanyLog } from "../src/company_log.ts";
import { px, type Db } from "../src/praxis.ts";
import { makeServer } from "../src/server.ts";
import { forCadence, forChannel, forPlace, holdings, said, where } from "../web/company_held.js";

const dir = () => mkdtempSync(join(tmpdir(), "eud-held-"));
const praxis = () => new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia" });
afterEach(() => useFields(new Fields()));

/** 1 game and Conductor of Worlds, 2 standing in at art, 3 in app, 4 kept by the removed ops, 5 Navigator of Engineering with
 *  no channel, 9 Conductor of Companions with none, 6 the Cadence Conductor, and 7 nowhere */
const ORG = {
  cadence: 6, retired: [{ lane: "ops", daemon: 4, field: "field-2" }],
  bands: [
    { id: "band-1", name: "Engineering", navigators: { holders: [{ daemon: 5, lane: null }] }, fields: [
      { id: "field-1", name: "Worlds", conductors: { holders: [{ daemon: 1, lane: "game" }] }, lanes: [{ lane: "game", daemon: 1, temp: false }, { lane: "art", daemon: 2, temp: true }, { lane: "maps", daemon: null }] },
      { id: "field-2", name: "Companions", conductors: { holders: [{ daemon: 9, lane: null }] }, lanes: [{ lane: "app", daemon: 3, temp: false }] }] },
    { id: "band-2", name: "Design", navigators: { holders: [] }, fields: [{ id: "field-3", name: "Symbols", conductors: { holders: [] }, lanes: [{ lane: "symbolist", daemon: null }] }] }],
};

test("where each daemon is, said as it follows its name", () => {
  const h = holdings(ORG);
  assert.deepEqual([...h.keys()].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 9]);
  assert.equal(where(h.get(1)), "in the game channel (Engineering > Worlds), and Conductor of Worlds");
  assert.equal(where(h.get(2)), "standing in, in the art channel (Engineering > Worlds)");
  assert.equal(where(h.get(4)), "kept by the ops channel, which was removed");
  assert.deepEqual([where(h.get(5)), where(h.get(6))], ["Navigator of Engineering", "the Cadence Conductor"]);
  assert.equal(said(where(h.get(9))), "Conductor of Companions");
});

test("a channel's picker: its own daemon, one with nothing, and one whose only place works from here; no other", () => {
  const maps = forChannel(ORG, "maps");
  assert.deepEqual([...maps.keys()].sort((a, b) => a - b), [1, 2, 3, 4, 6, 9], "5 navigates this band, so it may work from here; 7 is nowhere");
  assert.equal(maps.get(9), "Conductor of Companions");
  assert.equal(forChannel(ORG, "game").has(1), false, "its own");
  assert.equal(forChannel(ORG, "symbolist").get(5), "Navigator of Engineering", "another band's");
});

test("a place's picker: a daemon of its own Field or band, or one with no channel that is then given one; never one placed already", () => {
  const worlds = forPlace(ORG, { field: "field-1", was: 1 });
  assert.deepEqual([...worlds.blocked.keys()].sort((a, b) => a - b), [3, 4, 5, 6, 9], "2 works in Worlds; 1 holds it now; 7 is free");
  assert.deepEqual([worlds.needs(2), worlds.needs(7), worlds.needs(1)], [false, true, false]);
  assert.deepEqual(worlds.mine, [1, 2], "the daemons of its own channels come first, the one holding it too");
  const design = forPlace(ORG, { band: "band-2" });
  assert.deepEqual([design.blocked.has(2), design.blocked.has(7), design.needs(7)], [true, false, true]);
  assert.deepEqual([...forCadence(ORG).keys()].sort((a, b) => a - b), [1, 2, 3, 4, 5, 9], "the Cadence Conductor has no channel, and keeps its own place");
});

test("a planned channel keeps its daemon in its note, TEMP or not, and loses it when it goes", () => {
  const file = join(dir(), "fields.json"), f = new Fields(file), at = f.view()[0].id;
  useFields(f);
  f.act({ do: "lane-add", field: at, lane: "maps", about: "" });
  assert.equal(noteDaemonNow("maps"), null);
  f.act({ do: "lane-daemon", lane: "maps", daemon: 7, temp: true });
  assert.deepEqual([new Fields(file).note("maps").daemon, new Fields(file).note("maps").temp, noteDaemonNow("maps")], [7, 7, 7]);
  f.act({ do: "lane-daemon", lane: "maps", daemon: 8 });
  assert.deepEqual([f.note("maps").daemon, f.note("maps").temp], [8, 0], "a new one is no stand-in unless it is said");
  assert.throws(() => f.act({ do: "lane-daemon", lane: "maps", daemon: "x" }), /No such daemon/);
  assert.throws(() => f.act({ do: "lane-daemon", lane: "nowhere", daemon: 7 }), /No such channel/);
  f.act({ do: "lane-add", field: at, lane: "pip", about: "", daemon: 9, temp: true });
  assert.deepEqual([f.note("pip").daemon, f.note("pip").temp], [9, 9], "planned with its daemon");
  f.act({ do: "lane-remove", lane: "maps" });
  assert.equal(noteDaemonNow("maps"), null);
});

test("over HTTP: a planned channel takes a daemon; one in another channel is refused, wherever it is given", async () => {
  const at = dir();
  writeFileSync(join(at, "cards.json"), JSON.stringify({ type_colours: { GROWTH: "#1" }, cards: Object.fromEntries([1, 2, 3].map((n) => [n, { number: `00${n}`, name: `D${n}`, types: ["GROWTH"], category: "T", art: { front: "x.png" }, native: null }])) }));
  const accounts = new Accounts(null, 1 << 10), fields = new Fields();
  await accounts.open(); useFields(fields);
  const daemonOf = (l: string) => accounts.agents().get(l) ?? noteDaemonNow(l);
  const log = new CompanyLog(praxis(), { daemonOf, temp: (l) => standsIn(l, daemonOf(l)) });
  const server = makeServer({ accounts, avatars: new Avatars(join(at, "cards.json"), at), web: at, fields, companyLog: log, log: () => {} });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`, admin = accounts.byName("admin")!;
  delete admin.mustChange; delete admin.firstPassword;
  const game = await accounts.make(admin, "game", "agent", false, 2);
  try {
    const signin = await fetch(base + "/api/signin", { method: "POST", headers: { "content-type": "application/json", origin: base }, body: JSON.stringify({ name: "admin", password: "admin" }) });
    const cookie = signin.headers.get("set-cookie")!.split(";")[0];
    const send = async (path: string, b: object) => { const r = await fetch(base + path, { method: "POST", headers: { "content-type": "application/json", origin: base, cookie }, body: JSON.stringify(b) }); return { status: r.status, ...(await r.json()) }; };
    const post = (b: object) => send("/api/company", b), worlds = fields.view()[0].id;
    const maps = (x: any) => x.org.bands[0].fields[0].lanes.find((l: { lane: string }) => l.lane === "maps");
    assert.equal((await post({ do: "lane-add", field: worlds, lane: "maps", about: "" })).status, 200);
    const r = await post({ do: "assign", lane: "maps", daemon: 1, temp: false, nickname: "Pip" });
    assert.deepEqual([r.status, maps(r).daemon, maps(r).daemonName, maps(r).nickname, maps(r).harness], [200, 1, "D1", "Pip", false], "E-154: no PRAXIS user yet, and a daemon all the same");
    assert.match((await post({ do: "assign", lane: "maps", daemon: 2 })).error, /D2 is in the game channel \(Engineering > Worlds\)\. A daemon works in one channel/);
    assert.equal((await post({ do: "assign", lane: "nowhere", daemon: 3 })).status, 404);
    assert.equal(maps(await post({ do: "assign", lane: "maps", daemon: null })).daemon, null, "NO DAEMON");
    await post({ do: "assign", lane: "maps", daemon: 1 });
    assert.equal((await send("/api/accounts", { name: "story", kind: "agent", avatar: 1 })).status, 409, "a channel's account made with one held elsewhere");
    assert.match((await send(`/api/accounts/${game.account.id}`, { action: "avatar", avatar: 1 })).error, /D1 is in the maps channel/, "and given one on ACCOUNTS");
    assert.equal((await send(`/api/accounts/${game.account.id}`, { action: "avatar", avatar: 3 })).status, 200);
    // a Conductor taken from the Field's own planned channel works from it, and that channel can't go while it does
    const c = await post({ do: "place", role: "resolution-conductor", field: worlds, was: null, daemon: 1 });
    assert.deepEqual([c.status, c.org.bands[0].fields[0].conductors.holders[0].lane, maps(c).role], [200, "maps", "resolution-conductor"]);
  } finally { server.close(); server.closeAllConnections(); }
});
