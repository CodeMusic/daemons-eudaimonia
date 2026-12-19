// DRIVE (d-Suite stage 4.2): files' bytes on THE HOARD by MANIFOLD's key, their rows here; mayOpen on every file; a file
// put in again is a version; RECENTLY DELETED. THE HOARD is a stand-in here (the companion's own tests try the real one).
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { px, type Db } from "../src/praxis.ts";
import { Docs } from "../src/docs.ts";
import { Drive } from "../src/drive.ts";
import type { Viewer } from "../src/share.ts";

const person = (name: string, admin = false): Viewer => ({ actor: `person:${name}`, admin, fields: [], bands: [], employers: [] });
const daemon = (lane: string, field: string): Viewer => ({ actor: `agent:${lane}`, admin: false, fields: [field], bands: [], employers: [] });

/** THE HOARD, as MANIFOLD's key sees it: a name put in again replaces (the one before a version) */
function hoard() {
  const files = new Map<string, { name: string; bytes: string; versions: string[] }>(), asked: { method: string; path: string; key: string }[] = [];
  let n = 0;
  const f = (async (url: string, init: RequestInit = {}) => {
    const u = new URL(url), key = String((init.headers as Record<string, string>).authorization);
    asked.push({ method: init.method ?? "GET", path: u.pathname, key });
    if (key !== "Bearer mf_key") return new Response(JSON.stringify({ error: "no" }), { status: 403 });
    if (u.pathname === "/api/hoard/upload") {
      const name = u.searchParams.get("name")!, bytes = Buffer.isBuffer(init.body) ? init.body.toString() : String(init.body);
      const had = [...files.entries()].find(([, x]) => x.name === name);
      const id = (++n).toString(16).padStart(16, "0");
      files.set(id, { name, bytes, versions: had ? [had[0], ...had[1].versions] : [] });
      if (had) files.delete(had[0]);
      return Response.json({ file: { id, size: bytes.length } });
    }
    if (u.pathname === "/api/hoard/files") return Response.json({ files: [...files.keys()].map((id) => ({ id, door: `/hoard/d/${id}` })) });
    const d = /^\/hoard\/d\/(\w+)$/.exec(u.pathname);
    if (d) return new Response(files.get(d[1])!.bytes);
    const v = /^\/api\/hoard\/files\/(\w+)\/versions$/.exec(u.pathname);
    if (v) return Response.json({ versions: files.get(v[1])!.versions.map((id) => ({ id, added: 1, size: 1 })) });
    return new Response("{}", { status: 404 });
  }) as unknown as typeof fetch;
  return { f, asked, files };
}

