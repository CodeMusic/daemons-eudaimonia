// E-90: CEREMONIES' lists -- the rows read from DAEMONS' FRM folders, newest first; NEW kept for each account alone; signed in only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { Ceremonies, covers } from "../src/ceremonies.ts";
import { Seen } from "../src/seen.ts";
import { makeServer } from "../src/server.ts";
import { Speaker } from "../src/speak.ts";
import { LiveOneOnes } from "../src/oneones.ts";
import { DatabaseSync } from "node:sqlite";
import { px, type Db } from "../src/praxis.ts";
import { CompanyLog } from "../src/company_log.ts";
import { Notices } from "../src/notices.ts";

function daemons() {
  const root = mkdtempSync(join(tmpdir(), "eud-cer-"));
  const put = (p: string, s: string) => { mkdirSync(join(root, p, ".."), { recursive: true }); writeFileSync(join(root, p), s); };
  put("FRM/R1C1F Forward/demo.html", "<html></html>");
  put("FRM/R1C1F Forward/T-604.json", JSON.stringify({ name: "colour by song", lane: "game", lead: "BOOTROM", tickets: ["T-604", "T-605"] }));
  put("FRM/R1C1F Forward/C-510.json", JSON.stringify({ name: "a room", lane: "app", lead: "ROVERCUB", tickets: ["C-510"] }));
  put("FRM/R1C1F Forward/retro.html", "<html></html>");
  put("FRM/R1C3H Horizon/demo.html", "<html></html>");
  put("FRM/R1C3H Horizon/grooming.json", JSON.stringify({ long: "Revolution 1, Cycle 3 (Horizon)", dates: "14-20 December 2026" }));
  put("FRM/R1C2F Forward/grooming.json", "{}");   // groomed, not yet shown: no row
  put("FRM/R1C10F Forward/demo.html", "<html></html>");
  put("FRM/notes/demo.html", "not a cycle");
  put("FRM/R4L Latent/demo.html", "<html></html>");          // E-102: a LATENT cycle, and its OFFERINGS
  put("FRM/R4L Latent/offerings.html", "<html></html>");
  const seat = (lane: string, conductor = false) => ({ lane, daemon: null, conductor, working: [{ id: "T-1", title: "the pier" }], finished: [], blocked: [],
                                                       lines: [{ speaker: lane, text: "I'm working on the pier." }] });
  const sync = (day: number, date: string) => JSON.stringify({ draft: true, field: "Worlds", cycle: "R1C3H", long: "Revolution 1, Cycle 3 (Horizon)", week: 1, day,
    date, since: "2026-12-14", seats: [seat("game", true), { ...seat("story"), working: [], lines: [{ speaker: "story", text: "I'll pass." }] }],
    hands: [{ presenter: "game", by: "story", kind: "similar work", about: "T-1", at: 0, why: "x", rounds: [], parked: true }] });
  put("FRM/R1C3H Horizon/syncups/Worlds/W1D1.json", sync(1, "2026-12-14"));
  put("FRM/R1C3H Horizon/syncups/Worlds/W1D2.json", sync(2, "2026-12-15"));
  put("FRM/R1C3H Horizon/syncups/Worlds/W1D2-game.mp3", "ID3");
  put("FRM/R1C3H Horizon/syncups/Worlds/notes.json", "{}");
  put("FRM/R1C3H Horizon/syncups/Elsewhere/W1D1.json", sync(1, "2026-12-14"));
  const one = (manager: string, live: boolean, group: string) => JSON.stringify({ draft: true, cycle: "R1C3H", long: "Revolution 1, Cycle 3 (Horizon)", week: 1, day: 1,
    date: "2026-12-14", manager, report: "game", group, live, briefs: { report: "The game lane's own work. In progress: T-1 the pier.", manager: "x" }, last: "",
    lines: [{ speaker: "game", text: "Hi! The pier, mostly.", face: "glad" }], about: live ? "" : "the pier", commitments: [] });
  put("FRM/R1C3H Horizon/oneones/navigator-game.json", one("navigator", true, "NAVIGATORS"));
  put("FRM/R1C3H Horizon/oneones/audio-game.json", one("audio", false, "CONDUCTORS"));
  put("FRM/R1C3H Horizon/oneones/audio-game.mp3", "ID3");
  put("FRM/R1C3H Horizon/oneones/Bad Name.json", one("audio", false, "CONDUCTORS"));
  return root;
}

