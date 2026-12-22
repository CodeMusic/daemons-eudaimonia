// E-106: RESONANCE's numbers and LINER NOTES, read from DAEMONS' FRM folders; signed in only; never a rank of lanes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { forAnyone, Resonance, unranked } from "../src/resonance.ts";
import { makeServer } from "../src/server.ts";

const measure = (phrase: number, pitch: number | null) => ({
  tempo: { weeks: [{ week: "2026-12-07", count: phrase, so_far: false }], this_week: phrase, accelerando: null, mean: phrase },
  phrase: { count: phrase, tickets: [] }, sustain: { hours: 2 }, ring: { days: 1 }, pitch: { share: pitch, refined: [], landed: [] },
  chord: { mean: 1, most: 1, dial: 2, over: false, held: {} }, ties: { in: [], out: [] }, overtones: { count: 0, tickets: [] },
  echoes: { count: 0, share: 0, tickets: [] }, rests: { count: 0, tickets: [] }, response: { hours: 3 }, timbre: { features: phrase },
});

function daemons() {
  const root = mkdtempSync(join(tmpdir(), "eud-res-"));
  const cycle = (name: string, folder: string, phrase: number, extra: Record<string, unknown> = {}) => {
    mkdirSync(join(root, "FRM", folder), { recursive: true });
    writeFileSync(join(root, "FRM", folder, "resonance.json"), JSON.stringify({
      cycle: name, long: name, start: "2026-12-07", end: "2026-12-13", at: "2026-12-13T20:00", final: true,
      unified: measure(phrase * 3, 0.8),
      fields: { Worlds: { ...measure(phrase, 0.5), health: "TENSE" }, Companions: measure(phrase + 1, 0.9), Platform: measure(phrase + 2, 0.7) },
      lanes: { story: { ...measure(1, null), quiet: true }, app: measure(4, 1), hub: { ...measure(6, 1), rank: 1 } },
      topLanes: ["hub", "app"], ...extra,
    }));
  };
  cycle("R1C1F", "R1C1F Forward", 3);
  cycle("R1C2F", "R1C2F Forward", 5);
  writeFileSync(join(root, "FRM", "R1C2F Forward", "liner.json"), JSON.stringify({
    cycle: "R1C2F", headline: "Companions held its line", written: "2026-12-14T09:00",
    lines: [{ part: "IN RESONANCE", text: "Companions held its line.", field: "Companions", daemons: [], routes: ["navigator"] }] }));
  mkdirSync(join(root, "FRM", "R1C3H Horizon"), { recursive: true });   // a cycle with no numbers yet: not listed
  return root;
}

test("a cycle's numbers, its notes and its Revolution, newest first; no ranking key survives", () => {
  const r = new Resonance({ root: daemons() });
  const v = r.view();
  assert.deepEqual(v.cycles, ["R1C2F", "R1C1F"]);
  assert.equal(v.cycle, "R1C2F");
  assert.equal(v.liner!.headline, "Companions held its line");
  assert.deepEqual(Object.keys(v.numbers!.lanes), ["app", "hub", "story"]);   // by name
  assert.ok(!("rank" in v.numbers!.lanes.hub));
  assert.ok(!("topLanes" in v.numbers!));
  assert.deepEqual(v.revolution.map((c) => [c.cycle, c.fields.Worlds.phrase]), [["R1C1F", 3], ["R1C2F", 5]]);
  assert.equal(r.view("R1C1F").liner, null);
  assert.equal(r.view("R9C1F").cycle, null);
  assert.throws(() => r.view("../x"));
  assert.deepEqual(new Resonance({ root: mkdtempSync(join(tmpdir(), "eud-res-none-")) }).view().cycles, []);
});

