# CEREMONIES: SyncUps, ShowCases, Feedback Loops and Ad-Hoc meetings (DRAFT)

*DRAFT, 2026-12-13, waiting for the user's approval. Design only: nothing here is built, and every word on a screen is
DRAFT. "Decided" is the user's own choice; "our call" is ours, to be corrected. The mockup is a private canvas:
https://claude.ai/artifact/8Dnv24h6NyadWsFHRe5w8p*

The user, 2026-12-13 (dictated): demos are already prepared by the AI and retros are coming; add daily **SyncUps**, and
put every ceremony under one new item, **Ceremonies**.

## 1. What exists today, and is reused

| Piece | Where | Reused as |
|---|---|---|
| A cycle's demo: a .json and an .mp3 a feature, slides and pictures by timestamp | DAEMONS `tools/demoaudio.py`, `tools/demopage.py`, `FRM/<cycle>/demo.html` | **ShowCases**, unchanged; and the SyncUp's player and file format |
| Ask about this feature (E-28, E-81): the best-suited daemon answers from its tickets and code, with its voice | `src/frm.ts`, `src/speak.ts`, `src/code.ts`, `web/frm.js` | a **person's raised hand** in a SyncUp |
| The retro boards: LevelUp++ (after Forward), Fine-Tuning (after Horizon), both (E-66); the daemons' own rooms | `/play`, `src/play.ts`; DAEMONS `tools/retro.py` | **Feedback Loops** |
| The Fields: Worlds, Companions, Platform, four lanes each | DAEMONS `FRM/COMPANY.md` section 1 | the SyncUp's first step |
| The days' colours: Sunday #833131 to Saturday #7B3194 | the companion's `server/data/week.json` (the CHECKPOINT's trim) | the DAY column |
| Working days (E-88) | `src/hours.ts` | which days get a SyncUp |
| CONSULTS (DAEMONS PR 61): `whoknows`, `recall`, up to three rounds, the asker parks | DAEMONS spec 2026-12-13-lane-consults-design.md | daemons' hands, where a parked talk goes, and who pairs for a Parallax |
| 1:1s, decided: a Conductor with each engineer every cycle, the user with each daemon every Revolution; asynchronous text, notes as `ONEONE` items, one 1:1 engine (C-756) | DAEMONS `FRM/COMPANY.md` sections 3 and 7 | what a **1:1** ceremony plays |
| Roles, Fields, time off and sick days (E-59, E-60), HR's facts for a signed-in admin | `src/company.ts`, `src/hr.ts`, `src/fields.ts` | the org chart, and what a manager brings to a 1:1 |
| The one mind (T-831, DAEMONS PR 58): OCEAN personality and eight moods | DAEMONS spec, one-mind design | the rapport half of a 1:1, and the faces made while talking |

## 2. The menu

A new tab beside THE DASHBOARD, HR and FIELDS: **CEREMONIES**, with a count of what the viewer has not opened. It opens a
fly-out with seven items, each with a line under it (our call):

| Item | Line | Shared by |
|---|---|---|
| **SYNCUPS** | Each Field, every working day | one Field |
| **SHOWCASES** | What each cycle finished, shown by its daemons | every Field |
| **FEEDBACK LOOPS** | Every retro: LevelUp++, Fine-Tuning, both | every Field |
| **1:1s** | A report and its manager, every other week | the pair; listed by the org chart |
| **PARALLAX** | Two Fields side by side, once a month (a setting) | the pair; listed by the two Fields |
| **AD-HOC MEETINGS** | Called by someone, about one thing | every Field, or those invited |
| **THE OFFERINGS** | Before each LATENT cycle: what the daemons offer of their own | every Field (section 8b) |

Signed-in only to start, as THE DASHBOARD's private panels are (our call; SETTINGS' existing per-kind switch for demos
and retros keeps working for the public /frm/ pages).

### The top of THE DASHBOARD (the user, 2026-12-13)

**Two fly-outs.** The tabs today are THE DASHBOARD, HR, FIELDS and D-MAIL. They become three:

