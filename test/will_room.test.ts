// THE ROOM (E-83, part 2): slides, what is said, hands, LATER and what a guest is given, with no site.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { Ticket } from "../src/redmine.ts";
import { Speaker } from "../src/speak.ts";
import { accepting, agreed, guestWill, heard, told, Wills } from "../src/will.ts";
import { laterBy, SUBJECT } from "../src/will_later.ts";
import * as room from "../src/will_room.ts";

const ticket = (id: string, more = {}): Ticket => ({ id, project: "daemons", title: `About ${id}`, status: "Backlog", lane: "game", order: null, updated: "2026-12-01T00:00:00Z", closed: null, ...more });
const F = [1, 2, 3, 4, 5].map((n) => ({ id: `f${n}`, name: `Field ${n}` })), WREN = { id: "p-1", name: "wren" }, PIP = { id: "p-2", name: "pip" }, V = (n: number) => ({ lane: `l${n}`, by: `D${n}` });
const no = (f: () => unknown, status: number, words: RegExp) => assert.throws(f, (e: any) => e.status === status && words.test(e.message));
const begun = () => { const w = new Wills(), id = w.call(WREN, F).id; return { w, id, up: (n: number, text: string | null = "But why?", to = 0) => w.room(id, (r, m, at) => room.raise(r, `h${m.room.hands.length + 1}`, `f${n}`, to, V(n), text, at)) }; };
const TOLD = (w: Wills, id: string, t = "Hello.") => w.room(id, (r, _m, at) => room.tell(r, t, at));

test("four hands at most, one a Field; a Field that keeps its hand down is known to have answered", () => {
  const { w, id, up } = begun(); no(() => up(1), 409, /Say something/); TOLD(w, id);
  up(1); no(() => up(1), 409, /up already/); up(2, null); up(3); up(4); assert.deepEqual(w.open()!.room.said[0].heard, ["f1", "f2", "f3", "f4"]);
  up(2, "I do now."); no(() => up(5), 409, /Four hands/); assert.equal(w.open()!.room.hands.length, 4); assert.ok(!w.open()!.room.said[0].heard.includes("f5"), "it was not heard, so it is asked again");
  w.room(id, (r) => room.hear(r, "h1")); no(() => up(5), 409, /Four hands/); w.room(id, (r) => room.down(r, "h1")); up(5);
});

test("a hand is answered twice at most, one answer at a time, and only while it is being heard", () => {
  const { w, id, up } = begun(); TOLD(w, id); up(1); const say = (n: number, a = "I see.") => w.room(id, (r) => room.round(r, "h1", n, "Because.", a));
  no(() => say(0), 409, /not being heard/); no(() => w.room(id, (r) => room.down(r, "h1")), 409, /not being heard/); w.room(id, (r) => room.hear(r, "h1")); no(() => w.room(id, (r) => room.hear(r, "h1")), 409, /not up/); no(() => w.room(id, (r) => room.later(r, "h1")), 409, /not up/);
  say(0); no(() => say(0), 409, /answered already/); assert.equal(w.open()!.room.hands[0].state, "open"); say(1); assert.equal(w.open()!.room.hands[0].state, "down"); no(() => say(2), 409, /not being heard/); no(() => w.room(id, (r) => room.hear(r, "__proto__")), 404, /No such hand/);
});

test("the slides are made from the tickets alone, and words for old slides are not put on new ones", () => {
  const now = new Date("2026-12-24T00:00:00Z"), T = [ticket("T-1", { status: "Done", closed: "2026-12-20T00:00:00Z" }), ticket("T-2", { status: "Done", closed: "2026-01-01T00:00:00Z" }), ticket("T-3", { status: "Cancelled", closed: "2026-12-21T00:00:00Z" }), ticket("C-4", { status: "In progress", project: "companion" })];
  const s = room.slidesOf(T, null, now); assert.deepEqual(s.map((x) => x.points), [["T-1: About T-1"], ["C-4: About C-4"], ["DAEMONS: 1 finished, 0 open", "COMPANION: 0 finished, 1 open"]]);
  assert.deepEqual(room.slidesOf(T, "2026-12-22T00:00:00Z", now)[0].points, ["Nothing finished yet."]); assert.ok(room.slidesOf([], null, now).every((x) => x.points.length === 1));
  const { w, id } = begun(), make = (made: string) => w.room(id, (r) => { r.show = { ...V(1), made, slides: s }; }); make("one"); w.room(id, (r) => room.present(r, "one", 0, "We finished it.")); assert.equal(w.open()!.room.show!.slides[0].said, "We finished it.");
  make("two"); no(() => w.room(id, (r) => room.present(r, "one", 0, "Late.")), 409, /made again/); for (const k of [3, -1, NaN]) no(() => w.room(id, (r) => room.present(r, "two", k, "x")), 409, /made again/);
});

