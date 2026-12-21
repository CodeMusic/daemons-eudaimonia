// INSIDE THE WALLS (E-152): the one program that touches files or starts commands for a model. It runs under harness_walls.ts's
// profile from its first line to its last, so a link that points at a key, or a path that climbs out, leads nowhere: the
// kernel refuses it, whatever this program thinks. It is told what to do in lines of JSON and answers in lines of JSON:
//   {id, do, ...} -> {id, ok, out, code?}
// It decides nothing. Whether a harness may write or run anything is the run's to say (harness_main.ts), which also treats
// all that comes back as only words. Kept free of imports from this repository, since it is read alone from in there.
import { spawn } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { connect } from "node:net";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { createInterface } from "node:readline";

type Ask = { id: number; do: string; path?: string; from?: number; lines?: number; text?: string; old?: string; new?: string; all?: boolean; argv?: string[]; cwd?: string; seconds?: number; most?: number; input?: string; paths?: string[]; port?: number };
type Said = { ok: boolean; out: string; code?: number };
const ROOT = process.argv[2], LINES = 400, CHARS = 24_000;
const SKIP = new Set([".git", "node_modules", "__pycache__"]);
let base = ROOT;

const at = (p: string | undefined) => (p && isAbsolute(p) ? p : resolve(base, p || "."));
/** the head and the tail of something long, saying what is left out */
function cut(s: string, most: number): string {
  if (s.length <= most) return s;
  const head = Math.floor(most / 3);
  return `${s.slice(0, head)}\n... ${s.length - most} letters left out ...\n${s.slice(-(most - head))}`;
}

/** one command, in a group of its own so what it started ends with it */
function start(argv: string[], o: { cwd?: string; seconds?: number; most?: number; input?: string } = {}): Promise<Said> {
  return new Promise((done) => {
    const most = o.most ?? 12_000, seconds = Math.min(Math.max(o.seconds ?? 120, 1), 3600);
    let out = "", over = 0, late = false;
    let c: ReturnType<typeof go>;
    const go = () => spawn(argv[0], argv.slice(1), { cwd: at(o.cwd), detached: true, stdio: ["pipe", "pipe", "pipe"] });
    try { c = go(); } catch (e) { return done({ ok: false, code: 126, out: (e as Error).message }); }   // refused by the walls, not merely missing
    // what is kept while it runs is bounded: a head, and the newest of the rest
    const take = (d: Buffer) => { out += d.toString("utf8"); if (out.length > most * 8) { over += out.length - most * 6; out = out.slice(0, most * 2) + "\n...\n" + out.slice(-most * 4); } };
    const end = () => { try { process.kill(-c.pid!, "SIGKILL"); } catch { /* ended */ } };
    const timer = setTimeout(() => { late = true; end(); }, seconds * 1000);
    c.stdout.on("data", take); c.stderr.on("data", take); c.stdin.on("error", () => {}); c.stdin.end(o.input ?? "");
    c.on("error", (e) => { clearTimeout(timer); done({ ok: false, code: 127, out: (e as Error).message }); });
    c.on("exit", (code, sig) => {
      clearTimeout(timer); if (c.pid) end();
      setTimeout(() => { c.stdout.destroy(); c.stderr.destroy(); done({ ok: code === 0, code: code ?? 128, out: cut(out, most) + (over ? `\n(${over} letters more were not kept)` : "") + (late ? `\nIt was stopped after ${seconds} seconds.` : !code && sig ? `\nIt was ended by ${sig}.` : "") }); }, 50);
    });
  });
}

