# RESONANCE: the plan

**Goal:** the company's numbers counted by a script, shown on their own tab with gauges and graphs, summed up each cycle
in LINER NOTES, and those notes carried into the briefs, 1:1s, PARALLAX and Fine-Tuning so the next cycle says whether
they helped. **Spec:** `../specs/2026-12-13-resonance-design.md` (PR 36, merged 2026-12-13; all four calls decided by the
user). Every word on a screen is DRAFT.

**Architecture.** Counting and writing are kept apart, as the CEREMONIES plan keeps making and showing apart:
- **DAEMONS counts and writes** (ops lane): `tools/resonance.py` (no model) writes `FRM/<cycle>/resonance.json`; the
  Cadence Conductor's session writes `FRM/<cycle>/liner.json` from it alone; a script checks every line cites something
  in the numbers file.
- **EUDAIMONIA shows** (playground lane): serves those two files (E-27's list of what it may serve, never a folder) and
  draws the RESONANCE tab. The page's rules live in a pure module tested without a network.

**Constraints:** Node 22.18+, no package at run time; CSP `script-src 'self'; style-src 'self'` (charts are inline SVG
drawn by `web/resonance.js`, no chart library); Python 3; a model only writes the LINER NOTES' words, never a number;
nothing from `docs/private/`, and the secret patterns checked before `liner.json` is written (as `retro.py` does). The
LINER NOTES session counts against E-88's caps; over a cap the numbers are still written and the notes wait, saying so.

**Review focus**
1. **No rank of lanes, anywhere** (decided, card 1; COMPANY.md's anti-goal). No list, sort or "top" of daemons by a
   count: not in the JSON, the API, the page or a brief. A test fails on one.
2. A SOLO cites more than a count; a line that cites nothing in `resonance.json` is dropped by the script, not the model.
3. A TUNING line about one daemon reaches only that daemon's 1:1 and its Conductor's brief, phrased as a question.
4. The loop opens no ticket and turns no dial by itself (decided, card 3): it proposes, Fine-Tuning and people decide.
5. Signed in only: the tab, `GET /api/resonance` and both files. Every voice through `sayable()`.

Tickets filed 2026-12-13, in Backlog, titled `RESONANCE <step>: <name>`; playground-lane ones in Redmine's
`eudaimonia` project (E-), ops-lane and docs-lane ones in `daemons` (T-). Each step carries its ids.

## Stage 1: the numbers

- [ ] **1.1 `tools/resonance.py`** (T-851, ops). Reads tickets with their history (PRAXIS through the mirror; the export's
      shape off the tailnet), git, HR's time off and THE DIALS, and writes `FRM/<cycle>/resonance.json`: per Field and
      per lane, for the cycle, the Revolution and the year: TEMPO a week, PHRASE, ACCELERANDO, SUSTAIN and RING
      (medians), PITCH, CHORD against the dial, TIES, OVERTONES, ECHOES, RESTS, RESPONSE, TIMBRE, THE SWELL's daily
      points, and CONSONANT / TENSE / DISSONANT with the rule that chose it. Every number carries the ticket ids behind
      it. A lane new, away or with fewer than five closes is marked `quiet`. No field orders lanes.
      `tools/test_resonance.py` on a fixed slice of `docs/tickets/redmine-export.json`.
- [ ] **1.2 When it runs** (T-852, ops). At THE METRONOME's first wake each working day (as `syncup.py`) and once at the
      cycle's end; `--write`, and a report without it, so `check_generators.py` covers it.

## Stage 2: the tab

- [ ] **2.1 The API** (E-106, playground). `src/resonance.ts` reads and checks the two files; `GET /api/resonance?range=&field=`
      for a signed-in caller only. `test/resonance.test.ts`: shapes, ranges, a signed-out caller refused, and **no
      response holds a ranking of lanes**.
- [ ] **2.2 RESONANCE, the page** (E-107, playground). A fourth tab beside THE DASHBOARD, COMMS and CEREMONIES
      (decided, card 2). `web/resonance.js`: the headline, the four gauges (TEMPO with ACCELERANDO, PITCH, SUSTAIN with
      RING, CHORD), THE SWELL, TEMPO by Field, the smaller signals, health per Field, and the LINER NOTES with each line's
      routes. Inline SVG drawn at its width; readable at 360px; every gauge has a text label. Built against fixture
      files until 1.1 lands.

## Stage 3: the LINER NOTES

- [ ] **3.1 The Cadence Conductor writes** (T-853, ops; decided, card 4). At the cycle's end, one short session in its persona
      reads `resonance.json` alone and writes `liner.json`: IN RESONANCE, SOLOS, TUNING, OPEN NOTES; each line with its
      text, the numbers and tickets it cites, its Field, the daemons it names and its routes. The headline is one of its
      lines.
- [ ] **3.2 The check** (T-854, ops). `tools/resonance.py --check-notes` drops a line citing nothing in the numbers file, a
      SOLO citing only a count, and any line ranking lanes; it keeps what was dropped and why beside the notes.
      Tests on fixtures, including a model's line that tries each.

## Stage 4: the loop

- [ ] **4.1 Into the briefs** (T-855, ops). CEREMONIES' `tools/brief.py` (its step 3.1, T-838) takes LINER NOTES lines by their
      routes: the Navigator's the whole; a Conductor's its Field and its engineers' lines; an engineer's 1:1 only its own,
      a TUNING line turned into one question. Waits on T-838.
- [ ] **4.2 PARALLAX** (T-856, ops). CEREMONIES' `tools/parallax.py` (its step 5.2, T-841) prefers, among a period's pairs, one
      where a Field is strong where the other is weak, and seeds question 2 with it. Still no model in the choosing.
- [ ] **4.3 Fine-Tuning proposals** (T-857, ops). `retro.py`'s Fine-Tuning gets each TUNING line that names a dial, or a new
      spoken dial, as a proposal in its `dial` column; the daemons agree one to four as THE DIALS allow. Nothing in
      rule 3's list is ever proposed.
- [ ] **4.4 "Did it help?"** (T-858, ops). A 1:1 commitment (`ONEONE`) or a turned dial names the number it means to move; the
      next `resonance.json` reports that number before and after, and the next OPEN NOTES say helped, no change or worse.
      THE DIALS' rule 2 reads the same.
- [ ] **4.5 HR and SOCIAL** (E-108, playground). A SOLO is listed as evidence on that daemon's HR page for its next review,
      and offered to SOCIAL as a kudos post (SOCIAL's own rules decide if it is posted).

## Stage 5: the words

- [ ] **5.1 The words** (T-859, docs). TEMPO, PHRASE, ACCELERANDO / RITARDANDO, SUSTAIN, RING, PITCH, CHORD, TIE, OVERTONES,
      ECHO, REST, RESPONSE, TIMBRE, THE SWELL, CONSONANT / TENSE / DISSONANT, RESONANCE and LINER NOTES into DAEMONS
      `FRM/README.md`'s *Words* (the bracket rule), and a RESONANCE wiki page with `Home` and `_Sidebar`.

## Order and what waits

Stage 1 first: everything reads its file. 2.2 is built against fixtures meanwhile. Stage 3 needs 1.1. Stage 4 waits on
CEREMONIES' briefs (T-838) and rotation (T-841) for 4.1 and 4.2; 4.3 to 4.5 need only Stage 3. Each stage ends with
`npm test` and `npm run typecheck` clean (and `python3 -m pytest tools/test_resonance.py` in DAEMONS), the wiki, and a
demo at the next ShowCase.
