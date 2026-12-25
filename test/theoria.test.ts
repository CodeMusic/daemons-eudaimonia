// E-171: THEORIA's episodes: each is sound, stays true to the pages it shows, and is sent without its answers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { px, type Db } from "../src/praxis.ts";
import { makeServer } from "../src/server.ts";
import { Spaces } from "../src/spaces.ts";
import { Theoria, problems, type Episode } from "../src/theoria.ts";

const root = join(import.meta.dirname, ".."), stage = join(root, "theoria"), ID = "the-life-of-a-ticket";
const whole = () => JSON.parse(readFileSync(join(stage, ID, "episode.json"), "utf8")) as Episode;
const broken = (change: (e: any) => void) => { const e = whole(); change(e); return problems(e).join("\n"); };

test("the episode is sound, and nothing in it has an em dash", () => {
  assert.deepEqual(problems(whole()), []);
  assert.ok(!/—/.test(readFileSync(join(stage, ID, "episode.json"), "utf8") + readFileSync(join(stage, "seasons.json"), "utf8")));
});

test("each way an episode can be broken is named", () => {
  const beats = (e: any, id: string) => e.scenes.find((s: any) => s.id === id).beats;
  assert.match(broken((e) => { beats(e, "three-eggs")[0].say[0].speaker = "nobody"; }), /three-eggs.*nobody/);
  assert.match(broken((e) => { e.scenes[0].cast = ["rovercub"]; }), /three-eggs.*orpheus.*not in this scene/);
  assert.match(broken((e) => { delete beats(e, "your-pick")[1].spots["HA-12:cycle"].right; }), /your-pick.*pick.*no right spot/);
  assert.match(broken((e) => { e.scenes[1].set = "moon"; }), /the-backlog.*moon/);
  assert.match(broken((e) => { e.quiz.questions[0].answer = 9; }), /backlog-means/);
  assert.match(broken((e) => { e.quiz.questions[0].scene = "gone"; }), /backlog-means.*gone/);
  assert.match(broken((e) => { beats(e, "the-showcase").push({ when: { mood: "glad" }, show: {} }); }), /the-showcase.*mood/);
  assert.match(broken((e) => { beats(e, "the-showcase").push({ when: { zero: "never" }, show: {} }); }), /the-showcase.*never/);
  assert.match(broken((e) => { beats(e, "three-eggs").push({ sing: "la" }); }), /three-eggs.*nothing/);
  assert.match(broken((e) => { e.scenes[1].id = e.scenes[0].id; }), /three-eggs.*twice/);
  assert.match(broken((e) => { e.end[0].move = "gone"; }), /end.*gone/);
  assert.match(broken((e) => { beats(e, "three-eggs")[1].hold = -1; }), /three-eggs.*held/);
  assert.match(broken((e) => { beats(e, "your-pick")[1].spots["HA-12:later"].then = ""; }), /your-pick.*pick.*list/);
  assert.match(broken((e) => { beats(e, "the-showcase").push({ by: { gone: "you" }, show: {} }); }), /the-showcase.*gone/);
  assert.match(broken((e) => { beats(e, "the-showcase").push({ by: { pick: "nobody" }, show: {} }); }), /the-showcase.*nobody/);
  assert.match(broken((e) => { beats(e, "the-showcase").push({ by: { pick: "you" }, show: {}, else: [{ move: "late", prompt: "x", spots: { a: { right: true } } }] }); }), /the-showcase.*late/);
  assert.match(problems({} as Episode).join("\n"), /title/);
  assert.ok(problems(null as unknown as Episode).length, "and one that is no episode at all is a problem, not a crash");
});

test("every scene says only what the site really says", () => {
  for (const s of whole().scenes) for (const t of s.truths)
    assert.ok(readFileSync(join(root, t.file), "utf8").includes(t.says), `${ID}, scene ${s.id}: ${t.file} no longer says ${t.says}. Mend the scene in the same change.`);
});

test("a broken episode is left out and logged, and the rest still play", () => {
  const at = mkdtempSync(join(tmpdir(), "theoria-")), said: string[] = [];
  cpSync(stage, at, { recursive: true });
  for (const [id, text] of [["torn", "{"], ["hollow", "{}"]]) { mkdirSync(join(at, id)); writeFileSync(join(at, id, "episode.json"), text); }
  const t = new Theoria(at, (s) => said.push(s));
  assert.ok(t.episode(ID));
  assert.equal(t.episode("torn"), null); assert.equal(t.episode("hollow"), null); assert.equal(t.episode("../theoria"), null);
  assert.ok(said.some((s) => /torn/.test(s)) && said.some((s) => /hollow/.test(s)));
  for (const odd of ["[null]", '[{"season":1,"title":"x","episodes":[null,{"number":2}]}]', "{", "7"]) {
    writeFileSync(join(at, "seasons.json"), odd);
    const heard: string[] = [], v = new Theoria(at, (s) => heard.push(s)).list();
    assert.ok(v.every((s) => s.episodes.every((e) => e.title)), odd); assert.ok(heard.some((s) => /season/.test(s)), odd);
  }
  assert.deepEqual(new Theoria(join(at, "nowhere")).list(), [], "and a site with none has none");
});

test("the list says what is written and what is coming, and an episode is sent without its quiz", () => {
  const t = new Theoria(stage), [one] = t.list();
  assert.equal(one.episodes.length, 6);
  assert.equal(one.episodes[0].id, ID); assert.equal(one.episodes[0].minutes, 5); assert.equal(one.episodes[0].cast?.length, 6);
  assert.ok(one.episodes.slice(1).every((e) => !e.id && e.title && e.line));
  const sent = JSON.stringify([t.list(), t.episode(ID)]);
  assert.ok(!/"answer"|"why"|"quiz"|"truths"/.test(sent));
  for (const q of whole().quiz.questions) assert.ok(!sent.includes(q.text));
});

test("a visitor may open the page and read the show, and there is nothing to change", async () => {
  const dir = mkdtempSync(join(tmpdir(), "theoria-site-"));
  const site = makeServer({ accounts: new Accounts(join(dir, "accounts.json"), 1 << 10), avatars: new Avatars(join(dir, "none.json"), dir), web: join(root, "web"), theoria: new Theoria(stage) });
  await new Promise<void>((r) => site.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(site.address() as AddressInfo).port}`, get = (p: string, o = {}) => fetch(base + p, { headers: { Origin: base }, ...o });
  try {
    const page = await get("/theoria"); assert.equal(page.status, 200); assert.match(await page.text(), /THEORIA/);
    assert.equal(((await (await get("/api/theoria")).json()) as any).seasons[0].episodes[0].id, ID);
    const one = await get(`/api/theoria/${ID}`); assert.equal(one.status, 200);
    assert.ok(!/"quiz"|"why"/.test(await one.text()));
    assert.equal((await get("/api/theoria/not-one")).status, 404);
    assert.notEqual((await get(`/api/theoria/${ID}`, { method: "POST", headers: { Origin: base, "Content-Type": "application/json" }, body: "{}" })).status, 200);
  } finally { site.close(); }
});

test("the stage's tickets are numbered HA-, which no real space may be", () => {
  const s = new Spaces(new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia" }));
  assert.throws(() => s.makeSpace("person:wren", { title: "Hay", prefix: "HA" }), /HA is taken/);
  assert.ok(s.makeSpace("person:wren", { title: "Hay", prefix: "HAY" }));
  for (const t of JSON.stringify(whole()).match(/\b[A-Z]{1,6}-\d+\b/g) ?? []) assert.match(t, /^HA-/);
});