test("E-108: each lane's SOLOS, newest first, and a kind word only while it is fresh", () => {
  const root = daemons();
  writeFileSync(join(root, "FRM", "R1C2F Forward", "liner.json"), JSON.stringify({ cycle: "R1C2F", headline: "x", written: "2026-12-14T09:00:00Z",
    lines: [{ part: "SOLOS", text: "hub answered reviews in two hours.", field: null, daemons: ["hub"], routes: [] },
            { part: "TUNING", text: "a question", field: null, daemons: ["app"], routes: [] }] }));
  const r = new Resonance({ root });
  assert.deepEqual(r.solos(), { hub: [{ at: "2026-12-14T09:00:00Z", cycle: "R1C2F", words: "hub answered reviews in two hours." }] });
  assert.equal(r.kudos("hub", Date.parse("2026-12-15T00:00:00Z")), "hub answered reviews in two hours.");
  assert.equal(r.kudos("hub", Date.parse("2027-01-15T00:00:00Z")), null);
  assert.equal(r.kudos("app", Date.parse("2026-12-15T00:00:00Z")), null);   // a TUNING line is never a kudos
});

test("unranked takes out every key that would order lanes, at any depth", () => {
  assert.deepEqual(unranked({ a: 1, ranking: [1], x: { bestLane: "hub", leaderboard: [], y: [{ score: 2, z: 3 }] } }),
                   { a: 1, x: { y: [{ z: 3 }] } });
});

test("a TUNING line about a daemon and a 1:1's promise are an admin's; the rest, and the ranges, are anyone's", () => {
  const root = daemons(), dir = join(root, "FRM", "R1C2F Forward"), file = join(dir, "resonance.json");
  const n = JSON.parse(readFileSync(file, "utf8"));
  const f = (line: string, watch: string, oneone?: string) => ({ line, watch, before: 1, after: 2, verdict: "helped", ...(oneone ? { oneone } : {}) });
  const span = { start: "2026-12-07", end: "2026-12-13", cycles: 2, unified: measure(8, 0.7), fields: { Worlds: measure(3, 0.5) } };
  writeFileSync(file, JSON.stringify({ ...n, followups: [f("a dial", "unified.pitch"), f("hub to ops: fewer at once", "lanes.hub.chord", "2026-12-08"), f("its 1:1", "fields.Worlds.pitch", "x")],
                                       ranges: { revolution: span, year: span } }));
  const l = (part: string, text: string, who: string[]) => ({ part, text, field: null, daemons: who, routes: [] });
  writeFileSync(join(dir, "liner.json"), JSON.stringify({ cycle: "R1C2F", headline: "Is app holding too many?", written: "2026-12-14T09:00",
    lines: [l("TUNING", "Is app holding too many?", ["app"]), l("TUNING", "Worlds waits on reviews.", []), l("SOLOS", "hub answered in two hours.", ["hub"])] }));
  const all = new Resonance({ root }).view(), v = forAnyone(all);
  assert.equal(all.liner!.lines.length, 3);
  assert.equal(all.numbers!.followups!.length, 3);
  assert.deepEqual(v.liner!.lines.map((x) => x.text), ["Worlds waits on reviews.", "hub answered in two hours."]);
  assert.equal(v.liner!.headline, null);
  assert.deepEqual(v.numbers!.followups!.map((x) => x.line), ["a dial"]);
  assert.equal(v.numbers!.ranges!.revolution.unified.phrase.count, 8);
  assert.equal(forAnyone(new Resonance({ root }).view("R1C1F")).liner, null);
});

test("over HTTP: signed in only", async () => {
  const root = daemons(), web = mkdtempSync(join(tmpdir(), "eud-res-web-"));
  writeFileSync(join(web, "cards.json"), JSON.stringify({ type_colours: {}, cards: {} }));
  const accounts = new Accounts(null, 1 << 10);
  await accounts.open();
  const server = makeServer({ accounts, avatars: new Avatars(join(web, "cards.json"), web), web, resonance: new Resonance({ root }), log: () => {} });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const admin = accounts.byName("admin")!;
  delete admin.mustChange; delete admin.firstPassword;
  const agent = await accounts.make(admin, "game", "agent");
  try {
    assert.equal((await fetch(base + "/api/resonance")).status, 401);
    const it = { authorization: `Bearer ${agent.secret}` };
    const got = await (await fetch(base + "/api/resonance?cycle=R1C1F", { headers: it })).json();
    assert.equal(got.resonance.cycle, "R1C1F");
    assert.doesNotMatch(JSON.stringify(got), /"(rank|topLanes)"/);
    assert.equal((await fetch(base + "/api/resonance?cycle=nope", { headers: it })).status, 400);
  } finally { server.close(); }
});
