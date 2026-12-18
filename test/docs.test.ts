// DOCS (d-Suite stage 3): blocks in their order, one editor a block at a time, a daemon's edit elsewhere a suggestion,
// comments, HISTORY by whom, and nobody sees a doc they may not open.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { px, type Db } from "../src/praxis.ts";
import { Docs, LEASE_MS } from "../src/docs.ts";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { makeServer } from "../src/server.ts";
import { Fields } from "../src/company.ts";
import type { Viewer } from "../src/share.ts";

const person = (name: string, admin = false): Viewer => ({ actor: `person:${name}`, admin, fields: [], bands: [], employers: [] });
const daemon = (lane: string, field: string): Viewer => ({ actor: `agent:${lane}`, admin: false, fields: [field], bands: [], employers: [] });
const make = (now = () => 1_000_000) => new Docs(new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia" }), { now });

test("a doc: made with its blocks, numbered DOC-n, read in order, opened only as shared", () => {
  const d = make(), rowan = person("rowan"), sam = person("sam");
  const h = d.make(rowan, { title: "Pier notes", folder: "WORLDS", blocks: [{ type: "heading", text: "The pier" }, { type: "paragraph", text: "It sings." }, { type: "nope", text: "x" }] });
  assert.equal(h, "DOC-1");
  const v = d.read(rowan, h);
  assert.deepEqual(v.blocks.map((b) => [b.type, b.text]), [["heading", "The pier"], ["paragraph", "It sings."], ["paragraph", "x"]]);
  assert.deepEqual(v.may, { edit: true, share: true, suggest: true });
  assert.throws(() => d.read(sam, h), /No such doc/);
  assert.throws(() => d.read(null, h), /No such doc/);
  assert.deepEqual(d.list(sam), []);
  d.share(rowan, h, { actors: ["person:sam"] });
  assert.equal(d.read(sam, h).may.edit, false);
  assert.deepEqual(d.list(sam).map((x) => x.handle), ["DOC-1"]);
  assert.deepEqual(d.list(rowan, "WORLDS").map((x) => x.handle), ["DOC-1"]);
  assert.deepEqual(d.list(rowan, "VOICES"), []);
  assert.throws(() => d.make(null, { title: "x" }), /Sign in/);
  assert.throws(() => d.make(rowan, { title: " " }), /needs a title/);
});

test("one editor a block: the second is refused with who holds it, until the lease runs out", () => {
  let now = 1_000_000;
  const d = make(() => now), rowan = person("rowan"), sam = person("sam");
  const h = d.make(rowan, { title: "Two hands", share: { actors: ["person:sam"], editors: ["person:sam"] }, blocks: [{ text: "one" }] });
  const b = d.read(rowan, h).blocks[0].id;
  d.hold(rowan, h, b);
  assert.throws(() => d.edit(sam, h, b, { text: "mine" }), /rowan is writing in that block/);
  assert.equal(d.read(sam, h).blocks[0].held?.by, "person:rowan");
  assert.deepEqual(d.edit(rowan, h, b, { text: "one, then two" }), { done: "edited" });
  now += LEASE_MS + 1;
  assert.deepEqual(d.edit(sam, h, b, { text: "three" }), { done: "edited" });
  assert.equal(d.read(rowan, h).blocks[0].text, "three");
  d.release(sam, b);
  assert.equal(d.read(rowan, h).blocks[0].held, null);
});

test("a daemon writes in its own doc; on anyone else's its edit is a suggestion, accepted by someone else", () => {
  const d = make(), rowan = person("rowan"), game = daemon("game", "WORLDS");
  const own = d.make(game, { title: "SyncUp minutes", folder: "WORLDS", blocks: [{ text: "first" }] });
  const ob = d.read(game, own).blocks[0].id;
  assert.equal(d.edit(game, own, ob, { text: "second" }).done, "edited");
  const h = d.make(rowan, { title: "Shared", share: { fields: ["WORLDS"], editors: ["agent:game"] }, blocks: [{ text: "the pier" }] });
  const b = d.read(game, h).blocks[0].id;
  const r = d.edit(game, h, b, { text: "the singing pier" });
  assert.equal(r.done, "suggested");
  let v = d.read(rowan, h);
  assert.equal(v.blocks[0].text, "the pier", "nothing a daemon wrote lands unaccepted");
  assert.deepEqual(v.blocks[0].suggestions.map((s) => [s.text, s.by]), [["the singing pier", "agent:game"]]);
  assert.throws(() => d.decide(game, h, r.suggestion!, true), /may edit/);
  d.decide(rowan, h, r.suggestion!, true);
  v = d.read(rowan, h);
  assert.equal(v.blocks[0].text, "the singing pier");
  assert.deepEqual(v.blocks[0].suggestions, []);
  // and declined: the words stay
  const s2 = d.suggest(game, h, b, "a pier");
  d.decide(rowan, h, s2, false);
  assert.equal(d.read(rowan, h).blocks[0].text, "the singing pier");
});

test("comments, order, removing, and HISTORY by whom", () => {
  const d = make(), rowan = person("rowan"), sam = person("sam");
  const h = d.make(rowan, { title: "Order", share: { everyone: true }, blocks: [{ text: "a" }, { text: "c" }] });
  const [a, c] = d.read(rowan, h).blocks.map((b) => b.id);
  d.add(rowan, h, { text: "b", after: a });
  assert.deepEqual(d.read(rowan, h).blocks.map((b) => b.text), ["a", "b", "c"]);
  d.move(rowan, h, c, null);
  assert.deepEqual(d.read(rowan, h).blocks.map((b) => b.text), ["c", "a", "b"]);
  d.comment(sam, h, a, "Why a?");
  assert.deepEqual(d.read(rowan, h).blocks[1].comments.map((x) => [x.text, x.by]), [["Why a?", "person:sam"]]);
  assert.throws(() => d.comment(sam, h, a, ""), /comment is one/);
  assert.throws(() => d.add(sam, h, { text: "no" }), /suggest here/);
  d.remove(rowan, h, c);
  assert.deepEqual(d.read(rowan, h).blocks.map((b) => b.text), ["a", "b"]);
  const hist = d.history(sam, h);
  assert.ok(hist.some((x) => x.by === "person:sam" && x.what === "commented"));
  assert.ok(hist.some((x) => x.by === "person:rowan" && x.what === "made it"));
  assert.ok(hist.every((x) => /^\d{4}-/.test(x.at)));
  assert.throws(() => d.archive(sam, h), /maker or an admin/);
  d.archive(rowan, h);
  assert.throws(() => d.read(rowan, h), /No such doc/);
});

test("over HTTP: DOCS for the signed in, a lane's agent by its key", async () => {
  const dir = mkdtempSync(join(tmpdir(), "eud-docs-"));
  const accounts = new Accounts(join(dir, "accounts.json"));
  await accounts.open();
  const admin = accounts.byName("admin")!;
  delete admin.mustChange; delete admin.firstPassword;
  const agent = await accounts.make(admin, "game", "agent", false, 7);
  const server = makeServer({ accounts, avatars: new Avatars(join(dir, "cards.json"), join(dir, "DAEMONS")), web: join(import.meta.dirname, "..", "web"), log: () => {}, docs: make(Date.now), fields: new Fields(), laneOf: async (k) => (k === "art-key" ? "art" : null) });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    assert.equal((await fetch(base + "/api/workspace/docs")).status, 401);
    const bot = { authorization: `Bearer ${agent.secret}` };
    const post = (p: string, b: object, h: Record<string, string>) => fetch(base + p, { method: "POST", headers: { "content-type": "application/json", origin: base, ...h }, body: JSON.stringify(b) });
    const made = await (await post("/api/workspace/docs", { title: "Minutes", folder: "WORLDS", blocks: [{ type: "heading", text: "Today" }] }, bot)).json();
    assert.equal(made.handle, "DOC-1");
    const cookie = (await post("/api/signin", { name: "admin", password: "admin" }, {})).headers.get("set-cookie")!.split(";")[0];
    const seen = (await (await fetch(base + "/api/workspace/docs/DOC-1", { headers: { cookie } })).json()).doc;
    assert.equal(seen.maker, "agent:game");
    const b = seen.blocks[0].id;
    const r = await (await post("/api/workspace/docs/DOC-1", { do: "comment", block: b, text: "Good." }, { cookie })).json();
    assert.equal(r.doc.blocks[0].comments[0].text, "Good.");
    assert.equal((await post("/api/workspace/docs/DOC-1", { do: "fly" }, { cookie })).status, 400);
    assert.equal((await fetch(base + "/api/workspace/docs/DOC-9", { headers: { cookie } })).status, 404);
    assert.ok((await (await fetch(base + "/api/workspace/docs/DOC-1/history", { headers: bot })).json()).history.length >= 2);
    // a lane by its Redmine key (tools/workspace.py): agent:<lane>; it opens only what is shared with it
    const art = { "x-redmine-key": "art-key" };
    assert.equal((await fetch(base + "/api/workspace/docs/DOC-1", { headers: art })).status, 404);
    assert.equal((await fetch(base + "/api/workspace/docs", { headers: { "x-redmine-key": "nobody" } })).status, 403);
    const mine = await (await post("/api/workspace/docs", { title: "Palette", blocks: [{ text: "teal" }] }, art)).json();
    const sug = await (await post("/api/workspace/docs/DOC-1", { do: "suggest", block: b, text: "Tomorrow" }, art)).status;
    assert.equal(sug, 404, "not shared with art");
    assert.equal((await (await fetch(base + `/api/workspace/docs/${mine.handle}`, { headers: art })).json()).doc.maker, "agent:art");
    const home = await (await fetch(base + "/api/workspace/home", { headers: { cookie } })).json();
    assert.ok(home.tabs.some((t: { id: string }) => t.id === "docs"));
    assert.deepEqual(home.docs, [], "an admin's HOME leaves out what daemons kept to themselves");
    const hits = (await (await fetch(base + "/api/workspace/search?q=minutes", { headers: { cookie } })).json()).hits;
    assert.equal(hits[0].href, "/workspace/#doc=DOC-1");
    // E-132: a Field by its name reaches its daemons; a band too; a name that is none is refused
    const field = new Fields().view().find((f) => f.lanes.includes("art"))!;
    const share = (s: object) => post("/api/workspace/docs/DOC-1", { do: "share", share: s }, bot);
    assert.equal((await share({ fields: ["no such one"] })).status, 400);
    const kept = (await (await share({ fields: [field.name.toUpperCase()] })).json()).doc.share;
    assert.deepEqual(kept.fields, [field.id]);
    const rows = async () => (await (await fetch(base + "/api/workspace/docs", { headers: art })).json()).docs;
    assert.deepEqual((await rows()).map((x: any) => [x.handle, x.yours, x.via.map((w: any) => w.kind)]).sort(), [["DOC-1", false, ["field"]], ["DOC-2", true, []]]);
    await share({ bands: [field.band] });
    assert.deepEqual((await rows()).find((x: any) => x.handle === "DOC-1").via, [{ kind: "band", id: field.band, edit: false }]);
    await share({});
    assert.equal((await rows()).length, 1, "taken back");
    assert.equal((await fetch(base + "/api/workspace/sharing")).status, 401);
    const known = await (await fetch(base + "/api/workspace/sharing", { headers: { cookie } })).json();
    assert.deepEqual([known.me, known.admin, known.people.map((x: any) => x.actor)], ["person:admin", true, ["person:admin"]]);
    assert.ok(known.daemons.some((x: any) => x.actor === "agent:art") && known.fields.some((x: any) => x.id === field.id) && known.bands.length);
  } finally { server.closeAllConnections(); await new Promise<void>((r) => server.close(() => r())); }
});
