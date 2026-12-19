// T-896: READY TO MERGE -- what the ops lane says is kept whole or refused, GitHub's newer word stands, and only the user sees and marks it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { Changes } from "../src/changes.ts";
import { Marks } from "../src/marks.ts";
import { Ready, since, toMerge, type Row } from "../src/merges.ts";
import { MetronomeChoices } from "../src/metronome.ts";
import { makeServer } from "../src/server.ts";

const HEAD = "a".repeat(40), dir = () => mkdtempSync(join(tmpdir(), "eud-ready-"));
const row = (ticket: string, o: Partial<Row> = {}, number = 1): Row => ({ ticket, title: "A thing", lane: "hub", state: "ready", waits: [], flag: [], rules: [], auto: [],
  reviews: [{ lane: "docs", verdict: "Approve" }, { lane: "art", verdict: "Approve" }], sign: { lane: "ops", verdict: "Ready to merge" },
  prs: [{ name: "DAEMONS", number, subject: `${ticket}: a thing`, url: `https://github.com/CodeMusic/DAEMONS/pull/${number}`, head: HEAD, checks: "passed", mergeable: "MERGEABLE" }], ...o });

test("rows are kept whole, or refused and the last ones stand", () => {
  const file = join(dir(), "deep", "ready.json"), r = new Ready(file, () => Date.parse("2026-12-18T17:00:00Z"));
  assert.deepEqual(r.view(), { at: null, rows: [] });
  r.put([{ ...row("T-1"), hand: false, extra: "dropped" }]);
  const good = { at: "2026-12-18T17:00:00.000Z", rows: [row("T-1")] };
  assert.deepEqual(new Ready(file).view(), good);
  const pr = row("T-1").prs[0];
  for (const bad of [null, {}, [null], [{}], [row("X")], [{ ...row("T-1"), state: "merged" }], [{ ...row("T-1"), lane: "nobody" }], [{ ...row("T-1"), flag: "no" }],
    [{ ...row("T-1"), prs: [{ ...pr, url: "https://github.com/someone/DAEMONS/pull/1" }] }], [{ ...row("T-1"), prs: [{ ...pr, url: "javascript:alert(1)" }] }], [{ ...row("T-1"), prs: [{ ...pr, head: "abc" }] }]])
    assert.throws(() => r.put(bad), /not rows/);
  assert.deepEqual(r.view(), good);
  r.flagged("T-1", ["the user: mine"]); r.flagged("T-2", ["no such row"]);
  assert.deepEqual(r.view().rows.map((x) => x.flag), [["the user: mine"]]);
  writeFileSync(file, "{ half");
  assert.deepEqual(r.view(), { at: null, rows: [] });
});

test("what GitHub said since stands: merged ones go, one pushed to is reviewed again; what it did not say changes nothing", async () => {
  let clock = Date.parse("2026-12-18T17:00:00Z"), ok = true, open: { number: number; head: { sha: string } }[] = [{ number: 2, head: { sha: HEAD } }, { number: 3, head: { sha: "b".repeat(40) } }];
  const c = new Changes({ repos: [{ name: "DAEMONS", dir: "/d", title: "DAEMONS" }], git: async () => "", now: () => clock,
    fetch: async (url) => ({ ok, status: ok ? 200 : 403, json: async () => (url.includes("/reviews") ? [] : open.map((p) => ({ title: "t", html_url: "u", updated_at: "2026-12-18T00:00:00Z", ...p }))) }) });
  const v = { at: "2026-12-18T17:00:00.000Z", rows: [row("T-1", {}, 1), row("T-2", {}, 2), row("T-3", {}, 3)] };
  const at = () => since(v, c).map((r) => [r.ticket, r.state]), all = v.rows.map((r) => [r.ticket, "ready"]);
  await c.view();
  assert.deepEqual(at(), all, "read no later than the rows were");
  clock += 16 * 60_000;
  await c.view();
  assert.deepEqual(at(), [["T-2", "ready"], ["T-3", "reviewing"]]);
  assert.deepEqual(toMerge(since(v, c)).map((p) => [p.ticket, p.number, p.lane]), [["T-2", 2, "hub"]]);
  const elsewhere = { ...v, rows: [row("T-4", { prs: [{ ...row("T-4").prs[0], name: "not-read-here" }] })] };
  assert.equal(since(elsewhere, c).length, 1);
  open = Array.from({ length: 20 }, (_, n) => ({ number: n + 50, head: { sha: HEAD } }));
  clock += 16 * 60_000;
  await c.view();
  assert.deepEqual(at(), all, "a full page may have left some out");
  ok = false; clock += 16 * 60_000;
  await c.view();
  assert.deepEqual(at(), all, "GitHub would not say");
});

