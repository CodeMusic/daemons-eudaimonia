// E-87 (the user, 2026-12-09: "other sessions have control commands, any way to gather them ... where you configure the
// dials, you have two tabs one for sprint configuration and one for commands to run (grouped of course)"): THE DIALS'
// COMMANDS tab. The commands typed by hand on this machine, gathered as buttons. Only those named here run, each a fixed
// argv; the one thing a command is given is one of its own choices, never typed. The site runs them itself, one of each
// at a time, and keeps what each printed. The companion's ENGINE ROOM (C-342) is the same shape for the computer that
// holds the save, run there by THE HANDS. Every word DRAFT.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname } from "node:path";
import { Refused } from "./accounts.ts";

export type Command = { id: string; group: string; said: string; danger?: boolean;
                        choice?: { said: string; choices: [string, string][] };   // the argument: one of these values, and its words
                        run: string[]; most?: number;                             // argv, "$ARG" its argument; how long it may take
                        away?: boolean };                                         // let go at once: it restarts this site
export type Run = { id: string; command: string; arg: string | null; by: string; state: "running" | "done" | "failed";
                    asked: string; ended?: string; exit?: number | null; output: string };
const KEEP = 40, MOST_OUT = 64 * 1024, MOST_MS = 3 * 60_000;

const SH = (line: string) => ["/bin/bash", "-c", `export PATH="$HOME/.lmstudio/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin"; ${line}`];
// the newest run of the playtester (DAEMONS T-799), and its runner
const PLAYTEST = `RUN=$(ls -td "$HOME"/.cache/daemons/t50/20*/ 2>/dev/null | head -1); RUN=\${RUN%/}; [ -n "$RUN" ] || { echo "no run folder"; exit 1; }; echo "run: $(basename "$RUN")"; RUN="$RUN" "$HOME/.cache/daemons/t50/standin/tools/mac_run.sh"`;
const AGENT = (label: string) => `launchctl kickstart -k "gui/$(id -u)/ca.codemusic.${label}"`;
// what may be restarted, and where each answers (nothing: no port to ask)
export const SITES: [string, string, number | null][] = [
  ["eudaimonia-player", "THE PLAYGROUND", 4740], ["praxis-replica", "PRAXIS's replica", 4742], ["daemons-site", "The DAEMONS site", null],
  ["daemons-blog", "The blog", null], ["daemons-fields", "FIELDS", null], ["daemons.litellm", "LiteLLM, the minds' switchboard", 4000]];

export const COMMANDS: Command[] = [
  { id: "playtest-look", group: "THE PLAYTESTER", said: "Where the playtest is: its turn, and which of it runs", run: SH(`${PLAYTEST} status`) },
  { id: "playtest-start", group: "THE PLAYTESTER", said: "Start it, or carry on from its newest savestate (it stops itself at its cap)", run: SH(`${PLAYTEST} start`) },
  { id: "playtest-stop", group: "THE PLAYTESTER", said: "Stop it; starting again carries on where it was", run: SH(`${PLAYTEST} stop`) },
  { id: "minds-look", group: "THE MINDS", said: "What LM Studio has loaded here, and whether LiteLLM answers",
    run: SH(`lms ps; printf 'LiteLLM: '; curl -s -o /dev/null -w '%{http_code}\\n' --max-time 5 http://127.0.0.1:4000/health/liveliness || echo "no answer"`) },
  { id: "minds-tiiny", group: "THE MINDS", said: "Ask the Tiiny for one word, to see that it answers (slow while the playtester plays)", most: 120_000,
    run: SH(`K=$(sed -n 's/^LITELLM_MASTER_KEY=//p' "$HOME/.litellm.env" | tr -d "\\"'"); T0=$(date +%s); `
      + `R=$(curl -s --max-time 100 -H "Authorization: Bearer $K" -H 'Content-Type: application/json' http://127.0.0.1:4000/v1/chat/completions `
      + `-d '{"model":"tiiny-35b","max_tokens":8,"disable_fallbacks":true,"messages":[{"role":"user","content":"Say: ready"}]}'); `
      + `echo "$R" | python3 -c 'import json,sys; d=json.load(sys.stdin); print("the Tiiny said:", (d.get("choices") or [{}])[0].get("message",{}).get("content") or d.get("error",{}).get("message","nothing"))' 2>/dev/null || echo "no answer"; echo "in $(( $(date +%s) - T0 ))s"`) },
  { id: "minds-gemma", group: "THE MINDS", said: "Load Gemma 3 4B in LM Studio: the quick mind a demo falls back on", most: 120_000,
    run: SH(`lms load google/gemma-3-4b --yes 2>&1 | tail -3; lms ps`) },
  { id: "sites-look", group: "THE SITES", said: "Every agent of ours on this machine, and whether each site answers",
    run: SH(`launchctl list | awk '$3 ~ /^ca\\.codemusic\\./ { printf "%-36s %s\\n", substr($3, 14), ($1 == "-" ? "not running (last exit " $2 ")" : "running") }' | sort; echo; `
      + SITES.filter(([, , p]) => p).map(([, n, p]) => `printf '%-42s %s\\n' "${n} (:${p})" "$(c=$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 http://127.0.0.1:${p}/); [ "$c" != 000 ] && echo "answers (HTTP $c)" || echo "no answer")"`).join("; ")) },
  { id: "site-restart", group: "THE SITES", said: "Restart one of them", danger: true, choice: { said: "which", choices: SITES.map(([l, n]) => [l, n]) },
    run: SH(`${AGENT("$ARG")} && echo restarted`) },
  { id: "site-restart-here", group: "THE SITES", said: "Restart this site, EUDAIMONIA (the page comes back in a few seconds)", danger: true, away: true,
    run: SH(`(sleep 2; ${AGENT("eudaimonia-site")}) >/dev/null 2>&1 &`) },
];

