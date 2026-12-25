// CALLOW SCHOOL's door on the site (the daemon apps, stage 3): the CALLOW SCHOOL app's token opens /api/school and the
// check page is public; another app's token is refused; no learner, no course.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { px, type Db } from "../src/praxis.ts";
import { School, checkPage, readHouse } from "../src/school.ts";
import { Courses } from "../src/courses.ts";
import { makeServer } from "../src/server.ts";

let server: Server, base = "";
const PW = "a long enough password";
const house = readHouse(join(import.meta.dirname, "../school/house.json"));

before(async () => {
  const dir = mkdtempSync(join(tmpdir(), "eudaimonia-school-"));
  writeFileSync(join(dir, "cards.json"), JSON.stringify({ type_colours: {}, cards: {} }));
  const accounts = new Accounts(join(dir, "accounts.json"), 1 << 10);
  await accounts.open();
  assert.equal(await accounts.register("rowan", PW), true);
  accounts.approve(accounts.byName("admin")!, accounts.waiting()[0].id, "contributor");
  const sp = new px.Praxis(new DatabaseSync(":memory:") as unknown as Db, { actor: "eudaimonia" });
  const school = new School(sp, house);
  const courses = new Courses(sp, { house: house.title, hub: async () => ({ plan: [{ title: "One", lessons: [{ title: "a" }] }] }),
                                    teachers: () => [{ id: 255, name: "PERIHELION", types: [], nature: null, staff: true }] });
  server = makeServer({ accounts, avatars: new Avatars(join(dir, "cards.json"), dir), web: join(import.meta.dirname, "..", "web"), log: () => {}, school, courses });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(() => new Promise<void>((r) => { server.closeAllConnections(); server.close(() => r()); }));

async function call(method: string, path: string, body?: unknown, bearer?: string) {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (bearer) headers.Authorization = `Bearer ${bearer}`;
  const r = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, body: (r.headers.get("content-type") ?? "").includes("json") ? await r.json() : await r.text() };
}
const signIn = async (app: string) => (await call("POST", "/api/apps/signin", { name: "rowan", password: PW, app })).body.token as string;

test("the CALLOW SCHOOL app enrols, reads a lesson and keeps it; another app's token is refused; no learner, no course", async () => {
  const t = await signIn("callow");
  assert.equal((await call("GET", "/api/school")).status, 401);
  assert.equal((await call("GET", "/api/school", undefined, await signIn("daebook"))).status, 403);
  const v = await call("GET", "/api/school", undefined, t);
  assert.equal(v.status, 200);
  assert.equal(v.body.enrolled, false);
  assert.equal(v.body.course.floors.length, 7);
  assert.equal((await call("POST", "/api/school", { do: "enrol" }, t)).body.enrolled, true);
  const l = await call("GET", "/api/school/lesson/1.1", undefined, t);
  assert.match(l.body.lesson.board, /A name is a handle/);
  const r = await call("POST", "/api/school", { do: "read", lesson: "1.1" }, t);
  assert.deepEqual(r.body.read, ["1.1"]);
  assert.equal((await call("POST", "/api/school", { do: "sit" }, t)).status, 409, "the exam waits for every lesson");
  assert.equal((await call("POST", "/api/school", { do: "nonsense" }, t)).status, 400);
});

test("the check page is public, and says it is not a real qualification", async () => {
  const r = await call("GET", "/cs/CS-0042");
  assert.equal(r.status, 404);
  assert.match(String(r.body), /not a real qualification/);
  assert.ok(!/<style|style=/.test(String(r.body)), "the site's own rules let no page carry its styles inside it");
  const sheet = /<link rel="stylesheet" href="([^"]+)">/.exec(String(r.body))![1], css = await call("GET", sheet);
  assert.equal(css.status, 200); assert.match(String(css.body), /\.k\b/);
  assert.match(checkPage(null, "CS-0042", "b{}"), /<style>b\{\}<\/style>/, "a copy kept as a file carries its own");
});

test("stage 4: a member starts a course of their own through the app's token, and reads it back", async () => {
  const t = await signIn("callow");
  const c = await call("POST", "/api/school", { do: "start", subject: "trees" }, t);
  assert.equal(c.status, 200);
  assert.equal(c.body.teacher.name, "PERIHELION");
  await new Promise((r) => setTimeout(r, 20));
  const v = await call("GET", `/api/school/course/${c.body.id}`, undefined, t);
  assert.deepEqual(v.body.modules.map((m: { title: string }) => m.title), ["One"]);
  assert.equal((await call("GET", "/api/school/courses", undefined, t)).body.courses.length, 1);
  assert.equal((await call("POST", "/api/school", { do: "start" }, t)).status, 400);
});
