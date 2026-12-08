// E-11: THE WAY BACK, run against two stand-ins for the door and Redmine.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

type Any = Record<string, any>;
const SINCE = "2026-12-14T09:00:00Z", LATER = "2026-12-14T10:00:00Z";
const issue = (id: number, t: string, title: string, more: Any = {}): Any => ({ id, subject: `${t} ${title}`, description: "", project: { id: 2 }, tracker: { id: 1 }, status: { id: 1 }, priority: { id: 2 },
  author: { name: "Lane game" }, custom_fields: [{ id: 1, name: "Ticket", value: t }], updated_on: LATER, journals: [], ...more });
const note = (notes: string, name = "Lane game", more: Any = {}) => ({ user: { name }, notes, created_on: LATER, details: [], ...more });

async function stand(issues: Any[]) {
  const wrote: string[] = [];
  const s = createServer(async (req, res) => {
    let raw = ""; for await (const c of req) raw += c;
    const path = req.url!, body = raw ? JSON.parse(raw) : {}, id = Number(/^\/issues\/(\d+)/.exec(path)?.[1]);
    const key = req.headers["x-redmine-api-key"];
    let out: Any = {};
    const put = (i: Any) => {
      const { notes, status_id, ...rest } = body.issue;
      Object.assign(i, rest.subject ? { subject: rest.subject } : {}, rest.description ? { description: rest.description } : {}, status_id ? { status: { id: status_id } } : {});
      if (notes) i.journals.push(note(notes, String(key), { details: status_id ? [{}] : [] }));
    };
    if (path.includes("versions")) out = { versions: [] };
    else if (req.method === "GET" && id) out = { issue: issues.find((i) => i.id === id) };
    else if (req.method === "GET") { const at = path.includes("project_id=daemons&") ? issues : []; out = { issues: at, total_count: at.length }; }
    else {
      wrote.push(`${req.method} ${path} ${key} ${body.issue?.notes ?? ""}`);
      let i = issues.find((x) => x.id === id);
      if (!i) issues.push(i = issue(100 + issues.length, body.issue.custom_fields[0].value, ""));
      put(i);
      out = { issue: i };
    }
    res.end(JSON.stringify(out));
  });
  await new Promise<void>((r) => s.listen(0, "127.0.0.1", r));
  return { url: `http://127.0.0.1:${(s.address() as AddressInfo).port}`, wrote, issues, close: () => s.close() };
}
async function back(door: Any[], redmine: Any[], runs = 1) {
  const a = await stand(door), b = await stand(redmine), env = join(mkdtempSync(join(tmpdir(), "back-")), "env");
  writeFileSync(env, "REDMINE_API_KEY=sessions\nREDMINE_KEY_GAME=game\n");
  let code = 0, said = "";
  for (let n = 0; n < runs; n++) code = await new Promise<number>((r) => {
    const p = spawn(process.execPath, ["--no-warnings", "src/door_back.ts", a.url, b.url, SINCE, "--write"], { env: { ...process.env, REDMINE_ENV: env } });
    said = "";
    for (const o of [p.stdout, p.stderr]) o.on("data", (d) => { said += d; });
    p.on("close", (c) => r(c ?? 1));
  });
  a.close(); b.close();
  return { code, said, wrote: b.wrote };
}

test("what the door took goes back once, as the lane that wrote it, though Redmine has the same words already", async () => {
  const r = await back([issue(40, "T-1", "One", { status: { id: 2 }, journals: [note("**Approve**")] }), issue(1000001, "T-2", "New")],
    [issue(40, "T-1", "One", { journals: [note("**Approve**", "Lane art", { created_on: "2026-12-01T00:00:00Z" })] })], 2);
  assert.deepEqual([r.code, r.said.trim()], [0, "0 changes, 0 failed"]);
  assert.deepEqual(r.wrote, [`PUT /issues/40.json sessions Brought back from PRAXIS (PRAXIS, ${LATER})`, `PUT /issues/40.json game **Approve**\n\n(PRAXIS, ${LATER})`, "POST /issues.json game "]);
});

test("nothing is written over another ticket with the same number, nor with two of one number, nor without a lane's key", async () => {
  for (const [door, redmine, why] of [
    [[issue(1000001, "T-9", "The door's")], [issue(41, "T-9", "Another")], /another ticket/],
    [[issue(40, "T-9", "One")], [issue(41, "T-9", "One")], /another ticket/],
    [[issue(1000001, "T-9", "One"), issue(1000002, "T-9", "Two")], [], /two of the door's/],
    [[issue(40, "T-9", "One", { journals: [note("x", "Lane body")] })], [issue(40, "T-9", "One")], /no key here for Lane body/]] as [Any[], Any[], RegExp][]) {
    const r = await back(door, redmine);
    assert.equal(r.code, 1); assert.match(r.said, why); assert.deepEqual(r.wrote, []);
  }
});

test("a ticket someone changed in Redmine since is left for them", async () => {
  const r = await back([issue(40, "T-1", "One", { status: { id: 2 } })], [issue(40, "T-1", "One", { journals: [note("", "Lane art", { details: [{}] })] })]);
  assert.equal(r.code, 1); assert.match(r.said, /left for a person/); assert.deepEqual(r.wrote, []);
});
