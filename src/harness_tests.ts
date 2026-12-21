// A REPOSITORY'S OWN TESTS, run in the box by the run and never on a model's word (E-152). Some can't pass in there whatever
// was changed (one that starts a sandbox of its own, or asks the house's git), so what fails is set against the branch the
// work goes into: only what failed since is the work's. Tried twice first, for the ones that fail by chance.
export type Ask = (argv: string[], seconds: number) => Promise<{ out: string; code?: number }>;
type Step = { name: string; argv: string[]; seconds: number; failed: RegExp };
const NODE_TESTS = { seconds: 900, failed: /^not ok \d+ - (.+?)(?: # time=.*)?$/gm };
// each file by itself, four at a time, and only what failed is said, under its file's name
const PYTHONS = `mkdir -p "$TMPDIR/t"; rm -f "$TMPDIR"/t/*; ls tools/test_*.py | xargs -P 4 -n 1 bash -c 'o="$TMPDIR/t/$(basename "$0")"; if python3 "$0" > "$o" 2>&1; then : > "$o"; else echo "ERROR: it did not end well" >> "$o"; fi'
n=0; for f in "$TMPDIR"/t/*; do if [ -s "$f" ]; then n=1; sed "s|^|$(basename "$f"): |" "$f"; fi; done; exit $n`;
export const TESTS: Record<string, Step[]> = {
  "daemons-eudaimonia": [{ name: "the type check", argv: ["node", "node_modules/typescript/bin/tsc", "--noEmit"], seconds: 300, failed: /^(\S+?)\(\d+,\d+\): (error TS\d+: .+)$/gm },
    { name: "its tests", argv: ["bash", "-c", "node --test --test-reporter=tap test/*.test.ts fields/test/*.test.ts"], ...NODE_TESTS }],
  "daemons-praxis": [{ name: "its tests", argv: ["node", "node_modules/vitest/vitest.mjs", "run", "--reporter=tap-flat"], ...NODE_TESTS }],
  "daemons-companion": [{ name: "its server's tests", argv: ["bash", "-c", "cd server && node node_modules/vitest/vitest.mjs run --reporter=tap-flat"], ...NODE_TESTS }],
  "daemons-embodied": [{ name: "its tests", argv: ["env", "PYTEST_DISABLE_PLUGIN_AUTOLOAD=1", "python3", "-m", "pytest", "-q"], seconds: 900, failed: /^(?:FAILED|ERROR) (\S+)/gm }],
  DAEMONS: [{ name: "its tools' tests", argv: ["bash", "-c", PYTHONS], seconds: 900, failed: /^(\S+\.py): ((?:FAIL|ERROR): .+)$/gm }],
  "pokefirered-daemons": ["firered", "leafgreen"].map((e) => ({ name: `the ${e} build`, argv: ["make", e, "-j6"], seconds: 1800, failed: /^(?:make: )?\*\*\* (.+)$/gm })),
};

export const namesIn = (out: string, failed: RegExp) => [...new Set([...out.matchAll(failed)].map((m) => m.slice(1).filter(Boolean).join(": ").trim()))];
/** `broke`: what failed since the branch it goes into; `said`: a line for each step, as the pull request has it */
export type Checked = { broke: string[]; out: string; said: string[] };
export class Checks {
  private readonly before = new Map<string, Set<string>>();
  private readonly o: { repo: string; ask: Ask; base: string; branch: string };
  constructor(o: { repo: string; ask: Ask; base: string; branch: string }) { this.o = o; }

  private async one(s: Step): Promise<{ names: Set<string>; out: string }> {
    const r = await this.o.ask(s.argv, s.seconds), names = namesIn(r.out, s.failed);
    return { names: new Set(r.code === 0 ? [] : names.length ? names : [`${s.name} did not end well`]), out: r.out };
  }
  /** on the work as it is committed. Leaves the copy on its own branch again */
  async run(): Promise<Checked> {
    const broke: string[] = [], said: string[] = [], outs: string[] = [];
    for (const s of TESTS[this.o.repo] ?? []) {
      let now = await this.one(s);
      if (now.names.size && s.seconds <= 900) { const again = await this.one(s); now = { names: new Set([...now.names].filter((n) => again.names.has(n))), out: again.out }; }
      if (!now.names.size) { said.push(`${s.name}: passed`); continue; }
      let was = this.before.get(s.name);
      if (!was) {
        await this.o.ask(["git", "checkout", "--quiet", "--detach", this.o.base], 120);
        this.before.set(s.name, was = (await this.one(s)).names);
        await this.o.ask(["git", "checkout", "--quiet", this.o.branch], 120);
      }
      const mine = [...now.names].filter((n) => !was.has(n));
      if (mine.length) { broke.push(...mine); outs.push(now.out.slice(-6000)); said.push(`${s.name}: ${mine.length} broken`); }
      else said.push(`${s.name}: ${now.names.size} fail${now.names.size === 1 ? "s" : ""} in the box, and did before this`);
    }
    return { broke, out: outs.join("\n"), said: said.length ? said : ["it has none that run here"] };
  }
}