test("only 'No hand' is none; the daemon asked is told what was said and how many hands are up, and never their words", () => {
  for (const t of ["No hand.", "“no hands”", "No hand from Field 1."]) assert.equal(heard.hand(t, "Field 1"), null, t);
  for (const t of ["No hand can fix this.", "No hand. But it worries me.", "No hand from Field 2."]) assert.equal(heard.hand(t, "Field 1"), t);
  const { w, id, up } = begun(); TOLD(w, id, "We go north."); up(2, "A private worry."); const q = told.hand(V(1), "Field 1", w.open()!, []);
  assert.match(q.ask, /We go north/); assert.match(q.how, /1 hand is up already, from D2/); assert.ok(!JSON.stringify(q).includes("private worry")); w.room(id, (r) => room.hear(r, "h1")); assert.match(told.hand(V(1), "Field 1", w.open()!, []).about, /private worry/, "heard by everyone now");
});

test("a record part 1 kept opens with an empty room, and one with a broken room is never written over", () => {
  const dir = mkdtempSync(join(tmpdir(), "room-")), file = join(dir, "will.json"), w = new Wills(file), id = w.call(WREN, F).id; TOLD(w, id); assert.equal(new Wills(file).open()!.room.said.length, 1);
  const v = JSON.parse(readFileSync(file, "utf8")); delete v.meetings[0].room; delete v.meetings[0].open; writeFileSync(file, JSON.stringify(v)); const old = new Wills(file); assert.deepEqual([old.broken, old.open()!.room], [false, room.empty()]);
  v.meetings[0].room = { show: null, said: [], hands: [{ id: 1 }] }; writeFileSync(file, JSON.stringify(v)); const bad = new Wills(file); assert.equal(bad.broken, true); assert.throws(() => bad.call(WREN, F)); assert.equal(readFileSync(file, "utf8"), JSON.stringify(v));
});

test("a Field asked again keeps its mark while its own doubt is open", () => {
  const { w, id } = begun(); w.say(WREN, id, "One."); const ask = (d: string | null) => w.answered(id, "One.", "f1", V(1), d, agreed(w.open()!)); ask("Too much."); ask(null); assert.equal(w.open()!.asked.f1.doubt, true);
  w.settle(WREN, w.open()!.doubts[0].id, "We will do less."); ask(null); assert.equal(w.open()!.asked.f1.doubt, false);
});

test("a guest is given a planted will its caller opened, and nothing of the doubts, the room, a person's name or a refused word", () => {
  const { w, id, up } = begun(), T = [ticket("T-1"), ticket("T-2", { title: "The hidden thing" })], ok = (t: string) => (/hidden/.test(t) ? "It is private." : null); TOLD(w, id, "SAID-IN-ROOM"); up(1, "HAND-WORDS"); w.say(WREN, id, "We welcome all.");
  w.pledge(id, "We welcome all.", "f1", V(1), "We will greet.", ["T-1", "T-2"], T, WREN); w.pledge(id, "We welcome all.", "f2", { lane: "", by: "wren" }, "By hand.", [], T, WREN); w.pledge(id, "We welcome all.", "f3", V(3), "We will do a hidden thing.", [], T, WREN); w.none(WREN, id, "f4");
  w.answered(id, "We welcome all.", "f5", V(5), "DOUBT-WORDS", agreed(w.open()!)); no(() => w.guests(WREN, id, true, ok), 409, /Plant it first/); w.plant(WREN, id, T); assert.equal(guestWill(w.growing()!, T, ok), null);
  no(() => w.guests(PIP, id, true, ok), 403, /Only wren/); no(() => w.guests(WREN, id, true, () => "It names somebody."), 409, /names somebody/); w.guests(WREN, id, true, ok); const g = guestWill(w.growing()!, T, ok)!, all = JSON.stringify(g);
  assert.deepEqual(g.promises.map((p) => [p.field, p.by, p.tickets.map((t) => t.id)]), [["Field 1", "D1", ["T-1"]], ["Field 2", "A member", []]]); assert.equal(g.more, true);
  for (const s of ["DOUBT-WORDS", "HAND-WORDS", "SAID-IN-ROOM", "hidden", "wren", "p-1", "doubt", "asked", "Field 4", "Field 5"]) assert.ok(!all.includes(s), s);
  assert.equal(guestWill(w.growing()!, T, () => "x"), null, "checked at each look"); w.guests(PIP, id, false, ok); assert.equal(guestWill(w.growing()!, T, ok), null, "any admin shuts it");
});

