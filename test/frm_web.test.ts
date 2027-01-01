// T-930: the two scripts the site puts on a ShowCase's page know every kind of cycle's path (read out of their source).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

function pattern(script: string): RegExp {
  const src = readFileSync(new URL(`../web/${script}`, import.meta.url), "utf8");
  const found = /(\/.+\/)\.exec\(location\.pathname\)/.exec(src);
  assert.ok(found, script);
  return new RegExp(found[1].slice(1, -1));
}

const LATENT = "/frm/FRM/R3L%20Latent/demo.html", FORWARD = "/frm/FRM/R1C1F%20Forward/demo.html";
const HORIZON = "/frm/FRM/R2C3H%20Horizon/retro.html", NEITHER = "/frm/FRM/R1C1L%20Latent/demo.html";

for (const script of ["frm.js", "watched.js"]) {
  test(`${script} knows the cycle from its page's path`, () => {
    const at = pattern(script);
    assert.deepEqual([LATENT, FORWARD, HORIZON].map((p) => at.exec(p)?.[1]), ["R3L", "R1C1F", "R2C3H"]);
    assert.equal(at.exec(NEITHER), null);
  });
}

test("watched.js still says which page it is on", () => {
  assert.equal(pattern("watched.js").exec(HORIZON)?.[2], "retro");
});
