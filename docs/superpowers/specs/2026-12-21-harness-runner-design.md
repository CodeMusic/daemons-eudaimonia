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
model's work reaches `main` without the usual eyes; a run goes on while STOP is on.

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

- **`tools/metronome.py`** still decides who is woken. For a channel another harness works, it takes the lock, writes down the
  job (the ticket, its notes, what was asked) and starts the run in the background. Claude's own run goes on as before.
- **`src/harness_main.ts`** is the run. It asks the model, hands its tool calls to the box, and stops at STOP, at the money, at
  80 turns or at two hours.
- **`src/harness_box.ts`** runs inside the walls, and is the only thing that touches files or commands for the model. So a link
  that points at a key leads nowhere, because the walls are the kernel's.
- **`src/harness_ledger.ts`** keeps what each run did and cost, in a file beside the keys.

The repositories are E-15's: a `git clone --shared` of each in the run's own folder, pushed from a clean copy out here.

## The walls

E-15's, made stricter, because here a model chooses the commands:

- Nothing under the home folder, other disks or the shared temporary folders is read but the run's own folder and the borrowed
  git objects. Never `docs/private/`.
- No internet and no name lookups. On this machine it reaches only high ports nobody was using when it began, so a test can talk
  to its own server and never to PRAXIS, the site, LiteLLM or Docker.
- No clipboard, no Apple events, no program started outside the box, and no signal to a program that is not its own.

## What it may do

| Woken for | Any tested harness | With CHANGES CODE |
|---|---|---|
| a consult, a question, a review | reads, then answers | the same, and may run commands |
| a ticket that is Ready, stalled, unfinished, taken or answered | not woken; says so | works on `lane/<channel>/<ticket>`, then a pull request and two reviewers |
| a pull request that no longer merges | not woken; says so | settles it |
| a Challenge whose Waysteps are finished | not woken; says so | checks the whole |
| a sign-off (*Ready to merge*) | never: another Conductor, or the user | never |

It never merges and never reads D-Mail. It may not change `.github/` or `.claude/`. Its pull request opens only when the
repository's tests pass, run by the program in the box and not on the model's word. If it stops early, what it has goes to its
branch with a note, and it is woken once more, as Claude is.

What it wrote says so: the note, the commit and the pull request name the harness and its model.

## When it is woken

- **Its TEST has passed** since its address, kind, model or key last changed.
- **It is at home, or free, or has MOST A DAY left.** OpenRouter says its prices when tested; another outside address needs its
  prices typed. A price nobody knows counts as one that can't be paid. With the site unreachable, nothing that costs is woken.
- **It works for one channel at a time**, so a small machine is not asked twice at once.

Before each question to the model the dearest it could cost is set against what is left of the day. If it would go over, the run
stops there.

An outside harness is sent the ticket, its notes and the files it reads. Its page says so.

## Data

`fields.json` stays version 2. A harness gains `code` (off), `most` (dollars a day, 0), `price` (dollars for a million tokens in
and out) and `tested` (when, or empty). `~/.eudaimonia-harness-runs.jsonl` holds the runs, beside the keys: when, which harness,
channel and ticket, what came of it, tokens and dollars; never what was said. The run's own record of what was said is in
`data/harness/`, kept two weeks.

## Built in this order

1. The ledger, and what makes a harness ready. 2. The box and its walls. 3. The run. 4. The page. 5. THE METRONOME.
6. A real ticket and a real answer on a copy. 7. FRM, the wiki and HELP. 8. Live.
