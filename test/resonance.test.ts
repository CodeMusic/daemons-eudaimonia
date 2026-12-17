// E-106 (RESONANCE, plan step 2.1): the numbers and the LINER NOTES as DAEMONS writes them, read by name, shaped for the
// page, signed in only, and never a ranking of lanes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { checkNotes, checkNumbers, FIELDS, METRICS, RANGES, Resonance, view } from "../src/resonance.ts";
import { makeServer } from "../src/server.ts";

const LANES = { Worlds: ["game", "story", "audio", "art"], Companions: ["app", "esp32", "pi-zero", "body"], Platform: ["hub", "playground", "docs", "ops"] };

function numbers(seed: number) {
  const n = (v: number | null, tickets = ["T-1"]) => ({ value: v, tickets });
  return { TEMPO: { ...n(seed * 10), change: 20, word: "ACCELERANDO", weeks: [{ from: "2026-12-07", count: seed * 10, tickets: ["T-1"] }] },
           PHRASE: { ...n(seed), cycles: [{ cycle: "R1C1F", count: 1, tickets: [] }, { cycle: "R1C2F", count: seed, tickets: [] }] },
           SUSTAIN: n(0.5 * seed), RING: n(2 * seed), PITCH: n(0.4), CHORD: { ...n(seed), dial: 2, "past the dial": seed > 2 ? ["hub"] : [], "per lane": { hub: seed } },
           TIES: n(1), OVERTONES: n(2), ECHOES: n(0), RESTS: { ...n(1), now: ["T-1"], "over three days": [] }, RESPONSE: n(3),
           TIMBRE: { feature: n(3), bug: n(1), docs: n(0), debt: n(1) } };
}
function range() {
  return { from: "2026-12-07", to: "2026-12-13", unified: numbers(5), fields: { Worlds: numbers(1), Companions: numbers(2), Platform: numbers(3) },
           lanes: Object.fromEntries(Object.entries(LANES).flatMap(([f, ls]) => ls.map((l, i) => [l, { ...numbers(i + 1), field: f, quiet: null }]))),
           swell: { unified: [{ day: "2026-12-07", scope: 10, started: 2, done: 1, pace: 3, "done tickets": ["T-1"] }],
                    fields: Object.fromEntries(FIELDS.map((f) => [f, [{ day: "2026-12-07", scope: 3, started: 1, done: 0, pace: 1 }]])) },
           health: Object.fromEntries(FIELDS.map((f) => [f, { state: f === "Worlds" ? "TENSE" : "CONSONANT", why: "a reason", rule: "a rule" }])) };
}
const RES = { draft: true, cycle: "R1C2F", long: "Revolution 1, Cycle 2 (Forward)", dates: "7-13 December 2026", made: "2026-12-13T12:00+00:00",
              final: true, dial: { "at-once": 2 }, "health rules": ["DISSONANT: ...", "TENSE: ...", "CONSONANT: otherwise"],
              ranges: { cycle: range(), revolution: range(), year: range() },
              watch: [{ what: "at-once: 2 to 1", by: "the user", metric: "SUSTAIN", before: 2, after: 1, verdict: "helped", "before cycle": "R1C1F" }] };
const NOTES = { cycle: "R1C2F", long: "Revolution 1, Cycle 2 (Forward)", headline: "Platform carried the cycle.", by: { lane: "ops", name: "METRO" },
  lines: [
    { part: "IN RESONANCE", text: "Platform carried the cycle.", cites: ["cycle/Platform/TEMPO"], tickets: [], field: "Platform", daemons: [], dial: null, ask: null,
      routes: ["navigator", "conductor:Platform"] },
    { part: "SOLOS", text: "hub held every ticket briefly.", cites: ["cycle/hub/SUSTAIN"], tickets: [], field: null, daemons: ["hub"], dial: null, ask: null,
      routes: ["navigator", "conductor:Platform", "oneone:hub", "hr:hub", "social:hub"] },
    { part: "TUNING", text: "Worlds rests too long.", cites: ["cycle/Worlds/RESTS"], tickets: [], field: "Worlds", daemons: [], dial: "carried",
      ask: "What would answer Worlds sooner?", routes: ["navigator", "conductor:Worlds", "finetuning"] },
    { part: "SOLOS", text: "no cites, so never shown", cites: [], tickets: [], field: null, daemons: ["game"], dial: null, ask: null, routes: [] },
  ] };

