// E-11: THE DOOR: Redmine's API, answered from PRAXIS.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { px, type Db } from "../src/praxis.ts";
import { closedStates } from "../src/work.ts";
import { Door, holderOf, knowsPlaces, OWN_STATUSES, PLACES, type Book } from "../src/door.ts";
import { Mirror, MIRROR, type Get } from "../src/mirror.ts";
import { PROJECTS } from "../src/redmine.ts";

type Any = Record<string, any>;
const FIELDS = ["Ticket", "Run", "Order", "Commits"].map((name, k) => ({ id: k + 1, name }));
const STATUSES = [{ id: 8, name: "Backlog", is_closed: false }, { id: 2, name: "In progress", is_closed: false }, { id: 6, name: "Closed", is_closed: true }, { id: 7, name: "Superseded", is_closed: true }];
const TRACKERS = [{ id: 1, name: "Job", default_status: { id: 8, name: "Backlog" } }];
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const person = (id: number, login: string, lastname: string) => ({ id, login, firstname: "Lane", lastname, custom_fields: [{ id: 18, name: "Kind", value: "AI agent" }, { id: 16, name: "Daemon", value: "ONE" }] });
const book = (): Book => ({
  projects: Object.fromEntries(PROJECTS.map((p, k) => [p.ident, { id: k + 2, name: p.ident, identifier: p.ident, trackers: TRACKERS, issue_custom_fields: FIELDS }])),
  members: Object.fromEntries(PROJECTS.map((p) => [p.ident, [{ user: { id: 6, name: "Lane game" } }, { user: { id: 7, name: "Lane art" } }]])),
  statuses: [...STATUSES], priorities: [{ id: 2, name: "Normal", is_default: true }, { id: 3, name: "High" }], trackers: TRACKERS,
  users: [person(6, "lane-game", "game"), person(7, "lane-art", "art"), { ...person(5, "claude-sessions", "sessions"), firstname: "Claude" }], keys: { [hash("game's key")]: 6 }, floor: { issue: 50, journal: 90, version: 9, relation: 3 },
});
const none: Get = (async (path: string) => (path === "/trackers.json" ? { trackers: TRACKERS } : path === "/issue_statuses.json" ? { issue_statuses: [...STATUSES] }
  : path.includes("versions") ? { versions: [] } : path.startsWith("/issues/40") ? { issue: FIRST } : path.includes("project_id=daemons&") ? { issues: [FIRST], total_count: 1 } : { issues: [], total_count: 0 })) as Get;
const FIRST = { id: 40, subject: "T-1 One", description: "Words.", project: { id: 2, name: "daemons" }, tracker: { id: 1, name: "Job" }, status: { id: 8, name: "Backlog" }, priority: { id: 2, name: "Normal" },
  author: { id: 6, name: "Lane game" }, custom_fields: [{ id: 1, name: "Ticket", value: "T-1" }, { id: 2, name: "Run", value: "1" }, { id: 3, name: "Order", value: "1" }, { id: 4, name: "Commits", value: "" }],
  created_on: "2026-12-01T00:00:00Z", updated_on: "2026-12-01T00:00:00Z", closed_on: null, start_date: "2026-12-01" };

async function made(writes = true) {
  const open = () => new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: MIRROR });
  const p = open(), past = open(), mirror = new Mirror(p, none, { past }), b = book(), saved: Book[] = [];
  await mirror.run();
  let clock = Date.parse("2026-12-14T09:00:00Z");
  const door = new Door(p, past, mirror, b, { writes, now: () => new Date(clock += 1000), save: (x) => saved.push(x) });
  const ask = (method: string, path: string, body?: unknown, who = b.users[0]) => door.answer(method, path, who, body) as { code: number; json: Any };
  const ticket = (n: string, more: Any = {}) => ({ issue: { project_id: 2, tracker_id: 1, subject: `${n} New`, custom_fields: [{ id: 1, value: n }, { id: 2, value: "1" }, { id: 3, value: "2" }], ...more } });
  return { p, past, mirror, door, b, saved, ask, ticket, one: (id: number) => ask("GET", `/issues/${id}.json?include=journals,relations`).json.issue as Any };
}