test("a ShowCase a cycle, newest first, with its HEADING and what it covered; a Feedback Loop a retro", () => {
  const c = new Ceremonies({ root: daemons() }), s = c.rows("showcases");
  assert.deepEqual(s.map((r) => r.cycle), ["R4L", "R1C10F", "R1C3H", "R1C1F"]);
  assert.deepEqual(s.map((r) => r.heading), ["LATENT", "FORWARD", "HORIZON", "FORWARD"]);
  assert.equal(s[0].long, "The LATENT cycle after Revolution 4");
  assert.deepEqual(c.rows("offerings").map((r) => [r.id, r.heading, r.href]), [["offerings:R4L", "LATENT", "/frm/FRM/R4L%20Latent/offerings.html"]]);
  s.shift();
  assert.equal(s[1].long, "Revolution 1, Cycle 3");
  assert.equal(s[1].dates, "14-20 December 2026");
  assert.equal(s[2].covers, "3 tickets: a room, colour by song");
  assert.equal(s[2].href, "/frm/FRM/R1C1F%20Forward/demo.html");
  assert.deepEqual(c.rows("feedback").map((r) => [r.id, r.href]), [["feedback:R1C1F", "/frm/FRM/R1C1F%20Forward/retro.html"]]);
  for (const k of ["parallax", "adhoc"] as const) assert.deepEqual(c.rows(k), []);
  assert.deepEqual(c.rows("oneones").map((r) => r.id).sort(), ["oneones:R1C3H-audio-game", "oneones:R1C3H-navigator-game"]);
  assert.equal(c.oneone("R1C3H", "../oneones/audio-game"), null);
  assert.ok(c.oneoneAudio("R1C3H", "audio-game.mp3"));
  assert.equal(c.oneoneAudio("R1C3H", "navigator-game.mp3"), null);
  assert.deepEqual(new Ceremonies({ root: join(tmpdir(), "no-such-daemons") }).rows("showcases"), []);
});

test("E-93: a SyncUp a Field a working day, newest first, with its WEEK and DAY; only its own files are read", () => {
  const c = new Ceremonies({ root: daemons() }), s = c.rows("syncups");
  assert.deepEqual(s.map((r) => [r.id, r.field, r.week, r.day]), [["syncups:R1C3H-Worlds-W1D2", "Worlds", 1, 2],
    ["syncups:R1C3H-Elsewhere-W1D1", "Elsewhere", 1, 1], ["syncups:R1C3H-Worlds-W1D1", "Worlds", 1, 1]]);   // T-875: a Field the org no longer has keeps its SyncUps
  assert.equal(s[0].covers, "1 of 2 lanes reported, 1 hand raised");
  assert.equal(s[0].href, "#syncup=R1C3H/Worlds/W1D2");
  assert.equal(c.syncup("R1C3H", "Worlds", "W1D2")?.seats[0].lane, "game");
  for (const [cy, f, wd] of [["R1C3H", "Nowhere", "W1D1"], ["R1C3H", "..", "W1D1"], ["R1C3H", "Worlds/../Worlds", "W1D1"], ["R1C3H", "Worlds", "W1D9"], ["R1C9F", "Worlds", "W1D2"], ["../R1C3H", "Worlds", "W1D2"], ["R1C3H", "Worlds", "../W1D2"]])
    assert.equal(c.syncup(cy, f, wd), null, `${cy} ${f} ${wd}`);
  assert.ok(c.audio("R1C3H", "Worlds", "W1D2-game.mp3"));
  for (const n of ["W1D2-story.mp3", "notes.json", "../W1D2-game.mp3", "W1D2-game.wav"]) assert.equal(c.audio("R1C3H", "Worlds", n), null, n);
});