export class Commands {
  private runs: Run[] = [];
  private readonly file: string | null; private readonly list: Command[]; private readonly now: () => number; private readonly cwd: string;
  constructor(file: string | null, list: Command[] = COMMANDS, now = () => Date.now(), cwd = homedir()) {
    this.file = file; this.list = list; this.now = now; this.cwd = cwd;
    if (file && existsSync(file)) {
      try { this.runs = JSON.parse(readFileSync(file, "utf8")); } catch { this.runs = []; }
      for (const r of this.runs) if (r.state === "running") Object.assign(r, { state: "failed", output: `${r.output}\n(the site restarted while it ran)` });
    }
  }

  view() {
    return { commands: this.list.map((c) => ({ id: c.id, group: c.group, said: c.said, danger: !!c.danger, choice: c.choice ?? null })), runs: this.runs };
  }

  private keep() {
    this.runs = this.runs.slice(0, KEEP);
    if (!this.file) return;
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(`${this.file}.tmp`, JSON.stringify(this.runs));
    renameSync(`${this.file}.tmp`, this.file);
  }

  /** run a command by its id, with one of its choices; what it prints arrives on the run as it goes */
  ask(id: unknown, arg: unknown, by: string): Run {
    const c = this.list.find((x) => x.id === id);
    if (!c) throw new Refused("No such command.", 404);
    let a: string | null = null;
    if (c.choice) {
      if (!c.choice.choices.some(([v]) => v === arg)) throw new Refused(`Choose ${c.choice.said}: ${c.choice.choices.map(([, t]) => t).join("; ")}.`);
      a = arg as string;
    }
    if (this.runs.some((r) => r.command === c.id && r.state === "running")) throw new Refused("That one is running already.", 409);
    const at = new Date(this.now()).toISOString();
    const run: Run = { id: `${this.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, command: c.id, arg: a, by, state: "running", asked: at, output: "" };
    this.runs.unshift(run);
    this.keep();
    const argv = c.run.map((x) => x.replace(/\$ARG/g, a ?? ""));
    const child = spawn(argv[0], argv.slice(1), { cwd: this.cwd, detached: !!c.away, stdio: ["ignore", "pipe", "pipe"] });
    const take = (b: Buffer) => { if (run.output.length < MOST_OUT) run.output = (run.output + b.toString("utf8")).slice(0, MOST_OUT); };
    child.stdout.on("data", take); child.stderr.on("data", take);
    const end = (exit: number | null, why?: string) => {
      if (run.state !== "running") return;
      clearTimeout(timer);
      Object.assign(run, { state: exit === 0 ? "done" : "failed", exit, ended: new Date(this.now()).toISOString(), output: why ? `${run.output}\n${why}` : run.output });
      this.keep();
    };
    const timer = setTimeout(() => { child.kill("SIGKILL"); end(null, `(stopped: it took longer than ${Math.round((c.most ?? MOST_MS) / 1000)}s)`); }, c.most ?? MOST_MS);
    child.on("error", (e) => end(null, String(e.message)));
    child.on("close", (code) => end(code));
    if (c.away) child.unref();
    return run;
  }
}