test("a key says who asks, and nothing is answered without one", async () => {
  const { door, b } = await made();
  assert.equal(holderOf(b, "game's key")?.login, "lane-game");
  for (const k of ["wrong", "", undefined, hash("game's key")]) assert.equal(holderOf(b, k), null);
  for (const path of ["/issues.json", "/issues/40.json", "/users/current.json"]) assert.equal(door.answer("GET", path, null, null).code, 401);
  assert.deepEqual(door.answer("GET", "/issues/40", null, null), { code: 302, to: "https://eudaimonia.daemons.codemusic.ca/dashboard#ticket=T-1" });
});

test("while Redmine keeps the tickets, the door only reads", async () => {
  const { ask, ticket } = await made(false);
  assert.equal(ask("GET", "/issues/40.json").code, 200);
  assert.equal(ask("PUT", "/issues/40.json", { issue: { notes: "x" } }).code, 403);
  assert.equal(ask("POST", "/issues.json", ticket("T-2")).code, 403);
});

test("a ticket is changed as Redmine changes one, and its history says what, when and by whom", async () => {
  const { ask, one, p } = await made();
  assert.equal(ask("PUT", "/issues/40.json", { issue: { status_id: 6, assigned_to_id: 7, priority_id: 3, notes: "Done.", custom_fields: [{ id: 4, value: "DAEMONS@abc" }] } }).code, 204);
  const i = one(40);
  assert.deepEqual([i.status, i.assigned_to, i.priority.name, i.updated_on, i.closed_on], [STATUSES[2], { id: 7, name: "Lane art" }, "High", "2026-12-14T09:00:01Z", "2026-12-14T09:00:01Z"]);
  assert.deepEqual(i.journals.map((j: Any) => [j.id, j.user.name, j.notes, j.details.map((d: Any) => [d.name, d.old_value, d.new_value])]),
    [[1000001, "Lane game", "Done.", [["status_id", "8", "6"], ["assigned_to_id", null, "7"], ["priority_id", "2", "3"], ["4", null, "DAEMONS@abc"]]]]);
  const it = p.items(p.spaces().find((s) => s.prefix === "T")!.id)[0];
  assert.deepEqual([it.handle, it.state, it.fields.lane, it.fields.commits], ["T-1", "closed", "art", "DAEMONS@abc"]);
  // a note alone; nothing at all; opened again, it was still closed then
  ask("PUT", "/issues/40.json", { issue: { notes: "More." } });
  assert.equal(one(40).journals.length, 2);
  const at = one(40).updated_on;
  assert.equal(ask("PUT", "/issues/40.json", { issue: { status_id: 6 } }).code, 204);
  assert.equal(one(40).updated_on, at);
  ask("PUT", "/issues/40.json", { issue: { status_id: 8, assigned_to_id: "" } });
  assert.deepEqual([one(40).closed_on, one(40).assigned_to], ["2026-12-14T09:00:01Z", undefined]);
});

test("a ticket is opened; two sessions taking one number are told apart as Redmine's tool expects", async () => {
  const { ask, ticket, one, p } = await made();
  const a = ask("POST", "/issues.json", ticket("T-2", { assigned_to_id: 6 })), b = ask("POST", "/issues.json", ticket("T-2"));
  assert.deepEqual([a.code, a.json.issue.id, b.json.issue.id], [201, 1000001, 1000002]);
  assert.deepEqual([a.json.issue.status.name, a.json.issue.author.name, a.json.issue.start_date], ["Backlog", "Lane game", "2026-12-14"]);
  const twins = () => ask("GET", "/issues.json?project_id=daemons&status_id=*&cf_1=T-2").json.issues.map((i: Any) => i.id);
  assert.deepEqual(twins(), [1000002, 1000001]);
  assert.equal(ask("PUT", "/issues/1000002.json", { issue: { status_id: 7, subject: "(id clash, see T-2) New", notes: "Taken.", custom_fields: [{ id: 1, value: "T-2-clash-1000002" }] } }).code, 204);
  assert.deepEqual([twins(), one(1000002).status.name, one(1000002).journals.length], [[1000001], "Superseded", 1]);
  assert.equal(ask("POST", "/issues.json", ticket("T-3")).json.issue.id, 1000003);
  assert.deepEqual(p.items(p.spaces().find((s) => s.prefix === "T")!.id).map((i) => i.handle), ["T-1", "T-2", "T-3"]);
});

