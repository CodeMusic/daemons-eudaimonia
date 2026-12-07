// E-66, T-785: the rules of a room (src/play.ts), with no network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { type Act, CODE, DECKS, hand, type Kind, newCode, offered, Room } from "../src/play.ts";
import { theme } from "../src/play_theme.ts";

const D = DECKS["Extended Fibonacci"], NOW = new Date(2026, 11, 7, 12).getTime();

function room(kind: Kind, o: Act = {}, names = ["Ana", "Ben", "Cy"]) {
  const r = Room.make(kind, "owner", o, NOW);
  const ids = names.map((n, i) => r.join(n, "p" + i, NOW).id), all = new Set(ids);
  const act = (who: number, a: Act) => r.act(ids[who], a, all, NOW);
  const view = (who: number) => r.view(ids[who], all, NOW);
  return { r, ids, all, act, view };
}
const refused = (f: () => unknown, status?: number) => assert.throws(f, (e: any) => (!status || e.status === status));

test("every hand, best first", () => {
  const is = (votes: string[], want: string | null, streak = 0) => assert.equal(hand(votes, D, streak), want, votes.join());
  is(["5", "5", "5"], "everyone");
  is(["5", "5", "5"], "everyone", 1);
  is(["5", "5", "5"], "turkey", 2);
  is(["5", "5", "5", "5", "5"], "everyone");
  is(["5", "5", "5", "☕"], "three");            // not everyone: one is at the coffee
  is(["5", "5"], "pair");
  is(["5", "5", "5", "5", "8"], "four");
  is(["5", "5", "5", "8", "8"], "house");
  is(["5", "5", "5", "8", "8", "8"], "house");
  is(["3", "8", "5", "13"], "straight");
  is(["3", "8", "5"], "longshot");              // too short for a straight
  is(["3", "8", "5", "20"], "longshot");        // a gap
  is(["5", "5", "5", "8"], "three");
  is(["5", "5", "8", "8", "1"], "twopairs");
  is(["5", "5", "8", "1"], "pair");
  is(["1", "100"], "longshot");
  is(["1"], null); is(["?", "☕"], null); is([], null);
});

test("the number offered is the most picked, and on a tie the higher", () => {
  assert.equal(offered(["5", "5", "8"], D), "5");
  assert.equal(offered(["5", "8"], D), "8");
  assert.equal(offered(["½", "13", "☕", "?"], D), "13");
  assert.equal(offered(["?"], D), null);
});

test("a card is nobody else's until they are shown", () => {
  const { act, view } = room("gameplan");
  act(0, { do: "add", text: "One\n\nTwo" });
  act(0, { do: "vote", card: "13" }); act(1, { do: "vote", card: "40" });
  for (const who of [0, 1, 2]) {
    const v = view(who), others = JSON.stringify({ ...v, plan: { ...v.plan, mine: null, deck: null } });
    assert.ok(!/"(13|40)"/.test(others), others);
    assert.deepEqual(v.people.map((p) => p.voted), [true, true, false]);
  }
  refused(() => act(1, { do: "show" }), 403);
  act(0, { do: "show" });
  assert.deepEqual(view(2).people.map((p) => p.card), ["13", "40", null]);
  refused(() => act(2, { do: "vote", card: "1" }), 409);
  act(0, { do: "accept", number: "20" });
  const v = view(0).plan!;
  assert.equal(v.items[0].number, "20");
  assert.equal(v.at, v.items[1].id);
  assert.deepEqual([v.shown, v.mine], [false, null]);
  assert.match(view(0).file!, /\| One \| 20 \|/);
});

test("a turkey is three rounds' first showings in a row; voting again neither counts nor breaks", () => {
  const { act, view } = room("gameplan");
  act(0, { do: "add", text: "1\n2\n3\n4" });
  const vote = (...c: string[]) => { c.forEach((card, i) => act(i, { do: "vote", card })); act(0, { do: "show" }); return view(0).plan!.hand; };
  const next = () => act(0, { do: "accept", number: "5" });
  assert.equal(vote("5", "5", "5"), "everyone");
  act(0, { do: "again" });
  assert.equal(vote("5", "5", "8"), "pair");
  next(); assert.equal(vote("3", "3", "3"), "everyone");
  next(); assert.equal(vote("3", "3", "3"), "turkey");
  next(); assert.equal(vote("3", "3", "3"), "everyone");
});

test("cards show by themselves once everyone here has voted, and one who left does not hold them up", () => {
  const { r, ids, all, act, view } = room("gameplan", { auto: true });
  act(0, { do: "add", text: "One" });
  act(0, { do: "vote", card: "5" }); act(1, { do: "vote", card: "5" });
  assert.equal(view(0).plan!.shown, false);
  all.delete(ids[2]);
  assert.equal(r.settle(all, NOW), true);
  assert.equal(view(0).plan!.shown, true);
});

test("a deck of one's own, and not a silly one", () => {
  assert.deepEqual(room("gameplan", { deck: ["a", "b", "b", "☕"] }).view(0).plan!.deck, ["a", "b"]);
  assert.deepEqual(room("gameplan", { deck: "nope" }).view(0).plan!.deck, [...D]);
  assert.deepEqual(room("gameplan", { deck: "constructor" }).view(0).plan!.deck, [...D]);
  refused(() => room("gameplan", { deck: ["a"] }));
});