test("words are voiced once for everyone who plays them; a meeting's own count is not everyone's", async () => {
  let voiced = 0, t = 0; const s = new Speaker({ now: () => t, ask: async (_m: string, p: string) => { if (p.endsWith("speak")) voiced++; return new Response(JSON.stringify(p.endsWith("speak") ? { audioBase64: "AAAA" } : { answer: "Yes." })); } } as any);
  const a = s.read({ species: 4, text: "Hello.", client: "a" }); await new Promise((r) => setTimeout(r, 10)); const b = s.read({ species: 4, text: "Hello.", client: "b" }); assert.deepEqual([b.id, b.voice, voiced], [a.id, "ready", 1]);
  const q = { daemon: { species: 1, name: "X" }, how: "", about: "", ask: "?", history: [], voice: false, client: "c" }; for (let i = 0; i < 45; i++) await s.answer({ ...q, most: 80 }); assert.equal((await s.answer({ ...q, client: "other" })).text, "Yes."); t += 1;
});

test("LATER: the CEO's letter goes with their own cookie, its daemon answers with its own key, and a letter whose answer was lost is never sent twice", async () => {
  const seen: any[] = [], box: any[] = [{ id: 5, to: "hub", subject: "Hi", body: "x" }]; let mode = "ok"; const server = createServer((req, res) => { let b = ""; req.on("data", (c) => (b += c)).on("end", () => {
    const v = b ? JSON.parse(b) : { do: "look" }, view = () => res.end(JSON.stringify({ sent: box })), no = () => res.writeHead(500).end("{}"); seen.push({ ...v, cookie: req.headers.cookie, key: req.headers["x-redmine-key"] });
    if (mode === "shut") return no(); if (v.do === "reply") return mode === "noreply" ? no() : res.end(JSON.stringify({ id: 10 })); if (v.do === "send") { if (mode === "refused") return no(); box.push({ id: box.length + 5, to: v.to, subject: v.subject, body: v.body }); if (mode === "lost" || mode === "blind") { if (mode === "blind") mode = "shut"; req.socket.destroy(); return; } } view(); }); });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r())); const sends = () => seen.filter((x) => x.do === "send").length;
  try {
    const later = laterBy(`http://127.0.0.1:${(server.address() as AddressInfo).port}`, { game: "k-game" }), put = async (lane = "game", about = "We go north.", after?: number) => later.write("s=1", lane, about, "But why?", after ?? await later.newest("s=1"));
    assert.equal(await put(), true); const s = seen.find((x) => x.do === "send"), r = seen.find((x) => x.do === "reply"); assert.deepEqual([s.cookie, s.key, s.to, s.subject, /We go north/.test(s.body)], ["s=1", undefined, "game", SUBJECT, true]); assert.deepEqual([r.key, r.cookie, r.id, r.body], ["k-game", undefined, 6, "But why?"]);
    assert.equal(await put(), true); assert.equal(sends(), 2, "the same words at another meeting are another letter"); assert.equal(seen.at(-1).id, 7);
    mode = "lost"; assert.equal(await put(), true); assert.equal(sends(), 3, "found, though its answer was lost"); mode = "blind"; const after = Math.max(...box.map((l) => l.id)); await assert.rejects(put("game", "We go north.", after), (e: any) => e.status === 502 && /never sends it twice/.test(e.message)); assert.equal(sends(), 4);
    await assert.rejects(put("game", "We go north.", after), /isn't answering/); mode = "ok"; assert.equal(await put("game", "We go north.", after), true); assert.equal(sends(), 4, "pressed again, it is found"); assert.equal(seen.at(-1).id, 9);
    assert.equal(await put("art"), false, "no key: it has the letter"); mode = "noreply"; assert.equal(await put(), false); mode = "refused"; await assert.rejects(put(), (e: any) => e.status === 502); mode = "shut"; await assert.rejects(later.newest("s=1"), (e: any) => e.status === 502);
  } finally { server.close(); }
});