test("a relation, a cycle and a lane's daemon", async () => {
  const { ask, ticket, one, b, saved } = await made();
  ask("POST", "/issues.json", ticket("T-2"));
  const relation = { relation: { issue_to_id: 40, relation_type: "relates" } };
  assert.equal(ask("POST", "/issues/1000001/relations.json", relation).code, 201);
  assert.equal(ask("POST", "/issues/1000001/relations.json", relation).code, 422);
  assert.deepEqual([1000001, 40].map((n) => one(n).relations.map((r: Any) => [r.issue_id, r.issue_to_id])), [[[1000001, 40]], [[1000001, 40]]]);
  assert.deepEqual(one(40).journals[0].details, [{ property: "relation", name: "relates", old_value: null, new_value: "1000001" }]);
  const v = ask("POST", "/projects/daemons/versions.json", { version: { name: "R2C1F", due_date: "2026-12-27", description: "It.", status: "open", sharing: "none" } });
  assert.deepEqual([v.code, v.json.version.id], [201, 1000001]);
  assert.equal(ask("POST", "/projects/daemons/versions.json", { version: { name: "R2C1F" } }).code, 422);
  ask("PUT", "/issues/40.json", { issue: { fixed_version_id: 1000001 } });
  assert.deepEqual(ask("GET", "/issues.json?fixed_version_id=1000001&status_id=*").json.issues.map((i: Any) => i.id), [40]);
  assert.equal(ask("PUT", "/my/account.json", { user: { custom_fields: [{ id: 16, value: "TWO" }] } }).code, 204);
  assert.deepEqual([ask("GET", "/users/current.json").json.user.custom_fields[1].value, saved.length, b.users[1].custom_fields[1].value], ["TWO", 1, "ONE"]);
  assert.equal(ask("PUT", "/my/account.json", { user: { custom_fields: [{ id: 18, value: "Person" }] } }).code, 422);
  assert.equal(ask("PUT", "/my/account.json", { user: { login: "admin" } }).code, 422);
});

test("what it does not know, it refuses, and changes nothing", async () => {
  const { ask, ticket, one } = await made();
  const was = JSON.stringify(one(40));
  for (const q of ["author_id=6", "status_id=nope", "sort=subject", "updated_on=yesterday", "project_id=nowhere"]) assert.ok(ask("GET", `/issues.json?${q}`).code >= 400, q);
  for (const issue of [{ status_id: 99 }, { assigned_to_id: 99 }, { fixed_version_id: 99 }, { subject: "" }, { subject: "x".repeat(256) }, { project_id: 3 }, { parent_issue_id: 1 }, { notes: { a: 1 } },
    { private_notes: true }, { custom_fields: [{ id: 99, value: "x" }] }, { custom_fields: [{ id: 1, value: "T-9" }] }, { custom_fields: [{ id: 1, value: "" }] }, { custom_fields: [{ id: 3, value: "x" }] }, { custom_fields: {} }, null])
    assert.equal(ask("PUT", "/issues/40.json", { issue }).code, 422, JSON.stringify(issue));
  for (const n of ["", "C-1", "T-x", "T-1a"]) assert.equal(ask("POST", "/issues.json", ticket(n)).code, 422, n);
  for (const [m, path] of [["DELETE", "/issues/40.json"], ["POST", "/users.json"], ["PUT", "/issues/999.json"], ["GET", "/issues/999.json"], ["GET", "/issues/999"]]) assert.equal(ask(m, path, {}).code, 404, path);
  assert.equal(JSON.stringify(one(40)), was);
});

