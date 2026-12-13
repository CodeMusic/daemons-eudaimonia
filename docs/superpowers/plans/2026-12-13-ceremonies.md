# CEREMONIES: the plan

**Goal:** every FRM ceremony reached from one place on EUDAIMONIA, and the four the site does not hold yet (SyncUps,
1:1s, PARALLAX, Ad-Hoc meetings) made and played. **Spec:** `../specs/2026-12-13-ceremonies-design.md` (PR 28, merged
2026-12-13; every call decided by the user). Every word on a screen is DRAFT.

**Architecture.** Two halves, kept apart as demos already are:
- **DAEMONS makes** (ops lane): scripts that write each ceremony as files in `FRM/<cycle>/`, in `demoaudio.py`'s shape
  (speakers, lines with timestamps, an .mp3 a part, voices through `sayable()`). Nothing is generated while someone watches,
  except a person's own turn.
- **EUDAIMONIA shows** (playground lane): reads those files as it reads demos (E-27's list of what it may serve, never a
  folder), keeps only who has seen what, and plays them. The rules live in pure modules tested without a network.

**Constraints:** Node 22.18+, no package at run time; CSP `script-src 'self'; style-src 'self'`; Python 3 and no model in
any choosing (who presents, who pairs, who is due); a model only writes words, from a brief read from records; nothing from
`docs/private/`, and the secret patterns checked before any file is written (as `retro.py` does). Wakes and model calls
count against E-88's caps; over a cap, a ceremony is made without its optional parts, never skipped silently.

