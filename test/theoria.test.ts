// E-171: THEORIA's episodes: each is sound, stays true to the pages it shows, and is sent without its answers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { px, type Db } from "../src/praxis.ts";
import { School, readHouse } from "../src/school.ts";
import { Guest } from "../src/guest.ts";
import { makeServer } from "../src/server.ts";
import { Spaces } from "../src/spaces.ts";
import { PASS, SOUND_NAMES, Theoria, clipName, problems, type Beat, type Episode } from "../src/theoria.ts";

const root = join(import.meta.dirname, ".."), stage = join(root, "theoria"), ID = "the-life-of-a-ticket";
const whole = (id = ID) => JSON.parse(readFileSync(join(stage, id, "episode.json"), "utf8")) as Episode;
const WRITTEN = [ID, "round-the-table", "the-monday-before", "say-it-to-a-daemon"];
const broken = (change: (e: any) => void) => { const e = whole(); change(e); return problems(e).join("\n"); };

test("every episode there is is one of these", () => assert.deepEqual(readdirSync(stage).filter((d) => existsSync(join(stage, d, "episode.json"))).sort(), [...WRITTEN].sort()));

for (const id of WRITTEN) test(`${id}: it is sound, and nothing in it has an em dash`, () => {
  assert.deepEqual(problems(whole(id)), []); assert.equal(whole(id).id, id);
  assert.ok(!/—/.test(readFileSync(join(stage, id, "episode.json"), "utf8") + readFileSync(join(stage, "seasons.json"), "utf8")));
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
  assert.match(broken((e) => { beats(e, "three-eggs").push({ sound: "moo" }); }), /three-eggs.*moo/);
  assert.match(broken((e) => { e.narrator = "nobody"; }), /narrator nobody/);
  for (const none of [undefined, null, 0, []]) assert.match(broken((e) => { e.end = none; }), /no end/);
  assert.match(problems({} as Episode).join("\n"), /title/);
  assert.ok(problems(null as unknown as Episode).length, "and one that is no episode at all is a problem, not a crash");
});

for (const id of WRITTEN) test(`${id}: every scene says only what the site really says`, () => {
  for (const s of whole(id).scenes) for (const t of s.truths)
    assert.ok(readFileSync(join(root, t.file), "utf8").includes(t.says), `${id}, scene ${s.id}: ${t.file} no longer says ${t.says}. Mend the scene in the same change.`);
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
  assert.deepEqual(one.episodes.filter((e) => e.id).map((e) => [e.number, e.id]), WRITTEN.map((id, i) => [i + 1, id]));
  assert.ok(one.episodes.filter((e) => !e.id).every((e) => e.title && e.line));
  const sent = JSON.stringify([t.list(), ...WRITTEN.map((id) => t.episode(id))]);
  assert.ok(!/"answer"|"why"|"quiz"|"truths"/.test(sent));
  for (const id of WRITTEN) for (const q of whole(id).quiz.questions) assert.ok(!sent.includes(q.text));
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
    const tune = await get("/api/theoria/sound/theme.mp3"), part = await get("/api/theoria/sound/theme.mp3", { headers: { Range: "bytes=0-99" } });
    assert.equal(tune.status, 200); assert.equal(tune.headers.get("content-type"), "audio/mpeg"); assert.equal(part.status, 206); assert.equal((await part.arrayBuffer()).byteLength, 100);
    for (const p of ["sound/moo.mp3", `${ID}/episode.mp3`, `${ID}/episode.json`, "..%2Fsound/theme.mp3", `${ID}/..%2F..%2Fsound%2Ftheme.mp3`]) assert.notEqual((await get(`/api/theoria/${p}`)).status, 200, p);
    assert.notEqual((await get(`/api/theoria/${ID}`, { method: "POST", headers: { Origin: base, "Content-Type": "application/json" }, body: "{}" })).status, 200);
  } finally { site.close(); }
});