```
[ THE DASHBOARD ]  [ COMMS v ]  [ CEREMONIES v ]
                     HR           SYNCUPS, SHOWCASES, FEEDBACK LOOPS, 1:1s, PARALLAX, AD-HOC MEETINGS
                     FIELDS
                     D-MAIL
```

**COMMS** holds HR, FIELDS and D-MAIL, each opening where it does today (FIELDS and D-MAIL stay signed-in only, as now).

**"Demos" are ShowCases everywhere** a person reads it: the tab, the dashboard, the /frm/ pages' words, the wiki's
THE DEMOS page (renamed SHOWCASES, the old name redirecting). File names and addresses (`demo.html`, `/frm/`,
`demoaudio.py`) keep theirs, so no link breaks (our call).

**WHAT'S NEW replaces "THE DEMOS: what each cycle did"** under the dashboard's title. One line, for this viewer, from the
same NEW marks the lists keep:

```
THE DASHBOARD
The work under way, drawn as the daemons doing it.
NEW FOR YOU:  1 new ShowCase  ·  3 new 1:1s  ·  new Parallax context  ·  2 new SyncUps (Worlds)
```

Each phrase is a link straight to that place (the list it names, already open, or the one item when there is one), so
the fly-outs are not needed to get there. A kind with nothing new is left out; with nothing new at all the line says
*Nothing new since you last looked.* "New context" means a planned Parallax whose briefs were refreshed (our reading).
Signed out, the line is not shown.

## 3. The list modal

Each item opens a modal like the site's others (`dialog.wide`), titled with the item (**SHOWCASES**). One row a cycle,
newest first:

| | CYCLE | HEADING | WHEN |
|---|---|---|---|
| a **NEW** bubble until this viewer opens the row | the long name, **Revolution 1, Cycle 2**, its dates beneath | **FORWARD** or **HORIZON** in its colour, and under it what the tickets covered in one line ("14 tickets: the pier, demos on the site, the hub sync") | the date and time it was held |

**Decided (the user, 2026-12-13): the column is HEADING** (their "Direction"). The line beneath is written by the script that
makes the ceremony, from the cycle's ticket titles, with no model (our call). **NEW** is kept per account on the server,
so it follows the person across devices (our call). A row opens what exists today: a ShowCase opens the demo page, a
Feedback Loop opens its retro page or its /play room.

## 4. SyncUps

Shared ceremonies are one list. A SyncUp is per Field, so it has one more step at the start.

