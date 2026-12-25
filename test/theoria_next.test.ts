// E-171: what HOME says of THEORIA: an invitation to a guest until they have watched or waved it off, a line after that.
import assert from "node:assert/strict";
import { test } from "node:test";
// @ts-ignore: a page's module, plain JavaScript
import { nextUp } from "../web/theoria_next.js";

const e = (number: number, id?: string) => ({ number, title: `T${number}`, line: "L", ...(id ? { id, minutes: 5 } : {}) });
const one = [{ season: 1, title: "S", episodes: [e(1, "a"), e(2)] }], two = [{ season: 1, title: "S", episodes: [e(1, "a"), e(2, "b")] }];

test("a guest is invited to the first episode they haven't watched, and one still coming is never offered", () => {
  assert.deepEqual([nextUp(one, {}, true, null)].map((n: any) => [n.big, n.episode.id, n.begun]), [[true, "a", false]]);
  assert.equal(nextUp(one, { a: { scene: 2 } }, true, null)!.begun, true);
  assert.deepEqual([nextUp(one, { a: { watched: true } }, true, null)].map((n: any) => [n.big, n.episode]), [[false, null]]);
  assert.equal(nextUp(two, { a: { watched: true } }, true, null)!.episode.id, "b");
});
test("waved off unwatched, a newer episode still invites, and it is that one", () => {
  const n = nextUp(two, {}, true, "a")!; assert.deepEqual([n.big, n.episode.id], [true, "b"]);
  assert.equal(nextUp(two, {}, true, "b")!.big, false, "both waved off"); assert.equal(nextUp(two, {}, true, "b")!.newest, "b");
  assert.equal(nextUp(two, { b: { watched: true } }, true, "a")!.big, false, "the newer one is watched already");
});
test("waved off, it is a line until there is another episode; a member has the line; no episode, nothing", () => {
  assert.equal(nextUp(one, {}, true, "a")!.big, false); assert.equal(nextUp(two, { a: { watched: true } }, true, "a")!.big, true);
  assert.deepEqual([nextUp(one, {}, false, null)].map((n: any) => [n.big, n.episode.id]), [[false, "a"]]);
  assert.equal(nextUp([{ season: 1, title: "S", episodes: [e(1)] }], {}, true, null), null); assert.equal(nextUp([], {}, true, null), null);
});
