// THE FEELING (E-83, part 3): how UNIFIED & ALIGNED WILL moves its daemons, and what is sent to the hub for it.
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import { test } from "node:test";
import { px, type Db } from "../src/praxis.ts";
import { postAsk, SocialClock, mindOf, type Ask, type LaneDaemon } from "../src/social_clock.ts";
import { Social } from "../src/social.ts";
import { Wills } from "../src/will.ts";
import * as room from "../src/will_room.ts";

const HOUR = 3_600_000, F = [{ id: "f1", name: "ONE" }, { id: "f2", name: "TWO" }], A = { id: "p-1", name: "wren" };
const gone = (code: string) => Object.assign(new TypeError("fetch failed"), { cause: { code } });
function made(answer: (n: number) => Response) {
  const s = { t: Date.UTC(2026, 11, 25, 17), sent: [] as any[], who: [{ lane: "game", species: 1, name: "G" }, { lane: "hub", species: 4, name: "H" }] as LaneDaemon[] };
  const ask: Ask = async (_m, p, b) => { s.sent.push({ p, ...JSON.parse(b!) }); return answer(s.sent.length); };
  const clock = new SocialClock({ social: new Social(new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "e" })), pictures: tmpdir(), zone: "UTC", now: () => s.t, seed: 1, ask, daemons: () => s.who, off: () => ({}) } as any);
  return { s, clock, later: async (ms: number) => { s.t += ms; await clock.watch(true); await new Promise((r) => setTimeout(r, 5)); } };
}
const OK = () => Response.json({ state: { nature: {}, mood: { engagement: 2, excitement: 1 } } });

test("each daemon is told once, as its own species, when it happened, and never why", async () => {
  const x = made(OK), at = x.s.t; await x.clock.feel(["game", "hub", "game", "nobody"], "will-planted");
  assert.deepEqual(x.s.sent, [{ p: "/api/mind/lane/game", species: 1, events: [{ kind: "will-planted", at }] }, { p: "/api/mind/lane/hub", species: 4, events: [{ kind: "will-planted", at }] }]);
  assert.equal(x.clock.lastMinds.get("game")!.mood.engagement, 2, "its face knows at once");
  await x.later(60_000); assert.equal(x.s.sent.length, 2);
});

test("tried again only when the hub never had it, as of when it happened, and let go once it would have faded", async () => {
  for (const code of ["ECONNREFUSED", "EHOSTUNREACH", "EHOSTDOWN", "ENETDOWN", "UND_ERR_CONNECT_TIMEOUT"]) {
    let up = false; const x = made(() => { if (!up) throw gone(code); return OK(); }), at = x.s.t;
    await x.clock.feel(["game", "hub"], "will-planted"); assert.equal(x.s.sent.length, 1, "a hub that is away is asked once, not once each");
    await x.later(HOUR); up = true; x.s.sent.length = 0; await x.later(HOUR); assert.deepEqual(x.s.sent.map((q) => [q.p.slice(15), q.events[0].at]), [["game", at], ["hub", at]], code);
    x.s.sent.length = 0; await x.later(60_000); assert.equal(x.s.sent.length, 0);
  }
  const old = made(() => { throw gone("ECONNREFUSED"); }); await old.clock.feel(["game"], "will-heard"); await old.later(4 * HOUR); const n = old.s.sent.length; await old.later(60_000); assert.equal(old.s.sent.length, n); assert.equal(n, 1);
  for (const lost of [() => { throw new DOMException("late", "TimeoutError"); }, () => { throw gone("ECONNRESET"); }, () => new Response("{}", { status: 500 }), () => new Response("not json")]) {
    const x = made(lost as any); await x.clock.feel(["game"], "will-heard"); await x.later(60_000); assert.equal(x.s.sent.length, 1, "it may have been felt, so it is not sent twice");
  }
});

test("one that comes while another is being told is told too; with no hub nothing is kept", async () => {
  const x = made(OK); await Promise.all([x.clock.feel(["game"], "will-heard"), x.clock.feel(["hub"], "will-heard")]); assert.deepEqual(x.s.sent.map((q) => q.species), [1, 4]);
  const none = new SocialClock({ social: {} as any, pictures: tmpdir(), zone: "UTC", now: () => 0, seed: 1, ask: null, daemons: () => [{ lane: "game", species: 1, name: "G" }], off: () => ({}) } as any); await none.feel(["game"], "will-heard");
  const bad = made(OK); (bad.clock as any).o.daemons = () => { throw new Error("x"); }; await bad.clock.feel(["game"], "will-heard");
});

test("a mood with no why adds nothing to what a daemon is asked to post", () => {
  const m = mindOf({ mood: { engagement: 4 }, causes: [{ kind: "will-heard", why: "", axis: "engagement" }] }), o = { topic: "tea", mark: null, aboutName: null, picture: false, place: null }, d = { lane: "game", species: 1, name: "G" };
  assert.ok(!/Lately|will/i.test(postAsk(d, m, o).about)); assert.match(postAsk(d, mindOf({ causes: [{ kind: "won", why: "a win", axis: "glad" }, { kind: "will-heard", why: "", axis: "engagement" }] }), o).about, /Lately: a win\./);
});

test("a daemon's first hand heard in a meeting counts, and no other; one put off does not", () => {
  const w = new Wills(), id = w.call(A, F).id, v = (lane: string) => ({ lane, by: lane }), hands = () => w.open()!.room.hands;
  const up = (field: string, lane: string) => { w.room(id, (r, _m, at) => { room.tell(r, "Hello.", at); room.raise(r, `h${r.hands.length + 1}`, field, r.said.length - 1, v(lane), "I think so.", at); }); return hands().at(-1)!.id; };
  const hear = (h: string) => w.room(id, (r) => { room.hear(r, h); return room.firstHeard(r, h); }), end = (h: string) => w.room(id, (r) => room.down(r, h));
  const off = up("f1", "game"); w.room(id, (r) => room.later(r, off));
  const one = up("f1", "game"); assert.equal(hear(one), "game", "the one put off was not heard"); assert.throws(() => hear(one), /not up/); end(one);
  const two = up("f1", "game"); assert.equal(hear(two), null); const three = up("f2", "hub"); assert.equal(hear(three), "hub");
});
