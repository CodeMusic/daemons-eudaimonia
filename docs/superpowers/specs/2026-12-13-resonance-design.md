# RESONANCE: the company's numbers, its LINER NOTES, and the loop back into the briefs (DRAFT)

*Asked by the user, 2026-12-13: daemon words for the agile metrics (as sprint became cycle), a statistics dashboard with
gauges and graphs, written summaries (the top Field, the standout daemons, where to improve, general input), and those
insights fed into the Navigator's and Conductors' briefs, their 1:1s and PARALLAXes, so that improvement follows on its
own. Inspiration: Linear's cycle graph, Insights and project health. Design only; nothing is built until the user
approves it. Every word a person reads here is DRAFT.*

Mockup canvas: https://claude.ai/artifact/5xnJ11gNuyrFZEMtgrqN4b (the page, and the loop with the words).

## 1. What exists today, and is reused

| Piece | Where | Used for |
|---|---|---|
| Tickets and their history (status changes, claims, closes, notes) | PRAXIS, mirrored from Redmine (`src/tickets.ts`, `src/praxis.ts`); DAEMONS `docs/tickets/redmine-export.json` | every count below |
| The Fields and their lanes | DAEMONS `FRM/COMPANY.md` section 1; `src/work.ts` `fieldName` | grouping |
| Agent Field Load (AFL) | DAEMONS `FRM/README.md`, *Words* | the expected pace; **never a score for a lane** |
| THE DIALS | DAEMONS `FRM/DIALS.md`, `src/dials.ts` | the limits a number is read against (tickets at once, carry-over rule, room for bugs) |
| The role briefs, 1:1s, PARALLAX | `docs/superpowers/specs/2026-12-13-ceremonies-design.md` sections 7 and 8 | where the notes go |
| HR, reviews | `src/hr.ts`, DAEMONS `FRM/COMPANY.md` section 7 | evidence for a review |
| SOCIAL | `docs/superpowers/specs/2026-12-13-social-design.md` | a kudos post |

A first look at the mirror (13 Dec) shows the history is rich enough: every claim and close is a journal entry with a
time, so SUSTAIN, RING, TIE and ECHO can all be counted with no new data. Tickets closed a week, per Field, the last
four weeks (oldest first): Worlds 26, 3, 27, 33; Companions 24, 19, 24, 27; Platform 26, 37, 35, 107.

## 2. The anti-goal this has to keep

COMPANY.md says pay and reviews must never become a score for a lane, and AFL "is never a score for a lane": *reviews
judge a daemon's work by evidence, never by throughput.* The user's ask for "top performing team members" meets that
rule head on. This design keeps it (decided by the user, 2026-12-13: SOLOS by evidence, no rank):

- **Fields are compared; lanes are not ranked.** A Field's numbers are shown and the Field most in tune is named.
- **SOLOS replace a leaderboard.** A daemon is named for something it did that a number shows (no ECHO in fourteen
  closes; the fastest RESPONSE to other Fields' reviews; a ticket split before it tied over). Never for a count alone.
- **TUNING is about the work, not the worker.** A line names a Field or a pattern; when it concerns one daemon it goes
  only to that daemon's 1:1 and its Conductor's brief, as a question.

## 3. The words (all DRAFT)

The FRM is music and fields: cycles, the METRONOME, Conductors, Cadence, THE SCORE. The metrics follow it.

| Daemon word | Agile word | What it counts |
|---|---|---|
| **TEMPO** | throughput | tickets a Field finishes in a week |
| **PHRASE** | velocity | what a cycle landed (COMPANY.md: "at every cycle's end, where a phrase lands") |
| **ACCELERANDO / RITARDANDO** | acceleration | the change in TEMPO, week on week, or PHRASE, cycle on cycle |
| **SUSTAIN** | cycle time | claimed to closed (how long the note is held) |
| **RING** | lead time | asked (opened) to closed |
| **PITCH** | predictability, say/do ratio | of what grooming put in the cycle, the share that landed |
| **CHORD** | work in progress | tickets a lane holds at once, read against the dial |
| **TIE** | carry-over, spillover | a ticket carried into the next cycle (a note tied over the barline) |
| **OVERTONES** | scope creep | tickets added to a cycle after grooming |
| **ECHO** | rework, reopen | closed, then opened again |
| **REST** | blocked | a ticket waiting on someone (Awaiting Feedback, a question to a lane) |
| **RESPONSE** | review turnaround | Code Review asked to answered (call and response) |
| **TIMBRE** | work mix | features, bugs, docs, debt |
| **THE SWELL** | burn-up chart | scope, started and done, day by day through the cycle |
| **CONSONANT / TENSE / DISSONANT** | on track / at risk / off track | a Field's health, with a one-line reason |
| **RESONANCE** | the metrics dashboard | the page |
| **LINER NOTES** | the written summary | IN RESONANCE (the top Field), SOLOS (standout daemons), TUNING (where to improve), OPEN NOTES (general input) |

AFL stays the word for capacity. Cycle, Revolution, Forward, Horizon and LATENT are unchanged.

## 4. The page

One page, RESONANCE, signed in only (card 2 asks where it lives). A range (this cycle, the Revolution, the year of THE
SCORE) and a Field picker (the Unified Field or one Field). From top to bottom:

1. **A headline that is the finding**, written with the LINER NOTES: "Platform is carrying the cycle, and Worlds lost a
   week to rests".
2. **Four gauges**: TEMPO (with its ACCELERANDO), PITCH, SUSTAIN (with RING under it), CHORD (red past the dial).
3. **THE SWELL** for the cycle (scope, started, done, and a dashed line for the AFL pace; OVERTONES counted under it),
   beside **TEMPO by Field**, four weeks of bars.
4. **Smaller signals**: TIES, ECHOES, RESPONSE, RESTS, TIMBRE.
5. **LINER NOTES**, the four parts, each line ending with where it goes next.
6. **Health per Field**: CONSONANT, TENSE or DISSONANT, each with its reason.

*From Linear (our reading of its public docs):* the cycle graph's scope, started and completed lines become THE SWELL;
its capacity from the last three cycles' pace is AFL, which we already have; its project health (on track, at risk,
off track) becomes CONSONANT, TENSE and DISSONANT; Insights' cycle time and lead time become SUSTAIN and RING. What we
add that Linear does not: words that say *why*, and a loop that carries them into the conversations.

