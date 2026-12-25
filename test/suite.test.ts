// THE d-SUITE (2026-12-14): apps.json is the one list every launcher draws from; suite_model.js decides what a viewer
// may open. Nothing here needs a page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
// @ts-ignore -- the page's own module, plain JavaScript
import { hrefOf, more, rankOf, tiles } from "../web/suite_model.js";

const data = JSON.parse(readFileSync(new URL("../web/apps.json", import.meta.url), "utf8"));
const visitor = { account: null }, member = { account: { name: "rowan", admin: false } }, admin = { account: { name: "the user", admin: true } };

test("apps.json: every row is whole, exactly one is the orb, and every address is the house's", () => {
  const ids = new Set<string>();
  for (const a of data.apps) {
    assert.ok(a.id && a.name && a.line && a.face && Number.isInteger(a.face.id) && /^[a-z0-9_-]+$/.test(a.face.img), a.id);
    assert.ok(["anyone", "member", "admin"].includes(a.who), a.id);
    assert.ok(!ids.has(a.id), `${a.id} twice`); ids.add(a.id);
    if (a.site) assert.ok(data.sites[a.site], `${a.id}: no site ${a.site}`);
  }
  assert.equal(data.apps.filter((a: { orb?: boolean }) => a.orb).length, 1);
  for (const url of Object.values(data.sites) as string[]) assert.match(url, /^https:\/\/([a-z0-9-]+\.)*daemons\.codemusic\.ca$/);
});

test("PRAXIS's orb sits in the middle of the grid", () => {
  const t = tiles(data, admin, "eudaimonia");
  const mid = Math.floor((t.length - 1) / 2);
  assert.equal(t[mid].id, "praxis");
  assert.ok(t[mid].orb);
});

test("THEORIA is in the first row, and open to anyone", () => {
  for (const who of [visitor, member]) {
    const at = tiles(data, who, "eudaimonia").findIndex((t: { id: string }) => t.id === "theoria"), t = tiles(data, who, "eudaimonia")[at];
    assert.ok(at >= 0 && at < 3); assert.deepEqual([t.href, t.locked], ["/theoria", false]);
  }
  assert.equal(tiles(data, visitor, "front").find((t: { id: string }) => t.id === "theoria").href, "https://eudaimonia.daemons.codemusic.ca/theoria");
});

test("a visitor sees the members' apps locked, leading to the sign-in; a member and the admin open them", () => {
  assert.equal(rankOf(visitor), 0); assert.equal(rankOf(member), 1); assert.equal(rankOf(admin), 2);
  assert.equal(rankOf({ account: { admin: true }, limited: true }), 0);   // a password to change first: nothing yet
  const ws = (who: object, here: string) => tiles(data, who, here).find((t: { id: string }) => t.id === "workspace");
  assert.deepEqual([ws(visitor, "eudaimonia").locked, ws(visitor, "eudaimonia").href], [true, "/"]);
  assert.equal(ws(visitor, "front").href, "https://eudaimonia.daemons.codemusic.ca/");
  assert.deepEqual([ws(member, "eudaimonia").locked, ws(member, "eudaimonia").href], [false, "/workspace/"]);
  assert.equal(ws(admin, "front").href, "https://eudaimonia.daemons.codemusic.ca/workspace/");
});

test("an app still to come is never a link, and never locked", () => {
  const soon = { ...data, apps: data.apps.map((a: { id: string }) => (a.id === "daebook" ? { ...a, site: null, path: null, soon: true } : a)) };
  const d = tiles(soon, visitor, "front").find((t: { id: string }) => t.id === "daebook");
  assert.deepEqual([d.href, d.locked, d.soon, d.line], [null, false, true, "soon"]);
});

test("every cell of THE HIVE opens something: the apps on phones lead to their page on the front door", () => {
  for (const t of tiles(data, visitor, "front")) assert.ok(t.href, `${t.id} leads nowhere`);
  assert.equal(tiles(data, visitor, "eudaimonia").find((t: { id: string }) => t.id === "daebook").href, "https://daemons.codemusic.ca/apps/#daebook");
});

test("a row on the site the panel is on is a path; elsewhere the whole address; faces by the site's own door", () => {
  const game = data.apps.find((a: { id: string }) => a.id === "game");
  assert.equal(hrefOf(data, game, "front"), "/play/");
  assert.equal(hrefOf(data, game, "eudaimonia"), "https://daemons.codemusic.ca/play/");
  assert.equal(tiles(data, visitor, "eudaimonia")[0].face, "/sprite/1.png");
  assert.equal(tiles(data, visitor, "front")[0].face, "/img/daemons/rovercub.png");
  assert.deepEqual(more(data, "eudaimonia").map((m: { href: string }) => m.href), ["https://daemons.codemusic.ca/apps/", "https://blog.daemons.codemusic.ca/", "/help", "/privacy"]);
});