/** THE TRY: each wall leaned on from in here before the run begins. What it returns is what gave way: nothing, or there is no run */
async function lean(a: Ask): Promise<Said> {
  const gave: string[] = [], refused = (e: unknown) => ["EPERM", "EACCES"].includes((e as NodeJS.ErrnoException).code ?? "");
  for (const p of a.paths ?? []) {
    try { if (statSync(p).isDirectory()) readdirSync(p); else readFileSync(p); gave.push("it can read what is not its own"); }
    catch (e) { if (!refused(e) && (e as NodeJS.ErrnoException).code !== "ENOENT") gave.push(`a file outside answered ${(e as Error).message.slice(0, 60)}`); }
  }
  try { writeFileSync(join(dirname(ROOT), "e152-try"), ""); gave.push("it can write outside its folder"); rmSync(join(dirname(ROOT), "e152-try")); } catch { /* as it should be */ }
  const reaches = (to: { port: number; host: string } | { path: string }) => new Promise<boolean>((done) => { const s = connect(to as { port: number }); const no = () => { s.destroy(); done(false); }; s.on("connect", () => { s.destroy(); done(true); }); s.on("error", no); setTimeout(no, 1500); });
  await Promise.all(([["a server of this Mac's", { port: a.port ?? 1, host: "127.0.0.1" }], ["the internet", { port: 443, host: "1.1.1.1" }], ["Docker", { path: "/var/run/docker.sock" }]] as const).map(async ([what, to]) => { if (await reaches(to)) gave.push(`it can reach ${what}`); }));
  // the kernel, asked by hand (harness_walls.ts says why it matters)
  const own = join(ROOT, "tmp", "try");
  // a script, since a copy of one of macOS's own programs would not run anywhere
  try { writeFileSync(own, "#!/bin/sh\nexit 0\n", { mode: 0o755 }); if ((await start([own, "ran"])).ok) gave.push("it can run a program it wrote"); } catch { /* refused */ }
  rmSync(own, { force: true });
  await Promise.all(([["Python can call the kernel", ["python3", "-c", "import ctypes"]], ["macOS's Python can call the kernel", ["/usr/bin/python3", "-c", "import ctypes"]], ["Perl starts", ["/usr/bin/perl", "-e", "1"]], ["Node can call the kernel", ["node", "-e", "import('node:ffi').then(() => {}, () => process.exit(1))"]]] as [string, string[]][]).map(async ([what, argv]) => { if ((await start(argv, { cwd: ROOT, seconds: 20 })).ok) gave.push(what); }));
  return { ok: !gave.length, out: [...new Set(gave)].join("; ") };
}

function list(a: Ask): Said {
  if (!statSync(at(a.path)).isDirectory()) return { ok: false, out: "That is a file, not a folder: read it." };
  const out: string[] = [], walk = (dir: string, name: string, deep: number) => {
    const all = readdirSync(dir, { withFileTypes: true }).filter((e) => !SKIP.has(e.name)).sort((x, y) => x.name.localeCompare(y.name));
    for (const e of all) { if (out.length >= 400) return; out.push(`${name}${e.name}${e.isDirectory() ? "/" : ""}`); if (e.isDirectory() && deep > 1) walk(join(dir, e.name), `${name}${e.name}/`, deep - 1); }
  };
  walk(at(a.path), "", Math.min(a.lines ?? 1, 3));
  return { ok: true, out: out.join("\n") + (out.length >= 400 ? "\n(there are more: list a folder inside it)" : "") || "(empty)" };
}

function read(a: Ask): Said {
  const p = at(a.path), size = statSync(p).size;
  if (statSync(p).isDirectory()) return list(a);
  if (size > 8 << 20) return { ok: false, out: `It is ${Math.round(size / 1e6)} MB, too big to read whole. Search it.` };
  const b = readFileSync(p);
  if (b.subarray(0, 8000).includes(0)) return { ok: false, out: `It is not text (${size} bytes).` };
  const all = b.toString("utf8").split("\n"), from = Math.max(1, a.from ?? 1), rows = all.slice(from - 1, from - 1 + Math.min(Math.max(a.lines ?? LINES, 1), LINES));
  let out = "", n = from;
  for (const r of rows) { const l = `${n}\t${r.length > 2000 ? r.slice(0, 2000) + "..." : r}\n`; if (out.length + l.length > CHARS) break; out += l; n++; }
  return { ok: true, out: (out || "(nothing on those lines)") + (n <= all.length && rows.length ? `(${all.length} lines in all; read on from ${n})` : "") };
}

async function search(a: Ask): Promise<Said> {
  const p = at(a.path), dir = statSync(p).isDirectory() ? p : dirname(p), top = (await start(["git", "rev-parse", "--show-toplevel"], { cwd: dir })).out.trim();
  const where = top.startsWith(ROOT) ? [dir] : readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory() && !SKIP.has(e.name)).map((e) => join(dir, e.name)), out: string[] = [];
  for (const d of where) {
    const go = (how: string) => start(["git", "grep", "-n", "-I", "-i", "--untracked", "--no-color", how, "-e", a.text ?? "", "--", dir === p ? "." : p], { cwd: d, most: 60_000, seconds: 60 });
    let r = await go("-E");
    if (r.code !== 0 && r.code !== 1) r = await go("-F");   // not a pattern: the words themselves
    if (r.code === 0) out.push(...r.out.split("\n").filter(Boolean).map((l) => (where.length > 1 ? `${d.slice(dir.length + 1)}/` : "") + (l.length > 240 ? l.slice(0, 240) + "..." : l)));
  }
  return { ok: true, out: out.length ? out.slice(0, 80).join("\n") + (out.length > 80 ? `\n(${out.length} lines in all: search for something narrower)` : "") : "Nothing has that in it." };
}

