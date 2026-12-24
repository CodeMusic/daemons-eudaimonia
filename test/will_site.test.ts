// UNIFIED & ALIGNED WILL over HTTP (E-83): who may hold it and who may watch, what a daemon is asked, and what comes back late.
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { test } from "node:test";
import { Accounts } from "../src/accounts.ts";
import { Fields } from "../src/company.ts";
import { makeServer } from "../src/server.ts";
import { Speaker } from "../src/speak.ts";
import { Wills } from "../src/will.ts";

const T = (id: string, lane: string, status = "Backlog", closed: string | null = null) => ({ id, project: "daemons", title: `About ${id}`, status, lane, order: null, updated: "2026-12-01T00:00:00Z", closed });
async function site() {
  const accounts = new Accounts(null, 1 << 10), wills = new Wills(), fields = new Fields(), asks: any[] = [], s = { tickets: [T("T-1", "game"), T("C-2", "hub")] as any[] | null, answer: async (_q: any): Promise<string> => "We will begin. T-1, C-2" };
  const speaker = new Speaker({ ask: async (_m: string, _p: string, b: string) => { const q = JSON.parse(b); asks.push(q); return new Response(JSON.stringify({ answer: await s.answer(q) }), { status: 200 }); } } as any);
  const avatars = { daemon: (id: number) => ({ id, name: `D${id}` }), list: () => [], has: () => true } as any;
  const server = makeServer({ accounts, avatars, web: join(import.meta.dirname, "..", "web"), engine: "t", log: () => {}, fields, wills, speaker, redmine: { every: async () => s.tickets } } as any);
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