## 5. How it is made

**Counting is a script; writing is one model pass.**

- `tools/resonance.py` in DAEMONS (no model) reads PRAXIS's tickets with their history, git, HR and THE DIALS, and writes
  `FRM/<cycle>/resonance.json`: every number on the page, per Field and per lane, with the tickets behind each. It runs
  at the METRONOME's first wake each working day (as `syncup.py` does) and once more at the cycle's end. The page reads
  `GET /api/resonance?range=&field=` from the site, which serves that file.
- At the cycle's end, **the Cadence Conductor** (the Band's schedule lead, whose instrument the METRONOME already is)
  writes the LINER NOTES from that file alone, in one short session. Each line is JSON: its part, its text, the numbers
  and tickets it cites, its Field, the daemons it names, and its routes. **The script drops any line that cites nothing
  in the file**, and any SOLO that cites only a count. The notes land beside the numbers in `FRM/<cycle>/liner.json`.
- A lane that is new, on time off (HR) or with fewer than five closes in the range is shown greyed, and no line is
  written about it.

## 6. The loop: how the notes feed back

Each line is routed by its fields, not by a model's choice:

| Goes to | What it gets |
|---|---|
| **Navigator brief** (the user, for now) | the whole: health, IN RESONANCE, every TUNING line, OPEN NOTES; read before each 1:1 with a Conductor |
| **Conductor brief** | its Field's numbers and TUNING lines; the SOLOS and TUNING lines about each of its engineers |
| **An engineer's 1:1** | only its own lines: a SOLO is said aloud as kudos; a TUNING line becomes one question, never a verdict |
| **PARALLAX** | the rotation prefers a pair where one Field is strong where the other is weak (SUSTAIN, PITCH, RESPONSE); question 2 ("what pattern from your world might apply to mine?") is seeded with it |
| **Fine-Tuning** | each TUNING line that names a dial (or a new spoken dial) becomes a proposal; the daemons may agree one to four, as THE DIALS allow, and only a person turns the dials in rule 3 |
| **HR and SOCIAL** | a SOLO is evidence in that daemon's review, and may become a kudos post |

**Closing it.** A 1:1's commitments (its `ONEONE` notes) and a turned dial each name the number they mean to move. The
next cycle's OPEN NOTES say, beside that number, whether it helped, did nothing, or made it worse; THE DIALS' rule 2
(the next Fine-Tuning keeps or turns back a change) reads the same line. That is the "improvements follow on their own"
part: nobody has to remember to look.

**What it never does on its own** (card 3 asks how far): open a ticket, move a ticket between Fields, change a rung,
pay or a review, or turn a dial a person must turn.

## 7. What gets built, once approved (tickets opened then)

1. `tools/resonance.py` and `FRM/<cycle>/resonance.json`, with tests on a fixed slice of the mirror (ops).
2. `GET /api/resonance` and the RESONANCE page: gauges, THE SWELL, TEMPO by Field, the smaller signals, health (playground).
3. The LINER NOTES session for the Cadence Conductor, `liner.json`, and the script's check that every line cites (ops).
4. Routing into the briefs: Navigator, Conductor, Engineer 1:1, PARALLAX's pair choice and question 2 (playground, with
   the CEREMONIES build's stage for 1:1s and PARALLAX).
5. Fine-Tuning's dial proposals from TUNING, and "did it help?" in the next notes (ops).
6. SOLOS into HR's review evidence and SOCIAL (playground).
7. The words into `FRM/README.md`'s *Words* and the wiki (docs).

## 8. Open, for the user (cards)

1. ~~"Top performing members"~~ **Decided (the user, 2026-12-13): SOLOS by evidence, no rank.** COMPANY.md's
   anti-goal stands; no list orders daemons by count, for the user or the daemons.
2. **Where the page lives**: its own tab, RESONANCE, beside THE DASHBOARD, COMMS and CEREMONIES; a section of THE
   DASHBOARD; or under CEREMONIES next to the ShowCases.
3. **How far the loop acts alone**: into briefs, 1:1s, PARALLAX and Fine-Tuning proposals only; or also open Backlog
   tickets from TUNING lines; or suggestions to the user only.
4. **Who writes the LINER NOTES**: the Cadence Conductor; each Resolution Conductor for its own Field, then the Cadence
   Conductor joins them; or a plain session with no persona.