test("two lanes say the same thing in the same second, and both are heard, in order; nobody is guessed", async () => {
  const { ask, one, b, door, p } = await made();
  door["o"].now = () => new Date("2026-12-14T10:00:00Z");
  for (const u of b.users.slice(0, 2)) assert.equal(ask("PUT", "/issues/40.json", { issue: { notes: "**Approve**" } }, u).code, 204);
  ask("PUT", "/issues/40.json", { issue: { notes: "Then this.", status_id: 2 } });
  assert.deepEqual(one(40).journals.map((j: Any) => [j.user.name, j.notes]), [["Lane game", "**Approve**"], ["Lane art", "**Approve**"], ["Lane game", "Then this."]]);
  assert.deepEqual(door.check(), []);
  b.users = b.users.slice(1);   // whoever opened it is gone from the book
  assert.deepEqual(door.check(), ["lane:game, whom the book does not know"]);
  assert.equal(ask("PUT", "/issues/40.json", { issue: { notes: "x" } }).code, 404);
  assert.equal(p.items(p.spaces().find((s) => s.prefix === "T")!.id)[0].fields.author, "lane:game");
});
test("a change PRAXIS will not take leaves no history behind", async () => {
  const { p, past, door, ask } = await made();
  const was = past.items(past.spaces()[0]?.id ?? "").length;
  door["book"].statuses = [...door["book"].statuses, { id: 33, name: "Nowhere", is_closed: false }];
  assert.throws(() => ask("PUT", "/issues/40.json", { issue: { status_id: 33 } }), /would not take/);
  assert.equal(past.items(past.spaces()[0]?.id ?? "").length, was);
  assert.equal(p.items(p.spaces().find((s) => s.prefix === "T")!.id)[0].state, "backlog");
});

test("a ticket the door opened, once it is back in Redmine under another id, is the same ticket; another's twin is not", async () => {
  const { ask, ticket, p, past } = await made();
  ask("POST", "/issues.json", ticket("T-2"));
  const mirror = new Mirror(p, none, { past }), back = { ...FIRST, id: 41, subject: "T-2 New", custom_fields: [{ id: 1, name: "Ticket", value: "T-2" }] };
  mirror.take([{ ...back, description: "From Redmine." } as never, PROJECTS[0]]);
  const all = () => p.items(p.spaces().find((s) => s.prefix === "T")!.id).map((i) => [i.handle, i.fields.redmine, i.fields.description]);
  assert.deepEqual(all(), [["T-1", 40, "Words."], ["T-2", 41, "From Redmine."]]);
  ask("POST", "/issues.json", ticket("T-3"));
  assert.throws(() => mirror.take([{ ...back, id: 43, subject: "T-3 A wholly different job", custom_fields: [{ id: 1, name: "Ticket", value: "T-3" }] } as never, PROJECTS[0]]), /T-3/);
  assert.equal(all()[2][1], 1000001);   // a number alone is no proof
  assert.throws(() => mirror.take([{ ...FIRST, id: 42, description: "A twin." } as never, PROJECTS[0]]), /T-1/);
  assert.equal(all()[0][2], "Words.");
});

test("a note is taken back by whoever wrote it, or by the sessions, and is nowhere in PRAXIS", async () => {
  const { ask, one, b, p } = await made();
  ask("PUT", "/issues/40.json", { issue: { notes: "A secret.", status_id: 2 } });
  ask("PUT", "/issues/40.json", { issue: { notes: "Plain." } });
  const [j] = one(40).journals, was = one(40).updated_on, unsay = (said: Any, who = b.users[0]) => ask("POST", "/issues/40/unsay.json", said, who).code;
  for (const said of [{}, { at: j.created_on }, { at: j.created_on, starts: "" }, { at: j.created_on, starts: "Other" }, { at: "2026-01-01T00:00:00Z", starts: "A secret" }]) assert.equal(unsay(said), 422);
  assert.equal(unsay({ at: j.created_on, starts: "A secret" }, b.users[1]), 403);
  assert.equal(unsay({ at: j.created_on, starts: "A secret" }), 204);
  assert.deepEqual(one(40).journals.map((x: Any) => [x.notes, x.details.length]), [["", 1], ["Plain.", 0]]);
  assert.ok(one(40).updated_on > was);
  assert.doesNotMatch(JSON.stringify(p.missing({})), /A secret/);
  assert.equal(unsay({ at: one(40).journals[1].created_on, starts: "Plain" }, b.users[2]), 204);
  assert.equal(one(40).journals.length, 1);
});