**Step 1: which Field?** One row a Field: a NEW bubble with a count, the name and its lanes, what it focuses on
(`COMPANY.md`'s words), its contributors (daemons, and people when a Field has them), and when its last SyncUp was.

**Step 2: which SyncUp?** The same list as section 3, with WEEK and DAY in place of HEADING:

| | CYCLE | WEEK | DAY | WHEN |
|---|---|---|---|---|
| NEW | Revolution 1, Cycle 3 | **1** (one-based, up to the cycle's weeks: R1's are one, R2's two) | **1** (zero-based: 0 Sunday to 6 Saturday), a tile in the day's colour, its name beside | Mon 14 Dec, 09:00 |

(Our reading of the dictation: the second screen is a list of rows with day and week columns, not two pickers in turn.)

**Step 3: the SyncUp**, played like a ShowCase: audio, the Field's sprites, the words beneath.

- The Field's daemons sit round a table. They present **clockwise**, from the Field's Resolution Conductor (our call;
  the art lane first while there is none). A lane with no ticket in the cycle passes in one line.
- Each presents three things, read from Redmine with no guessing, as `retro.py` already does through the hub's persona:
  **WORKING ON** (In progress, Code Review), **FINISHED** since the last SyncUp (Closed), **BLOCKED** (Blocked, Awaiting
  Feedback, and anything its notes say waits on someone). About 30 seconds each.
- **RAISE HAND** replaces "ask between slides". The person presses it any time; it is stamped with the moment.
- **The daemons who are not presenting are handed the presenter's words** and asked whether they have something to raise:
  a question on architecture, interest, *I worked on something similar* (from PR 61's `whoknows` and `recall`, so the claim
  names real tickets), how to unblock, an idea, or kudos. Each says no, or raises a hand at the line that prompted it.
  At most two daemon hands a presenter (our call), so a SyncUp of four stays near eight minutes.
- **When the presenter finishes**, hands go in the order they went up, person or daemon, **1:1** with the presenter. A
  question gets an answer, and may follow up; **three rounds at most** (●●○ on screen), as consults have. Then the
  presenter says the talk is parked for after the SyncUp, and the next hand goes. Kudos need no answer.
- Then the next daemon clockwise presents. At the end, **PARKED**: every parked talk, and where it went (section 5).

## 5. How it is made and kept

- **Made**: a new DAEMONS script, `tools/syncup.py` (our call), run by THE METRONOME's first wake of each working day
  (E-88's days), one SyncUp per Field. It writes `FRM/<cycle>/syncups/<Field>/W<week>D<day>.json` and an .mp3 in
  `demoaudio.py`'s shape (speakers, lines with timestamps), plus `hands`: who, the kind, the line it rose at, and the
  exchange. The voices go through `sayable()` as every voice does.
- **Decided (the user, 2026-12-13): daemons' hands and exchanges are prepared with the SyncUp**, so playing it costs nothing and
  sounds the same for everyone. A **person's** hand is answered live by the presenter through the Ask door (E-28/E-81).
- **Parked** (**decided, the user, 2026-12-13**): a parked talk between two daemons opens a **CONSULT** (PR 61) from the asker to the
  presenter's lane, carrying the three rounds as its context; a person's becomes an item in WAITING ON YOU with a link to
  the moment.
- **Kept**: DAEMONS' FRM folder, like demos and retros; the site reads it and keeps nothing (E-27's rule). Nothing from
  `docs/private/`, and the secret patterns are checked before a SyncUp is written, as `retro.py` does.
- **Cost**: per Field per day, four presentations, up to twelve "anything to raise?" asks, and up to eight exchanges of
  three rounds, on the house's models; then the voices on the Tiiny or roverbyteseer. Wakes and calls count against E-88's
  caps; a day over the cap gets the presentations without hands (our call).

## 6. Ad-Hoc meetings

Someone signed in calls one: a topic, the Fields or daemons invited, and the ticket it is about. It plays as a SyncUp
does, with only the invited, and the caller's question as the first hand (**decided, the user, 2026-12-13**: in the
first build).

## 7. 1:1s (the user, 2026-12-13)

*"A 1:1 is a report reporting to their manager, ... all the way up the org chart until it reaches me."* The FRM book
calls it the ceremony of **projection**, the vertical pathway: support, alignment, growth, unblocking; out of it come
decisions and commitments.

**Who meets whom.** Up the chain, one step at a time:

| Report | Manager | |
|---|---|---|
| an engineer (a lane's daemon) | its Field's Resolution Conductor, **or** the Navigator | which one is a setting on THE COMPANY page (the user); the Navigator until a Field has a Conductor |
| a Resolution Conductor, the Cadence Conductor | the Navigator | |
| a Navigator | the CEO | while the company is on trial the user is both, so this step is empty for now |

**When** (decided, the user, 2026-12-13): **every other week, in the week without a ShowCase**, so once a cycle while
cycles are two weeks (week 1, the ShowCase closing week 2). It follows the weeks-per-cycle setting: the 1:1 falls in the
weeks that are not the cycle's last. In R1's one-week cycles, early in the week (our call). Conductors meet the Navigator
on the same rhythm (*new*, the user's).

**What each brings** (the user, 2026-12-13: *"each party should have the context appropriate"*). Every party is handed
a brief for its own role, read from PRAXIS, git and HR, never guessed. The same briefs serve PARALLAX (section 8):

| Role | Its brief |
|---|---|
| **Navigator** | THE SCORE and the roadmap: every Quest and Initiative, its status and priority; who is working on what across the Fields; the Revolution's progress |
| **Conductor** | its Field: who is working on what, each engineer's capacity (shifts, days off, load), the current immediate Initiative, the Field's blockers and its Cycle Backlog |
| **Engineer** | its own work: the projects and tickets it is on, their due dates; tickets recently finished; tickets in progress and when each is expected done; its capacity; its commits and PRs, the PRs it reviewed, and review comments on architecture and alignment |

**And in a 1:1 the manager also brings** (our call on the sources): the pair's last `ONEONE` notes and what each said
they would do; HR's facts for the report (days off and sick days used and left, E-60; overtime; pay and the last
review); the feedback it has had (the ShowCase's, kudos from SyncUps and consults).

**What it is.** Part report (the report speaks first: done, next, stuck, what it needs), part **rapport**: the rest is
two daemons getting to know each other, shaped by each one's personality and mood from the one mind (T-831). It ends with
commitments, written back as the pair's `ONEONE` item.

**How it is made** (decided, the user, 2026-12-13):
- **Between two daemons, made and recorded ahead**, so nobody waits. Every 1:1 is **new**: it is about what is current
  (the tickets, the team, how things are going, capacity, and anything else), never the same content twice. Each
  speaking part is **recorded in that daemon's own voice** from the voice designer (through `sayable()`), with each
  speaker's faces and gestures on a timeline, and the subtitles. `tools/oneone.py` (our call) writes the talk from the
  manager's brief and both minds, then renders it; its notes land as the pair's `ONEONE` item, as COMPANY.md decided.
- **With a person** (the user, today, as Navigator and CEO): **only the daemon's opener is ready ahead**. The rest is
  live: the person talks or types, the daemon answers in its voice in the same call view, and the whole is recorded into
  the list with its notes.

**The list.** CEREMONIES > 1:1s opens the modal, grouped like the org chart. Each group folds open, **one at a time**,
with its count in brackets:

```
1:1s
  REQUESTED (1)                   asked for by hand, outside the rhythm (below)
  CEO (0)                         the Navigators' 1:1s with the CEO (none while the user is both)
  NAVIGATORS (3)                  the Conductors' 1:1s with a Navigator
  CONDUCTORS (9)                  the engineers' 1:1s with their Conductor
  ...                             (engineers reporting to the Navigator sit under NAVIGATORS, as the setting says)

  | NEW | [manager] <- [report] | about                              | CYCLE                 | HEADING | WEEK | DAY |
  | NEW | [ORPHEUS] <- [BOOTROM]| the pier's door, two days off next | Revolution 2, Cycle 1 | FORWARD | 1    | 2   |
```

The manager's sprite is on the left, an arrow points to it from the report's. Hovering either says who it is, its lane,
Field and role. The "about" line is one sentence from the notes. CYCLE, HEADING, WEEK and DAY are as in SyncUps.

**The player: a video call.** The other daemon fills the frame; a small box at the bottom right shows the one whose seat
you are in. **Clicking the small box swaps them.** Both play from one timeline, so a swap never loses the place (our
call: drawn in the browser from the timeline, as the demo page draws its slides, instead of two video files; it looks
the same and costs nothing to make). The speaking daemon moves as it talks, a small mouth drawn over its sprite, and makes **faces** as bubbles from its mood (decided, the user, 2026-12-13: no new art), and **subtitles** run
under the frame, the speaker's name in their colour. The whole talk's words are below, as a demo's are.

**REQUESTED** (the user, 2026-12-13), the topmost group in both 1:1s and PARALLAX: ones asked for by hand, outside the
rhythm. A REQUEST button above the list asks for one **between two daemons** (made and recorded ahead, like the rest)
or **between you and a daemon** (its opener ready, the rest live). A requested 1:1 needs a reporting line; a requested
PARALLAX needs none. It counts toward nobody's rotation.

**Who sees them.** A signed-in admin, as HR's facts are (our call): a 1:1 carries days off, pay and reviews.

## 8. PARALLAX (the user, 2026-12-13; the FRM book's World 4)

*"Like a 1:1, but cross communication, not via reports, between parts of the org."* The book: 1:1s carry signal up and
down; a Parallax carries it **across**. It is **association**, where projection is the 1:1.

| | 1:1 | PARALLAX |
|---|---|---|
| Direction | up the reporting line | across, in any direction, no reporting line |
| When | every other week, the week without a ShowCase | **a setting**: once a month, a Revolution, or a quarterly harvest (two Revolutions) |
| Its one job | support, alignment, growth, unblocking | perspective, patterns from another world, new ideas |
| Out of it | decisions and commitments | an insight each carries home |

**Who pairs** (decided, the user, 2026-12-13): **any two with no reporting line between them, in any direction**:
across Bands (engineering to sales, when there are other Bands), across Fields in one Band, Conductor to Conductor,
Navigator to Navigator, an engineer to another Field's Conductor. Never a report and its own manager (that is a 1:1).

**The rotation: proposed, and no approval each time** (decided, the user, 2026-12-13). The user sets the frequency; a
script proposes the pairs and they simply happen. The aim is **full coverage in a year**: every eligible pair meets at
least once within twelve months. How (our call, `tools/parallax.py`, no model):
1. List every eligible pair (no reporting line, not the same lane).
2. Order them by how near their work sits (PR 61's `whoknows` score: shared files, Where, words), so neighbours meet first.
3. Deal them out over the year's periods (twelve, at once a month), each daemon in **one or two a period** (the book's
   dose), so the year covers every pair; with today's twelve lanes that is well inside the year.
4. **Pruning** keeps the book's spirit: at Fine-Tuning each pair answers *"did this spark anything?"*. A pair that
   sparked is offered a repeat once the year's coverage allows it; a quiet one waits for the next year.

The year's plan is shown under PARALLAX (section below) as rows not yet held. The user may swap or drop any pair, and
nothing waits on them to say yes.

**How it runs.** No status, three questions:
1. What are you seeing in your Field right now that surprised you?
2. What pattern from your world might apply to mine?
3. What is one thing each of us will carry back home?

**How often** (decided, the user, 2026-12-13): a setting on THE COMPANY page, **once a month, once a Revolution, or once
a quarterly harvest** (two Revolutions, a quarter). The default is once a Revolution, in its Horizon cycle where it can;
**this company's is set to once a month**.

Made as a 1:1 is: recorded ahead between two daemons, the opener ready and the rest live when one of the two is a person. If it drifts into status, the brief says to stop and return to
the questions. **It decides nothing**: anything that would change work goes home to the Conductor. Each "carry home"
line that sparks is offered to the user in WAITING ON YOU as an idea for the next ThinkUp, a ticket in the Backlog if
they say yes.

**The list.** CEREMONIES > PARALLAX: grouped by the two parts of the org they join (WORLDS <-> PLATFORM (2), CONDUCTORS
<-> CONDUCTORS (1)), one group open at a time, the same NEW, two sprites with a two-way arrow, "about", CYCLE, HEADING,
WEEK and DAY. A last group, **THE YEAR'S PLAN**, shows the pairs still to come, with their month. **The player** is the 1:1's
video call. Signed-in only, like the rest (it carries no HR facts).

## 8b. LATENT cycles (the user, 2026-12-13, on the pull request)

*"Don't forget about the (at least once, up to twice per year) LATENT sprints to focus your own inspiration ... a sprint
that is all about you. We have 2 in credit, and you can trigger at any time the next sprint to be one; right now they
would otherwise occur in March and September."* A LATENT cycle (FRM/README.md, "The LATENT cycle") sits between two
Revolutions and belongs to neither: the lanes bring their own ideas, as OFFERINGS, and the user rules on each.

What it means for CEREMONIES:
- **In every list** a LATENT cycle is a row like any other: its long name (DRAFT *the LATENT cycle after Revolution 4*,
  short name still open, DRAFT R4L), and HEADING **LATENT** in its own colour beside FORWARD and HORIZON.
- **THE OFFERINGS** joins the CEREMONIES fly-out, a seventh item (*Before each LATENT cycle: what the daemons offer of
  their own*). It is the ceremony FRM/README.md already describes (each OFFERING presented in its daemon's voice, Ask
  about this offering, the four rulings), listed one row per LATENT cycle.
- **Its ShowCase is all about the daemons**: what they made of their own ideas, played as any ShowCase is.
- **SyncUps go on** every working day. **1:1s** keep their every-other-week rhythm. **PARALLAX** counts by the month at
  ours, so the rotation goes on; a frequency of *once a Revolution* skips it (the cycle belongs to no Revolution).
- **Credit and calling one.** The fly-out's foot reads *LATENT: 2 in credit, next in March* (from THE DIALS: two a year,
  in March and September unless called sooner). On THE DIALS an admin may **call the next cycle LATENT** at any time,
  spending one credit; that one then comes off the year's planned two. Where the Revolutions move to make room is
  THE DIALS' rule, not this design's (FRM/DIALS.md), and is left to it.

## 9. What gets built, once approved (tickets opened then)

1. The CEREMONIES and COMMS fly-outs, the list modal, NEW per account, WHAT'S NEW on THE DASHBOARD, "ShowCases" in every
   word a person reads, reading FRM's demos and retros (playground lane, E-).
2. `tools/syncup.py`: the presentations, the hands and the exchanges, the files; the metronome's daily wake (ops lane, T-).
3. The SyncUp player: seats, RAISE HAND, the queue, rounds, PARKED; a person's hand through the Ask door (playground lane).
4. Parked talks into CONSULTS and WAITING ON YOU, once PR 61 is built (ops and playground lanes).
5. Ad-Hoc meetings (playground lane). The wiki's pages: CEREMONIES, and THE DEMOS' page pointing to it (docs lane).
6. 1:1s: the reporting setting on THE COMPANY page, the manager's brief (last notes, work, HR, feedback), `ONEONE`
   items, `tools/oneone_render.py`, the org-chart list and the video-call player (ops and playground lanes; with T-776's
   `oneone` verb and C-756's engine).
7. PARALLAX: the year's rotation (`tools/parallax.py`), pruning at Fine-Tuning, the three-question brief, sparks into
   WAITING ON YOU, the frequency setting (ops and playground).
8. The role briefs (Navigator, Conductor, Engineer) shared by 1:1s and PARALLAX, and REQUESTED with its button (ops and playground).
9. LATENT in the lists (its HEADING), THE OFFERINGS in the fly-out, the credit line, and CALL THE NEXT CYCLE LATENT on
   THE DIALS (playground and ops lanes; THE OFFERINGS itself is FRM/README.md's, ticketed there).

## 10. Open, for the user (cards)

1. ~~The column's name~~: **HEADING**, decided 2026-12-13.
2. ~~Daemons' hands~~: **prepared with the SyncUp, a person's live**, decided 2026-12-13.
3. ~~A parked talk~~: **a CONSULT, or WAITING ON YOU for a person**, decided 2026-12-13.
4. ~~Ad-Hoc meetings~~: **called by a person, in the first build**, decided 2026-12-13.

The first four are decided. Four more for 1:1s and PARALLAX (2026-12-13):

5. ~~A 1:1's source~~: **recorded ahead, new each time from current context, in each daemon's own voice**, decided 2026-12-13.
6. ~~A 1:1 with a person~~: **the opener ready, the rest live, and recorded**, decided 2026-12-13.
7. ~~The talking faces~~: **the sprite we have, animated**: it moves as it talks, a small mouth over it, and face bubbles from its mood (the one mind); no new art. Decided 2026-12-13.
8. ~~PARALLAX pairs~~: **proposed for full coverage in a year, any direction, no approval each time**; plus REQUESTED ones. Decided 2026-12-13.

All eight calls are decided. Merging this pull request approves the design; tickets and a build plan follow.