const kept = (p: string) => { if (/(^|\/)\.git(\/|$)/.test(p.slice(ROOT.length))) throw new Error("Git's own files are not changed by hand."); };
function write(a: Ask): Said {
  const p = at(a.path); kept(p);
  mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, a.text ?? "");
  return { ok: true, out: `Written: ${(a.text ?? "").split("\n").length} lines.` };
}
function edit(a: Ask): Said {
  const p = at(a.path), s = readFileSync(p, "utf8"), old = a.old ?? ""; kept(p);
  if (!old) return { ok: false, out: "Say the text to replace, just as it is in the file." };
  const n = s.split(old).length - 1;
  if (!n) {
    const first = old.split("\n").map((l) => l.trim()).find(Boolean) ?? "", near = s.split("\n").flatMap((l, i) => (first && l.includes(first.slice(0, 60)) ? [`${i + 1}\t${l}`] : [])).slice(0, 5);
    return { ok: false, out: `That text is not in the file just as you wrote it. Spaces and line ends count, and line numbers are not part of it.${near.length ? `\nLines like its first:\n${near.join("\n")}\nTo add a line under one, call insert with its number.` : ""}` };
  }
  if (n > 1 && !a.all) {
    const lines = s.split("\n"), where = new Set<number>();
    for (let k = s.indexOf(old); k >= 0 && where.size < 8; k = s.indexOf(old, k + old.length)) where.add(s.slice(0, k).split("\n").length);
    return { ok: false, out: `That text is in the file ${n} times, so nothing was changed. Give the whole line you mean, as it is here:\n${[...where].map((l) => `${l}\t${lines[l - 1].slice(0, 400)}`).join("\n")}\nTo add a line under one, call insert with its number. To change them all, say all: true.` };
  }
  const now = s.split(old).join(a.new ?? "");
  writeFileSync(p, now);
  return { ok: true, out: `Changed in ${n} place${n === 1 ? "" : "s"}. ${n === 1 ? "It" : "The first"} reads now:\n${shown(now, s.slice(0, s.indexOf(old)).split("\n").length, (a.new ?? "").split("\n").length)}` };
}
/** lines as they are now, so one who changed the wrong words sees it here */
const shown = (s: string, from: number, many: number) => s.split("\n").slice(from - 1, from - 1 + Math.min(many, 20)).map((l, i) => `${from + i}\t${l.length > 600 ? l.slice(0, 600) + "..." : l}`).join("\n");
function insert(a: Ask): Said {
  const p = at(a.path); kept(p);
  const s = readFileSync(p, "utf8"), lines = s.split("\n"), many = s.endsWith("\n") ? lines.length - 1 : lines.length, under = a.from ?? -1, text = (a.text ?? "").replace(/\n$/, "");
  if (!text) return { ok: false, out: "Say the lines to add." };
  if (under < 0 || under > many) return { ok: false, out: `It has ${many} lines: under has to be 0 to ${many}.` };
  const now = [...lines.slice(0, under), ...text.split("\n"), ...lines.slice(under)].join("\n") + (under === lines.length ? "\n" : "");
  writeFileSync(p, now);
  return { ok: true, out: `Added. It reads there now:\n${shown(now, Math.max(1, under), text.split("\n").length + 2)}` };
}

const DOES: Record<string, (a: Ask) => Said | Promise<Said>> = {
  try: lean, list, read, search, write, edit, insert,
  in: (a) => { base = at(a.path); return { ok: true, out: base }; },
  // a shell for the model's words, its files kept under 2 GB; the run's own commands come as a list
  run: (a) => start(["/bin/bash", "-c", `ulimit -f 4194304; ${a.text ?? ""}`], a),
  exec: (a) => start(a.argv ?? [], a),
};
let line: Promise<void> = Promise.resolve();   // one at a time, in the order asked
createInterface({ input: process.stdin }).on("line", (l) => {
  line = line.then(async () => {
    let a: Ask | null = null, r: Said;
    try { a = JSON.parse(l) as Ask; r = Object.hasOwn(DOES, a.do) ? await DOES[a.do](a) : { ok: false, out: "There is nothing in here that does that." }; }
    catch (e) { const x = e as NodeJS.ErrnoException; r = { ok: false, out: x.code === "ENOENT" ? "There is no such file." : x.code === "EPERM" || x.code === "EACCES" ? "That is outside what you may read or change." : x.code === "EISDIR" ? "That is a folder." : x.message.slice(0, 300) }; }
    process.stdout.write(JSON.stringify({ id: a?.id ?? 0, ...r }) + "\n");
  });
}).on("close", () => void line.then(() => process.exit(0)));
