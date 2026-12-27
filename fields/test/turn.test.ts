// C-767: the project lead, by text.
import assert from "node:assert/strict";
import { request } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { Letters } from "../src/dmail/letters.ts";
import { DMail } from "../src/dmail/routes.ts";
import { Engine } from "../src/engine.ts";
import { Eudaimonia } from "../src/eudaimonia.ts";
import { makeServer } from "../src/server.ts";
import { Store } from "../src/store.ts";

test("a turn by text: the key alone, the lead alone, the same comm as in the browser", async (t) => {
  const eud = new Eudaimonia("http://e", (async (u: any, o: any) => {
    const p = new URL(u).pathname, key = o.headers["X-Text-Key"], cookie = /eudaimonia=(.+)/.exec(o.headers.cookie ?? "")?.[1];
    if (key !== undefined && !["good", "guest"].includes(key)) return Response.json({ error: "no" }, { status: 401 });
    if (p === "/api/me") return Response.json({ account: key || cookie ? { id: key === "guest" ? "g" : "lead", name: "lead", kind: "person", admin: key !== "guest" } : null });
    if (p === "/api/company") return key === "good" ? Response.json({ fields: [{ name: "Worlds", lanes: ["game", "art"] }, { name: "Companions", lanes: ["app"] }] }) : Response.json({}, { status: 403 });
    if (p === "/api/company/log") return Response.json({}, { status: 403 });
    if (p === "/api/board") return Response.json({ board: { lanes: ["game", "art", "app"].map((l, i) => ({ lane: l, daemon: i + 1, daemonName: l.toUpperCase() })) } });
    return Response.json({ lane: {} });
  }) as typeof fetch);
  const store = new Store(":memory:"), letters = new Letters(":memory:"), asked: string[] = [];
  const engine = new Engine(store, eud, async (o) => { asked.push(o.how); return o.how.startsWith("Do not answer") ? "art" : `from ${o.name}`; });
  const s = makeServer({ store, eud, engine, dmail: new DMail(letters, async () => null, true), web: ".", signIn: 1 }).listen(0, "127.0.0.1");
  await new Promise((r) => s.once("listening", r));
  t.after(() => s.close());
  const port = (s.address() as AddressInfo).port;
  const call = (path: string, b?: unknown, headers: Record<string, string> = { "x-text-key": "good" }) => new Promise<{ status: number; j: any }>((ok) => {
    const q = request({ port, host: "127.0.0.1", path, method: b ? "POST" : "GET", headers }, (r) => { let d = ""; r.on("data", (c) => (d += c)); r.on("end", () => ok({ status: r.statusCode!, j: JSON.parse(d) })); });
    q.end(b ? JSON.stringify(b) : undefined);
  });

  assert.deepEqual((await call("/api/turn", { lane: "game", text: "email x@example.com" })).j.answers, [{ lane: "game", name: "GAME", text: "from GAME" }]);
  const [comm] = store.list("lead");
  assert.deepEqual([comm.kind, comm.members, asked.some((h) => h.includes("SUBJECT"))], ["direct", ["game"], false]);
  await call("/api/turn", { lane: "game", text: "again" });
  assert.equal(store.list("lead").length, 1);
  assert.equal((await call("/api/turn", { field: "Worlds", text: "hm" })).j.answers[0].lane, "art");
  await call("/api/turn", { field: "Worlds", text: "hm" });
  assert.equal(store.list("lead").filter((c) => c.name === "Worlds").length, 1);
  assert.equal((await call("/api/turn", { all: true, text: "hm" })).status, 200);
  assert.deepEqual((await call("/api/roster")).j.roster.map((e: any) => e.field), ["Worlds", "Worlds", "Companions"]);

  assert.equal((await call("/api/dmail", { do: "email", emails: ["x@example.com"], to: "art", subject: "S", body: "B" })).status, 200);
  const [l] = letters.user().sent ?? (letters.user() as any).letters;
  assert.deepEqual([l.to, l.subject, l.kind], ["art", "S", "request"], "always a letter, never an email");

  // E-185: a daemon's letter read by text, and answered
  const org = [{ lane: "art", role: "resolution-conductor", field: "Worlds" }, { lane: "game", role: "engineer", field: "Worlds" }] as any;
  letters.setCap(1);
  const id = letters.send(org, "art", { kind: "request", subject: "The pier", body: "Three ways." }), late = letters.send(org, "art", { kind: "request", subject: "Past the cap", body: "Not yet." });
  assert.equal(letters.user().unread, 1);
  assert.deepEqual((await call("/api/dmail", { do: "letter", id })).j, { letter: { id, from: "art", subject: "The pier", body: "Three ways." } });
  assert.equal(letters.user().unread, 0, "read is read");
  const mailed: unknown[] = []; letters.canEmail = ((...a: unknown[]) => { mailed.push(a); throw new Error("no"); }) as any;
  assert.deepEqual(await call("/api/dmail", { re: id, body: "The second.", people: true, to: "game", emails: ["x@example.com"] }), { status: 200, j: { ok: true } });
  const back = letters.user().sent.at(-1)!, mine = letters.user().sent.find((x) => x.body === "The second.")!;
  assert.ok(back); assert.deepEqual([mine.to, mine.kind, mine.subject, mailed.length], ["art", "reply", "The pier", 0]);
  for (const b of [{ do: "letter", id: late }, { re: late, body: "x" }, { do: "letter", id: l.id }, { re: l.id, body: "x" }, { do: "letter", id: 9999 }, { do: "letter" }, { do: "letter", id: "1 OR 1" }, { re: null, body: "x" }])
    assert.ok([400, 404].includes((await call("/api/dmail", b)).status), JSON.stringify(b));
  assert.equal((await call("/api/dmail", { re: id, body: " " })).status, 400);
  for (const k of ["bad", "guest"]) assert.equal((await call("/api/dmail", { do: "letter", id }, { "x-text-key": k })).status, 401);

  for (const [p, b] of [["/api/comms", undefined], ["/api/me", undefined], ["/api/dmail", undefined], ["/api/comms", { members: ["game"] }]] as const) assert.equal((await call(p, b)).status, 403, p);
  assert.equal((await call("/api/turn", { lane: "body", text: "x" })).status, 404);
  assert.equal((await call("/api/turn", { lane: "game", text: " " })).status, 400);
  for (const k of ["bad", "", "guest"]) assert.equal((await call("/api/turn", { lane: "game", text: "x" }, { "x-text-key": k })).status, 401, k);
  assert.equal((await call("/api/turn", { lane: "game", text: "x" }, { "x-text-key": "good", "x-forwarded-for": "1.2.3.4" })).status, 403);
  assert.equal((await call("/api/turn", { lane: "game", text: "x" }, { cookie: "eudaimonia=lead", origin: `http://127.0.0.1:${port}`, "content-type": "application/json", host: `127.0.0.1:${port}` })).status, 404);
  assert.equal((await call("/api/comms", undefined, { cookie: "eudaimonia=text%3Agood" })).status, 401, "the key is never a cookie");
});