test("an entry is dots to others until the showing, the host and the file included", () => {
  const { act, view } = room("levelup");
  act(1, { do: "write", column: "start", text: "secret thing" });
  assert.equal(view(1).retro!.entries[0].text, "secret thing");
  for (const who of [0, 2]) assert.ok(!JSON.stringify(view(who)).includes("secret"));
  const id = view(1).retro!.entries[0].id;
  refused(() => act(2, { do: "action", id }), 404);      // nor by making it an action item
  act(0, { do: "phase", to: "sort" });
  assert.equal(view(2).retro!.entries[0].text, "secret thing");
  assert.ok(!JSON.stringify(view(2).retro).includes("Ben"));   // names are hidden unless chosen
  assert.ok(!view(0).file!.includes("Ben"));
});

test("names show when the host chose so, and outlast their person", () => {
  const { ids, act, view } = room("levelup", { names: true });
  act(1, { do: "write", column: "keep", text: "x" });
  act(0, { do: "phase", to: "talk" });
  act(0, { do: "remove", id: ids[1] });
  assert.equal(view(0).retro!.entries[0].by, "Ben");
});

test("hearts: three each, hidden until they are all in, then the most loved first", () => {
  const { act, view } = room("levelup");
  for (const t of ["a", "b", "c", "d"]) act(0, { do: "write", column: "start", text: t });
  act(0, { do: "phase", to: "love" });
  const id = Object.fromEntries(view(0).retro!.entries.map((e) => [e.text, e.id]));
  for (const t of ["d", "a", "b"]) act(1, { do: "love", id: id[t] });
  refused(() => act(1, { do: "love", id: id.c }));
  act(2, { do: "love", id: id.d });
  assert.ok(view(0).retro!.entries.every((e) => e.hearts === null && !e.loved));
  act(0, { do: "phase", to: "talk" });
  assert.deepEqual(view(0).retro!.entries.map((e) => [e.text, e.hearts]), [["d", 2], ["a", 1], ["b", 1], ["c", 0]]);
});

test("stacking goes one deep and never in a circle", () => {
  const { act, view } = room("levelup");
  for (const t of ["a", "b", "c"]) act(0, { do: "write", column: "start", text: t });
  act(0, { do: "phase", to: "sort" });
  const [a, b, c] = view(0).retro!.entries.map((e) => e.id), under = () => view(0).retro!.entries.map((e) => e.under);
  act(1, { do: "stack", id: b, onto: a });
  act(1, { do: "stack", id: a, onto: c });
  assert.deepEqual(under(), [c, c, null]);
  act(1, { do: "stack", id: c, onto: a });
  assert.deepEqual(under(), [c, c, null]);
  act(0, { do: "unwrite", id: c });
  assert.deepEqual(under(), [null, null]);
});

test("a plus makes an action item, once; the fourth column is Fine-Tuning's", () => {
  const { act, view } = room("finetuning");
  act(0, { do: "write", column: "dial", text: "shorter cycles" });
  const id = view(0).retro!.entries[0].id;
  act(0, { do: "phase", to: "talk" });
  act(1, { do: "action", id }); act(2, { do: "action", id });
  act(2, { do: "action", text: "another", owner: "Cy" });
  assert.deepEqual(view(0).retro!.actions.map((x) => [x.text, x.owner]), [["shorter cycles", ""], ["another", "Cy"]]);
  assert.match(view(0).file!, /- \[ \] another, Cy/);
  refused(() => room("levelup").act(0, { do: "write", column: "dial", text: "x" }));
});

test("the host, and whoever they let run it", () => {
  const { r, ids, act, view } = room("levelup");
  refused(() => act(1, { do: "phase", to: "sort" }), 403);
  act(0, { do: "run", id: ids[1] });
  act(1, { do: "phase", to: "sort" });
  refused(() => act(1, { do: "end" }), 403);
  refused(() => act(1, { do: "remove", id: ids[2] }), 403);
  refused(() => act(0, { do: "remove", id: ids[0] }));
  act(0, { do: "run", id: null });
  assert.equal(view(1).runs, false);
  act(0, { do: "remove", id: ids[2] });
  refused(() => act(2, { do: "write", column: "start", text: "x" }), 403);
  act(0, { do: "end" });
  refused(() => act(0, { do: "write", column: "start", text: "x" }), 410);
  refused(() => r.join("Late", "p9", NOW), 410);
});

test("the same name twice, no name, and a full room", () => {
  const { r } = room("levelup", {}, ["Sam", "sam", "Sam"]);
  assert.deepEqual(r.kept.people.map((p) => p.name), ["Sam", "sam 2", "Sam 3"]);
  refused(() => r.join(" \n ", "x", NOW));
  for (let i = r.kept.people.length; i < 40; i++) r.join("p" + i, "q" + i, NOW);
  refused(() => r.join("one more", "x", NOW), 409);
});

test("someone's words stay words in the file", () => {
  const { act, view } = room("levelup", { names: true, title: "<b>x</b>" }, ["[a](javascript:b)"]);
  act(0, { do: "write", column: "start", text: "<script>alert(1)</script>\n# big | ![](x)" });
  const f = view(0).file!;
  assert.ok(!/(^|[^\\])<(script|b)/.test(f) && !/(^|[^\\])\]\(/.test(f) && !/^# big/m.test(f), f);
});

test("a code is easy to read out, and a theme is there every day of the year", () => {
  for (let i = 0; i < 200; i++) assert.match(newCode(), CODE);
  for (let d = 0; d < 366; d++) { const th = theme(new Date(2028, 0, 1 + d)); for (const v of Object.values(th)) assert.ok(v); }
  assert.equal(theme(new Date(2026, 9, 31)).title, "The Haunted House");
});
