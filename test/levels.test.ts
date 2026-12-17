// E-80: who may read and change what -- an admin anyone's, a contributor their own, an observer nothing -- a daemon that
// registers itself, and whose decision a ticket waits on.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { type Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { DatabaseSync } from "node:sqlite";
import { px, type Db } from "../src/praxis.ts";
import { makeServer } from "../src/server.ts";
import { Spaces } from "../src/spaces.ts";
import { Tenancies } from "../src/tenancies.ts";

const PW = "a good long secret", cookies: Record<string, string> = {}, keys: Record<string, string> = {};
let site: Server, base = "", accounts: Accounts;
type R = { status: number; body: any };
async function as(who: string, method: string, path: string, body?: unknown): Promise<R> {
  const r = await fetch(base + path, { method, headers: { ...(keys[who] ? { Authorization: `Bearer ${keys[who]}` } : { Origin: base, Cookie: `eudaimonia=${encodeURIComponent(cookies[who] ?? "")}` }),
    ...(body === undefined ? {} : { "Content-Type": "application/json" }) }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}
const status = async (...a: Parameters<typeof as>) => (await as(...a)).status;
const admin = () => accounts.byName("admin")!;

before(async () => {
  const dir = mkdtempSync(join(tmpdir(), "eudaimonia-levels-"));
  writeFileSync(join(dir, "cards.json"), JSON.stringify({ type_colours: {}, cards: {} }));
  accounts = new Accounts(null, 1 << 10);
  await accounts.open();
  cookies.admin = (await accounts.changePassword(admin(), "admin", PW)).session;
  for (const [name, level] of [["ana", "contributor"], ["bob", "contributor"], ["eye", "observer"], ["hosty", "contributor"]]) {
    await accounts.register(name, PW);
    const a = accounts.approve(admin(), accounts.waiting()[0].id, level);
    if (name === "hosty") accounts.setLevel(admin(), a.id, "host");
    cookies[name] = (await accounts.signIn(name, PW, true)).session;
  }
  keys.game = (await accounts.make(admin(), "game", "agent")).secret;
  const p = new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia" });
  site = makeServer({ accounts, avatars: new Avatars(join(dir, "cards.json"), dir), web: join(import.meta.dirname, "..", "web"), log: () => {},
                      spaces: new Spaces(p), tenancies: new Tenancies(p) });
  await new Promise<void>((r) => site.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(site.address() as AddressInfo).port}`;
});
after(async () => { site.closeAllConnections(); await new Promise((r) => site.close(r)); });

const ticket = async (who: string, title: string) => (await as(who, "POST", "/api/space/WORK/items", { title })).body.item.id as string;

test("everyone signed in reads everything; a visitor and a host do not", async () => {
  assert.equal(await status("ana", "POST", "/api/spaces", { title: "Work", prefix: "WORK" }), 201);   // a contributor makes a project
  const id = await ticket("ana", "Ana's");
  for (const who of ["admin", "ana", "bob", "eye", "game"]) {
    assert.equal(await status(who, "GET", "/api/space/WORK"), 200, who);
    assert.equal(await status(who, "GET", `/api/item/${id}`), 200, who);
    for (const p of ["/api/types", "/api/tenancies", "/api/waiting"]) assert.equal(await status(who, "GET", p), 200, `${who} ${p}`);
  }
  for (const who of ["nobody", "hosty"]) {
    assert.equal(await status(who, "GET", `/api/item/${id}`), 404, who);
    for (const p of ["/api/types", "/api/tenancies", "/api/waiting"]) assert.equal(await status(who, "GET", p), 401, `${who} ${p}`);
    assert.equal(await status(who, "POST", `/api/item/${id}`, { action: "delete" }), 401);
  }
  const can = async (who: string) => [(await as(who, "GET", "/api/space/WORK")).body.canEdit, (await as(who, "GET", "/api/space/WORK")).body.canReach, (await as(who, "GET", `/api/item/${id}`)).body.canEdit];
  assert.deepEqual(await can("ana"), [true, true, true]);
  assert.deepEqual(await can("bob"), [true, false, false]);
  assert.deepEqual(await can("eye"), [false, false, false]);
  assert.deepEqual(await can("admin"), [true, true, true]);
});

test("a contributor changes and deletes only their own tickets; an admin and the house's agents anyone's", async () => {
  const id = await ticket("ana", "Mine"), at = `/api/item/${id}`;
  const all = [{ action: "set", field: "title", value: "Taken" }, { action: "state", state: "closed" }, { action: "note", text: "hi" }, { action: "answer", text: "hi" }, { action: "delete" }];
  for (const b of all) for (const who of ["bob", "eye"]) assert.equal(await status(who, "POST", at, b), 403, `${who} ${b.action}`);
  assert.equal((await as("ana", "GET", at)).body.item.title, "Mine");
  for (const who of ["ana", "admin", "game"]) assert.equal(await status(who, "POST", at, { action: "note", text: who }), 200, who);
  assert.equal(await status("bob", "POST", "/api/space/WORK", { public: true }), 403);   // nor another's space
  assert.equal(await status("ana", "POST", at, { action: "delete" }), 200);
  assert.equal(await status("ana", "GET", at), 404);
  assert.equal(await status("ana", "POST", at, { action: "note", text: "back?" }), 404);
  assert.ok(!(await as("ana", "GET", "/api/space/WORK")).body.rows.some((r: { id: string }) => r.id === id));
  const bobs = await ticket("bob", "Bob's, in Ana's space");
  assert.equal(await status("ana", "POST", `/api/item/${bobs}`, { action: "delete" }), 403);   // the space is hers, the ticket his
  assert.equal(await status("admin", "POST", `/api/item/${bobs}`, { action: "delete" }), 200);
  assert.notEqual(await ticket("bob", "Next"), bobs);   // its number is not used again
});

test("a type and a tenancy are their maker's", async () => {
  const { types } = (await as("ana", "GET", "/api/types")).body, starter = types[0];
  assert.equal(starter.starter, true);
  assert.equal(await status("ana", "POST", "/api/types", { form: starter.form }), 403);   // not over a starter
  const form = structuredClone(starter.form);
  form.tenancy.type = "Ana's way";
  assert.equal(await status("eye", "POST", "/api/types", { form }), 403);
  assert.equal(await status("ana", "POST", "/api/types", { form }), 201);
  const mine = async (who: string) => (await as(who, "GET", "/api/types")).body.types.find((t: { name: string }) => t.name === "Ana's way");
  assert.deepEqual([(await mine("ana")).canEdit, (await mine("bob")).canEdit, (await mine("admin")).canEdit, "maker" in (await mine("bob"))], [true, false, true, false]);
  for (const name of ["Ana's way", " Ana's way "]) assert.equal(await status("bob", "POST", "/api/types", { form: { ...form, tenancy: { ...form.tenancy, type: name } } }), 403, name);
  assert.equal(await status("ana", "POST", "/api/types", { form: { ...form, version: form.version + 1 } }), 201);
  const made = await as("bob", "POST", "/api/tenancies", { type: "Ana's way", title: "Bob's", prefix: "BOB" });
  assert.equal(made.status, 201);
  const at = `/api/tenancy/${made.body.tenancy.id}`;
  for (const who of ["ana", "eye"]) {
    assert.equal(await status(who, "POST", `${at}/levels`, { title: "Hers", prefix: "HERS" }), 403);
    assert.equal(await status(who, "POST", `${at}/words`, { mode: "ai" }), 403);
  }
  assert.equal(await status("bob", "POST", `${at}/levels`, { title: "His", prefix: "HIS" }), 201);
  assert.equal(await status("admin", "POST", `${at}/words`, { mode: "ai" }), 200);
  assert.equal((await as("bob", "GET", "/api/tenancies")).body.tenancies[0].canEdit, true);
  assert.equal((await as("ana", "GET", "/api/tenancies")).body.tenancies[0].canEdit, false);
});

test("a decision waits on whoever made the ticket, and on the admins when they can't answer it", async () => {
  const waits = async (who: string) => (await as(who, "GET", "/api/waiting")).body.waiting.map((r: { id: string }) => r.id);
  const id = await ticket("ana", "Which?"), lanes = await ticket("game", "A lane's");
  for (const x of [id, lanes]) await as("admin", "POST", `/api/item/${x}`, { action: "state", state: "needs-decision" });
  assert.deepEqual([await waits("ana"), await waits("bob"), await waits("eye"), await waits("admin")], [[id], [], [], [lanes]]);
  assert.equal(await status("ana", "POST", `/api/item/${id}`, { action: "answer", text: " " }), 400);
  const r = await as("ana", "POST", `/api/item/${id}`, { action: "answer", text: "The blue one" });
  assert.deepEqual([r.body.item.state, r.body.item.notes.at(-1).text, r.body.item.notes.at(-1).by], ["in-progress", "The blue one", "ana"]);
  assert.equal(await status("ana", "POST", `/api/item/${id}`, { action: "answer", text: "Again" }), 409);
  assert.deepEqual(await waits("ana"), []);
  await as("ana", "POST", `/api/item/${id}`, { action: "state", state: "needs-decision" });
  const ana = accounts.byName("ana")!;
  accounts.setLevel(admin(), ana.id, "observer");
  assert.deepEqual([await waits("ana"), (await waits("admin")).sort()], [[], [id, lanes].sort()]);
  assert.equal(await status("ana", "POST", `/api/item/${id}`, { action: "answer", text: "x" }), 403);   // hers, but she looks only
  accounts.setLevel(admin(), ana.id, "contributor");
});

test("a daemon registers: a key that opens nothing until an admin makes it a contributor or an observer", async () => {
  const r = await as("nobody", "POST", "/api/register", { kind: "daemon", name: "Pixel" });
  assert.equal(r.status, 202);
  keys.pixel = r.body.key;
  assert.equal(await status("pixel", "GET", "/api/spaces"), 401);   // as a taken name's key is answered
  const w = (await as("admin", "GET", "/api/accounts")).body.waiting[0], at = `/api/accounts/waiting/${w.id}`;
  assert.deepEqual([w.name, w.kind, JSON.stringify(w).includes(keys.pixel.slice(8))], ["pixel", "daemon", false]);
  const taken = await as("nobody", "POST", "/api/register", { kind: "daemon", name: "pixel" });   // taken: answered alike
  assert.deepEqual([taken.status, Object.keys(taken.body)], [202, Object.keys(r.body)]);
  assert.equal((await as("nobody", "POST", "/api/register", { kind: "daemon", name: "audio" })).status, 202);   // a lane's name
  assert.equal(accounts.waiting().length, 1);
  for (const level of ["admin", "host", undefined]) assert.equal(await status("admin", "POST", at, { do: "approve", level }), 400, String(level));
  await assert.rejects(accounts.signIn("pixel", "", true), /match/);
  const ok = await as("admin", "POST", at, { do: "approve", level: "contributor" });
  assert.deepEqual([ok.body.account.kind, ok.body.account.level, ok.body.account.admin], ["daemon", "contributor", false]);
  const one = `/api/accounts/${ok.body.account.id}`;
  for (const b of [{ action: "level", level: "admin" }, { action: "level", level: "host" }, { action: "admin" }, { action: "host" }]) assert.equal(await status("admin", "POST", one, b), 400);

  // a contributor: its own, not another's, and not the house's
  const its = await ticket("pixel", "Pixel's"), anas = await ticket("ana", "Ana's");
  assert.equal(await status("pixel", "POST", `/api/item/${its}`, { action: "note", text: "beep" }), 200);
  assert.equal(await status("pixel", "POST", `/api/item/${anas}`, { action: "note", text: "beep" }), 403);
  assert.equal(accounts.agents().has("pixel"), false);   // never a lane
  assert.equal((await as("pixel", "GET", "/api/machines")).body.detail, false);
  for (const p of ["/api/accounts", "/api/company", "/api/metronome"]) assert.notEqual(await status("pixel", "GET", p), 200, p);
  await assert.rejects(accounts.laneDaemon("pixel", 1), /not a channel/);
  await as("admin", "POST", `/api/item/${its}`, { action: "state", state: "needs-decision" });
  assert.deepEqual((await as("pixel", "GET", "/api/waiting")).body.waiting.map((x: { id: string }) => x.id), [its]);

  assert.equal((await as("admin", "POST", one, { action: "level", level: "observer" })).body.account.level, "observer");
  assert.equal(await status("pixel", "POST", `/api/item/${its}`, { action: "note", text: "beep" }), 403);
  assert.equal(await status("pixel", "GET", `/api/item/${its}`), 200);
  await as("admin", "POST", one, { action: "disable" });
  assert.equal(await status("pixel", "GET", "/api/spaces"), 401);
});

test("a daemon refused: its key opens nothing", async () => {
  keys.no = (await as("nobody", "POST", "/api/register", { kind: "daemon", name: "nope" })).body.key;
  accounts.refuse(admin(), accounts.waiting()[0].id);
  assert.equal(await status("no", "GET", "/api/spaces"), 401);
  assert.equal(await status("nobody", "POST", "/api/register", { kind: "daemon", name: "bad name!" }), 400);
});

test("the review's: a type holds only what a type is made of, and no name every object has gets in", async () => {
  const { types } = (await as("ana", "GET", "/api/types")).body, form = structuredClone(types.find((t: { starter: boolean }) => t.starter).form);
  form.tenancy.type = "Trouble";
  Object.assign(form, { name: "WORK", rules: 5, views: 5 });
  Object.assign(form.kinds.job, { prefix: "T" });
  form.kinds.job.states[0] = { name: "needs-decision", phase: "open", title: 7 };
  const r = await as("ana", "POST", "/api/types", { form });
  assert.equal(r.status, 201);
  assert.deepEqual([r.body.type.form.name, r.body.type.form.rules, r.body.type.form.kinds.job.prefix, r.body.type.form.kinds.job.states[0].title], ["type-trouble", undefined, undefined, "needs-decision"]);
  const made = await as("ana", "POST", "/api/tenancies", { type: "Trouble", title: "Working memory: ops", prefix: "TRBL" });
  assert.equal(made.status, 201);
  assert.equal(await status("ana", "GET", "/api/space/TRBL"), 404);   // not a space of tickets
  for (const p of ["/api/types", "/api/tenancies", "/api/spaces", "/api/waiting"]) assert.equal(await status("bob", "GET", p), 200, p);
  for (const bad of [null, 5, [], {}, { tenancy: 5 }, { tenancy: {}, kinds: [1] }, { tenancy: form.tenancy, kinds: { a: null } }, { tenancy: form.tenancy, version: 1, kinds: { a: { title: "A", states: [null] } } }])
    assert.equal(await status("ana", "POST", "/api/types", { form: bad }), 400, JSON.stringify(bad));
  const raw = await fetch(`${base}/api/tenancy/${made.body.tenancy.id}/words`, { method: "POST", headers: { Origin: base, "Content-Type": "application/json", Cookie: `eudaimonia=${encodeURIComponent(cookies.ana)}` },
    body: '{"words":{"kinds":{"__proto__":"OWNED"}}}' });
  assert.equal(raw.status, 400);
  assert.equal(({} as { title?: string }).title, undefined);
  assert.equal(await status("ana", "POST", "/api/space/WORK/items", { title: "x", kind: "constructor" }), 400);
});

test("the review's: nobody makes public, or rewords, what someone else made under theirs", async () => {
  assert.equal(await status("ana", "POST", "/api/spaces", { title: "Hers", prefix: "OWNS" }), 201);
  assert.equal(await status("ana", "POST", "/api/space/OWNS", { public: true }), 200);
  assert.equal(await status("ana", "POST", "/api/space/OWNS", { public: false }), 200);
  await as("admin", "POST", "/api/space/OWNS/items", { title: "An admin's" });
  assert.equal(await status("ana", "POST", "/api/space/OWNS", { public: true }), 403);
  assert.equal(await status("admin", "POST", "/api/space/OWNS", { public: true }), 200);
  const t = (await as("bob", "POST", "/api/tenancies", { type: "Software Tickets", title: "Bob's two", prefix: "BTWO" })).body.tenancy;
  assert.equal(await status("bob", "POST", `/api/tenancy/${t.id}/words`, { mode: "ai" }), 200);
  assert.equal(await status("admin", "POST", `/api/tenancy/${t.id}/levels`, { title: "Admin's", prefix: "ADML" }), 201);
  assert.equal(await status("bob", "POST", `/api/tenancy/${t.id}/words`, { mode: "human" }), 403);
});

test("the review's: a contributor changes only so much in a while; the house as much as it likes", async () => {
  const id = await ticket("bob", "Busy");
  let last = 0;
  for (let i = 0; i < 125; i++) last = await status("bob", "POST", `/api/item/${id}`, { action: "note", text: String(i) });
  assert.equal(last, 429);
  assert.equal(await status("ana", "POST", "/api/space/WORK/items", { title: "Ana's still" }), 201);
  for (let i = 0; i < 125; i++) last = await status("admin", "POST", `/api/item/${id}`, { action: "state", state: i % 2 ? "ready" : "in-progress" });
  assert.equal(last, 200);
});

test("the review's: twenty types a contributor", async () => {
  const { types } = (await as("ana", "GET", "/api/types")).body, form = types.find((t: { starter: boolean }) => t.starter).form;
  let last = 0;
  for (let i = 0; i < 21; i++) last = await status("ana", "POST", "/api/types", { form: { ...form, tenancy: { ...form.tenancy, type: `Many ${i}` } } });
  assert.equal(last, 409);
  assert.equal(await status("ana", "POST", "/api/types", { form: { ...form, tenancy: { ...form.tenancy, type: "Many 0" } } }), 201);   // one of hers, rewritten
});