**Review focus**
1. A 1:1 carries HR facts: its list, files and words reach a signed-in admin only. Nothing of a 1:1 in a public page.
2. No line is ever put in a person's mouth. With a person, only the daemon's opener is made ahead.
3. The NEW marks are per account and never leak who has seen what to anyone else.
4. A script that chooses (presenters, hands' order, pairs, who is due) is deterministic and tested on fixtures.
5. Every voice goes through `sayable()`; the other spelling of DAEMONS is never written or spoken.

Filed 2026-12-13 from the tailnet, in Backlog, titled `CEREMONIES <step>: <name>`; each step below carries its ids. All relate to E-84 (the home screen's CEREMONIES panel).
Playground-lane tickets go in Redmine's `eudaimonia` project (E-), ops-lane ones in `daemons` (T-).

## Stage 1: the doors (no new ceremony yet)

- [ ] **1.1 COMMS and CEREMONIES** (E-89, playground). `web/index.html`, `web/app.js`, `web/style.css`, a new
      `web/ceremonies.js`. The tabs become THE DASHBOARD, COMMS (HR, FIELDS, D-MAIL) and CEREMONIES; each fly-out is a
      `role="menu"` like the account menu, opened by click and by keyboard, closed by Escape and by a click outside.
      Test: `test/dashboard.test.ts` serves the page with both menus and every item.
- [ ] **1.2 The list modal and NEW** (E-90, playground). `src/ceremonies.ts` (the rows of a kind from FRM's files; the
      long name, HEADING, WHEN), `src/seen.ts` (per account, kept beside accounts, an id a row), routes
      `GET /api/ceremonies/:kind`, `POST /api/ceremonies/seen`. SHOWCASES lists every `demo.html`, FEEDBACK LOOPS every
      `retro.html` and finished `/play` room. Test: `test/ceremonies.test.ts` (rows, order, NEW per account, a signed-out
      caller refused).
- [ ] **1.3 ShowCases, by name** (E-91, T-834, playground + docs). Every word a person reads: the tabs, `web/index.html`, the
      /frm/ pages' words (DAEMONS `tools/demopage.py`), the wiki page THE DEMOS renamed SHOWCASES with a line at the old
      name. File names and addresses keep theirs.
- [ ] **1.4 NEW FOR YOU** (E-92, playground). Replaces the dashboard's "THE DEMOS" link: one line from 1.2's marks, each
      phrase a link opening that list (or the one item). Hidden signed out; "Nothing new since you last looked." Test in
      `test/ceremonies.test.ts`.

## Stage 2: SyncUps

- [ ] **2.1 `tools/syncup.py`** (T-835, ops). One SyncUp a Field a working day (E-88's days), at THE METRONOME's first
      wake: each lane's WORKING ON / FINISHED since the last / BLOCKED from Redmine, through the hub's persona; clockwise
      from the Field's Resolution Conductor; a lane with no ticket passes in one line. Writes
      `FRM/<cycle>/syncups/<Field>/W<w>D<d>.json` and its .mp3s. `tools/test_syncup.py` on an export slice.
- [ ] **2.2 Daemons' hands** (T-836, ops). Each listener handed the presenter's words and its own `recall` (PR 61): raise
      or not, the kind (architecture, interest, similar work, unblock, idea, kudos), the line it rose at; at most two a
      presenter; each exchange up to three rounds, then parked. Made and voiced with the SyncUp.
- [ ] **2.3 The SyncUp player** (E-93, playground). `web/syncup.js`: Field, then the WEEK/DAY list (day tiles in the
      week's colours, from the companion's `week.json` copied into `web/`), then the table of seats, the notes, the
      queue, rounds, PARKED. RAISE HAND stamps the moment; the person's turn goes live through the Ask door
      (`src/speak.ts`, `src/code.ts`).
- [ ] **2.4 Parked talks** (E-94, T-837, after PR 61 is built). Two daemons' parked talk opens a CONSULT carrying its
      rounds; a person's becomes a WAITING ON YOU item linked to the moment.

## Stage 3: the briefs (shared by 1:1s and PARALLAX)

- [ ] **3.1 `tools/brief.py`** (T-838, ops). One brief per role, read from records only: **Navigator** (THE SCORE, Quests
      and Initiatives with status and priority, who is on what), **Conductor** (its Field: who is on what, capacity,
      the current Initiative, blockers), **Engineer** (its projects and due dates, recently finished, in progress with
      expected dates, capacity, its commits and PRs, PRs it reviewed, architecture comments). Tests on fixtures.

## Stage 4: 1:1s

- [ ] **4.1 Who reports to whom** (E-95, playground). THE COMPANY page: engineers report to their Conductor or to the
      Navigator (a setting); `src/company.ts` gives the chain. Test in `test/company.test.ts`.
- [ ] **4.2 `tools/oneone.py`** (T-839, ops). Due every other week, in the weeks that are not a cycle's last. Writes a new
      talk each time from both briefs, the pair's last `ONEONE` notes, HR's facts and the feedback; part report, part
      rapport (the one mind's personality and mood, T-831); ends with commitments, written back as `ONEONE`. Voiced
      per daemon (voice designer, `sayable()`), with a face timeline from mood. Test the choosing and the shape.
- [ ] **4.3 The 1:1s list and call view** (E-96, playground). Grouped REQUESTED, CEO, NAVIGATORS, CONDUCTORS, one open
      at a time, counts in brackets; manager <- report sprites with tooltips. The call: the other daemon large, yours
      small, a click swaps them from one timeline; the sprite bobs, a mouth over it, face bubbles; subtitles. Admin only.
- [ ] **4.4 A 1:1 with a person** (E-97, playground). The daemon's opener made ahead; the rest live (typed or spoken,
      answered in its voice in the call view), recorded into the list with its notes.
- [ ] **4.5 REQUESTED** (E-98, T-840). A REQUEST button: two daemons (made ahead) or you and a daemon (live after the
      opener). A requested 1:1 needs a reporting line.

## Stage 5: PARALLAX

- [ ] **5.1 The frequency** (E-99, playground). THE DIALS: once a month, a Revolution, or a quarterly harvest; default a
      Revolution; **this company's set to once a month**.
- [ ] **5.2 `tools/parallax.py`, the year's rotation** (T-841, ops). Every pair with no reporting line, any direction;
      nearest work first (PR 61's `whoknows` score); one or two a daemon a period; every pair within a year. Fine-Tuning's
      "did this spark anything?" lets a pair meet again once coverage allows. No approval each time; the user may swap or
      drop. Tests: coverage, the dose, no reporting line, determinism.
- [ ] **5.3 Making and playing** (E-100, T-842). The three questions, made as a 1:1 is; "carry home" lines that spark go to
      WAITING ON YOU as ThinkUp ideas. The list grouped by the two parts joined, THE YEAR'S PLAN last, REQUESTED first.

## Stage 6: Ad-Hoc and LATENT

- [ ] **6.1 Ad-Hoc meetings** (E-101, T-843). A signed-in person calls one: a topic, a ticket, who is invited; it plays as a
      SyncUp does, the caller's question the first hand.
- [ ] **6.2 LATENT in the lists** (E-102, playground). HEADING LATENT; THE OFFERINGS in the fly-out (FRM/README.md's
      ceremony, ticketed there); the fly-out's foot "LATENT: n in credit, next in March"; CALL THE NEXT CYCLE LATENT on
      THE DIALS, spending a credit (where the Revolutions move is FRM/DIALS.md's rule).

## Order and what waits

Stage 1 first: it is useful alone. Stage 2 needs 2.1 before 2.3 can show anything real (2.3 is built against fixture
files meanwhile). 2.4 waits for PR 61's build. Stage 3 before 4 and 5. Each stage ends with the wiki (CEREMONIES page),
`npm test` and `npm run typecheck` clean, and a demo of it at the next ShowCase.