test("T-906: a note is reworded by whoever wrote it, or by the sessions; it keeps its writer, its time and its place, and its old words are nowhere", async () => {
  const { ask, one, b, p } = await made();
  ask("PUT", "/issues/40.json", { issue: { notes: "Put into R1 wrongly.", status_id: 2 } });
  ask("PUT", "/issues/40.json", { issue: { notes: "Plain." } });
  const [j, k] = one(40).journals, was = one(40).updated_on, resay = (said: Any, who = b.users[0]) => ask("POST", "/issues/40/resay.json", said, who).code;
  for (const said of [{ at: j.created_on, starts: "Put into" }, { at: j.created_on, starts: "Put into", text: " " }, { at: j.created_on, starts: "Other", text: "Refined." }, { at: j.created_on, text: "Refined." }]) assert.equal(resay(said), 422);
  assert.equal(resay({ at: j.created_on, starts: "Put into", text: "Refined into R1." }, b.users[1]), 403);
  assert.equal(resay({ at: j.created_on, starts: "Put into", text: "Refined into R1." }, b.users[2]), 204);
  assert.deepEqual(one(40).journals.map((x: Any) => [x.notes, x.user.id, x.created_on, x.details.length]),
    [["Refined into R1.", j.user.id, j.created_on, 1], ["Plain.", k.user.id, k.created_on, 0]]);
  assert.ok(one(40).updated_on > was);
  assert.doesNotMatch(JSON.stringify(p.missing({})), /wrongly/);
  assert.equal(resay({ at: j.created_on, starts: "Refined", text: "Refined into R1." }), 204);   // the same words: nothing to do
  assert.equal(one(40).journals.length, 2);
});

test("E-119, T-880: a ticket takes a Band, a Field and a Goal once the book and the form know them, and is told once", async () => {
  const { p, b, mirror, ask, one } = await made();
  for (const x of Object.values(b.projects)) x.issue_custom_fields = [...FIELDS];
  const widen = () => mirror.widen(PLACES.map((f) => f.name)), form = () => p.spaces().find((s) => s.prefix === "T")!.form!;
  assert.equal(knowsPlaces(b), true); assert.equal(knowsPlaces(b), false);
  const was = form().version;
  widen(); widen();
  assert.equal(form().version, was + 1);
  const put = (band: string, field: string, goal = "") => ask("PUT", "/issues/40.json", { issue: { notes: "Sent.", custom_fields: [{ id: 101, value: band }, { id: 102, value: field }, { id: 103, value: goal }] } }).code;
  const at = () => one(40).custom_fields.filter((f: Any) => f.id > 100).map((f: Any) => [f.name, f.value]);
  assert.deepEqual(at(), [["Band", null], ["Field", null], ["Goal", null], ["Quest", null], ["Revolution", null], ["Testing", null], ["Estimate", null], ["Pull request", null], ["Needs approval", null], ["Waystep of", null], ["Duplicate of", null], ["Tests", null]]);
  assert.equal(put("band-1", "field-3", "G-2"), 204);
  assert.deepEqual(at(), [["Band", "band-1"], ["Field", "field-3"], ["Goal", "G-2"], ["Quest", null], ["Revolution", null], ["Testing", null], ["Estimate", null], ["Pull request", null], ["Needs approval", null], ["Waystep of", null], ["Duplicate of", null], ["Tests", null]]);
  const it = p.item(p.spaces().flatMap((s) => p.items(s.id)).find((i) => i.handle === "T-1")!.id)!;
  assert.deepEqual([it.fields.band, it.fields.field, it.fields.goal, it.fields.run], ["band-1", "field-3", "G-2", "1"]);
  assert.equal(put("", ""), 204);
  assert.deepEqual(at().map((f: string[]) => f[1] || null), Array(PLACES.length).fill(null));
});

