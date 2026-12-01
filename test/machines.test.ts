// E-26: how much work each machine is doing -- a machine's own sample, a reported one taken only in its shape, what is
// too much, the Tiiny asked, and over HTTP: only the machines' key reports, and the sessions are for the signed in.
import { test } from "node:test";
import assert from "node:assert/strict";
import { busy, Machines, probeTiiny, repoOf, sample, shaped, type Sample } from "../src/machines.ts";
import { machinesEnv } from "../src/machine_report.ts";

const GB = 1024 ** 3;
const s = (o: Partial<Sample> = {}): Sample => ({ name: "roverbyteseer", at: new Date(0).toISOString(), cores: 8, load: [1, 2, 3],
  memory: { total: 16 * GB, used: 8 * GB }, disk: { total: 500 * GB, free: 50 * GB }, sessions: [], agents: [], ...o });

test("a session's repository: ~/Projects/<repo>, a worktree counted as its repository", () => {
  assert.equal(repoOf("/Users/x/Projects/DAEMONS/.claude/worktrees/abc"), "DAEMONS");
  assert.equal(repoOf("/Users/x/Projects/daemons-companion/server"), "daemons-companion");
  assert.equal(repoOf("/private/tmp/x"), "elsewhere");
});

test("too much: CPU past 80% of the cores, memory past 90%, under 5 GB of disk", () => {
  assert.deepEqual(busy(s()), []);
  assert.deepEqual(busy(s({ load: [9, 7, 1], memory: { total: 10, used: 9.5 }, disk: { total: 100 * GB, free: 4 * GB } })), ["CPU", "memory", "disk"]);
});

test("this machine's own sample, with a sessions and agents reader made up", async () => {
  const x = async (cmd: string) => cmd === "ps" ? "  11 /usr/local/bin/claude\n  12 /bin/zsh\n  13 claude\n"
    : cmd === "lsof" ? "p11\nfcwd\nn/Users/x/Projects/DAEMONS\np13\nfcwd\nn/Users/x/Projects/DAEMONS/.claude/worktrees/w\n"
    : cmd === "launchctl" ? "PID\tStatus\tLabel\n123\t0\tca.codemusic.eudaimonia-site\n-\t0\tca.codemusic.idle\n9\t0\tcom.apple.x\n"
    : "Mach Virtual Memory Statistics: (page size of 16384 bytes)\nPages active: 10.\nPages wired down: 5.\nPages occupied by compressor: 1.\n";
  const m = await sample({ name: "M2cBook", x });
  assert.equal(m.name, "M2cBook");
  assert.deepEqual(m.sessions, [{ repo: "DAEMONS", count: 2 }]);
  if (process.platform === "darwin") { assert.deepEqual(m.agents, ["eudaimonia-site"]); assert.equal(m.memory.used, 16 * 16384); }
  assert.ok(m.cores > 0 && m.disk.total > 0 && m.load.length === 3);
});

test("a reported sample is taken only in its shape", () => {
  assert.equal(shaped({ ...s(), name: "../etc" }), null);
  assert.equal(shaped({ ...s(), load: [1, 2] }), null);
  assert.equal(shaped({ ...s(), memory: { total: -1, used: 0 } }), null);
  const ok = shaped({ ...s(), sessions: [{ repo: "DAE/../MONS", count: 1 }, { repo: 3 }], agents: ["site", "BAD NAME", "<x>"], extra: "no" })!;
  assert.deepEqual(ok.sessions, [{ repo: "DAEMONS", count: 1 }]);
  assert.deepEqual(ok.agents, ["site"]);
  assert.equal((ok as unknown as Record<string, unknown>).extra, undefined);
});

test("the main server first, a machine not heard for three minutes marked stale", () => {
  let t = Date.parse("2026-11-30T10:00:00Z");
  const ms = new Machines({ now: () => t, roles: { roverbyteseer: "the main server" } });
  ms.take(s({ name: "M2cBook", at: new Date(t).toISOString() }));
  ms.take(s({ at: new Date(t).toISOString() }));
  t += 4 * 60_000;
  const v = ms.view().machines;
  assert.deepEqual(v.map((m) => [m.name, m.role, m.stale]), [["roverbyteseer", "the main server", true], ["M2cBook", "", true]]);
});

test("the Tiiny: up when it answers at all (a 401 too), how fast, how many models", async () => {
  let t = 0;
  const now = () => (t += 25);
  const up = await probeTiiny("http://tiiny/v1", { now, fetch: (async () => new Response("no key", { status: 401 })) as typeof fetch });
  assert.deepEqual([up.up, up.ms, up.models], [true, 25, null]);
  const listed = await probeTiiny("http://tiiny/v1/", { now, fetch: (async (u: string) => {
    assert.equal(u, "http://tiiny/v1/models"); return Response.json({ data: [1, 2, 3] }); }) as unknown as typeof fetch });
  assert.equal(listed.models, 3);
  const down = await probeTiiny("http://tiiny/v1", { fetch: (async () => { throw new TypeError("fetch failed"); }) as typeof fetch });
  assert.deepEqual([down.up, down.ms], [false, null]);
});

test("the machines' env file: the key, the site, the name", () => {
  assert.deepEqual(machinesEnv("# x\nEUDAIMONIA_MACHINES_KEY='k1'\nEUDAIMONIA_MACHINE_NAME=M2cBook\n"),
                   { key: "k1", site: "http://roverbyteseer:4741", name: "M2cBook" });
  assert.equal(machinesEnv("EUDAIMONIA_SITE=http://x\n"), null);
});

test("over HTTP: only the machines' key reports; the numbers for anyone, the sessions not", async () => {
  const { mkdtempSync, writeFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { Accounts } = await import("../src/accounts.ts");
  const { Avatars } = await import("../src/avatars.ts");
  const { makeServer } = await import("../src/server.ts");
  const dir = mkdtempSync(join(tmpdir(), "eudaimonia-machines-"));
  writeFileSync(join(dir, "cards.json"), JSON.stringify({ type_colours: {}, cards: {} }));
  const accounts = new Accounts(join(dir, "accounts.json"), 1 << 10);
  await accounts.open();
  const machines = new Machines();
  const server = makeServer({ accounts, avatars: new Avatars(join(dir, "cards.json"), dir), web: dir, log: () => {}, machines, machinesKey: "house-key" });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const post = (key: string | null, body: unknown) => fetch(base + "/api/machines", { method: "POST",
    headers: { "content-type": "application/json", ...(key ? { "x-machines-key": key } : {}) }, body: JSON.stringify(body) });
  try {
    assert.equal((await post(null, s())).status, 403);
    assert.equal((await post("wrong", s())).status, 403);
    assert.equal((await post("house-key", { name: "x" })).status, 400);
    assert.equal((await post("house-key", s({ name: "M2cBook", sessions: [{ repo: "DAEMONS", count: 2 }] }))).status, 200);
    const v = await (await fetch(base + "/api/machines")).json();
    assert.equal(v.detail, false);
    assert.deepEqual([v.machines[0].name, v.machines[0].memory.total, v.machines[0].sessions], ["M2cBook", 16 * GB, []]);
  } finally { server.closeAllConnections(); server.close(); }
});
