// THE COPIES a harness's run works in, and the way its work comes out (E-152). Out here, with this Mac's own sign-ins; what
// the walls hold (harness_walls.ts) never touches them.
//
//   IN   the newest from GitHub, into a clean bare copy that borrows this Mac's objects; from that, into the walls, only what
//        the branches worked on can reach. So what was thrown away here, or never pushed, is not in there to be found.
//   OUT  a bundle, which is only data. Of what it holds the run takes the files and nothing else: it looks at every one that
//        changed, and writes the commit itself, so no hook, setting, name or date made in there comes out. It is opened first in
//        a copy that has only what the run was given, so it can't name a thing of this Mac's that GitHub never had.
import { execFile, spawn } from "node:child_process";
import { closeSync, constants, copyFileSync, cpSync, existsSync, fstatSync, mkdirSync, openSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline";
import { promisify } from "node:util";
import { REPOS_OF } from "./sandbox.ts";

const run = promisify(execFile);
export const OWNER = "CodeMusic";
/** the repository a ticket's work is usually in, then the others it may name */
export const HOME_OF: Record<string, string> = Object.fromEntries(Object.entries(REPOS_OF).map(([k, r]) => [k, r[0]]));
const KNOWN = [...new Set(Object.values(REPOS_OF).flat())];
/** the repositories a ticket needs: its project's own, and any its words name (a pull request's link does). The game's own code
 *  comes first where the work is in it */
export function reposOf(ticket: string, words: string, engine = false): string[] {
  const named = KNOWN.filter((r) => r !== "DAEMONS" && new RegExp(`\\b${r}\\b`, "i").test(words));
  if (/\bengineGba\b/.test(words)) named.push("pokefirered-daemons");
  if (/github\.com\/CodeMusic\/DAEMONS\b/i.test(words)) named.push("DAEMONS");
  return [...new Set([...(engine ? ["pokefirered-daemons"] : []), HOME_OF[ticket[0]] ?? "DAEMONS", ...named])].slice(0, 3);
}
/** the branch a channel's work on a ticket is on, as every channel's is (FRM/README.md); THE METRONOME reads it */
export function laneBranch(lane: string, ticket: string): string {
  if (!/^[a-z][a-z0-9-]{0,19}$/.test(lane) || !/^[TCEB]-\d{1,5}$/.test(ticket)) throw new Error(`no branch for ${lane} ${ticket}`);
  return `lane/${lane}/${ticket}`;
}

// DAEMONS whole is gigabytes of pictures and sound: a run has its words and its tools
const LIGHT: Record<string, { depth: number; leave: string[] }> = {
  DAEMONS: { depth: 60, leave: ["/gfx/", "/audio/", "/qa/", "/ROM RELEASE/", "/patches/", "/docs/tickets/", "*.pdf", "*.mp3", "*.wav", "*.mp4", "*.png", "*.jpg", "*.jpeg", "*.gif", "*.zip"] },
  "pokefirered-daemons": { depth: 30, leave: [] },
};
/** what a repository needs beside it to be tested, borrowed from this Mac's own copy: read and run in there, never written */
const BORROWS: Record<string, string[]> = { "daemons-eudaimonia": ["node_modules"], "daemons-praxis": ["node_modules"], "daemons-companion": ["server/node_modules"],
  "pokefirered-daemons": ["tools/agbcc", ..."bin2c gbafix gbagfx jsonproc mapjson mid2agb preproc ramscrgen rsfont scaninc wav2agb".split(" ").map((t) => `tools/${t}/${t}`)] };

const QUIET = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1", GIT_TERMINAL_PROMPT: "0" };
/** git on this Mac's own copies, with none of anybody's settings */
const git = async (args: string[], cwd: string, env: NodeJS.ProcessEnv = QUIET) => (await run("git", args, { cwd, env, maxBuffer: 1 << 26, timeout: 300_000 })).stdout.trim();
/** git to GitHub, with the sign-in this account has */
const net = (args: string[], cwd: string) => git(["-c", "core.hooksPath=/dev/null", ...args], cwd, { ...process.env, GIT_TERMINAL_PROMPT: "0" });

export type Copy = { repo: string; url: string; clean: string; dir: string; branch: string;
  /** out here: git's own of what it was given, and no more; and the branch it goes into as it was, for its tests to be set against */
  held: string; was: string;
  /** the branch it goes into, and its newest commit; where the work begins; and whether the branch was on GitHub already */
  into: string; base: string; from: string; had: boolean };
export type Places = { projects: string; run: string; root: string; kit: string; remote?: string };

/** one repository, copied in: on its own branch, on a pull request's head, or on the newest of its main one */
export async function copyIn(repo: string, o: Places & { branch: string; pr?: number; deep?: number; was?: boolean }): Promise<Copy> {
  if (!KNOWN.includes(repo)) throw new Error(`${repo} is not one of the house's`);
  const src = join(o.projects, repo), clean = join(o.run, "clean", `${repo}.git`), dir = join(o.root, repo), url = `${(o.remote ?? `https://github.com/${OWNER}`).replace(/\/+$/, "")}/${repo}.git`;
  mkdirSync(clean, { recursive: true });
  await git(["init", "--quiet", "--bare", "."], clean);
  if (existsSync(join(src, ".git", "objects"))) writeFileSync(join(clean, "objects", "info", "alternates"), realpathSync(join(src, ".git", "objects")) + "\n");
  const refs = await net(["ls-remote", "--symref", url, "HEAD", `refs/heads/${o.branch}`], clean);
  const into = /^ref: refs\/heads\/(\S+)\tHEAD$/m.exec(refs)?.[1], had = refs.includes(`\trefs/heads/${o.branch}`);
  if (!into) throw new Error(`${repo} has no main branch at GitHub`);
  await net(["fetch", "--quiet", "--no-tags", url, `+refs/heads/${into}:refs/heads/${into}`, ...(had && !o.pr ? [`+refs/heads/${o.branch}:refs/heads/start`] : o.pr ? [`+refs/pull/${o.pr}/head:refs/heads/start`] : [])], clean);
  const base = await git(["rev-parse", `refs/heads/${into}`], clean);
  if (!had && !o.pr) await git(["update-ref", "refs/heads/start", base], clean);
  const from = await git(["rev-parse", "refs/heads/start"], clean);

  const lay = (to: string, start: string, branch: string) => layOut(repo, { to, start, branch, into, clean, src, run: o.run, kit: o.kit, deep: o.deep });
  await lay(dir, "refs/heads/start", o.branch);
  // both of these are taken now, before anything in there runs
  const held = join(o.run, "held", repo), was = join(o.run, "was", repo);
  await alike(join(dir, ".git"), join(held, ".git"));
  if (o.was) await (from === base ? alike(dir, was) : lay(was, `refs/heads/${into}`, "was"));
  return { repo, url, clean, dir, branch: o.branch, held, was: o.was ? was : "", into, base, from, had };
}
/** the same again, sharing what the disk holds of it until one is changed */
async function alike(from: string, to: string) { mkdirSync(dirname(to), { recursive: true }); await run("/bin/cp", ["-Rc", from, to], { timeout: 300_000 }); }

/** a copy for the walls: only what the main branch and where it starts can reach */
async function layOut(repo: string, o: { to: string; start: string; branch: string; into: string; clean: string; src: string; run: string; kit: string; deep?: number }) {
  const { to: dir, clean, src, into } = o, light = LIGHT[repo], spec = light && ["/*", ...light.leave.map((l) => `!${l}`)].join("\n") + "\n";
  mkdirSync(dir, { recursive: true });
  await git(["init", "--quiet", "."], dir);
  await git(["remote", "add", "origin", `file://${clean}`], dir);
  const some: string[] = [];
  if (light) {
    some.push("--depth", String(o.deep ?? light.depth));
    if (light.leave.length) {
      await git(["config", "uploadpack.allowFilter", "true"], clean);
      const f = join(o.run, `${repo}.leave`); writeFileSync(f, spec!);
      some.push(`--filter=sparse:oid=${await git(["hash-object", "-w", f], clean)}`);
      writeFileSync(join(dir, ".git", "info", "sparse-checkout"), spec!);
      await git(["config", "core.sparseCheckout", "true"], dir);
    }
  }
  await git(["fetch", "--quiet", "--no-tags", ...some, "origin", `refs/heads/${into}:refs/remotes/origin/${into}`, `${o.start}:refs/heads/start`], dir);
  await git(["checkout", "--quiet", "-B", o.branch, "refs/heads/start"], dir);
  await git(["branch", "--quiet", "-D", "start"], dir);
  await git(["config", "remote.origin.url", "/nowhere"], dir);   // it can ask for nothing more
  await git(["config", "user.name", "a harness"], dir); await git(["config", "user.email", "harness@agents.daemons.codemusic.ca"], dir);
  for (const b of BORROWS[repo] ?? []) {
    const its = join(o.kit, repo, b);
    if (!existsSync(join(src, b)) || !existsSync(join(dir, dirname(b)))) continue;
    if (!existsSync(its)) { mkdirSync(dirname(its), { recursive: true }); cpSync(join(src, b), its, { recursive: true, verbatimSymlinks: true, mode: constants.COPYFILE_FICLONE }); }
    symlinkSync(its, join(dir, b));
    writeFileSync(join(dir, ".git", "info", "exclude"), `/${b}\n`, { flag: "a" });
  }
}

/** what may not be changed by a run at all: what runs by itself at GitHub or in a session, and what is private */
const NEVER = /^\.github(\/|$)|(^|\/)(\.claude|\.git|docs\/private)(\/|$)|(^|\/)(\.gitmodules|\.mcp\.json)$/i;
/** a link that stays in: up only from where it is, since past a name it may go up from wherever that one leads */
function staysIn(path: string, to: string): boolean {
  const parts = to.split("/").filter((p) => p && p !== "."), named = parts.findIndex((p) => p !== "..");
  return !to.startsWith("/") && (named < 0 || !parts.includes("..", named)) && join(dirname(path), to).split("/")[0] !== "..";
}
export const KEYLIKE = /\b(sk-[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|xox[abprs]-[A-Za-z0-9-]{20,}|AKIA[0-9A-Z]{16})\b|-----BEGIN [A-Z ]*PRIVATE KEY-----/;
const FILES_MOST = 200, FILE_MOST = 2 << 20;
export type Out = { commit: string; files: { path: string; how: string }[] };

/** what it made, out of the bundle at `file`: looked at, then written as one commit of ours on where the work began. `also`: the
 *  commit it merged, for a pull request that no longer did. Throws, saying what, when it holds what may not come out; null when
 *  nothing changed. */
export async function takeOut(c: Copy, o: { file: string; run: string; message: string; name: string; email: string; also?: string; never?: string[] }): Promise<Out | null> {
  // the bundle is copied by its own handle, so a link put there in the meantime is refused, not followed
  const fd = openSync(o.file, constants.O_RDONLY | constants.O_NOFOLLOW), mine = join(o.run, `${c.repo}.bundle`);
  try { const s = fstatSync(fd); if (!s.isFile() || s.size > 200 << 20) throw new Error("what came out is not what was asked for"); writeFileSync(mine, readFileSync(fd)); } finally { closeSync(fd); }
  const open = (cwd: string) => git(["-c", "transfer.fsckObjects=true", "fetch", "--quiet", "--no-tags", mine, `+refs/heads/${c.branch}:refs/heads/made`], cwd, { ...QUIET, GIT_NO_LAZY_FETCH: "1" });
  // the clean copy borrows all this Mac has, and would find there what a bundle only names. This one has nothing to lend
  let whole = false;
  try { await open(c.held); whole = !/^\?/m.test(await git(["rev-list", "--objects", "--missing=print", "refs/heads/made", "--not", c.from, c.base], c.held, { ...QUIET, GIT_NO_LAZY_FETCH: "1" })); } catch { /* said below */ }
  if (!whole) throw new Error("what came out is not whole: it names something it was not given");
  await open(c.clean);
  const tree = await git(["rev-parse", "refs/heads/made^{tree}"], c.clean);
  if (tree === await git(["rev-parse", `${c.from}^{tree}`], c.clean) && !o.also) return null;
  // against what it is to go into when it merged that, else against where it began
  const raw = (await git(["diff-tree", "-r", "--raw", "--no-renames", "--no-abbrev", "-z", o.also ?? c.from, tree], c.clean)).split("\0").filter(Boolean), files: Out["files"] = [];
  for (let i = 0; i + 1 < raw.length; i += 2) {
    const [, mode, , sha, how] = raw[i].replace(/^:/, "").split(" "), path = raw[i + 1];
    if (NEVER.test(path)) throw new Error(`it changed ${path}, which a harness may not`);
    if (mode === "160000") throw new Error(`it put another repository at ${path}`);
    if (how !== "D") {
      const size = Number(await git(["cat-file", "-s", sha], c.clean));
      if (size > FILE_MOST) throw new Error(`${path} is ${Math.round(size / 1e6)} MB`);
      const words = await git(["cat-file", "blob", sha], c.clean);
      if (mode === "120000" && !staysIn(path, words)) throw new Error(`${path} is a link that leads out of the repository`);
      if (KEYLIKE.test(words) || (o.never ?? []).some((k) => k.length > 7 && words.includes(k))) throw new Error(`${path} has something in it that looks like a key`);
    }
    files.push({ path, how: { A: "added", D: "removed" }[how] ?? "changed" });
  }
  if (files.length > FILES_MOST) throw new Error(`it changed ${files.length} files`);
  if (!files.length && !o.also) return null;
  const who = { ...QUIET, GIT_AUTHOR_NAME: o.name, GIT_AUTHOR_EMAIL: o.email, GIT_COMMITTER_NAME: o.name, GIT_COMMITTER_EMAIL: o.email };
  return { commit: await git(["commit-tree", tree, "-p", c.from, ...(o.also ? ["-p", o.also] : []), "-m", o.message], c.clean, who), files };
}
/** the branch, and nothing else, to GitHub; never over what is there */
export const push = (c: Copy, commit: string) => net(["push", "--quiet", c.url, `${commit}:refs/heads/${c.branch}`], c.clean);

// ---- the box, from out here ----------------------------------------------------------------------------------------------
export type Said = { ok: boolean; out: string; code?: number };
export class Box {
  private readonly child; private n = 0; private closed = false;
  private readonly waiting = new Map<number, (s: Said) => void>();
  constructor(o: { sb: string; root: string; program: string; env: Record<string, string> }) {
    this.child = spawn("/usr/bin/sandbox-exec", ["-f", o.sb, "/usr/bin/nice", "-n", "10", process.execPath, "--disable-warning=ExperimentalWarning", o.program, o.root], { cwd: o.root, env: o.env, stdio: ["pipe", "pipe", "pipe"] });
    let last = "";
    this.child.stderr.on("data", (d: Buffer) => { last = (last + d.toString("utf8")).slice(-600); });
    this.child.stdin.on("error", () => {});
    createInterface({ input: this.child.stdout }).on("line", (l) => {
      let r: Said & { id: number };
      try { r = JSON.parse(l); } catch { return; }
      this.waiting.get(r.id)?.({ ok: r.ok === true, out: String(r.out ?? ""), ...(typeof r.code === "number" ? { code: r.code } : {}) }); this.waiting.delete(r.id);
    });
    const gone = () => { this.closed = true; for (const f of this.waiting.values()) f({ ok: false, out: `The box closed. ${last.trim()}`, code: 128 }); this.waiting.clear(); };
    this.child.on("exit", gone); this.child.on("error", gone);
  }
  ask(does: string, b: Record<string, unknown> = {}, seconds = 120): Promise<Said> {
    if (this.closed) return Promise.resolve({ ok: false, out: "The box is closed.", code: 128 });
    const id = ++this.n;
    return new Promise((done) => {
      const timer = setTimeout(() => { this.waiting.delete(id); done({ ok: false, out: "It did not answer in time.", code: 124 }); }, (seconds + 30) * 1000);
      this.waiting.set(id, (s) => { clearTimeout(timer); done(s); });
      this.child.stdin.write(JSON.stringify({ ...b, id, do: does, seconds }) + "\n");
    });
  }
  /** a command of the run's own in there, never the model's words in a shell */
  exec(argv: string[], cwd: string, seconds = 300, most = 200_000) { return this.ask("exec", { argv, cwd, most }, seconds); }
  close() { this.child.stdin.end(); this.child.kill("SIGKILL"); }
}
// The system itself is asked, of each of this account's processes: is it inside walls that let it write in `root` and not beside
// it? Only this run's are. No name, folder or parent is asked for, since a process can change all three.
const MINE = `import ctypes, os, signal, sys, time
root, beside = (p.encode() for p in sys.argv[1:3])
lib = ctypes.CDLL(None)
can = lib.sandbox_check
can.restype, can.argtypes = ctypes.c_int, [ctypes.c_int, ctypes.c_char_p, ctypes.c_int]
may = lambda pid, path: can(pid, b"file-write-data", 1, ctypes.c_char_p(path)) == 0
buf, n = (ctypes.c_int * 99999)(), 0
for turn in range(200):
    got = lib.proc_listpids(4, os.getuid(), buf, ctypes.sizeof(buf)) // 4
    ours = [p for p in buf[:got] if p > 1 and p != os.getpid() and can(p, None, 0) == 1 and may(p, root) and not may(p, beside)]
    if not ours: break
    for p in ours:
        try: os.kill(p, signal.SIGKILL); n += 1
        except ProcessLookupError: pass
    time.sleep(0.02)
print(n)
sys.exit(1 if ours else 0)`;
/** whatever of its own is still going when the run ends, stopped one by one until there is none. Says how many; throws when it
 *  can't be sure. `root` has to be there still */
export async function sweep(root: string, python = "python3"): Promise<number> {
  return existsSync(root) ? Number((await run(python, ["-I", "-c", MINE, realpathSync(root), realpathSync(dirname(root))], { timeout: 60_000 })).stdout) : 0;
}
/** a run's own folder, gone, whatever was done to it in there */
export async function gone(path: string) {
  const off = () => rmSync(path, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  try { off(); } catch { await run("/usr/bin/chflags", ["-R", "nouchg", path]).catch(() => {}); await run("/bin/chmod", ["-R", "u+rwX", path]).catch(() => {}); off(); }
}
/** the program that runs in there, where it can be read and never changed */
export function boxProgram(kit: string, from: string): string { mkdirSync(kit, { recursive: true }); const to = join(kit, "harness_box.ts"); copyFileSync(from, to); return to; }
