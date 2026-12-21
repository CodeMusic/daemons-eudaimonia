// THE WALLS another harness's commands are shut in (E-152; the user, 2026-12-21, by multiple choice: macOS's own sandbox).
// Stricter than an agent's sandbox (sandbox.ts, E-15), because here a model nobody vouched for chooses the commands: it reads
// its own copy of the repository and the tools' folders, writes only in its own folder, reaches no network but a server it
// started itself, and can ask nothing else on this Mac to do anything for it. Written for one run; each wall is the kernel's.
//
// One thing macOS refuses only when two rules say so together (NOT_OTHERS, E-153): a program may ask the kernel for the
// environment of any other of this account, and keys are kept in some. So, besides those rules, nothing in here can put that
// question. What it writes can't be run as a program or loaded into one, only named tools start, and the few pieces of Python
// that call the kernel by hand are out of reach. The run tries its own walls before it begins (harness_box.ts, TRY), and does
// not begin if one has moved.
import { execFile } from "node:child_process";
import { once } from "node:events";
import { type AddressInfo, connect, createServer } from "node:net";
import { networkInterfaces } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
/** a path as the profile's language writes a string */
const q = (s: string) => `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
const under = (paths: string[]) => paths.map((p) => `(subpath ${q(p)})`).join(" ");

/** the ports a program gets when it asks for any (macOS's own range) */
export const HIGH: [number, number] = [49152, 65535];
/** the high ports nobody was listening on when the run began: a test's own server gets one of these, and nothing of the
 *  house is on them. A rule for each, because a profile can't allow this machine and then refuse one port of it. */
export async function freePorts([from, to]: [number, number] = HIGH): Promise<number[]> {
  // each one is taken for a moment, on every address, by a socket that will not share: the system says no where anybody has it.
  // (A list of who listens is not enough: on macOS 27 netstat gives Node an empty one.)
  const ask = `import socket as s, sys
def free(p):
    for kind, host in ((s.AF_INET, "0.0.0.0"), (s.AF_INET6, "::")):
        with s.socket(kind) as c:
            if kind == s.AF_INET6: c.setsockopt(s.IPPROTO_IPV6, s.IPV6_V6ONLY, 1)
            try: c.bind((host, p))
            except OSError: return False
    return True
