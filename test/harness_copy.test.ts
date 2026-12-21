// E-152: what may come out of a run, and what may not, whatever was done to the bundle; and a repository's tests set against
// the branch the work goes into. Repositories made here stand in for GitHub's and for this Mac's own.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { copyIn, takeOut } from "../src/harness_copy.ts";
import { type Ask, Checks } from "../src/harness_tests.ts";

const skip = process.platform !== "darwin" && "copies as macOS does", REPO = "daemons-embodied", dir = realpathSync(mkdtempSync(join(tmpdir(), "copy-")));
after(() => rmSync(dir, { recursive: true, force: true }));
const git = (cwd: string, ...a: string[]) => execFileSync("git", ["-c", "user.name=x", "-c", "user.email=x@x", ...a], { cwd, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }).trim();
const mine = join(dir, "projects", REPO);
mkdirSync(join(mine, "d", "e"), { recursive: true }); writeFileSync(join(mine, "a.txt"), "a\n"); writeFileSync(join(mine, "d", "e", "f.txt"), "f\n");
git(mine, "init", "-q", "-b", "main"); git(mine, "add", "-A"); git(mine, "commit", "-q", "-m", "one"); git(dir, "clone", "-q", "--bare", `projects/${REPO}`, `github/${REPO}.git`);
// never pushed, and only here
writeFileSync(join(mine, "secret.txt"), "not for anybody\n"); git(mine, "add", "-A"); git(mine, "commit", "-q", "-m", "mine alone");
const blob = git(mine, "rev-parse", "HEAD:secret.txt"), alone = git(mine, "rev-parse", "HEAD");
let n = 0;
/** a run's copy with `does` done to it, and what comes out of it */
async function out(does: (at: string) => void, bundle?: (at: string, file: string, from: string) => void) {
  const run = join(dir, `run${++n}`), c = await copyIn(REPO, { projects: join(dir, "projects"), run, root: join(run, "box"), kit: join(run, "kit"), remote: join(dir, "github"), branch: "lane/body/B-1", was: true });
  does(c.dir);
  const file = join(run, "b");
  if (bundle) bundle(c.dir, file, c.from); else { git(c.dir, "add", "-A"); git(c.dir, "commit", "-q", "--allow-empty", "-m", "x"); git(c.dir, "bundle", "create", "-q", file, "refs/heads/lane/body/B-1", `^${c.from}`); }
  return { c, o: await takeOut(c, { file, run, message: "B-1: x", name: "Lane body", email: "x@x.x" }) };
}
const put = (path: string, words = "x\n") => (at: string) => { mkdirSync(dirname(join(at, path)), { recursive: true }); writeFileSync(join(at, path), words); };
const link = (path: string, to: string) => (at: string) => { mkdirSync(dirname(join(at, path)), { recursive: true }); symlinkSync(to, join(at, path)); };

test("its work comes out as one commit of ours, and the copy of what was there before has none of it", { skip }, async () => {
  const { c, o } = await out((at) => { put("a.txt", "b\n")(at); link("d/up", "../a.txt")(at); });
  assert.deepEqual(o!.files, [{ path: "a.txt", how: "changed" }, { path: "d/up", how: "added" }]);
  assert.equal(git(c.clean, "show", "-s", "--format=%an %P", o!.commit), `Lane body ${c.from}`);
  assert.equal(readFileSync(join(c.was, "a.txt"), "utf8"), "a\n"); assert.equal(git(c.was, "rev-parse", "HEAD"), c.base);
  assert.equal((await out(() => {})).o, null);
});

test("what runs by itself, what is private, and a link that leads out are refused, wherever they are", { skip }, async () => {
  for (const p of [".github/workflows/x.yml", ".claude/settings.json", "tools/.claude/skills/x/SKILL.md", ".mcp.json", "d/.mcp.json", "docs/private/x.md", "d/.gitmodules"]) await assert.rejects(out(put(p)), /which a harness may not/, p);
  for (const [p, to] of [["l", "/etc/hosts"], ["l", "../x"], ["d/e/l", "../../../x"], ["l", "d/e/up/../secret"], ["l", "d/.."]]) await assert.rejects(out(link(p, to)), /leads out of the repository/, `${p} -> ${to}`);
});

test("nothing of this Mac's that GitHub never had comes out, though a bundle names it", { skip }, async () => {
  assert.throws(() => git(join(dir, "github", `${REPO}.git`), "cat-file", "-e", blob));
  const packed = (at: string, file: string, from: string, tip: string, objects: string[]) => {
    const pack = execFileSync("git", ["pack-objects", "--stdout", "-q"], { cwd: at, input: objects.map((x) => x + "\n").join("") });
    writeFileSync(file, Buffer.concat([Buffer.from(`# v2 git bundle\n-${from} \n${tip} refs/heads/lane/body/B-1\n\n`), pack]));
    git(join(at, "..", "..", "clean", `${REPO}.git`), "fetch", "-q", file, "refs/heads/lane/body/B-1");   // the copy that borrows would have taken it
  };
  // a file it never had, named in a tree of its own
  await assert.rejects(out(() => {}, (at, file, from) => {
    const tree = execFileSync("git", ["mktree", "--missing"], { cwd: at, input: `100644 blob ${blob}\tgot.txt\n`, encoding: "utf8" }).trim(), tip = git(at, "commit-tree", tree, "-p", from, "-m", "x");
    packed(at, file, from, tip, [tree, tip]);
  }), /names something it was not given/);
  // and a whole commit
  await assert.rejects(out(() => {}, (at, file, from) => packed(at, file, from, alone, [])), /names something it was not given/);
});

test("a test that failed before is not the work's; where that can't be told, it is", async () => {
  const tap = (...names: string[]): Ask => async () => ({ out: names.map((x, i) => `not ok ${i + 1} - ${x}`).join("\n"), code: names.length ? 1 : 0 });
  const checks = (now: Ask, was: () => Promise<Ask>) => new Checks({ repo: "daemons-praxis", ask: now, was }).run();
  assert.deepEqual((await checks(tap("old"), async () => tap("old"))).broke, []);
  assert.deepEqual((await checks(tap("old", "new"), async () => tap("old"))).broke, ["new"]);
  const said: string[] = [], none = await new Checks({ repo: "daemons-praxis", ask: tap("old"), was: async () => { throw new Error("no copy"); }, say: (l) => said.push(l) }).run();
  assert.deepEqual(none.broke, ["old"]); assert.match(said[0], /can't be told, so all of it counts: no copy/);
});