test("T-896: a lane says only the user merges it, adds to that, and never takes it back; the sessions' key may", async () => {
  const { door, b, mirror, one } = await made();
  for (const x of Object.values(b.projects)) x.issue_custom_fields = [...FIELDS];
  knowsPlaces(b); mirror.widen(PLACES.map((f) => f.name));
  const as = (id: number, value: string) => door.answer("PUT", "/issues/40.json", b.users.find((u) => u.id === id)!, { issue: { custom_fields: [{ id: 109, value }] } }).code;
  assert.equal(as(6, "game: money"), 204);
  assert.equal(as(7, "game: money\nart: its words"), 204);
  for (const v of ["", "game: nothing", "art: its words"]) assert.equal(as(6, v), 403);
  assert.equal(one(40).custom_fields.find((f: Any) => f.id === 109).value, "game: money\nart: its words");
  assert.equal(as(5, ""), 204);
});

test("E-135: the Latent Backlog is a status once the book and the form know it, and no new ticket starts in it", async () => {
  const { p, b, mirror, ask, one } = await made();
  const form = () => p.spaces().find((s) => s.prefix === "T")!.form!, first = form().kinds.job.states[0].name;
  assert.equal(ask("PUT", "/issues/40.json", { issue: { status_id: 101 } }).code, 422);
  knowsPlaces(b); knowsPlaces(b);
  assert.equal(b.statuses.filter((s) => s.name === "Latent Backlog").length, 1);
  const widen = () => mirror.widen(PLACES.map((f) => f.name), OWN_STATUSES);
  widen(); const version = form().version; widen();
  assert.equal(form().version, version);
  assert.equal(form().kinds.job.states[0].name, first);
  assert.equal(ask("PUT", "/issues/40.json", { issue: { status_id: 101, notes: "An idea." } }).code, 204);
  assert.deepEqual(one(40).status, { id: 101, name: "Latent Backlog", is_closed: false });
  assert.equal(p.item(p.spaces().flatMap((s) => p.items(s.id)).find((i) => i.handle === "T-1")!.id)!.state, "latent-backlog");
});

test("T-893: Done pays and takes Testing; opened again it gives both back; a duplicate is closed and pays nothing", async () => {
  const { p, b, mirror, ask, one } = await made();
  for (const x of Object.values(b.projects)) x.issue_custom_fields = [...FIELDS];
  knowsPlaces(b); mirror.widen(PLACES.map((f) => f.name), OWN_STATUSES); mirror.widen(PLACES.map((f) => f.name), OWN_STATUSES);
  const id = (name: string) => b.statuses.find((s) => s.name === name)!.id, testing = PLACES.find((f) => f.name === "Testing")!.id;
  const put = (issue: Any) => ask("PUT", "/issues/40.json", { issue }).code;
  const said = () => one(40).custom_fields.find((f: Any) => f.name === "Testing").value;
  const item = () => p.item(p.spaces().flatMap((s) => p.items(s.id)).find((i) => i.handle === "T-1")!.id)!;
  const paid = () => p.ledger().filter((e: Any) => e.item === item().id && e.op === "award" && !e.back).length;
  const open = () => ask("GET", "/issues.json?status_id=open&limit=100").json.issues.some((i: Any) => i.id === 40);
  put({ status_id: id("In progress") });
  assert.equal(put({ custom_fields: [{ id: testing, value: "Tested" }] }), 422);   // not Done
  assert.equal(put({ status_id: id("Done"), custom_fields: [{ id: testing, value: "Testing in progress" }] }), 204);
  assert.deepEqual([one(40).status.is_closed, said(), item().state, paid(), open()], [true, "Testing in progress", "done", 1, false]);
  assert.equal(put({ custom_fields: [{ id: testing, value: "Maybe" }] }), 422);
  assert.equal(put({ status_id: id("Re-Open"), notes: "Wrong." }), 204);
  assert.deepEqual([said(), item().state, paid(), open()], [null, "re-open", 0, true]);
  assert.deepEqual(one(40).journals.at(-1).details.map((d: Any) => d.name), ["status_id", String(testing)]);
  assert.equal(put({ status_id: id("Duplicate") }), 204);
  assert.deepEqual([paid(), open()], [0, false]);
  for (const s of p.spaces().filter((x) => x.form)) assert.equal(new Set(closedStates(s.form)).size, 5);
});

