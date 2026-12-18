// E-132: the tabs and words DOCS, SHEETS, DECKS and DRIVE share (web/share.js), the parts that need no page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { counted, tabOf, whose } from "../web/share.js";

const row = (x: object) => ({ yours: false, via: [], with: [], maker: "agent:game", ...x });

test("which tab an address names, and whose pages are another's", () => {
  assert.deepEqual(["#docs", "#docs=shared", "#docs=everything", "#docs=nothing", "#doc=DOC-1", "#sheets"].map((h) => tabOf("docs", h)), ["yours", "shared", "everything", "yours", null, null]);
});

test("each tab's count: an admin's unshared sight is in EVERYTHING only", () => {
  const org = { kind: "org", id: "", edit: false };
  assert.deepEqual(counted([row({ yours: true }), row({ via: [org] }), row({})]), { yours: 1, shared: 1, everything: 3 });
});

test("a row says who made it and how it reached you", () => {
  const org = { kind: "org", id: "", edit: true };
  assert.equal(whose(row({ yours: true })), "only you");
  assert.equal(whose(row({ yours: true, with: [org] })), "shared with the org (edit)");
  assert.equal(whose(row({ via: [{ ...org, edit: false }] })), "game \u00b7 shared with the org");
  assert.equal(whose(row({})), "game \u00b7 only its maker");
});