test("the stage's tickets are numbered HA-, which no real space may be", () => {
  const s = new Spaces(new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia" }));
  assert.throws(() => s.makeSpace("person:wren", { title: "Hay", prefix: "HA" }), /HA is taken/);
  assert.ok(s.makeSpace("person:wren", { title: "Hay", prefix: "HAY" }));
  for (const id of WRITTEN) for (const t of JSON.stringify(whole(id)).match(/\b[A-Z]{1,6}-\d+\b/g) ?? []) assert.match(t, /^HA-/);
});

/** everything an episode as sent has to say aloud: [words, clip] */
function aloud(ep: any): [string, string | undefined][] {
  const go = (bs: Beat[]): [string, string | undefined][] => bs.flatMap((b) => [...(b.say ?? []).map((l): [string, string | undefined] => [l.text, l.clip]), ...(b.move ? [[b.prompt!, b.clip] as [string, string | undefined]] : []),
    ...Object.values(b.spots ?? {}).flatMap((x) => go(x.then ?? [])), ...go(b.else ?? [])]);
  return ep.scenes.flatMap((x: any) => go(x.beats));
}

test("a clip is named as the recorder names it", () => assert.equal(clipName("orpheus", "This is Half Acre. It's a small farm, and it's yours."), "b5c26fc18ceaa532", "DAEMONS tools/theoria.py"));

for (const id of WRITTEN) test(`${id}: every line and every prompt has been recorded, and nothing is kept that nobody says`, () => {
  const said: string[] = [], ep = new Theoria(stage, (l) => said.push(l)).episode(id), all = aloud(ep);
  assert.ok(all.length > 50); assert.deepEqual(all.filter(([, c]) => !c).map(([w]) => w), [], "record these: DAEMONS tools/theoria.py --record"); assert.deepEqual(said, []);
  const clips = new Set(all.map(([, c]) => `${c}.mp3`));
  assert.deepEqual(readdirSync(join(stage, id, "voice")).filter((f) => !clips.has(f)), []);
  for (const n of SOUND_NAMES) assert.ok(statSync(join(stage, "sound", `${n}.mp3`)).size > 300, n);
});

test("a line whose words changed is shown and not heard, and only an episode's own clips are given out", () => {
  const at = mkdtempSync(join(tmpdir(), "theoria-voice-")), said: string[] = [];
  cpSync(stage, at, { recursive: true });
  const e = whole(); e.scenes[0].beats[0].say![0].text = "This is Whole Acre."; writeFileSync(join(at, ID, "episode.json"), JSON.stringify(e));
  writeFileSync(join(at, ID, "voice", "0123456789abcdef.mp3"), "x");
  const t = new Theoria(at, (l) => said.push(l)), [first, second] = aloud(t.episode(ID));
  assert.equal(first[1], undefined); assert.ok(second[1]); assert.match(said.join(), /1 line nobody has recorded/);
  assert.ok(t.sound(ID, second[1]!)); assert.ok(t.sound("sound", "theme"));
  for (const [a, b] of [[ID, "0123456789abcdef"], [ID, "episode"], ["sound", "moo"], ["sound", "../seasons"], ["..", second[1]!], ["gone", second[1]!]]) assert.equal(t.sound(a, b), null, `${a}/${b}`);
  rmSync(join(at, "sound", "theme.mp3")); assert.equal(t.sound("sound", "theme"), null);
});

// ---- the quiz ------------------------------------------------------------------------------------------------------

const truth = new Map(whole().quiz.questions.map((q) => [q.id, q]));
/** the answers to a drawn quiz, with its first `wrong` answered wrongly */
const answered = (drawn: { questions: { id: string; choices: string[] }[] }, wrong = 0) => Object.fromEntries(drawn.questions.map((q, i) => {
  const right = q.choices.indexOf(truth.get(q.id)!.choices[truth.get(q.id)!.answer]);
  return [q.id, i < wrong ? (right + 1) % q.choices.length : right];
}));

test("a quiz is five of the eight, its choices shuffled, and says nothing of the answers", () => {
  const t = new Theoria(stage), places = new Set<number>(), seen = new Set<string>();
  for (let i = 0; i < 60; i++) {
    const d = t.draw(ID)!;
    assert.equal(new Set(d.questions.map((q) => q.id)).size, 5);
    for (const q of d.questions) {
      seen.add(q.id); assert.deepEqual(Object.keys(q).sort(), ["choices", "id", "text"]);
      const was = truth.get(q.id)!; assert.deepEqual([...q.choices].sort(), [...was.choices].sort());
      places.add(q.choices.indexOf(was.choices[was.answer]));
    }
  }
  assert.equal(seen.size, 8); assert.deepEqual([...places].sort(), [0, 1, 2]);
  assert.equal(t.draw("not-one"), null);
});

for (const id of WRITTEN) test(`${id}: how long a choice is says nothing: always the longest, the shortest or the middle one passes no oftener than guessing`, () => {
  const { questions: qs, draw } = whole(id).quiz;
  // the chance of choosing right by length alone, split evenly between choices as long as each other
  const chance = (rank: (n: number) => number) => qs.map((q) => {
    const sizes = q.choices.map((c) => c.length).sort((a, b) => a - b), want = sizes[rank(sizes.length)], alike = q.choices.filter((c) => c.length === want);
    return alike.includes(q.choices[q.answer]) ? 1 / alike.length : 0;
  });
  const passes = (ps: number[]) => {   // over every quiz that can be drawn: the chance of `draw` questions with one wrong at most
    let sum = 0, n = 0;
    const each = (from: number, picked: number[]) => {
      if (picked.length === draw) { const all = picked.reduce((a, b) => a * b, 1); sum += all + picked.reduce((a, _, i) => a + picked.reduce((x, p, j) => x * (i === j ? 1 - p : p), 1), 0); n++; return; }
      for (let i = from; i < ps.length; i++) each(i + 1, [...picked, ps[i]]);
    };
    each(0, []); return sum / n;
  };
  const guess = passes(qs.map((q) => 1 / q.choices.length));
  for (const [how, rank] of [["longest", (n: number) => n - 1], ["shortest", () => 0], ["middle", (n: number) => n >> 1]] as const)
    assert.ok(passes(chance(rank)) <= guess, `always the ${how} passes ${Math.round(passes(chance(rank)) * 100)}% of the time, and guessing ${Math.round(guess * 100)}%`);
});

test("a sitting is marked by code: four of five passes, three does not, and each answer says why and where", () => {
  const t = new Theoria(stage), mark = (wrong: number) => { const d = t.draw(ID)!; return t.mark(ID, d.sitting, answered(d, wrong)); };
  assert.deepEqual([0, 1, 2, 5].map((w) => { const m = mark(w); return [m.mark, m.passed]; }), [[100, true], [80, true], [60, false], [0, false]]);
  const d = t.draw(ID)!, given = answered(d, 1), m = t.mark(ID, d.sitting, given);
  assert.deepEqual(m.answers.map((a) => a.right), [false, true, true, true, true]);
  for (const [i, a] of m.answers.entries()) {
    const was = truth.get(a.id)!; assert.equal(a.id, d.questions[i].id); assert.equal(a.yours, given[a.id]);
    assert.equal(d.questions[i].choices[a.answer], was.choices[was.answer]); assert.equal(a.why, was.why); assert.equal(a.scene, was.scene);
    assert.equal(a.title, whole().scenes.find((s) => s.id === was.scene)!.title);
  }
  assert.equal(PASS, readHouse(join(root, "school/house.json")).pass_mark, "as everywhere in CALLOW SCHOOL");
});

test("what is not answered, or is no answer, is wrong and never an error", () => {
  const t = new Theoria(stage);
  for (const junk of [undefined, null, "x", [], {}, { "the-card": "0", __proto__: 1 }]) { const d = t.draw(ID)!, m = t.mark(ID, d.sitting, junk); assert.equal(m.mark, 0); assert.equal(m.answers.length, 5); assert.ok(m.answers.every((a) => a.yours === null)); }
});

test("a sitting is marked once, for its own episode, within the hour", () => {
  let now = 1_000_000; const t = new Theoria(stage, () => {}, { now: () => now }), d = t.draw(ID)!;
  assert.throws(() => t.mark("not-one", d.sitting, {}), { status: 409 });
  assert.throws(() => t.mark(ID, "made-up", {}), { status: 409 });
  t.mark(ID, d.sitting, {}); assert.throws(() => t.mark(ID, d.sitting, answered(d)), { status: 409 }, "the answers were told by the first");
  const late = t.draw(ID)!, just = t.draw(ID)!; now += 3_599_000; assert.equal(t.mark(ID, just.sitting, answered(just)).mark, 100);
  now += 1_000; assert.throws(() => t.mark(ID, late.sitting, answered(late)), { status: 409 });
});

test("at most 2,000 sittings are held, the oldest going first", () => {
  const t = new Theoria(stage), first = t.draw(ID)!, second = t.draw(ID)!;
  for (let i = 0; i < 1999; i++) t.draw(ID);
  assert.throws(() => t.mark(ID, first.sitting, {}), { status: 409 }); assert.equal(t.mark(ID, second.sitting, {}).mark, 0);
});

test("anyone may sit the quiz; a member's pass gives a certificate, its better mark stands, and nobody else is given one", async () => {
  const dir = mkdtempSync(join(tmpdir(), "theoria-quiz-")), PW = "a long enough password";
  const accounts = new Accounts(join(dir, "accounts.json"), 1 << 10); await accounts.open();
  for (const [n, level] of [["rowan", "contributor"], ["olive", "observer"]] as const) {
    assert.equal(await accounts.register(n, PW), true); accounts.approve(accounts.byName("admin")!, accounts.waiting()[0].id, level);
  }
  const school = new School(new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia" }), readHouse(join(root, "school/house.json")));
  const guest = new Guest(join(dir, "guest.json")); guest.set({ on: true }); await accounts.setGuest(accounts.byName("admin")!, true, PW);
  let now = Date.now();
  const site = makeServer({ accounts, avatars: new Avatars(join(dir, "none.json"), dir), web: join(root, "web"), theoria: new Theoria(stage), school, guest, now: () => now, log: () => {} });
  await new Promise<void>((r) => site.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(site.address() as AddressInfo).port}`;
  const send = async (method: string, path: string, cookie = "", body?: unknown, origin = base) => {
    const r = await fetch(base + path, { method, headers: { Origin: origin, "Content-Type": "application/json", Cookie: cookie }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: r.status, cookie: (r.headers.get("set-cookie") ?? "").split(";")[0], text: await r.clone().text(), body: await r.json().catch(() => null) as any };
  };
  const signIn = async (name: string) => (await send("POST", "/api/signin", "", { name, password: PW })).cookie;
  const quiz = `/api/theoria/${ID}/quiz`;
  const sit = async (cookie: string, wrong = 0) => { const d = await send("POST", quiz, cookie, {}); assert.equal(d.status, 200, d.text); assert.ok(!/"answer"|"why"/.test(d.text));
    const m = await send("POST", quiz, cookie, { sitting: d.body.sitting, answers: answered(d.body, wrong) }); assert.equal(m.status, 200, m.text); return m.body; };
  try {
    for (const cookie of ["", await signIn("guest"), await signIn("olive")]) {
      const m = await sit(cookie); assert.equal(m.mark, 100); assert.equal(m.passed, true); assert.equal(m.certificate, null); assert.ok(m.note);
      assert.equal((await send("GET", `/api/theoria/${ID}`, cookie)).body.certificate, undefined);
      assert.equal((await send("GET", `/api/theoria/${ID}`, cookie)).body.certifies, false);
    }
    assert.equal(school.certificates().length, 0);
    const { secret } = await accounts.make(accounts.byName("admin")!, "game", "agent"), daemon = async (body: unknown) => (await fetch(base + quiz, { method: "POST", headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" }, body: JSON.stringify(body) })).json() as any;
    const d = await daemon({}); assert.equal((await daemon({ sitting: d.sitting, answers: answered(d) })).certificate, null, "a daemon has its own exams");
    const fresh = await send("POST", "/api/signin", "", { name: "admin", password: "admin" }); assert.equal(fresh.body.limited, true);
    assert.match((await sit(fresh.cookie)).note, /new password/);
    assert.equal(school.certificates().length, 0);
    const rowan = await signIn("rowan");
    assert.equal((await send("GET", `/api/theoria/${ID}`, rowan)).body.certifies, true);
    const fail = await sit(rowan, 2); assert.equal(fail.passed, false); assert.equal(fail.certificate, null); assert.equal(school.certificates().length, 0);
    const pass = await sit(rowan, 1); assert.equal(pass.certificate.number, "CS-0001"); assert.equal(pass.certificate.mark, 80); assert.equal(pass.certificate.course, "THEORIA: The life of a ticket"); assert.equal(pass.certificate.teacher, "ORPHEUS");
    assert.equal((await sit(rowan)).certificate.mark, 100); assert.equal((await sit(rowan, 1)).certificate.mark, 100, "the better mark stands");
    assert.equal(school.certificates().length, 1);
    assert.equal((await send("GET", `/api/theoria/${ID}`, rowan)).body.certificate.number, "CS-0001");
    assert.equal((await send("GET", "/api/theoria", rowan)).body.seasons[0].episodes[0].certificate.number, "CS-0001");
    assert.ok(!/CS-0001/.test((await send("GET", "/api/theoria")).text));
    assert.match((await send("GET", "/cs/CS-0001")).text, /THEORIA: The life of a ticket/);
    assert.equal((await send("POST", quiz, "", {}, "https://elsewhere.example")).status, 403);
    assert.equal((await send("POST", "/api/theoria/not-one/quiz", "", {})).status, 404);
    assert.equal((await send("POST", quiz, "", { sitting: "made-up", answers: {} })).status, 409);
    let last = 200, n = 0; while (last === 200 && n < 40) { last = (await send("POST", quiz, "", {})).status; n++; }
    assert.equal(last, 429); assert.equal(n, 22, "thirty an hour from one address, nine of them above");
    now += 3_600_001; assert.equal((await send("POST", quiz, "", {})).status, 200);
  } finally { site.closeAllConnections(); site.close(); }
});
