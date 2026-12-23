// E-160: the notes that write guest on the sign-in, by the moment (web/arrival_model.js).
import assert from "node:assert/strict";
import { test } from "node:test";
import { COLOURS, END, FLICKER, arch, cells, layout, moment } from "../web/arrival_model.js";

const name = { left: 100, top: 200, right: 480, bottom: 245 };

test("five letters, and five stars, each drawn from cells", () => {
  for (const word of ["guest", "*****"]) assert.equal(new Set(cells(word).map((c) => c.letter)).size, 5, word);
  assert.throws(() => cells("x"));
});

test("the word sits inside its box, wide or narrow", () => {
  for (const right of [480, 330]) for (const c of layout("guest", { ...name, right })) {
    assert.ok(c.x >= name.left && c.x <= right, `${c.x}`);
    assert.ok(c.y >= name.top && c.y <= name.bottom, `${c.y}`);
  }
});

test("the name is written first, then the password, then the stars, then nothing", () => {
  assert.deepEqual([moment(0).name, moment(0).pass], [0, 0]);
  const written = moment(3000);
  assert.deepEqual([written.name, written.pass], [1, 0]);
  const both = moment(FLICKER - 1);
  assert.deepEqual([both.name, both.pass, both.word, both.alpha], [1, 1, "guest", 1]);
  assert.equal(moment(8500).word, "*****");
  assert.equal(moment(8500).name, 1);
  assert.equal(moment(END).alpha, 0);
});

test("the arch leaves the name's end, rises over it to the left and comes down to the password", () => {
  const to = { x: 130, y: 302 }, a = arch(name, to, 0, 1000), top = arch(name, to, .5, 1000), z = arch(name, to, 1, 1000);
  assert.ok(Math.abs(a.x - name.right) < 20);
  assert.ok(top.y < name.top, "over the box");
  assert.ok(arch(name, to, .25, 1000).x > arch(name, to, .75, 1000).x, "counterclockwise: right to left over the top");
  assert.deepEqual([Math.round(z.x), Math.round(z.y)], [to.x, to.y]);
  for (let p = 0; p <= 1; p += .05) { const q = arch({ ...name, left: 20, right: 355 }, { x: 40, y: 302 }, p, 375); assert.ok(q.x >= 8 && q.x <= 367, `on a phone's screen at ${p}`); }
});

test("twelve colours: seven pure, five of two neighbours", () => {
  assert.equal(COLOURS.length, 12);
  assert.equal(COLOURS.filter((c) => c.length === 1).length, 7);
  assert.deepEqual(COLOURS[1], [COLOURS[0][0], COLOURS[2][0]]);
});