function daemons() {
  const root = mkdtempSync(join(tmpdir(), "eud-res-"));
  const c1 = join(root, "FRM", "R1C2F Forward"), c0 = join(root, "FRM", "R1C1F Forward");
  mkdirSync(c1, { recursive: true }); mkdirSync(c0, { recursive: true });
  writeFileSync(join(c1, "resonance.json"), JSON.stringify(RES));
  writeFileSync(join(c1, "liner.json"), JSON.stringify(NOTES));
  writeFileSync(join(c0, "resonance.json"), JSON.stringify({ ...RES, cycle: "R1C1F" }));
  mkdirSync(join(root, "FRM", "R1C3H Horizon"), { recursive: true });
  writeFileSync(join(root, "FRM", "R1C3H Horizon", "resonance.json"), "{ broken");
  return root;
}

/** every list in a response that holds lane names in an order a number chose would be a ranking: there must be none */
function lanesListed(v: unknown, out: string[][] = []): string[][] {
  const all = Object.values(LANES).flat();
  if (Array.isArray(v)) {
    const names = v.map((x) => (typeof x === "string" ? x : x && typeof x === "object" ? (x as Record<string, unknown>).lane : null)).filter((x) => typeof x === "string" && all.includes(x as string));
    if (names.length > 1) out.push(names as string[]);
    v.forEach((x) => lanesListed(x, out));
  } else if (v && typeof v === "object") {
    for (const [k, x] of Object.entries(v)) { if (all.includes(k)) out.push([k]); lanesListed(x, out); }
  }
  return out;
}

test("the files are checked: a broken or partial one is no numbers", () => {
  assert.equal(checkNumbers(RES), null);
  assert.equal(checkNumbers({ ...RES, cycle: "../x" }), "no cycle");
  assert.equal(checkNumbers({ ...RES, ranges: { cycle: range() } }), "no revolution");
  assert.equal(checkNotes(NOTES)!.lines.length, 3);              // the line that cites nothing is left out
  assert.equal(checkNotes({ lines: "no" }), null);
});

test("cycles are read by name, newest first; a broken file is passed over", () => {
  const r = new Resonance({ root: daemons() });
  assert.deepEqual(r.cycles(), ["R1C2F", "R1C1F"]);
  assert.equal(r.numbers("R1C3H"), null);
  assert.equal(r.view({ cycle: "R1C3H" })!.cycle, "R1C2F");            // broken: the newest that reads
  assert.equal(r.view({ cycle: "R1C1F" })!.cycle, "R1C1F");
  assert.equal(r.view({ cycle: "R1C1F" })!.headline, null);           // never a later cycle's notes
  assert.equal(r.view({ cycle: "../../etc" })!.cycle, "R1C2F");
  assert.equal(new Resonance({ root: "/nowhere" }).view({}), null);
});

