// UNIFIED & ALIGNED WILL over HTTP (E-83): who may hold it and who may watch, what a daemon is asked, and what comes back late.
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { test } from "node:test";
import { Accounts } from "../src/accounts.ts";
import { Fields } from "../src/company.ts";
import { Guest } from "../src/guest.ts";
import { makeServer } from "../src/server.ts";
import { Speaker } from "../src/speak.ts";
import { Wills } from "../src/will.ts";

const T = (id: string, lane: string, status = "Backlog", closed: string | null = null) => ({ id, project: "daemons", title: `About ${id}`, status, lane, order: null, updated: "2026-12-01T00:00:00Z", closed });
async function site(more: Record<string, unknown> = {}) {
  const accounts = new Accounts(null, 1 << 10), wills = new Wills(), fields = new Fields(), asks: any[] = [], s = { tickets: [T("T-1", "game"), T("C-2", "hub")] as any[] | null, answer: async (_q: any): Promise<string> => "We will begin. T-1, C-2" };
  const speaker = new Speaker({ ask: async (_m: string, _p: string, b: string) => { const q = JSON.parse(b); asks.push(q); return new Response(JSON.stringify({ answer: await s.answer(q) }), { status: 200 }); } } as any);
  const avatars = { daemon: (id: number) => ({ id, name: `D${id}` }), list: () => [], has: () => true } as any;
  const server = makeServer({ accounts, avatars, web: join(import.meta.dirname, "..", "web"), engine: "t", log: () => {}, fields, wills, speaker, redmine: { every: async () => s.tickets }, ...more } as any);
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`, jar: Record<string, string> = {};
  const call = async (who: string, method: string, path: string, body?: unknown) => {
    const r = await fetch(base + path, { method, headers: { "content-type": "application/json", origin: base, ...(jar[who] ? { cookie: jar[who] } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    const c = r.headers.get("set-cookie"); if (c) jar[who] = c.split(";")[0];
    const t = await r.text(); return { status: r.status, text: t, body: t.startsWith("{") ? JSON.parse(t) : null };
  };
  await accounts.open(); accounts.agents = () => new Map([["game", 1], ["hub", 2]]) as any;
  await call("admin", "POST", "/api/signin", { name: "admin", password: "admin" }); await call("admin", "POST", "/api/password", { old: "admin", new: "a-long-one-for-tests" });
  const made = await call("admin", "POST", "/api/accounts", { name: "wren", kind: "person" });
  await call("wren", "POST", "/api/signin", { name: "wren", password: made.body.secret }); await call("wren", "POST", "/api/password", { old: made.body.secret, new: "another-long-one-here" });
  const f = (lane: string) => fields.view().find((x) => x.lanes.includes(lane))!.id;
  return { call, s, wills, asks, server, f, do: (b: any) => call("admin", "POST", "/api/will", b), ask: (b: any) => call("admin", "POST", "/api/will/ask", b) };
}

test("the CEO holds it, a member watches, a visitor sees nothing", async () => {
  const x = await site();
  try {
    assert.equal((await x.call("nobody", "GET", "/api/will")).status, 401);
    for (const b of [{ do: "call" }, { do: "settle", doubt: "W-1.1", said: "x" }]) { assert.equal((await x.call("wren", "POST", "/api/will", b)).status, 403); assert.equal((await x.call("nobody", "POST", "/api/will", b)).status, 401); }
    const id = (await x.do({ do: "call" })).body.held.id; await x.do({ do: "say", id, will: "We make guests at home." });
    for (const b of [{ do: "say", id, will: "Mine" }, { do: "plant", id }, { do: "none", id, field: x.f("game") }]) assert.equal((await x.call("wren", "POST", "/api/will", b)).status, 403);
    assert.equal((await x.call("wren", "POST", "/api/will/ask", { id, what: "promise", field: x.f("game") })).status, 403); assert.equal(x.asks.length, 0);
    const seen = await x.call("wren", "GET", "/api/will"); assert.deepEqual([seen.body.mine, seen.body.held.will, seen.body.fields.length], [false, "We make guests at home.", 0]);
    assert.equal(x.wills.open()!.who.called.length > 0, true); assert.ok(!seen.text.includes(x.wills.open()!.who.called) && !seen.text.includes('"who"'), "whose account it was is kept, and not sent");
  } finally { x.server.close(); }
});

test("a daemon promises only its own Field's tickets; a planted will grows, and nothing is planted while tickets can't be read", async () => {
  const x = await site();
  try {
    const id = (await x.do({ do: "call" })).body.held.id, on = "We make guests at home.", g = x.f("game"); await x.do({ do: "say", id, will: on });
    let v = (await x.ask({ id, what: "promise", field: g })).body; const p = v.held.pledges[0];
    assert.deepEqual([p.said, p.state, p.tickets.map((t: any) => t.id)], ["We will begin.", "offered", ["T-1"]]); assert.ok(!x.asks[0].about.includes("C-2"), "it isn't told of another Field's");
    assert.equal((await x.do({ do: "plant", id })).status, 409);
    assert.equal((await x.do({ do: "pledge", id, on, field: g, said: p.said, tickets: ["C-2"] })).status, 400);
    v = (await x.do({ do: "pledge", id, on, field: g, said: p.said, tickets: ["T-1"] })).body; assert.deepEqual([v.held.pledges[0].by, v.held.pledges[0].state], [p.by, "accepted"], "still its daemon's words");
    const kept = x.s.tickets; x.s.tickets = null; assert.equal((await x.do({ do: "plant", id })).status, 503); assert.equal((await x.call("admin", "GET", "/api/will")).body.held.growth, null, "uncounted, not none"); x.s.tickets = kept;
    v = (await x.do({ do: "plant", id })).body; assert.deepEqual([v.held, v.growing.growth.finished, v.growing.growth.stage], [null, 0, 0]);
    x.s.tickets = [T("T-1", "game", "Done", "2026-12-20T00:00:00Z")]; assert.equal((await x.call("wren", "GET", "/api/will")).body.growing.growth.stage, 4);
  } finally { x.server.close(); }
});

test("an answer that comes back after the will changed is not kept; a question the site doesn't know is refused", async () => {
  const x = await site();
  try {
    const id = (await x.do({ do: "call" })).body.held.id, g = x.f("game"); assert.equal((await x.ask({ id, what: "doubt", field: g })).status, 409, "no will yet"); await x.do({ do: "say", id, will: "One." });
    x.s.answer = async () => { await x.do({ do: "say", id, will: "Two." }); return "It is too much."; };
    const late = await x.ask({ id, what: "doubt", field: g }); assert.equal(late.status, 409); assert.equal(x.wills.open()!.doubts.length, 0);
    x.s.answer = async () => { await x.do({ do: "pledge", id, on: "Two.", field: g, said: "By hand.", tickets: [] }); return "We will be late."; };
    assert.equal((await x.ask({ id, what: "promise", field: g })).status, 409); assert.deepEqual(x.wills.open()!.pledges.map((p) => [p.said, p.state]), [["By hand.", "accepted"]], "the CEO's stands");
    x.s.answer = async () => { await x.do({ do: "none", id, field: g }); return "No doubts."; };
    assert.equal((await x.ask({ id, what: "doubt", field: x.f("hub") })).status, 409, "it was told of a promise since dropped");
    for (const what of ["constructor", "__proto__", "", null]) assert.equal((await x.ask({ id, what, field: g })).status, 400);
    x.s.answer = async () => "No doubts."; const v = (await x.ask({ id, what: "doubt", field: g })).body; assert.equal(v.held.asked[g].doubt, false); assert.equal(v.held.doubts.length, 0);
    x.s.answer = async () => { throw new Error("asleep"); }; assert.equal((await x.ask({ id, what: "doubt", field: x.f("hub") })).status, 503); assert.equal(x.wills.open()!.asked[x.f("hub")], undefined, "one that didn't answer was not heard");
    x.s.answer = async () => "We welcome all."; assert.equal((await x.ask({ id, what: "words" })).status, 200); const two = (await x.ask({ id, what: "words" })).body; assert.equal(new Set(two.held.offers.map((o: any) => o.lane)).size, 2); assert.equal((await x.ask({ id, what: "words" })).status, 409);
  } finally { x.server.close(); }
});

test("the room over HTTP: a member hears only what was heard, and only the CEO speaks", async () => {
  const wrote: any[] = []; let answer = async () => true; const x = await site({ later: { newest: async () => 7, write: async (...a: any[]) => { wrote.push(a); return answer(); } } });
  try {
    const id = (await x.do({ do: "call" })).body.held.id, g = x.f("game"), h = x.f("hub"); assert.equal((await x.ask({ id, what: "hand", field: g })).status, 409, "nothing said yet");
    for (const b of [{ do: "tell", id, said: "Hi." }, { do: "slides", id, lane: "game" }, { do: "hear", id, hand: "x" }, { do: "later", id, hand: "x" }, { do: "guests", id, read: true }]) { assert.equal((await x.call("wren", "POST", "/api/will", b)).status, 403); assert.equal((await x.call("nobody", "POST", "/api/will", b)).status, 401); }
    assert.equal((await x.do({ do: "tell", id, said: "We go north." })).status, 200); x.s.answer = async () => "WHY-NORTH?"; let v = (await x.ask({ id, what: "hand", field: g })).body; const a = v.held.room.hands[0]; assert.deepEqual([a.state, a.said, a.sprite], ["up", "", 1]);
    assert.ok(!(await x.call("wren", "GET", "/api/will")).text.includes("WHY-NORTH")); assert.equal((await x.call("wren", "POST", "/api/will/voice", { id, hand: a.id })).status, 404, "nor its voice");
    v = (await x.do({ do: "hear", id, hand: a.id })).body; assert.equal(v.held.room.hands[0].said, "WHY-NORTH?"); assert.equal((await x.call("wren", "POST", "/api/will/voice", { id, hand: a.id })).body.text, "WHY-NORTH?");
    x.s.answer = async (q: any) => { assert.match(q.about, /WHY-NORTH/); assert.equal(q.ask, "It is colder."); return "I see now."; }; v = (await x.ask({ id, what: "answer", hand: a.id, said: "It is colder." })).body; assert.deepEqual(v.held.room.hands[0].rounds, [{ said: "It is colder.", answer: "I see now." }]);
    x.s.answer = async () => "Later, please."; v = (await x.ask({ id, what: "hand", field: h })).body; const b = v.held.room.hands[1]; let go!: (x: boolean) => void; answer = () => new Promise((r) => (go = r));
    const one = x.do({ do: "later", id, hand: b.id }); while (!wrote.length) await new Promise((r) => setTimeout(r, 5)); assert.equal((await x.do({ do: "later", id, hand: b.id })).status, 409, "pressed twice, one letter"); assert.equal((await x.do({ do: "hear", id, hand: b.id })).status, 409, "nor heard while its letter is on its way"); assert.equal((await x.do({ do: "plant", id })).status, 409, "nor planted"); go(true); v = (await one).body;
    assert.deepEqual([v.wrote, v.held.room.hands[1].state, v.held.room.hands[1].said, wrote.length], [true, "later", "", 1]); assert.match(wrote[0][0], /^\w+=/); assert.deepEqual(wrote[0].slice(1), ["hub", "We go north.", "Later, please.", 7]);
    for (const lane of ["nope", "__proto__", null]) assert.equal((await x.do({ do: "slides", id, lane })).status, 400); v = (await x.do({ do: "slides", id, lane: "game" })).body; assert.equal(v.held.room.show.slides.length, 3);
    assert.equal((await x.call("wren", "POST", "/api/will/voice", { id, slide: 0 })).status, 404); x.s.answer = async () => "Good news."; v = (await x.ask({ id, what: "slide", slide: 0 })).body; assert.equal(v.held.room.show.slides[0].said, "Good news."); assert.equal((await x.call("wren", "POST", "/api/will/voice", { id, slide: 0 })).status, 200);
  } finally { x.server.close(); }
});

test("a hand is asked of a Field with no will said yet, and four up stops the asking before a daemon is", async () => {
  const x = await site();
  try {
    const id = (await x.do({ do: "call" })).body.held.id, g = x.f("game"); await x.do({ do: "tell", id, said: "One." }); x.s.answer = async () => "No hand."; let v = (await x.ask({ id, what: "hand", field: g })).body; assert.deepEqual([v.held.room.hands.length, v.held.room.said[0].heard], [0, [g]]);
    for (let i = 0; i < 4; i++) x.wills.room(id, (r) => { r.hands.push({ lane: "a", by: "A", id: `z${i}`, field: `z${i}`, to: 0, said: "x", at: "x", state: "up", rounds: [] }); }); const n = x.asks.length; assert.equal((await x.ask({ id, what: "hand", field: x.f("hub") })).status, 409); assert.equal(x.asks.length, n);
  } finally { x.server.close(); }
});

test("the microphone: an admin's alone, a recording and nothing else, and one too long is refused", async () => {
  const got: any[] = [], x = await site({ hears: async (...a: any[]) => { got.push(a); if (a[0] === "AAAA") throw new Error("asleep"); return "  We go\n north. "; } }), hear = (who: string, b: any) => x.call(who, "POST", "/api/will/hear", b);
  try {
    assert.equal((await hear("wren", { audioBase64: "QUJD", audioMime: "audio/webm" })).status, 403); assert.equal((await hear("nobody", { audioBase64: "QUJD", audioMime: "audio/webm" })).status, 401);
    for (const b of [{}, { audioBase64: "QUJD", audioMime: "text/html" }, { audioBase64: "a b", audioMime: "audio/webm" }, { audioBase64: 5, audioMime: "audio/webm" }]) assert.equal((await hear("admin", b)).status, 400);
    assert.equal(got.length, 0); assert.equal((await hear("admin", { audioBase64: "QUJD".repeat(100_000), audioMime: "audio/webm;codecs=opus" })).body.words, "We go north."); assert.equal(got[0][1], "audio/webm");
    assert.equal((await hear("admin", { audioBase64: "AAAA", audioMime: "audio/mp4" })).status, 503); assert.equal((await hear("admin", { audioBase64: "QUJD".repeat(900_000), audioMime: "audio/mp4" })).status, 413); assert.equal((await hear("wren", { audioBase64: "QUJD".repeat(10_000), audioMime: "audio/mp4" })).status, 413, "a member sends no more than anywhere else");
  } finally { x.server.close(); }
});

test("a guest: noise until its caller opens it, then the will alone; nothing with CEREMONIES shut, and nothing to press", async () => {
  const guests = new Guest(null); guests.set({ on: true }); const x = await site({ guest: guests });
  try {
    await x.call("admin", "POST", "/api/guest", { on: true }); const made = await x.call("guest", "POST", "/api/signin", { name: "guest", password: "guest" }); assert.equal(made.status, 200, made.text);
    const see = () => x.call("guest", "GET", "/api/will"); assert.deepEqual((await see()).body, { guest: true, growing: null, past: [], locked: false });
    const id = (await x.do({ do: "call" })).body.held.id, on = "We make guests at home."; await x.do({ do: "tell", id, said: "ROOM-WORDS" }); await x.do({ do: "say", id, will: on }); assert.deepEqual((await see()).body, { guest: true, growing: null, past: [], locked: true });
    await x.do({ do: "pledge", id, on, field: x.f("game"), said: "We will begin.", tickets: ["T-1"] }); x.s.answer = async () => "DOUBT-WORDS"; await x.ask({ id, what: "doubt", field: x.f("hub") }); assert.equal((await x.do({ do: "guests", id, read: true })).status, 409, "not while it is held"); await x.do({ do: "plant", id });
    assert.ok(!(await see()).text.includes("guests at home")); const mine = await x.do({ do: "guests", id, read: true }); assert.equal(mine.status, 200, mine.text); const g = await see(); assert.deepEqual([g.body.growing.will, g.body.growing.promises[0].tickets[0].id, g.body.locked], [on, "T-1", false]);
    for (const w of ["DOUBT", "ROOM-WORDS", "doubt", "asked", '"room"', '"by":"admin"']) assert.ok(!g.text.includes(w), w); for (const p of ["/api/will", "/api/will/ask", "/api/will/voice", "/api/will/hear"]) assert.notEqual((await x.call("guest", "POST", p, { id, do: "guests", read: false })).status, 200);
    assert.equal((await x.call("guest", "GET", "/api/will/voice")).status >= 400, true); guests.set({ areas: ["dials"] }); assert.equal((await see()).status, 401);
  } finally { x.server.close(); }
});

test("THE FEELING: a hand heard moves its daemon once, and the planting moves every daemon there, whatever it doubted", async () => {
  const felt: any[] = [], x = await site({ feels: (lanes: string[], kind: string) => felt.push([kind, ...[...lanes].sort()]) });
  try {
    x.s.answer = async () => "I would like that."; const id = (await x.do({ do: "call" })).body.held.id, g = x.f("game"), h = x.f("hub");
    const up = async (field: string) => { await x.do({ do: "tell", id, said: "What do you think?" }); return (await x.ask({ id, what: "hand", field })).body.held.room.hands.at(-1).id; };
    const one = await up(g); assert.deepEqual(felt, [], "raising it is not being heard");
    assert.equal((await x.call("wren", "POST", "/api/will", { do: "hear", id, hand: one })).status, 403); assert.deepEqual(felt, []);
    const both = await Promise.all([1, 2].map(() => x.do({ do: "hear", id, hand: one }))); assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]); assert.deepEqual(felt, [["will-heard", "game"]], "two tabs, felt once");
    await x.do({ do: "down", id, hand: one }); await x.do({ do: "hear", id, hand: await up(g) }); assert.equal(felt.length, 1, "once a meeting");
    assert.equal((await x.do({ do: "plant", id })).status, 409); assert.equal(felt.length, 1, "nothing planted, nothing felt");
    await x.do({ do: "say", id, will: "We make guests at home." }); await x.ask({ id, what: "doubt", field: h }); for (const f of [g, h]) await x.do({ do: "none", id, field: f });
    assert.equal(x.wills.open()!.doubts.length, 1); assert.equal((await x.do({ do: "plant", id })).status, 200);
    const [kind, ...lanes] = felt[1] as unknown as string[]; assert.equal(kind, "will-planted"); assert.ok(lanes.includes("game") && lanes.includes("hub")); assert.equal(new Set(lanes).size, lanes.length);
    await x.do({ do: "plant", id }); assert.equal(felt.length, 2);
  } finally { x.server.close(); }
});

test("THE ACCORD: a member is sent each Field's note, through a doubt, a settling and a harvest; a guest is sent nothing of it", async () => {
  const guests = new Guest(null); guests.set({ on: true }); const x = await site({ guest: guests });
  try {
    await x.call("admin", "POST", "/api/guest", { on: true }); await x.call("guest", "POST", "/api/signin", { name: "guest", password: "guest" });
    const id = (await x.do({ do: "call" })).body.held.id, on = "We make guests at home."; await x.do({ do: "say", id, will: on });
    const see = async () => (await x.call("wren", "GET", "/api/will")).body, game = x.f("game");
    assert.equal((await see()).held.accord.words, "Worlds, Companions and Platform have made no promise.");
    await x.do({ do: "pledge", id, on, field: game, said: "We will begin.", tickets: ["T-1"] }); x.s.answer = async () => "It is too soon."; await x.ask({ id, what: "doubt", field: game });
    let v = await see(); assert.deepEqual(v.held.accord.notes[0], { field: game, name: "Worlds", midi: 62, colour: 0, lean: true, state: "doubts", stage: 2 });
    await x.do({ do: "plant", id }); await x.do({ do: "guests", id, read: true }); assert.equal((await see()).growing.accord.notes[0].midi, 62);
    const doubted = await x.call("guest", "GET", "/api/will"); assert.equal(doubted.body.growing.will, on); for (const w of ["accord", "lean", "midi", "colour", "flowers"]) assert.ok(!doubted.text.includes(w), w);
    v = (await x.do({ do: "settle", doubt: v.held.doubts[0].id, said: "It waits." })).body; assert.equal(v.growing.accord.notes[0].midi, 60); assert.equal(v.growing.accord.words, "Worlds agrees. Companions and Platform have made no promise.");
    assert.equal((await x.call("guest", "GET", "/api/will")).text, doubted.text, "the same with and without a doubt open");
    const two = (await x.do({ do: "call" })).body.held.id; await x.do({ do: "say", id: two, will: "Another." }); await x.do({ do: "plant", id: two });
    v = await see(); assert.equal(v.past[0].accord.notes[0].midi, 60); assert.equal(v.past[0].accord.flowers, false); assert.equal(typeof v.past[0].growth.fields[game], "number");
    const kept = (await x.call("guest", "GET", "/api/will")).body.past[0]; assert.deepEqual(Object.keys(kept.growth).sort(), ["finished", "letGo", "stage", "total"], "no Field's own stage");
  } finally { x.server.close(); }
});