test("the ops lane says it and no other, an admin alone sees it, marks one as theirs and turns AUTO MERGE on", async () => {
  const root = dir(), accounts = new Accounts(null, 1 << 10), puts: any[] = [];
  await accounts.open();
  const admin = accounts.byName("admin")!;
  delete admin.mustChange; delete admin.firstPassword;
  const agent = await accounts.make(admin, "game", "agent");
  const issue = { id: 7, subject: "T-1 A thing", status: { name: "Code Review" }, custom_fields: [{ id: 1, name: "Ticket", value: "T-1" }, { id: 109, name: "Needs approval", value: "docs: its words" }] };
  const marks = new Marks("http://door", "k", { fetch: (async (_url: unknown, init?: RequestInit) => {
    if (init?.method === "PUT") { const b = JSON.parse(String(init.body)); puts.push(b); issue.custom_fields[1].value = b.issue.custom_fields[0].value; return new Response(null, { status: 204 }); }
    return Response.json({ issues: [issue], total_count: 1 });
  }) as typeof fetch });
  const server = makeServer({ accounts, avatars: new Avatars(join(root, "none.json"), root), web: join(import.meta.dirname, "..", "web"), log: () => {}, marks, ready: new Ready(join(root, "ready.json")),
    metronome: new MetronomeChoices(join(root, "metronome.json")), laneOf: async (key: string) => ({ "ops-key": "ops", "game-key": "game" })[key] ?? null } as unknown as Parameters<typeof makeServer>[0]);
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const as = (auth: Record<string, string>) => async (method: string, path: string, b?: unknown) => {
    const r = await fetch(base + path, { method, headers: { "content-type": "application/json", origin: base, ...auth }, body: b ? JSON.stringify(b) : undefined });
    return { status: r.status, body: await r.json().catch(() => null) };
  };
  try {
    const cookie = (await fetch(base + "/api/signin", { method: "POST", headers: { "content-type": "application/json", origin: base }, body: JSON.stringify({ name: "admin", password: "admin" }) })).headers.get("set-cookie")!.split(";")[0];
    const me = as({ cookie }), it = as({ authorization: `Bearer ${agent.secret}` }), ops = as({ "x-redmine-key": "ops-key" }), game = as({ "x-redmine-key": "game-key" });
    const many = Array.from({ length: 100 }, (_, n) => row(`T-${n + 1}`, { flag: n ? [] : ["docs: its words"] }, n + 1));   // more than a usual request may hold
    assert.equal((await ops("POST", "/api/ready", { rows: many })).status, 200);
    assert.equal((await game("POST", "/api/ready", { rows: [] })).status, 403);
    assert.equal((await ops("GET", "/api/ready")).status, 403);
    assert.equal((await fetch(base + "/ready")).status, 200);
    assert.equal((await as({})("GET", "/api/ready")).status, 401);
    assert.equal((await it("GET", "/api/ready")).status, 403);
    const v = (await me("GET", "/api/ready")).body;
    assert.deepEqual([v.rows.length, v.merge, v.rows[0].prs[0].title], [100, "me", "DAEMONS"]);
    assert.equal((await it("POST", "/api/ticket/T-1/approval", { approval: "" })).status, 403);
    assert.deepEqual((await me("POST", "/api/ticket/T-1/approval", { approval: "it spends money" })).body.approval, ["docs: its words", "the user: it spends money"]);
    assert.deepEqual((await me("GET", "/api/ready")).body.rows[0].flag, ["docs: its words", "the user: it spends money"]);
    assert.deepEqual((await me("POST", "/api/ticket/T-1/approval", { approval: "" })).body.approval, []);
    assert.equal((await me("POST", "/api/ticket/T-1/approval", { approval: "no" })).status, 400);
    assert.deepEqual(puts.map((p) => p.issue.custom_fields[0].value), ["docs: its words\nthe user: it spends money", ""]);
    assert.equal((await me("POST", "/api/metronome", { merge: "auto" })).body.merge, "auto");
    assert.equal((await ops("GET", "/api/metronome")).body.merge, "auto");
    assert.equal((await me("GET", "/api/ready")).body.merge, "auto");
  } finally { server.close(); server.closeAllConnections(); }
});