print(*filter(free, range(int(sys.argv[1]), int(sys.argv[2]) + 1)))`;
  const free = new Set((await run("python3", ["-c", ask, String(from), String(to)], { maxBuffer: 1 << 26, timeout: 60_000 })).stdout.trim().split(" ").filter(Boolean).map(Number));
  // what is left is somebody's: a server's, or only one end of a talk that will be over in a moment. Nobody answers on the second.
  // Asked at each address of this machine's, since the box can reach them all; one that no open port answers at (a tunnel's) reaches nobody
  const says = (host: string, port: number) => new Promise<string>((done) => { const c = connect({ host, port, timeout: 1000 }), end = (r: string) => { c.destroy(); done(r); }; c.on("connect", () => end("open")).on("timeout", () => end("")).on("error", (e: NodeJS.ErrnoException) => end(e.code ?? "")); });
  const own = createServer((c) => c.on("error", () => {}).destroy()).listen(0, "::"); await once(own, "listening");
  const at = (await Promise.all(Object.entries(networkInterfaces()).flatMap(([name, l]) => (l ?? []).map((a) => (a.scopeid ? `${a.address}%${name}` : a.address))).map(async (h) => ((await says(h, (own.address() as AddressInfo).port)) === "open" ? [h] : [])))).flat();
  own.close();
  if (!at.includes("127.0.0.1")) throw new Error("this machine does not answer itself, so its free ports can't be told");
  const all = Array.from({ length: to - from + 1 }, (_, i) => from + i), held = all.filter((p) => !free.has(p));
  for (let i = 0; i < held.length; i += 20) await Promise.all(held.slice(i, i + 20).map(async (p) => { if ((await Promise.all(at.map((h) => says(h, p)))).every((w) => w === "ECONNREFUSED")) free.add(p); }));
  return all.filter((p) => free.has(p));
}

// what may start, by name. No Perl, Ruby, Tcl, Swift or debugger: each can call the kernel by hand
const USR_BIN = "awk basename bc bunzip2 bzip2 c++ cc cksum clang clang++ cmp column comm cpp cut dc diff diff3 dirname du env expand false file find fmt fold getconf git gnumake grep egrep fgrep gunzip gzcat gzip head hexdump iconv id install join jot jq less m4 make mkfifo mktemp more nice nl nohup od openssl paste patch pr printenv printf python3 readlink rev sdiff sed seq shlock sort split sqlite3 stat strings strip sum tail tar tee time touch tr true tsort tty uname unexpand uniq unzip uuencode uudecode vis wc which whoami xargs xcrun xxd yes zcat zip zipinfo ar as ld libtool lipo nm objdump otool ranlib size base64 cal".split(" ");
const TOOLCHAIN = "git gnumake make cc c[+][+] clang clang[+][+] clang-[0-9]+ ld ld-classic as ar ranlib libtool strip nm lipo otool objdump llvm-[a-z]+ dsymutil xcodebuild python3[.0-9]*".split(" ");
const OTHER = "bash git git-[-a-z]+ gmake grep ggrep gsed jq make node npm npx python3[.0-9]* Python rg sqlite3 arm-none-eabi-[-a-z0-9+.]+ cc1 cc1plus collect2 as ld lto-wrapper lto1".split(" ");
const EXEC = [
  "(deny process-exec*)",
  `(allow process-exec* (subpath "/bin") (literal "/sbin/md5") (literal "/usr/sbin/sysctl") ${USR_BIN.map((b) => `(literal "/usr/bin/${b}")`).join(" ")})`,
  `(allow process-exec* (regex #"^/(Library/Developer/CommandLineTools|Applications/Xcode[^/]*[.]app/Contents/Developer)/.*/(${TOOLCHAIN.join("|")}|Python)$") (regex #"^/(Library/Developer|Applications/Xcode)[^ ]*/libexec/git-core/"))`,
  `(allow process-exec* (regex #"^/(opt/homebrew|opt/local|usr/local)/.*/(${OTHER.join("|")})$") (regex #"^/(opt/homebrew|opt/local|usr/local)/.*/(git-core|npm/bin)/"))`,
  '(deny process-exec* (literal "/bin/launchctl") (literal "/bin/ps"))',
];
// the pieces of Python that call the kernel, or make machine code, by hand; of what is added to it, only what is known not to
const NO_PYTHON = ['(deny file-read-data (regex #"/(_ctypes|_ctypes_test|_testcapi|_testinternalcapi|_testlimitedcapi)[^/]*[.]so$"))',
  '(deny file-read-data (regex #"/(site|dist)-packages/.*[.](so|dylib)$"))', '(allow file-read-data (regex #"/(site|dist)-packages/(numpy|scipy|PIL|yaml|_yaml|markupsafe|lxml|pydantic_core)([.]libs)?/.*[.](so|dylib)$"))'];

/** NOTHING ABOUT ANOTHER PROGRAM, for both sandboxes (this one's, and sandbox.ts's, E-153): its environment can hold keys. The
 *  kernel tells it under kern.procargs2, and is only stopped by the second and the last of these together: either alone lets it
 *  answer (tried on macOS 26 and 27). A debugger would read it from the program's memory: the first stops that. */
export const NOT_OTHERS = [
  "(deny mach-priv-task-port)",
  "(deny process-info*)", "(allow process-info* (target same-sandbox))",
  '(deny sysctl-read (sysctl-name-prefix "kern.procargs"))',
];

export type Walls = {
  /** the run's own folder, the only one it writes, where nothing it makes can be run as a program */
  root: string; home: string;
  /** folders of ours it may read and run from, and never write: the tools under the home folder, and the run's borrowed ones */
  reads?: string[];
  /** what freePorts() said, or none for a run that starts no command */
  ports?: number[];
};
export function walls(o: Walls): string {
  const reads = o.reads ?? [], mine = [o.root, ...reads], above = new Set<string>();
  for (const p of [o.home, ...mine]) if (!p.startsWith("/") || /(^|\/)\.\.?(\/|$)/.test(p)) throw new Error("the walls' paths are absolute");
  if ((o.home + "/").startsWith(o.root + "/") || reads.some((r) => (r + "/").startsWith(o.root + "/") || (o.root + "/").startsWith(r + "/") || (o.home + "/").startsWith(r + "/"))) throw new Error("what it writes, what it runs and the home folder are apart");
  for (const p of mine) for (let d = dirname(p); d !== "/"; d = dirname(d)) above.add(d);
  return [
    "(version 1)",
    ";; E-152: written for one run by src/harness_walls.ts; never edited by hand",
    "(allow default)",
    ";; FILES: nobody's folders, disks, temporary files, settings, logs or terminals; then its own, and the tools'",
    `(deny file-read* ${under([o.home, "/Users", "/Volumes", "/private/tmp", "/private/var/folders", "/private/var/tmp", "/private/var/log", "/private/var/root", "/Library", "/opt",
      "/usr/local/var", "/usr/local/etc"])} (regex #"^/dev/tty."))`,
    `(allow file-read* ${under(["/Library/Developer", "/Library/Frameworks", "/Library/Fonts", "/Library/Apple", "/opt/homebrew", "/opt/local"])})`,
    `(deny file-read* ${under(["/opt/homebrew/var", "/opt/homebrew/etc", "/opt/local/var"])})`,
    '(allow file-read* (regex #"^/(opt/homebrew|usr/local)/etc/(openssl|ca-certificates)") (literal "/Library/Preferences/com.apple.dt.Xcode.plist"))',
    // the names of the folders above its own, for a path to be followed; never what is in them
    `(allow file-read-metadata ${[...new Set([...above, "/opt", "/Library", "/Users", "/Volumes", "/private/tmp", "/private/var/tmp", "/private/var/folders"])].map((d) => `(literal ${q(d)})`).join(" ")})`,
    `(allow file-read* ${under(mine)})`,
    '(deny file-read* (regex #"/docs/private(/|$)"))',
    "(deny file-write*)",
    `(allow file-write* (subpath ${q(o.root)}))`,
    '(allow file-write* (literal "/dev/null") (literal "/dev/tty") (regex #"^/dev/fd/") (literal "/dev/dtracehelper"))',
    // a second name for a file, or a copy of its blocks, is a way to read it: neither from outside its folder
    "(deny file-link)", `(allow file-link (subpath ${q(o.root)}))`, "(deny file-clone)", `(allow file-clone (subpath ${q(o.root)}))`,
    ";; PROGRAMS: what it can write it can't run, and what it can run it can't write",
    ...EXEC, ...(reads.length ? [`(allow process-exec* ${under(reads)})`] : []), `(deny process-exec* (subpath ${q(o.root)}))`, `(deny file-map-executable (subpath ${q(o.root)}))`, ...NO_PYTHON,
    // a server it starts for everyone can be asked from the house's network while the run lasts (macOS can't refuse only
    // that), and has only its own copy to show
    ";; NETWORK: only this machine, and only ports nobody had",
    "(deny network*)",
    '(allow network-bind (local ip "localhost:*"))',
    '(allow network-inbound (local ip "localhost:*"))',
    `(allow network-bind network-inbound (local unix-socket (subpath ${q(o.root)})))`,
    `(allow network-outbound (remote unix-socket (subpath ${q(o.root)})))`,
    ...(o.ports ?? []).map((p) => `(allow network-outbound (remote ip "localhost:${p}"))`),
    ";; NOTHING ELSE HERE DOES ANYTHING FOR IT: no service, clipboard, script, device, job or other program",
    "(deny appleevent-send)", "(deny job-creation)", "(deny iokit-open)", "(deny mach-lookup)", "(deny mach-register)",
    '(allow mach-lookup (global-name "com.apple.system.opendirectoryd.libinfo") (global-name "com.apple.system.logger") (global-name "com.apple.system.notification_center"))',
    "(deny signal)", "(allow signal (target same-sandbox))",
    ...NOT_OTHERS, '(deny sysctl-read (sysctl-name-prefix "kern.proc"))',   // nor which others there are
    "",
  ].join("\n");
}

/** the folders of a PATH that can be read in there, and macOS's own. A shim looks for its tool in ways the walls refuse, so
 *  the tools' own folders come first */
export function pathIn(path: string, home: string, first: string[] = []): string {
  const ok = path.split(":").filter((d) => d.startsWith("/") && !d.startsWith(home + "/") && !d.startsWith("/Users/"));
  return [...new Set([...first, ...ok, "/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin", "/usr/sbin", "/sbin"])].join(":");
}

/** what it starts with: nothing of ours but where the tools are. Its home and its temporary files are in its own folder */
export function envIn(o: { root: string; path: string }): Record<string, string> {
  return { PATH: o.path, HOME: join(o.root, "home"), TMPDIR: join(o.root, "tmp"), LANG: "en_US.UTF-8", TERM: "dumb", CI: "1", NO_COLOR: "1",
           GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null", GIT_TERMINAL_PROMPT: "0", GIT_NO_LAZY_FETCH: "1", npm_config_cache: join(o.root, "home", ".npm"), npm_config_offline: "true" };
}

/** the tools this account keeps under its home folder: its Python and this Node, each by the folder it is really in */
export async function toolsOf(home: string): Promise<{ reads: string[]; bins: string[] }> {
  const bins = [dirname(process.execPath)];
  try { bins.push(dirname((await run("python3", ["-c", "import os, sys; print(os.path.realpath(sys.executable))"])).stdout.trim())); } catch { /* no Python here */ }
  return { reads: [...new Set(bins.filter((b) => b.startsWith(home + "/")).map((b) => dirname(b)))], bins };
}