test("what a ShowCase covered stays one short line", () => {
  const many = Array.from({ length: 30 }, (_, i) => ({ name: `feature number ${i}`, tickets: [`T-${i}`] }));
  const line = covers(many);
  assert.ok(line.startsWith("30 tickets: feature number 0, "));
  assert.match(line, /, and \d+ more$/);
  assert.ok(line.length < 160);
  assert.equal(covers([]), "");
});

test("NEW is kept for each account, survives a restart, and refuses what is not a row", () => {
  const file = join(mkdtempSync(join(tmpdir(), "eud-seen-")), "seen.json"), s = new Seen(file);
  assert.equal(s.mark("ann", ["showcases:R1C1F"]), 1);
  assert.equal(s.mark("ann", ["showcases:R1C1F"]), 0);
  assert.deepEqual([...new Seen(file).of("ann")], ["showcases:R1C1F"]);
  assert.deepEqual([...s.of("bob")], []);
  for (const bad of [[], "showcases:R1C1F", [1], ["../x"], Array(101).fill("a:b")]) assert.throws(() => s.mark("ann", bad));
  writeFileSync(file, "{");
  assert.deepEqual([...new Seen(file).of("ann")], []);
});

test("over HTTP: signed out is refused; NEW is yours alone; a 1:1 is an admin's", async () => {
  const root = daemons(), web = mkdtempSync(join(tmpdir(), "eud-cer-web-"));
  writeFileSync(join(web, "cards.json"), JSON.stringify({ type_colours: {}, cards: {} }));
  const accounts = new Accounts(null, 1 << 10);
  await accounts.open();
  const seenFile = join(web, "seen.json");
  const server = makeServer({ accounts, avatars: new Avatars(join(web, "cards.json"), web), web, ceremonies: new Ceremonies({ root }), seen: new Seen(seenFile), log: () => {} });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const admin = accounts.byName("admin")!;
  delete admin.mustChange; delete admin.firstPassword;
  const agent = await accounts.make(admin, "game", "agent");
  const as = (auth: Record<string, string>) => ({
    get: (p: string) => fetch(base + p, { headers: auth }),
    post: (p: string, b: unknown) => fetch(base + p, { method: "POST", headers: { "content-type": "application/json", origin: base, ...auth }, body: JSON.stringify(b) }),
  });
  try {
    assert.equal((await fetch(base + "/api/ceremonies")).status, 401);
    assert.equal((await fetch(base + "/api/ceremonies/showcases")).status, 401);
    const cookie = (await as({}).post("/api/signin", { name: "admin", password: "admin" })).headers.get("set-cookie")!.split(";")[0];
    const me = as({ cookie }), it = as({ authorization: `Bearer ${agent.secret}` });

    const all = await (await me.get("/api/ceremonies")).json();
    assert.deepEqual(all.items.map((i: { kind: string }) => i.kind), ["syncups", "showcases", "feedback", "oneones", "parallax", "adhoc", "offerings"]);
    const sc = all.items.find((i: { kind: string }) => i.kind === "showcases");
    assert.equal(sc.name, "SHOWCASES"); assert.equal(sc.count, 4); assert.equal(sc.fresh.length, 4);

    assert.equal((await me.post("/api/ceremonies/seen", { ids: ["showcases:R1C1F"] })).status, 200);
    const mine = (await (await me.get("/api/ceremonies/showcases")).json()).rows;
    assert.deepEqual(mine.map((r: { fresh: boolean }) => r.fresh), [true, true, true, false]);
    const its = (await (await it.get("/api/ceremonies/showcases")).json()).rows;
    assert.deepEqual(its.map((r: { fresh: boolean }) => r.fresh), [true, true, true, true]);
    assert.doesNotMatch(readFileSync(seenFile, "utf8"), /game/);   // kept by id, never by name

    assert.equal((await it.get("/api/ceremonies/oneones")).status, 404);
    assert.ok(!(await (await it.get("/api/ceremonies")).json()).items.some((i: { kind: string }) => i.kind === "oneones"));
    assert.match(all.refinement, /^https:\/\/claude\.ai\/artifact\//);   // E-126: an admin's link only
    assert.equal((await (await it.get("/api/ceremonies")).json()).refinement, null);
    assert.equal((await me.get("/api/ceremonies/oneones")).status, 200);
    assert.equal((await (await me.get("/api/ceremonies/oneones")).json()).rows.length, 2);
    assert.equal((await me.get("/api/ceremonies/nothing")).status, 404);
    assert.equal((await me.post("/api/ceremonies/seen", { ids: "everything" })).status, 400);

    // E-93: a SyncUp, its voices, and a raised hand -- signed in only
    assert.equal((await fetch(base + "/api/syncup/R1C3H/Worlds/W1D2")).status, 401);
    const one = (await (await it.get("/api/syncup/R1C3H/Worlds/W1D2")).json()).syncup;
    assert.deepEqual(one.seats.map((x: { lane: string }) => x.lane), ["game", "story"]);
    assert.equal(one.hands[0].parked, true);
    assert.equal(await (await it.get("/api/syncup/R1C3H/Worlds/W1D2-game.mp3")).text(), "ID3");
    assert.equal((await it.get("/api/syncup/R1C3H/Worlds/W1D2-story.mp3")).status, 404);
    assert.equal((await it.get("/api/syncup/R1C3H/Worlds/W9D9")).status, 404);
    assert.equal((await it.post("/api/syncup/ask", { cycle: "R1C3H", field: "Worlds", wd: "W1D2", lane: "game", question: "Which pier?" })).status, 503);   // no speaker here
  } finally { server.close(); }
});

test("E-93 over HTTP: your raised hand is answered by the seat's daemon, from its own report", async () => {
  const root = daemons(), web = mkdtempSync(join(tmpdir(), "eud-hand-"));
  mkdirSync(join(root, "gfx/daemons"), { recursive: true }); writeFileSync(join(root, "gfx/daemons/bootrom_front.png"), "png");
  writeFileSync(join(web, "cards.json"), JSON.stringify({ type_colours: {}, cards: { 7: { name: "BOOTROM", number: "007", types: ["A"], category: "x", art: { front: "gfx/daemons/bootrom_front.png" } } } }));
  const accounts = new Accounts(null, 1 << 10);
  await accounts.open();
  const admin = accounts.byName("admin")!;
  delete admin.mustChange; delete admin.firstPassword;
  const agent = await accounts.make(admin, "game", "agent", false, 7);
  const asked: any[] = [];
  const speaker = new Speaker({ hub: null, lane: async () => null, waiting: async () => [], daemon: () => null,
    ask: async (_m, path, body) => { asked.push({ path, ...JSON.parse(body) }); return new Response(JSON.stringify({ answer: "The pier, by Friday." })); } });
  const server = makeServer({ accounts, avatars: new Avatars(join(web, "cards.json"), root), web, ceremonies: new Ceremonies({ root }), speaker, log: () => {} });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const post = (b: object) => fetch(base + "/api/syncup/ask", { method: "POST", headers: { "content-type": "application/json", origin: base, authorization: `Bearer ${agent.secret}` },
                                                                 body: JSON.stringify({ cycle: "R1C3H", field: "Worlds", wd: "W1D2", ...b }) });
  try {
    const r = await post({ lane: "game", question: "When is the pier done?" });
    assert.equal(r.status, 200);
    const v = await r.json();
    assert.equal(v.text, "The pier, by Friday.");
    assert.equal(v.daemon, "BOOTROM");
    assert.match(asked[0].about, /Working on: T-1 \(the pier\)/);
    assert.match(asked[0].how, /game lane, at the Worlds Field's daily SyncUp/);
    assert.equal((await post({ lane: "story", question: "And you?" })).status, 503);   // no daemon of its own here
    assert.equal((await post({ lane: "art", question: "?" })).status, 404);            // not at the table
    assert.equal((await post({ lane: "game", question: "" })).status, 400);
    assert.equal((await fetch(base + "/api/syncup/ask", { method: "POST", headers: { "content-type": "application/json", origin: base }, body: "{}" })).status, 401);
    const got = (await (await fetch(base + "/api/syncup/R1C3H/Worlds/W1D2", { headers: { authorization: `Bearer ${agent.secret}` } })).json()).syncup;
    assert.deepEqual(got.seats.map((x: { daemon: string | null; sprite: number | null }) => [x.daemon, x.sprite]), [["BOOTROM", 7], [null, null]]);
  } finally { server.close(); }
});

test("E-96 to E-98 over HTTP: a 1:1 is an admin's; with you, live: you say, it answers, and the end goes to the log", async () => {
  const root = daemons(), web = mkdtempSync(join(tmpdir(), "eud-11-"));
  mkdirSync(join(root, "gfx/daemons"), { recursive: true }); writeFileSync(join(root, "gfx/daemons/bootrom_front.png"), "png");
  writeFileSync(join(web, "cards.json"), JSON.stringify({ type_colours: {}, cards: { 7: { name: "BOOTROM", number: "007", types: ["A"], category: "x", art: { front: "gfx/daemons/bootrom_front.png" } } } }));
  const accounts = new Accounts(null, 1 << 10);
  await accounts.open();
  const admin = accounts.byName("admin")!;
  delete admin.mustChange; delete admin.firstPassword;
  const agent = await accounts.make(admin, "game", "agent", false, 7);
  const asked: any[] = [], ran: string[][] = [];
  const speaker = new Speaker({ hub: null, lane: async () => null, waiting: async () => [], daemon: () => null,
    ask: async (_m, path, body) => { asked.push({ path, ...JSON.parse(body) }); return new Response(JSON.stringify({ answer: "The pier is close." })); } });
  const server = makeServer({ accounts, avatars: new Avatars(join(web, "cards.json"), root), web, ceremonies: new Ceremonies({ root }), speaker,
                              live: new LiveOneOnes(join(web, "live.json")), oneonePy: async (a) => { ran.push(a); return "wrote it"; }, log: () => {} });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const cookie = (await fetch(base + "/api/signin", { method: "POST", headers: { "content-type": "application/json", origin: base }, body: JSON.stringify({ name: "admin", password: "admin" }) }))
    .headers.get("set-cookie")!.split(";")[0];
  const post = (p: string, b: object, h: Record<string, string> = { cookie }) => fetch(base + p, { method: "POST", headers: { "content-type": "application/json", origin: base, ...h }, body: JSON.stringify(b) });
  try {
    assert.equal((await fetch(base + "/api/oneone/R1C3H/audio-game", { headers: { authorization: `Bearer ${agent.secret}` } })).status, 403);   // not an admin's
    const got = (await (await fetch(base + "/api/oneone/R1C3H/navigator-game", { headers: { cookie } })).json()).oneone;
    assert.deepEqual([got.who.report.name, got.who.report.sprite, got.live], ["BOOTROM", 7, true]);
    assert.equal(await (await fetch(base + "/api/oneone/R1C3H/audio-game.mp3", { headers: { cookie } })).text(), "ID3");
    assert.equal((await post("/api/oneone/say", { cycle: "R1C3H", pair: "audio-game", said: "hi" })).status, 409);   // made ahead
    const r = await (await post("/api/oneone/say", { cycle: "R1C3H", pair: "navigator-game", said: "How is the pier?" })).json();
    assert.equal(r.text, "The pier is close.");
    assert.match(asked[0].about, /T-1 the pier/);
    assert.match(asked[0].how, /one-to-one meeting with your manager, a person/);
    const now = (await (await fetch(base + "/api/oneone/R1C3H/navigator-game", { headers: { cookie } })).json()).oneone.now;
    assert.deepEqual(now.talk.map((t: { said: string }) => t.said), ["How is the pier?"]);
    const end = await (await post("/api/oneone/end", { cycle: "R1C3H", pair: "navigator-game", notes: "game: the pier by Friday" })).json();
    assert.equal(end.live.notes, "game: the pier by Friday");
    assert.equal(end.noted, false);                                                   // no company log here
    assert.equal((await post("/api/oneone/say", { cycle: "R1C3H", pair: "navigator-game", said: "again" })).status, 409);   // ended
    assert.equal((await post("/api/oneone/request", { report: "game", manager: "audio" })).status, 202);
    assert.deepEqual(ran[0], ["--request", "game", "--with", "audio", "--write", "--again", "--voice"]);
    assert.equal((await post("/api/oneone/request", { report: "../x" })).status, 400);
    assert.equal((await post("/api/oneone/request", { report: "game" }, { authorization: `Bearer ${agent.secret}` })).status, 403);
  } finally { server.close(); }
});

test("E-94 over HTTP: your talk at a SyncUp, three rounds unsettled, is parked in WAITING ON YOU with its moment", async () => {
  const root = daemons(), web = mkdtempSync(join(tmpdir(), "eud-park-"));
  writeFileSync(join(web, "cards.json"), JSON.stringify({ type_colours: {}, cards: {} }));
  const accounts = new Accounts(null, 1 << 10);
  await accounts.open();
  const admin = accounts.byName("admin")!;
  delete admin.mustChange; delete admin.firstPassword;
  const agent = await accounts.make(admin, "game", "agent");
  const log = new CompanyLog(new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia" })), notices = new Notices({ log });
  const server = makeServer({ accounts, avatars: new Avatars(join(web, "cards.json"), web), web, ceremonies: new Ceremonies({ root }), companyLog: log, log: () => {} });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const post = (b: object, h: Record<string, string>) => fetch(base + "/api/syncup/park", { method: "POST", headers: { "content-type": "application/json", origin: base, ...h },
                                                                                      body: JSON.stringify({ cycle: "R1C3H", field: "Worlds", wd: "W1D2", lane: "game", ...b }) });
  const three = [1, 2, 3].map((n) => ({ said: `question ${n}`, answer: `answer ${n}` }));
  try {
    const cookie = (await fetch(base + "/api/signin", { method: "POST", headers: { "content-type": "application/json", origin: base }, body: JSON.stringify({ name: "admin", password: "admin" }) }))
      .headers.get("set-cookie")!.split(";")[0];
    assert.equal((await post({ history: three }, { authorization: `Bearer ${agent.secret}` })).status, 403);   // a daemon's goes on as a CONSULT
    assert.equal((await post({ history: three.slice(1) }, { cookie })).status, 409);
    assert.equal((await post({ history: three, lane: "art" }, { cookie })).status, 404);
    const r = await (await post({ history: three }, { cookie })).json();
    assert.equal(r.link, "/ceremonies#syncup=R1C3H/Worlds/W1D2");
    const [n] = notices.view("person:admin").standing;
    assert.match(n.title, /^parked your talk at the Worlds SyncUp/);
    assert.equal(n.link, r.link);
    assert.match(n.said, /You: question 3\n   GAME: answer 3/);
    assert.deepEqual(n.rulings.map((x) => x.label), ["SETTLED", "DROP IT"]);
    log.asUser("person:admin", n.rulings[0].send);
    assert.equal(notices.view("person:admin").standing.length, 0);
    assert.throws(() => log.parkTalk("game", "x", "y", "https://elsewhere.example/"), /links to its moment/);
  } finally { server.close(); }
});
