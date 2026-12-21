# Other harnesses do a channel's work (E-152)

DRAFT wording throughout. The user's four answers, 2026-12-21, by multiple choice:

| Asked | Answered |
|---|---|
| What one may do | **Chosen for each harness.** A new one answers questions and reviews only. CHANGES CODE, ticked on its page, lets it take tickets and open pull requests |
| What its commands are shut in | **macOS's own sandbox**: no internet, none of your keys or private files, writing only in its own copy |
| What starts it | **THE METRONOME, with its own limits.** STOP, hours, FERMATA, wakes a day, two at once and one engine at a time hold. Claude's usage caps don't, since it uses none of that plan |
| What it may spend | **MOST A DAY, from $0.** Nothing that costs money runs until an amount is typed. The real cost is counted and it stops there |

**Why.** A channel given to OpenRouter, Ollama, LM Studio or another address could be set up and tested (E-150), and then
nothing woke it. Now it works, and the same people still look at what it makes: two other channels, a Conductor, the user.

**Anti-goals**, a failure even if it works: a model holds a key or a sign-in; money is spent that nobody said yes to; a weak
model's work reaches `main` without the usual eyes; a run goes on while STOP is on. (It looks every half minute, and once more before
anything leaves this machine. Where it can't look, it stops: at once before something goes out, and after five minutes otherwise.)

## Ways considered

1. **A program of ours that talks to the model and does everything that counts itself** (chosen). One small loop for every
   kind, since all four speak the same chat interface. The model only asks for tools; the program holds the key, the walls,
   git, the tests and the money.
2. An existing coding agent for each kind (Codex, Aider, OpenCode). Stronger out of the box, but each brings its own
   sign-in, settings and updates, and holds the key itself.
3. Claude Code pointed at another address. It works through one more program in between, and still needs Claude's app.

## The parts

```
THE METRONOME (DAEMONS)              src/harness_main.ts (here), one run            the box (sandbox-exec)
decides, takes the lock,   --job-->  the key, the money, STOP, git, tests,  --JSON lines-->  src/harness_box.ts
starts the run and goes on           the note, the pull request                       reads, writes, runs commands
                                         |  ^
                                     the model
```

- **`tools/metronome.py`** still decides who is woken. For a channel another harness works, it takes the lock, and
  **`tools/harness.py`** writes down the job (the ticket, its notes, what was asked) and starts the run in the background.
  Claude's own run goes on as before.
- **`src/harness_main.ts`** is the run. It asks the model, hands its tool calls to the box, and stops at STOP, at the money, at
  80 turns or at two hours.
- **`src/harness_box.ts`** runs inside the walls, and is the only thing that touches files or commands for the model. So a link
  that points at a key leads nowhere, because the walls are the kernel's.
- **`src/harness_ledger.ts`** keeps what each run did and cost, in a file beside the keys.
- Each with one job: `harness_walls.ts` (the profile), `harness_copy.ts` (the copies in, the bundle out), `harness_model.ts`
  (talking to each kind; Ollama by its own chat, which can say how long a talk it holds), `harness_tests.ts` (each repository's
  tests) and `harness_words.ts` (what the model is told).

**What comes in** is the newest of the ticket's repositories from GitHub, with only the history its branches reach. The box gets a
copy of that, never this machine's own checkout or its git objects, where private work that was never pushed could be found.
**What goes out** is a bundle, which is only data. The program out here looks at every file that changed and writes the commit
itself, so no hook, setting or name made in the box comes out. It opens the bundle first in a copy that has only what the run was
given, so one that names something of this machine's own, never pushed, is refused.

**When it ends**, whatever a run left going is stopped: the system is asked which programs are inside this run's walls, since a
program can change its folder, its parent and its name but not those. Then its copies are taken away, before anything is written. A
run cut off by a crash is cleared by the next one. None begins with under 5 GB of the disk free, and one stops at 3 GB.

## The walls

E-15's, made stricter, because here a model chooses the commands:

- Nothing under the home folder, other disks or the shared temporary folders is read but the run's own folder. Never `docs/private/`.
- Nothing it writes can be started as a program. A script runs by its interpreter, inside the same walls; so a change to
  EUDAIMONIA, PRAXIS or the game can be tested, and a tool built in the box can't step round the kernel.
- No internet and no name lookups. On this machine it reaches only high ports nobody was using when it began, so a test can talk
  to its own server and never to PRAXIS, the site, LiteLLM or Docker.
