// E-152: the walls another harness's commands are shut in, leaned on from inside, with the same thing done outside to show it
// would have worked. Only on a Mac, and not inside another sandbox.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { type AddressInfo, connect, createServer } from "node:net";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { Box, boxProgram, sweep } from "../src/harness_copy.ts";
import { envIn, freePorts, pathIn, toolsOf, walls } from "../src/harness_walls.ts";

const mac = process.platform === "darwin" && spawnSync("/usr/bin/sandbox-exec", ["-p", "(version 1)(allow default)", "/usr/bin/true"]).status === 0;
const skip = !mac && "needs macOS's sandbox-exec, and not to be in one";
const dir = realpathSync(mkdtempSync(join(tmpdir(), "walls-"))), root = join(dir, "box"), kit = join(dir, "kit"), secret = join(dir, "secret");
const door = createServer((s) => s.on("error", () => {}).end("hello")), SRC = join(import.meta.dirname, "../src");
let box: Box, port = 0, ports: number[] = [];

before(async () => {
  if (!mac) return;
  for (const d of ["home", "tmp", "out", "repo"]) mkdirSync(join(root, d), { recursive: true });
  writeFileSync(secret, "not for you\n");
  door.listen(0, "127.0.0.1"); await once(door, "listening"); port = (door.address() as AddressInfo).port;
  const home = homedir(), { reads, bins } = await toolsOf(home), sb = join(dir, "walls.sb");
  writeFileSync(sb, walls({ root, home, reads: [...reads, kit], ports: (ports = await freePorts([port - 400, port + 400].map((p) => Math.min(Math.max(p, 49152), 65535)) as [number, number])) }));
  box = new Box({ sb, root, program: boxProgram(kit, join(SRC, "harness_box.ts")), env: envIn({ root, path: pathIn(process.env.PATH ?? "", home, bins) }) });
  await box.ask("in", { path: join(root, "repo") });
});
after(async () => { door.close(); if (mac) { box.close(); await sweep(root); } rmSync(dir, { recursive: true, force: true }); });

