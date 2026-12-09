// E-87: THE DIALS' COMMANDS -- only the named ones run, with one of their own choices; one of each at a time; what each
// printed is kept, and a run the site lost on a restart says so; only an admin who is a person sees or runs them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { Accounts } from "../src/accounts.ts";
import { Avatars } from "../src/avatars.ts";
import { COMMANDS, Commands, type Command } from "../src/commands.ts";
import { makeServer } from "../src/server.ts";

const LIST: Command[] = [
  { id: "hello", group: "G", said: "Say hello", run: ["/bin/sh", "-c", "echo hello; echo oops >&2"] },
  { id: "pick", group: "G", said: "Echo a choice", danger: true, choice: { said: "which", choices: [["a", "A"], ["b; rm", "B"]] }, run: ["/bin/echo", "chose $ARG"] },
  { id: "slow", group: "H", said: "Sleep", run: ["/bin/sleep", "5"], most: 200 },
  { id: "fails", group: "H", said: "Fail", run: ["/bin/sh", "-c", "exit 3"] }];
const done = async (c: Commands, id: string) => {
  for (let i = 0; i < 100; i++) { const r = c.view().runs.find((x) => x.id === id)!; if (r.state !== "running") return r; await new Promise((r) => setTimeout(r, 20)); }
  throw new Error("still running");
};

test("only the named commands run, each with one of its own choices, never a typed word", async () => {
  const file = join(mkdtempSync(join(tmpdir(), "eud-cmd-")), "deep", "commands.json"), c = new Commands(file, LIST);
  const r = await done(c, c.ask("hello", null, "ana").id);
  assert.deepEqual([r.state, r.exit, r.by, r.output], ["done", 0, "ana", "hello\noops\n"]);
  const p = await done(c, c.ask("pick", "b; rm", "ana").id);
  assert.equal(p.output, "chose b; rm\n");   // one argv word, never a shell's
  for (const [id, arg] of [["nothing", null], ["pick", "c"], ["pick", null], ["pick", ["a"]]] as const) assert.throws(() => c.ask(id, arg, "ana"), `${id} ${arg}`);
  assert.equal((await done(c, c.ask("fails", null, "ana").id)).state, "failed");
  const s = c.ask("slow", null, "ana");
  assert.throws(() => c.ask("slow", null, "ana"), /running already/);
  const t = await done(c, s.id);
  assert.match(t.output, /longer than/);
  assert.equal(t.state, "failed");
  assert.deepEqual(new Commands(file, LIST).view().runs.map((x) => x.command), ["slow", "fails", "pick", "hello"]);   // kept, newest first
});

test("a run the site lost on a restart says so", () => {
  const file = join(mkdtempSync(join(tmpdir(), "eud-cmd-")), "commands.json");
  writeFileSync(file, JSON.stringify([{ id: "x", command: "hello", arg: null, by: "ana", state: "running", asked: "2026-12-09T00:00:00Z", output: "half" }]));
  const r = new Commands(file, LIST).view().runs[0];
  assert.equal(r.state, "failed");
  assert.match(r.output, /restarted/);
});

test("the real list: ids unique, every choice a word launchctl can take, no typed argument anywhere", () => {
  assert.equal(new Set(COMMANDS.map((c) => c.id)).size, COMMANDS.length);
  for (const c of COMMANDS) {
    if (c.run.join(" ").includes("$ARG")) assert.ok(c.choice, `${c.id} takes an argument, so it has choices`);
    for (const [v] of c.choice?.choices ?? []) assert.match(v, /^[a-z.-]+$/);
  }
});

test("over HTTP: an admin who is a person sees and runs them; nobody else does", async () => {
  const web = mkdtempSync(join(tmpdir(), "eud-cmd-web-"));
  writeFileSync(join(web, "cards.json"), JSON.stringify({ type_colours: {}, cards: {} }));
  const accounts = new Accounts(null, 1 << 10);
  await accounts.open();
  const commands = new Commands(null, LIST);
  const server = makeServer({ accounts, avatars: new Avatars(join(web, "cards.json"), web), web: join(import.meta.dirname, "..", "web"), commands,
                              laneOf: async (k) => (k === "ops-key" ? "ops" : null), log: () => {} });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`, admin = accounts.byName("admin")!, PW = "a good long secret";
  const adminIn = { cookie: `eudaimonia=${encodeURIComponent((await accounts.changePassword(admin, "admin", PW)).session)}` };
  await accounts.register("a-contributor", PW);
  accounts.approve(admin, accounts.waiting()[0].id, "contributor");
  const contributor = { cookie: `eudaimonia=${encodeURIComponent((await accounts.signIn("a-contributor", PW, false)).session)}` };
  const go = (method: string, h: Record<string, string>, b?: unknown) => fetch(base + "/api/commands", { method, headers: { "content-type": "application/json", origin: base, ...h }, body: b ? JSON.stringify(b) : undefined });
  try {
    assert.equal((await go("GET", {})).status, 401);
    for (const h of [contributor, { "x-redmine-key": "ops-key" }]) {
      assert.notEqual((await go("GET", h)).status, 200);
      assert.notEqual((await go("POST", h, { command: "hello" })).status, 200);
    }
    assert.deepEqual((await (await go("GET", adminIn)).json()).commands.map((c: { id: string }) => c.id), LIST.map((c) => c.id));
    const r = await go("POST", adminIn, { command: "hello" });
    assert.equal(r.status, 200);
    const { run } = await r.json();
    assert.equal(run.by, "admin");
    assert.equal((await done(commands, run.id)).output, "hello\noops\n");
    assert.equal((await go("POST", adminIn, { command: "pick", arg: "z" })).status, 400);
  } finally { server.closeAllConnections(); await new Promise((r) => server.close(r)); }
});