- No clipboard, no Apple events, no program started outside the box, and no signal to a program that is not its own.

**They are tried before every run**, by the box itself: a key file, the home folder, a server of this machine's, the internet,
Docker, a program it wrote, the kernel by hand. If one gives way, the run ends there and says which.

One thing is left open: a server started in the box on every address can be reached from the house's own network while the run
lasts. It could serve only the box's own copy, which is public code.

## What it may do

| Woken for | Any tested harness | With CHANGES CODE |
|---|---|---|
| a consult, a question, a review | reads, then answers | the same, and may run commands |
| a ticket that is Ready, stalled, unfinished, taken or answered | not woken; says so | works on `lane/<channel>/<ticket>`, then a pull request and two reviewers |
| a pull request that no longer merges | not woken; says so | settles it |
| a Challenge whose Waysteps are finished | not woken; says so | checks the whole |
| a sign-off (*Ready to merge*) | never: another Conductor, or the user | never |

It never merges and never reads D-Mail. It may not change `.github/`, or `.claude/` or `.mcp.json` in any folder. Its pull request opens only when the
repository's tests pass, run by the program in the box and not on the model's word. A few can't pass in a box whatever is changed,
so what fails is set against the branch the work goes into, in a copy the model never had: **nothing that passed before may fail now.** What broke goes back to the
model with why, three tries at most. If it stops early, what it has goes to its
branch with a note, and it is woken once more, as Claude is.

What it wrote says so: the note, the commit and the pull request name the harness and its model.

## When it is woken

- **Its TEST has passed** since its address, kind, model or key last changed.
- **It is Ollama or LM Studio at home, or free, or has MOST A DAY left.** OpenRouter says its prices when tested. Any other address needs
  its prices typed, 0 if it is free, even one in this house, since it may pass questions on to one that costs. A price nobody knows
  counts as one that can't be paid. With the site unreachable, nothing that costs is woken.
- **It works for one channel at a time**, so a small machine is not asked twice at once.

Before each question to the model the dearest it could cost is set against what is left of the day: every byte a token, and the
longest answer. If it would go over, the run stops there. An answer that doesn't say what it cost, or never came whole, is counted as
that most. One that cost more than its prices allow ends the run, and says to put them right.

Its lock carries the run's own name. A run that finds another's there, or its own an hour old, stops and lets go of nothing.

An outside harness is sent the ticket, its notes and the files it reads. Its page says so.

## Data

`fields.json` stays version 2. A harness gains `code` (off), `most` (dollars a day, 0), `price` (dollars for a million tokens in
and out) and `tested` (when, or empty). `~/.eudaimonia-harness-runs.jsonl` holds the runs, beside the keys: when, which harness,
channel and ticket, what came of it, tokens and dollars; never what was said. The run's own record of what was said is in
`data/harness/`, kept two weeks.

## Built in this order

1. The ledger, and what makes a harness ready. 2. The box and its walls. 3. The run. 4. The page. 5. THE METRONOME.
6. A real ticket and a real answer on a copy. 7. FRM, the wiki and HELP. 8. Live.

## Tried on a copy

2026-12-21, with a scratch tracker, a scratch site, a stand-in GitHub, and one free model of 4 billion parameters (gemma-3-4b, in
LM Studio). THE METRONOME woke it each time.

- **A question** was answered right in 5 turns, though it left out one of the three things asked.
- **A ticket that adds one line** was done in 4 turns: claimed, changed, tested, a pull request opened, two reviewers asked.
- **Two tickets before it were not done.** In the first it changed the wrong words; the tests caught it, three tries were not enough, and
  the ticket got a note and no pull request. In the second it asked the user, and then went in circles until STOP ended it. What
  they showed is mended: `diff` shows the whole branch, a failed test is told with why, a line is added by its number, and going in
  circles ends a run.
- **After a fresh review and its fixes, two more.** One line was added right and taken to a pull request, and when a ticket named a line that
  was not in the file, it asked the user.
- **Its reviews were poor.** It asked for changes to a change that was right, and the author, the same model, then added its line twice.

So a model this small can answer, and do the smallest tickets. Its reviews are not to be leaned on. Nothing larger was tried: none was free.

The walls were tried on both of the house's Macs, macOS 26 and 27. On 27 the list of who listens came back empty to Node, so a free
port is now asked for one at a time.