test("a range and a Field: gauges, Fields side by side in COMPANY.md's order, THE SWELL and health only for the cycle", () => {
  const v = view(RES as never, checkNotes(NOTES), "cycle", "Unified", ["R1C2F"]);
  assert.deepEqual(Object.keys(v.numbers).filter((k) => (METRICS as readonly string[]).includes(k)), [...METRICS]);
  assert.equal(v.numbers.TEMPO.value, 50);
  assert.equal(v.numbers.TEMPO.word, "ACCELERANDO");
  assert.deepEqual(v.fields.map((f) => f.field), ["Worlds", "Companions", "Platform"]);   // the lowest TEMPO first: not sorted
  assert.equal(v.swell.length, 1);
  assert.deepEqual(v.health.map((h) => [h.field, h.state]), [["Worlds", "TENSE"], ["Companions", "CONSONANT"], ["Platform", "CONSONANT"]]);
  assert.equal(v.headline, "Platform carried the cycle.");
  assert.deepEqual(v.notes.map((l) => l.part), ["IN RESONANCE", "SOLOS", "TUNING"]);
  assert.ok(v.notes[2].goes.includes("Fine-Tuning, as a dial proposal"));
  assert.equal(v.watch[0].verdict, "helped");
  for (const r of RANGES) assert.equal(view(RES as never, null, r, "Unified", []).range, r);
  const year = view(RES as never, null, "year", "Unified", []);
  assert.deepEqual([year.swell, year.health], [[], []]);
  assert.equal(year.waiting, "The LINER NOTES are not written yet.");
  const worlds = view(RES as never, checkNotes(NOTES), "cycle", "Worlds", []);
  assert.equal(worlds.numbers.TEMPO.value, 10);
  assert.deepEqual(worlds.notes.map((l) => l.part), ["SOLOS", "TUNING"]);   // its own lines and those of no Field
});

test("no response holds a ranking of lanes (COMPANY.md's anti-goal)", () => {
  const r = new Resonance({ root: daemons() });
  for (const range of RANGES) for (const field of ["Unified", ...FIELDS]) {
    const v = r.view({ cycle: "R1C2F", range, field });
    const listed = lanesListed(v).filter((l) => l.length > 1);
    assert.deepEqual(listed, [], `${range} ${field}`);
    assert.doesNotMatch(JSON.stringify(v), /"(rank|top|best|leader)/i);
  }
});

test("SOLOS: evidence for a review, and offers to SOCIAL", () => {
  const r = new Resonance({ root: daemons() });
  assert.deepEqual(r.solos("hub"), [{ cycle: "R1C2F", text: "hub held every ticket briefly." }]);
  assert.deepEqual(r.solos("game"), []);
  assert.deepEqual(r.kudos(), [{ id: "R1C2F:1:hub", lane: "hub", text: "hub held every ticket briefly." }]);
});

test("over HTTP: signed out is refused; signed in reads it", async () => {
  const root = daemons(), web = mkdtempSync(join(tmpdir(), "eud-res-web-"));
  writeFileSync(join(web, "cards.json"), JSON.stringify({ type_colours: {}, cards: {} }));
  const accounts = new Accounts(null, 1 << 10);
  await accounts.open();
  const server = makeServer({ accounts, avatars: new Avatars(join(web, "cards.json"), web), web, resonance: new Resonance({ root }), log: () => {} });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const admin = accounts.byName("admin")!;
  delete admin.mustChange; delete admin.firstPassword;
  try {
    assert.equal((await fetch(base + "/api/resonance")).status, 401);
    assert.equal((await fetch(base + "/FRM/R1C2F%20Forward/resonance.json")).status, 404);
    const cookie = (await fetch(base + "/api/signin", { method: "POST", headers: { "content-type": "application/json", origin: base },
                                                       body: JSON.stringify({ name: "admin", password: "admin" }) })).headers.get("set-cookie")!.split(";")[0];
    const v = await (await fetch(base + "/api/resonance?cycle=R1C2F&range=revolution&field=Platform", { headers: { cookie } })).json();
    assert.equal(v.range, "revolution"); assert.equal(v.scope, "Platform"); assert.equal(v.numbers.TEMPO.value, 30);
    const odd = await (await fetch(base + "/api/resonance?cycle=R1C2F&range=forever&field=game", { headers: { cookie } })).json();
    assert.equal(odd.range, "cycle"); assert.equal(odd.scope, "Unified");   // a lane is never a scope here
  } finally {
    server.close();
  }
});