const make = (h = hoard()) => {
  const docs = new Docs(new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia" }));
  return { docs, h, drive: new Drive(docs, { hoard: { url: "http://hub:4545", key: "mf_key" }, fetch: h.f }) };
};

test("a file put in: its bytes to THE HOARD by MANIFOLD's key, its row here, opened only as shared", async () => {
  const { drive, h } = make(), rowan = person("rowan"), sam = person("sam");
  const f = await drive.put(rowan, { name: "../plan.txt", folder: "WORLDS" }, Buffer.from("the plan"));
  assert.equal(f, "FILE-1");
  assert.ok(h.asked.every((a) => a.key === "Bearer mf_key"), "only ever MANIFOLD's key");
  assert.match([...h.files.values()][0].name, / plan\.txt$/, "a name of its own on THE HOARD, the folder never in it");
  const got = await drive.open(rowan, f);
  assert.equal(got.name, "plan.txt");
  assert.equal(await new Response(got.body).text(), "the plan");
  await assert.rejects(drive.open(sam, f), /No such file/);
  await assert.rejects(drive.open(null, f), /No such file/);
  drive.share(rowan, f, { fields: ["WORLDS"] });
  assert.equal((await drive.open(daemon("game", "WORLDS"), f)).name, "plan.txt");
  await assert.rejects(drive.open(daemon("audio", "VOICES"), f), /No such file/);
});

test("the same name in the same folder is a version; another folder's is another file", async () => {
  const { drive } = make(), rowan = person("rowan");
  const a = await drive.put(rowan, { name: "notes.txt", folder: "WORLDS" }, Buffer.from("one"));
  const b = await drive.put(rowan, { name: "notes.txt", folder: "WORLDS" }, Buffer.from("two"));
  const c = await drive.put(rowan, { name: "notes.txt", folder: "VOICES" }, Buffer.from("other"));
  assert.equal(a, b); assert.notEqual(a, c);
  assert.equal(await new Response((await drive.open(rowan, a)).body).text(), "two");
  assert.equal((await drive.versions(rowan, a)).length, 1);
  assert.equal(await new Response((await drive.open(rowan, c)).body).text(), "other");
});

test("folders, docs beside files, RECENTLY DELETED", async () => {
  const { drive, docs } = make(), rowan = person("rowan"), sam = person("sam");
  const f = await drive.put(rowan, { name: "a.txt", folder: "MANIFOLD", share: { everyone: true } }, Buffer.from("a"));
  docs.make(rowan, { title: "Plan", folder: "MANIFOLD", share: { everyone: true } });
  const names = drive.folders(sam).map((x) => x.name);
  assert.deepEqual(names.slice(0, 2), ["YOURS", "SHARED"]);
  assert.ok(["MANIFOLD", "CALLOW SCHOOL", "THE COMMONS", "RECENTLY DELETED"].every((n) => names.includes(n)));
  const m = drive.list(sam, "MANIFOLD");
  assert.deepEqual([m.files.map((x) => x.name), m.docs.map((x) => x.title)], [["a.txt"], ["Plan"]]);
  assert.equal(drive.list(sam, "SHARED").files.length, 1);
  assert.equal(drive.list(sam, "YOURS").files.length, 0);
  await assert.rejects(drive.remove(sam, f), /maker or an admin/);
  await drive.remove(rowan, f);
  assert.equal(drive.list(sam, "MANIFOLD").files.length, 0);
  assert.deepEqual(drive.list(rowan, "RECENTLY DELETED").files.map((x) => x.handle), [f]);
  assert.deepEqual(drive.list(sam, "RECENTLY DELETED").files, []);
  await drive.restore(rowan, f);
  assert.equal(drive.list(sam, "MANIFOLD").files.length, 1);
});

test("without MANIFOLD's key there is no DRIVE, said plainly", async () => {
  const docs = new Docs(new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia" }));
  const drive = new Drive(docs);
  assert.equal(drive.kept, false);
  await assert.rejects(drive.put(person("rowan"), { name: "x" }, Buffer.from("x")), /HOARD_MANIFOLD_KEY/);
});

test("4.3: what a daemon made lands in its DRIVE once, read where it was made, with no HOARD and no key", async () => {
  const db = new DatabaseSync(":memory:");
  const docs = new Docs(new px.Praxis(db as unknown as Db, { actor: "eudaimonia" }));
  const there = new Map([["picture:0123456789abcdef", Buffer.from("PNG")]]);
  const d = new Drive(docs, { hoard: null, made: (s) => (there.has(s) ? { bytes: there.get(s)!, mime: "image/png" } : null) });
  const everyone = { everyone: true, public: false, actors: [], fields: [], bands: [], employers: [], editors: [] };
  const made = [{ source: "picture:0123456789abcdef", maker: "agent:game", name: "SOCIAL 2026-12-14 the pier.png", mime: "image/png", folder: "", share: everyone }];
  assert.equal(d.gather(made), 1);
  assert.equal(d.gather(made), 0, "once each");
  const game = daemon("game", "WORLDS"), rowan = person("rowan");
  const row = d.list(game, "YOURS").files[0];
  assert.equal(row.kept, true);
  assert.equal(row.mine, true);
  assert.deepEqual(d.list(rowan, "SHARED").files.map((f) => f.name), ["SOCIAL 2026-12-14 the pier.png"]);
  const got = await d.open(rowan, row.handle);
  assert.equal(Buffer.from(await new Response(got.body).arrayBuffer()).toString(), "PNG");
  assert.deepEqual(await d.versions(game, row.handle), []);
  await d.remove(game, row.handle);
  assert.equal(d.gather(made), 0, "put away is not put back");
  await d.restore(game, row.handle);
  there.clear();
  await assert.rejects(d.open(game, row.handle), /no longer has it/);
  const mine = { ...made[0], source: "certificate:CS-0001", maker: "person:rowan", folder: "CALLOW SCHOOL", share: { ...everyone, everyone: false } };
  d.gather([mine]);
  assert.equal(d.list(game, "CALLOW SCHOOL").files.length, 0, "a certificate is its holder's own");
});

test("E-132: YOURS and SHARED on DRIVE; an admin's SHARED leaves out what nobody shared with them, and EVERYTHING is theirs alone", async () => {
  const { drive, docs } = make(), lead = person("lead", true), rowan = person("rowan"), game = daemon("game", "field-1");
  docs.make(game, { title: "Kept" }); docs.make(game, { title: "Said", share: { everyone: true } });
  await drive.put(rowan, { name: "a.txt", share: { fields: ["field-1"] } }, Buffer.from("a"));
  const counts = (v: Viewer) => Object.fromEntries(drive.folders(v).slice(0, 3).map((f) => [f.name, f.count]));
  assert.deepEqual(counts(lead), { YOURS: 0, SHARED: 1, EVERYTHING: 3 });
  assert.deepEqual(drive.list(lead, "SHARED").docs.map((d) => d.title), ["Said"]);
  assert.equal(drive.list(lead, "EVERYTHING").docs.length, 2);
  assert.ok(!drive.folders(rowan).some((f) => f.name === "EVERYTHING"));
  assert.throws(() => drive.list(rowan, "EVERYTHING"), /an admin's/);
  const [row] = drive.list(game, "SHARED").files;
  assert.deepEqual([row.via, row.share], [[{ kind: "field", id: "field-1", edit: false }], null], "how it came, and no list of who else");
  assert.equal(drive.list(rowan, "YOURS").files[0].share!.fields[0], "field-1");
});