test("T-897: a Waystep is one level deep, its Challenge ends after it, and is told when the last one has", async () => {
  const { door, p, b, mirror, ask, one, ticket } = await made();
  for (const x of Object.values(b.projects)) x.issue_custom_fields = [...FIELDS];
  knowsPlaces(b); mirror.widen(PLACES.map((f) => f.name), OWN_STATUSES); mirror.widen(PLACES.map((f) => f.name), OWN_STATUSES);
  const st = (name: string) => b.statuses.find((s) => s.name === name)!.id, cf = (id: number, value: string) => ({ custom_fields: [{ id, value }] });
  const open = (n: string, project = 2, more: Any = {}) => { const t = ticket(n); return ask("POST", "/issues.json", { issue: { ...t.issue, project_id: project, custom_fields: [...t.issue.custom_fields, ...(more.custom_fields ?? [])] } }); };
  const put = (id: number, issue: Any) => ask("PUT", `/issues/${id}.json`, { issue });
  const eud = b.projects.eudaimonia.id, made_ = (r: { json: Any }) => r.json.issue.id as number;
  const t2 = made_(open("T-2", 2, cf(110, "T-1"))), e1 = made_(open("E-1", eud)), t3 = made_(open("T-3"));
  assert.equal(put(e1, cf(110, "T-1")).code, 204);   // another project's may be one
  for (const [id, of] of [[40, "T-1"], [t3, "T-2"], [40, "T-3"], [t3, "T-99"], [t3, "nonsense"]] as const) assert.equal(put(id, cf(110, of)).code, 422, `${id} in ${of}`);
  assert.equal(open("T-4", 2, cf(110, "T-2")).code, 422);
  const refused = put(40, { status_id: st("Done") });
  assert.equal(refused.code, 422);
  assert.match(JSON.stringify(refused.json), /T-1 has Waysteps still open: (T-2, E-1|E-1, T-2)/);
  assert.equal(put(40, { status_id: st("Cancelled") }).code, 422);
  const told = () => one(40).journals.filter((j: Any) => j.notes.startsWith("Its Waysteps are all finished"));
  assert.equal(put(t2, { status_id: st("Done") }).code, 204);
  assert.equal(told().length, 0);
  assert.equal(put(e1, { status_id: st("Cancelled") }).code, 204);
  assert.deepEqual(told().map((j: Any) => [j.user.name, j.notes]), [["Lane game", "Its Waysteps are all finished (T-2): check that they work together, then finish it."]]);
  assert.equal(one(40).status.is_closed, false);   // never by itself
  assert.deepEqual(ask("GET", "/issues.json?status_id=closed&cf_110=*").json.issues.map((i: Any) => i.id).sort(), [t2, e1].sort());
  assert.equal(put(40, { status_id: st("Done") }).code, 204);
  assert.equal(put(t3, cf(110, "T-1")).code, 422);   // a finished Challenge takes no more
  assert.equal(new Set(one(40).journals.map((j: Any) => j.id)).size, one(40).journals.length);
  assert.equal(p.items(p.spaces().find((s) => s.prefix === "T")!.id).find((i) => i.handle === "T-2")!.fields.waystep_of, "T-1");
  void door;
});