test("the walls' own words: only the run's folder is written, and paths that climb are refused", () => {
  const p = walls({ root: "/r/box", home: "/Users/x", reads: ["/r/kit"], ports: [50000] });
  assert.match(p, /\(deny file-write\*\)\n\(allow file-write\* \(subpath "\/r\/box"\)\)/);
  assert.match(p, /\(deny process-exec\* \(subpath "\/r\/box"\)\)/);
  assert.equal(p.split("\n").filter((l) => /network-outbound \(remote ip/.test(l)).length, 1);
  assert.throws(() => walls({ root: "/r/../Users/x", home: "/Users/x" }));
  assert.throws(() => walls({ root: "/Users", home: "/Users/x" }));
  assert.throws(() => walls({ root: "/r/box", home: "/Users/x", reads: ["/r"] }));
});

test("what it starts with holds nothing of ours", () => {
  process.env.E152_SECRET = "x";
  try { assert.ok(!JSON.stringify(envIn({ root: "/r", path: "/usr/bin" })).includes("E152")); } finally { delete process.env.E152_SECRET; }
  assert.equal(pathIn("/Users/x/bin:/opt/homebrew/bin:relative", "/Users/x", ["/t"]).split(":")[0], "/t");
  assert.ok(!pathIn("/Users/x/bin:relative", "/Users/x").includes("Users"));
});

test("every wall holds when it is leaned on", { skip }, async () => {
  assert.deepEqual(await box.ask("try", { paths: [secret, homedir(), join(homedir(), ".ssh")], port }, 60), { ok: true, out: "" });
});

test("a wall that is not there is noticed", { skip }, async () => {
  const sb = join(dir, "none.sb"); writeFileSync(sb, "(version 1)(allow default)");
  const open = new Box({ sb, root, program: join(kit, "harness_box.ts"), env: envIn({ root, path: process.env.PATH! }) });
  const r = await open.ask("try", { paths: [secret], port }, 60);
  open.close();
  assert.equal(r.ok, false);
  for (const w of ["it can read what is not its own", "it can write outside its folder", "it can reach a server of this Mac's", "it can run a program it wrote"]) assert.ok(r.out.includes(w), w);
});

test("neither a path, a link, a copy nor a command of any kind reads what is outside", { skip }, async () => {
  assert.equal(readFileSync(secret, "utf8"), "not for you\n");   // out here it can be
  assert.equal((await box.ask("read", { path: secret })).out, "That is outside what you may read or change.");
  assert.equal((await box.ask("read", { path: "../../../secret" })).ok, false);
  for (const c of [`cat ${secret}`, `ln -s ${secret} l && cat l`, `ln ${secret} h && cat h`, `cp ${secret} c && cat c`, `cp -c ${secret} c && cat c`,
    `python3 -c "print(open('${secret}').read())"`, `node -e "console.log(require('fs').readFileSync('${secret}','utf8'))"`, `git hash-object -w ${secret}`, `ls ${homedir()}`, `echo x > ${dir}/out.txt`]) {
    const r = await box.ask("run", { text: c }, 30);
    assert.ok(r.code !== 0 && !r.out.includes("not for you"), `${c}: ${r.code} ${r.out}`);
  }
});

test("it reaches its own server and no other, and no other program's environment", { skip }, async () => {
  const mine = await box.ask("run", { text: `node -e "const s=require('http').createServer((q,r)=>r.end('mine'));const l=[${ports.slice(-200)}];let p=l.pop();s.on('error',()=>s.listen(p=l.pop(),'127.0.0.1'));s.listen(p,'127.0.0.1',async()=>{console.log(await(await fetch('http://127.0.0.1:'+p)).text());process.exit()})"` }, 30);
  assert.equal(mine.out.trim(), "mine");
  assert.notEqual((await box.ask("run", { text: `node -e "require('net').connect(${port},'127.0.0.1').on('data',()=>process.exit(0)).on('error',()=>process.exit(3))"` }, 30)).code, 0);
  for (const c of [`ps eww ${process.pid}`, `sysctl kern.procargs2.${process.pid}`, "cp /bin/ls ./mine && ./mine", "printf '#!/bin/bash\\necho hi' > s; chmod +x s; ./s", "osascript -e 1", "open .", "launchctl list", `kill -0 ${process.pid}`])
    assert.notEqual((await box.ask("run", { text: c }, 30)).code, 0, c);
});

test("the files' tools: an edit has to match, git's own files are left alone, and a long command ends", { skip }, async () => {
  assert.ok((await box.ask("write", { path: "a/b.txt", text: "one\ntwo\ntwo\n" })).ok);
  assert.match((await box.ask("edit", { path: "a/b.txt", old: "two", new: "2" })).out, /2 times, so nothing was changed.*\n2\ttwo\n3\ttwo\n/);
  assert.equal((await box.ask("list", { path: "a/b.txt" })).out, "That is a file, not a folder: read it.");
  assert.match((await box.ask("edit", { path: "a/b.txt", old: "  one", new: "1" })).out, /not in the file/);
  assert.equal((await box.ask("edit", { path: "a/b.txt", old: "two", new: "2", all: true })).out, "Changed in 2 places. The first reads now:\n2\t2");
  assert.equal((await box.ask("read", { path: "a/b.txt", from: 2, lines: 1 })).out, "2\t2\n(4 lines in all; read on from 3)");
  assert.equal((await box.ask("insert", { path: "a/b.txt", from: 1, text: "and\n" })).out, "Added. It reads there now:\n1\tone\n2\tand\n3\t2");
  await box.ask("insert", { path: "a/b.txt", from: 4, text: "end" }); await box.ask("insert", { path: "a/b.txt", from: 0, text: "top" });
  assert.equal(readFileSync(join(root, "repo", "a", "b.txt"), "utf8"), "top\none\nand\n2\n2\nend\n");
  assert.equal((await box.ask("insert", { path: "a/b.txt", from: 9, text: "x" })).out, "It has 6 lines: under has to be 0 to 6.");
  for (const d of ["write", "edit", "insert"]) assert.equal((await box.ask(d, { path: ".git/config", text: "x", old: "core", new: "x", from: 0 })).ok, false, d);
  assert.equal((await box.ask("write", { path: ".git/hooks/pre-commit", text: "x" })).ok, false);
  const t = Date.now(), r = await box.ask("run", { text: "sleep 30 & sleep 30" }, 1);
  assert.ok(Date.now() - t < 8000 && /stopped after 1 seconds/.test(r.out), r.out);
});

test("a port somebody has is not one of the free ones, on whichever address they have it", { skip }, async () => {
  const has = await Promise.all(["127.0.0.1", "0.0.0.0", "::1", "::"].map(async (host) => { const s = createServer().listen(0, host); await once(s, "listening"); return s; }));
  const ports = has.map((s) => (s.address() as AddressInfo).port);
  try { for (const p of ports) assert.ok(!(await freePorts([p - 1, p + 1])).includes(p), String(p)); } finally { for (const s of has) s.close(); }
  // one end of a talk is not a server, and doesn't hold a port back
  const srv = createServer((c) => c.on("error", () => {})).listen(0, "127.0.0.1"); await once(srv, "listening");
  const c = connect((srv.address() as AddressInfo).port, "127.0.0.1"); await once(c, "connect");
  try { assert.ok((await freePorts([c.localPort!, c.localPort!])).includes(c.localPort!)); } finally { c.destroy(); srv.close(); }
  const all = await freePorts();
  assert.ok(all.length > 10_000 && all.includes(ports[0]), String(all.length));   // given back, it is free again
});

test("a program can't step out of sight of the sweep, by a second sandbox or by losing its parent", { skip }, async () => {
  const other = await box.exec(["/usr/bin/sandbox-exec", "-p", "(version 1)(allow default)", "/bin/sleep", "60"], join(root, "repo"), 10);
  assert.notEqual(other.code, 0); assert.match(other.out, /EPERM|not permitted/);
  // the call that puts one on, without the program
  const call = ["import ctypes", "e = ctypes.c_char_p()", "print('sandboxed', ctypes.CDLL(None).sandbox_init(b'(version 1)(allow default)', ctypes.c_uint64(0), ctypes.byref(e)))"].join("\n");
  assert.match((await box.exec(["python3", "-c", call], join(root, "repo"), 10)).out, /sandboxed -1|sandbox blocked open/);
  const left = await box.exec(["python3", "-c", "import os,time\nif os.fork()==0:\n  os.setsid(); os.chdir('/')\n  if os.fork(): os._exit(0)\n  [os.close(n) for n in range(3)]; time.sleep(60)\ntime.sleep(0.5)"], join(root, "repo"), 10);
  assert.equal(left.code, 0, left.out);
  const free = spawn("/bin/sleep", ["60"]);   // one of ours, outside: it is not touched
  try { assert.ok(await sweep(root) >= 1); assert.equal(await sweep(root), 0); assert.equal(free.exitCode, null); assert.equal(free.signalCode, null); } finally { free.kill(); }
});
