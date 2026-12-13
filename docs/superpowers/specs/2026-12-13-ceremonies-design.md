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
| CONSULTS (DAEMONS PR 61): `whoknows`, `recall`, up to three rounds, the asker parks | DAEMONS spec 2026-12-13-lane-consults-design.md | daemons' hands, and where a parked talk goes |

## 2. The menu

A new tab beside THE DASHBOARD, HR and FIELDS: **CEREMONIES**, with a count of what the viewer has not opened. It opens a
fly-out with four items, each with a line under it (our call):

| Item | Line | Shared by |
|---|---|---|
| **SYNCUPS** | Each Field, every working day | one Field |
| **SHOWCASES** | What each cycle finished, shown by its daemons | every Field |
| **FEEDBACK LOOPS** | Every retro: LevelUp++, Fine-Tuning, both | every Field |
| **AD-HOC MEETINGS** | Called by someone, about one thing | every Field, or those invited |

Signed-in only to start, as THE DASHBOARD's private panels are (our call; SETTINGS' existing per-kind switch for demos
and retros keeps working for the public /frm/ pages).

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

## 7. What gets built, once approved (tickets opened then)

1. The CEREMONIES tab, fly-out and list modal, NEW per account, reading FRM's demos and retros (playground lane, E-).
2. `tools/syncup.py`: the presentations, the hands and the exchanges, the files; the metronome's daily wake (ops lane, T-).
3. The SyncUp player: seats, RAISE HAND, the queue, rounds, PARKED; a person's hand through the Ask door (playground lane).
4. Parked talks into CONSULTS and WAITING ON YOU, once PR 61 is built (ops and playground lanes).
5. Ad-Hoc meetings (playground lane). The wiki's pages: CEREMONIES, and THE DEMOS' page pointing to it (docs lane).

## 8. Open, for the user (cards)

1. ~~The column's name~~: **HEADING**, decided 2026-12-13.
2. ~~Daemons' hands~~: **prepared with the SyncUp, a person's live**, decided 2026-12-13.
3. ~~A parked talk~~: **a CONSULT, or WAITING ON YOU for a person**, decided 2026-12-13.
4. ~~Ad-Hoc meetings~~: **called by a person, in the first build**, decided 2026-12-13.

All four calls are decided. Merging this pull request approves the design; tickets and a build plan follow.