test("a guest is given only the opener's own words and the daemons', and never how much is kept back", () => {
  const T = [ticket("T-1"), ticket("T-2", { title: "A hidden thing", status: "Done", closed: "2026-12-20T00:00:00Z" })], ok = (t: string) => (/hidden/.test(t) ? "It is private." : null), A = { id: "p-1", name: "wren" }, B = { id: "p-2", name: "pip" };
  const held = (sayer: typeof A, more: (w: Wills, id: string) => void) => { const w = new Wills(), id = w.call(A, F).id; w.say(sayer, id, "One."); more(w, id); w.plant(A, id, T); return { w, id }; };
  const rest = (w: Wills, id: string) => { for (const f of F) if (!w.open()!.pledges.some((p) => p.field === f.id)) w.none(A, id, f.id); };
  const other = held(B, rest); for (const x of [A, B]) no(() => other.w.guests(x, other.id, true, ok), 403, /Only wren|theirs to open/); assert.equal(guestWill({ ...other.w.growing()!, open: { who: "p-1", at: "x" } }, T, ok), null, "nor from an older record");
  const m = held(A, (w, id) => { w.pledge(id, "One.", "f1", V(1), "We will greet.", ["T-1", "T-2"], T, B); w.pledge(id, "One.", "f2", { lane: "", by: "pip" }, "B-WROTE", [], T, B); w.pledge(id, "One.", "f3", { lane: "", by: "wren" }, "A wrote.", [], T, A); rest(w, id); });
  m.w.guests(A, m.id, true, ok); const g = guestWill(m.w.growing()!, T, ok)!; assert.deepEqual(g.promises.map((p) => p.said), ["We will greet.", "A wrote."]); assert.equal(g.more, true); assert.deepEqual(Object.keys(g.growth!), ["stage"]); assert.ok(!/B-WROTE|W-\d/.test(JSON.stringify(g)));
  const w = m.w, next = w.call(A, F).id; w.say(A, next, "Two."); for (const f of F) w.none(A, next, f.id); w.plant(A, next, T); assert.deepEqual(Object.keys(guestWill(w.list().find((x) => x.id === m.id)!, T, ok)!.growth!), ["stage"], "harvested too");
  const whole = held(A, (w, id) => { w.pledge(id, "One.", "f1", V(1), "We will greet.", ["T-1"], T, A); rest(w, id); }); whole.w.guests(A, whole.id, true, ok); assert.equal((guestWill(whole.w.growing()!, T, ok)!.growth as any).total, 1);
});

test("a promise another person accepts stays its writer's only in its own words; any change is the accepter's, and never opens as the writer's", () => {
  const T = [ticket("T-1")], ok = () => null, A = { id: "p-1", name: "wren" }, B = { id: "p-2", name: "pip" };
  const take = (w: Wills, id: string, field: string, said: string, by: typeof A) => { const a = accepting(w.open(), field, said, by); w.pledge(id, "One.", field, a.voice, said, [], T, a.from); };
  const meet = (more: (w: Wills, id: string) => void) => { const w = new Wills(), id = w.call(A, F).id; w.say(A, id, "One."); more(w, id); for (const f of F) if (!w.open()!.pledges.some((p) => p.field === f.id)) w.none(A, id, f.id); w.plant(A, id, T); w.guests(A, id, true, ok); return guestWill(w.growing()!, T, ok)!.promises.map((p) => p.said); };
  assert.deepEqual(meet((w, id) => { take(w, id, "f1", "A wrote.", A); take(w, id, "f1", "B-REWROTE", B); }), [], "B's words, though A opens it");
  assert.deepEqual(meet((w, id) => { take(w, id, "f1", "A wrote.", A); take(w, id, "f1", "  A   wrote. ", B); }), ["A wrote."], "the same words, spaced otherwise, stay A's");
  assert.deepEqual(meet((w, id) => { take(w, id, "f1", "A wrote.", B); take(w, id, "f1", "A wrote.", A); }), [], "B's words A accepted unchanged stay B's");
  const d = new Wills(), id = d.call(A, F).id; d.say(A, id, "One."); d.pledge(id, "One.", "f1", V(1), "We will greet.", [], T, { was: "null" });
  assert.deepEqual(accepting(d.open(), "f1", "We will greet.", B), { voice: V(1), from: B }, "a daemon's words, accepted, are the daemon's voice and the accepter's act");
});
