// E-153: the ways out of an agent's sandbox (sandbox.ts) that were found open on 2026-12-21, each leaned on from inside:
// another program's socket (Docker's gives the whole machine), and another program's environment (keys are kept in some).
// And what runs in it still runs: the review agent (E-16), whole. Only on a Mac, and not inside another sandbox.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { type ChildProcess, execFile, spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer as createHttp } from "node:http";
import { type AddressInfo, createServer } from "node:net";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { profile, sandboxEnv } from "../src/sandbox.ts";

const mac = process.platform === "darwin" && spawnSync("/usr/bin/sandbox-exec", ["-p", "(version 1)(allow default)", "/usr/bin/true"]).status === 0;
const skip = !mac && "needs macOS's sandbox-exec, and not to be in one";
const NODE = process.execPath, PLANTED = "planted-for-e153";
const dir = realpathSync(mkdtempSync(join(tmpdir(), "ways-"))), root = join(dir, "box"), sb = join(dir, "box.sb"), theirs = join(dir, "their.sock");

// the runner's proxy, as far as this needs one: whatever is asked for, it answers as the model
const model = createHttp((_q, r) => r.writeHead(200, { "Content-Type": "text/event-stream" }).end(
  `data: ${JSON.stringify({ choices: [{ delta: { content: '{"verdict": "LOOKS RIGHT", "summary": "Fine.", "findings": []}' }, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`));
model.on("connect", (_q, s) => { s.write("HTTP/1.1 200 ok\r\n\r\n"); model.emit("connection", s); });
const door = createServer((c) => c.on("error", () => {}).end("hello"));   // another program's, listening on a socket
let other: ChildProcess, env: Record<string, string> = {};                 // another program, a key in its environment

before(async () => {
  if (!mac) return;
  for (const d of ["home", "tmp", "input", "output", "clone"]) mkdirSync(join(root, d), { recursive: true });
  model.listen(0, "127.0.0.1"); door.listen(theirs); await Promise.all([once(model, "listening"), once(door, "listening")]);
  // not one of macOS's own programs: it keeps those's environments to itself
  other = spawn(NODE, ["-e", "console.log(1); setInterval(() => {}, 1000)"], { env: { A_KEY: PLANTED }, stdio: ["ignore", "pipe", "ignore"] });
  await once(other.stdout!, "data");
  const proxyPort = (model.address() as AddressInfo).port;
  writeFileSync(sb, profile({ root, home: homedir(), proxyPort, reads: NODE.startsWith(homedir()) ? [dirname(dirname(NODE))] : [] }));
  env = sandboxEnv({ root, proxyPort, path: `${dirname(NODE)}:/usr/bin:/bin`, lane: "playground", ticket: "E-153", branch: "agent/playground/e-153" });
});
after(() => { other?.kill(); model.closeAllConnections(); model.close(); door.close(); rmSync(dir, { recursive: true, force: true }); });

type Said = { code: number; out: string; err: string };
const run = (argv: string[], o: { cwd?: string; more?: Record<string, string> } = {}) => new Promise<Said>((done) => execFile(argv[0], argv.slice(1),
  { cwd: o.cwd ?? root, env: { ...env, ...o.more }, timeout: 20_000 }, (e, out, err) => done({ code: e ? Number(e.code ?? 1) || 1 : 0, out: out.trim(), err })));
const inside: typeof run = (argv, o) => run(["/usr/bin/sandbox-exec", "-f", sb, ...argv], o);

const knock = (path: string) => [NODE, "-e", `require("net").connect(process.argv[1]).on("connect", () => { console.log("reached"); process.exit() }).on("error", (e) => { console.log(e.code); process.exit() })`, path];
test("another program's socket can't be reached, by its path or a link to it", { skip }, async () => {
  symlinkSync(theirs, join(root, "link.sock"));
  assert.equal((await run(knock(theirs))).out, "reached", "out here it can be");
  for (const p of [theirs, join(root, "link.sock")]) assert.equal((await inside(knock(p))).out, "EPERM", p);
});

test("nor the system's own, the one that looks names up: only the proxy does", { skip }, async () => {
  assert.equal((await run(knock("/var/run/mDNSResponder"))).out, "reached", "out here it can be");
  assert.equal((await inside(knock("/var/run/mDNSResponder"))).out, "EPERM");
});