test("T-897: a Duplicate names its twin and loses it when opened again; a QA ticket's set; links are taken away", async () => {
  const { b, mirror, ask, one, ticket } = await made();
  for (const x of Object.values(b.projects)) x.issue_custom_fields = [...FIELDS];
  knowsPlaces(b); mirror.widen(PLACES.map((f) => f.name), OWN_STATUSES); mirror.widen(PLACES.map((f) => f.name), OWN_STATUSES);
  const st = (name: string) => b.statuses.find((s) => s.name === name)!.id, said = (id: number, name: string) => one(id).custom_fields.find((f: Any) => f.name === name).value;
  const put = (id: number, issue: Any) => ask("PUT", `/issues/${id}.json`, { issue }).code;
  const t2 = ask("POST", "/issues.json", ticket("T-2")).json.issue.id, t3 = ask("POST", "/issues.json", ticket("T-3")).json.issue.id;
  assert.equal(put(t2, { custom_fields: [{ id: 111, value: "T-1" }] }), 422);   // not a Duplicate
  assert.equal(put(t2, { status_id: st("Duplicate"), custom_fields: [{ id: 111, value: "T-2" }] }), 422);
  assert.equal(put(t2, { status_id: st("Duplicate"), custom_fields: [{ id: 111, value: "T-1" }] }), 204);
  assert.equal(said(t2, "Duplicate of"), "T-1");
  assert.equal(put(t2, { status_id: st("In progress") }), 204);
  assert.equal(said(t2, "Duplicate of"), null);
  assert.equal(put(t3, { custom_fields: [{ id: 112, value: "T-1, T-2 T-1" }] }), 204);
  assert.equal(said(t3, "Tests"), "T-1 T-2");
  for (const v of ["T-3", "T-1 T-99"]) assert.equal(put(t3, { custom_fields: [{ id: 112, value: v }] }), 422);
  const rel = (path: string, to: number) => ask("POST", `/issues/${path}`, { relation: { issue_to_id: to, relation_type: "blocks" } }).code;
  assert.equal(rel("40/relations.json", t2), 201);
  assert.equal(one(40).relations.length, 1);
  assert.equal(rel(`${t2}/unrelate.json`, 40), 204);   // whichever way round
  assert.deepEqual([one(40).relations, one(t2).relations].map((r) => (r ?? []).length), [0, 0]);
  assert.equal(rel(`${t2}/unrelate.json`, 40), 404);
  assert.equal(rel("40/relations.json", t2), 201);
});

test("E-186: a pair keeps the strongest of its links, and nothing waits on itself", async () => {
  const { p, ask, ticket, one } = await made();
  const [t2, t3] = ["T-2", "T-3"].map((k) => ask("POST", "/issues.json", ticket(k)).json.issue.id), t1 = 40;
  const link = (from: number, type: string, to: number) => { const r = ask("POST", `/issues/${from}/relations.json`, { relation: { issue_to_id: to, relation_type: type } }); return r.code === 201 ? 201 : `${r.code} ${r.json.errors[0]}`; };
  const has = (id: number) => (one(id).relations ?? []).map((r: Any) => [r.issue_id, r.relation_type, r.issue_to_id]);
  // a stronger one takes the weaker one's place, said on both tickets
  assert.equal(link(t1, "relates", t2), 201);
  assert.equal(link(t1, "precedes", t2), 201);
  assert.deepEqual(has(t1), [[t1, "precedes", t2]]);
  assert.equal(link(t1, "blocks", t2), 201);
  assert.deepEqual([has(t1), has(t2)], [[[t1, "blocks", t2]], [[t1, "blocks", t2]]]);
  assert.deepEqual(one(t2).journals.at(-1).details.map((d: Any) => [d.name, d.old_value, d.new_value]), [["follows", "40", null], ["blocked", null, "40"]]);
  // the same again, or less, says nothing new
  for (const [a, type, b] of [[t1, "blocks", t2], [t1, "precedes", t2], [t1, "relates", t2], [t2, "relates", t1]] as const) assert.match(String(link(a, type, b)), /^422 T-1 blocks T-2 already/);
  // nor can two, or a ring, wait on each other
  assert.match(String(link(t2, "blocks", t1)), /^422 .*T-1 blocks T-2/);
  assert.match(String(link(t2, "precedes", t1)), /^422 .*T-1 blocks T-2/);
  assert.equal(link(t2, "blocks", t3), 201);
  assert.match(String(link(t3, "blocks", t1)), /^422 T-3 waits for T-1 already: they would wait on each other/);
  assert.equal(link(t3, "relates", t1), 201);
  // where one was made from the other, that stands beside it, whatever is linked or unlinked
  const item = (k: string) => p.spaces().flatMap((s) => p.items(s.id)).find((i) => i.handle === k)!.id;
  p.link(item("T-3"), "made-from", item("T-2"));
  assert.deepEqual(has(t3).map((r: Any) => r[1]).sort(), ["blocks", "copied_to", "relates"]);
  assert.equal(ask("POST", `/issues/${t3}/unrelate.json`, { relation: { issue_to_id: t2 } }).code, 204);
  assert.deepEqual(has(t3).map((r: Any) => r[1]).sort(), ["copied_to", "relates"]);
  assert.equal(link(t2, "blocks", t3), 201);
});