test("a socket of its own, in its root, it can", { skip }, async () => {
  const own = `const n = require("net"); n.createServer((c) => c.end("mine")).listen("tmp/own.sock", () => n.connect("tmp/own.sock").on("data", (d) => { console.log(String(d)); process.exit() }).on("error", (e) => { console.log(e.code); process.exit() }))`;
  assert.equal((await inside([NODE, "-e", own])).out, "mine");
});

// the kernel, asked by hand for a program's words and environment (kern.procargs2 is 49, and 38 the older way), since ps
// never starts in a sandbox. It says whether what was planted is there, never what it read
const ASK = `my ($pid, $want) = @ARGV; for my $way (49, 38) { my $mib = pack("i3", 1, $way, $pid); my $got = "\\0" x 1048576; my $size = pack("Q", 1048576);
  print syscall(202, $mib, 3, $got, $size, 0, 0) != 0 ? "refused " : index($got, $want) >= 0 ? "read " : "answered "; }`;
const ask = (pid: string) => ["/bin/sh", "-c", `exec /usr/bin/perl -e "$0" ${pid} ${PLANTED} 2>/dev/null`, ASK];
test("another program's environment can't be read", { skip }, async () => {
  assert.equal((await run(ask(String(other.pid)))).out, "read read", "out here it can be");
  assert.equal((await inside(ask(String(other.pid)))).out, "refused refused");
});

test("a program can still ask about itself, and which others there are", { skip }, async () => {
  assert.match((await inside(ask("$$"))).out, /^(read|answered) (read|answered)$/);
  assert.ok((await inside(["/usr/bin/pgrep", "-x", "node"])).out.split("\n").includes(String(other.pid)));
});

// a debugger reads the environment out of the program's memory. Any program here can sign itself as one, which is all it takes
const tools = mac && spawnSync("/usr/bin/xcode-select", ["-p"]).status === 0;
test("nor by a debugger: no other program can be opened", { skip: skip || (!tools && "needs Xcode's command line tools") }, async () => {
  writeFileSync(join(root, "tmp", "open.c"), `#include <mach/mach.h>
#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
extern kern_return_t task_read_for_pid(mach_port_name_t, int, mach_port_name_t *);
int main(int n, char **v) { int p = atoi(v[1]); mach_port_name_t t = 0;
  printf("itself %d, another %d %d\\n", task_for_pid(mach_task_self(), getpid(), &t) == 0, task_for_pid(mach_task_self(), p, &t) == 0, task_read_for_pid(mach_task_self(), p, &t) == 0); }`);
  writeFileSync(join(root, "tmp", "debugger.plist"), '<?xml version="1.0"?><plist version="1.0"><dict><key>com.apple.security.cs.debugger</key><true/></dict></plist>');
  const r = await inside(["/bin/sh", "-c", `cc -o open open.c 2>/dev/null && codesign -s - -f --entitlements debugger.plist open 2>/dev/null && ./open ${other.pid}`], { cwd: join(root, "tmp") });
  assert.equal(r.out, "itself 1, another 0 0", r.err);
});

test("the review agent, all that is run in it unasked, still leaves its review", { skip }, async () => {
  copyFileSync(join(import.meta.dirname, "..", "src", "review_agent.ts"), join(root, "input", "review_agent.ts"));
  writeFileSync(join(root, "input", "package.json"), '{"type":"module"}\n');
  writeFileSync(join(root, "clone", "a.ts"), "x\n");
  writeFileSync(join(root, "input", "pr.json"), JSON.stringify({ repo: "daemons-eudaimonia", number: 1, title: "E-153: a try", body: "", head: "abc", base: "main",
    url: "u", lane: "playground", daemon: null, ticket: null, diff: "+++ b/a.ts\n+x" }));
  const r = await inside([NODE, "../input/review_agent.ts"], { cwd: join(root, "clone"), more: { REVIEW_MODEL: "m", REVIEW_MODEL_URL: "http://a-model:4000/v1" } });
  assert.equal(r.code, 0, r.err);
  assert.equal(JSON.parse(readFileSync(join(root, "output", "review.json"), "utf8")).verdict, "LOOKS RIGHT");
});
