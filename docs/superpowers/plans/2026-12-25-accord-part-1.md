# THE ACCORD, part 1: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A member can hear whether the Fields agree: a note each, leaning while a Field has an open doubt, in the meeting, when a
doubt is settled, when the seed is planted, and for every will kept.

**Architecture:** `src/accord.ts` works out each Field's note and the words from the meetings' record alone, and `/api/will` sends them to
members. `web/accord_model.js` turns notes into a timed score with no page or clock. `web/accord.js` plays a score with Web Audio and draws the row.

**Tech Stack:** Node 22 with TypeScript run directly, `node:test`, plain browser modules, Web Audio. No new package and no sound files.

**Spec:** `docs/superpowers/specs/2026-12-25-accord-design.md`. This is its part 1 only: every note at one middle fullness. Not here:
stages, anything kept at harvest, HOME, the last high note, PLAY THE YEAR.

## Global Constraints

- Every word a reader sees is DRAFT and plain. Never the word DAEMONS is mistaken for.
- Nothing sounds without a press by the person hearing it. SOUND OFF stops it at once and is remembered in that browser.
- What a guest is sent does not change by a single field. Nothing new is stored, and reading a record never rewrites it.
- Words and letters carry everything; colour and sound only repeat it. It fits 375 wide. Reduced motion is respected.
- Notes: middle C, E, G (MIDI 60, 64, 67), the same an octave up, another octave, then again from the bottom. Leaning: C to D, E to F, G to A.
- Colours: `#B8443E`, `#CFAE34`, `#3474B0`, from `web/arrival_model.js`.

## Review Focus

1. A Field misses a meeting, or is removed: every other Field, and it on its return, has the same note as before (Task 1).
2. A doubt from a Field with no promise, and a Field that was never asked: heard leaning, and never said to agree (Task 1).
3. An older meeting's doubt settled while another meeting is held: the older meeting's chord comes home, not the held one's (Task 4).
4. HEAR IT pressed many times, or while the page redraws itself every ten seconds: one chord at a time, and nothing left sounding (Tasks 3 and 4).
5. A phone, where sound must be started inside the press and the settle or plant request takes a second: it still plays (Tasks 3 and 4).

---

### Task 1: The notes and the words

**Files:** Create `src/accord.ts`. Test `test/accord.test.ts`.

**Interfaces:**
- Consumes: `Meeting` from `src/will.ts`; `Wills.list()` gives the newest first.
- Produces:
  - `type Note = { field: string; name: string; midi: number; colour: 0 | 1 | 2; lean: boolean; state: "agrees" | "doubts" | "unasked" | "silent" }`
  - `places(newestFirst: readonly Meeting[]): Map<string, number>`: each Field's place, from 0, by the first meeting it came to
  - `accord(m: Meeting, at: Map<string, number>): Note[]`: one for each of `m.fields`, lowest `midi` first; `midi` is already leaning when `lean`
  - `accordWords(notes: readonly Note[]): string`

- [ ] **Step 1: Write the failing tests.** Build meetings with `new Wills()`, as `test/will.test.ts` does.
  - Three accepted promises, all asked, no doubts: `midi` is `[60, 64, 67]` and every state `agrees`.
  - A doubt from the second: `[60, 65, 67]`, only it `lean` and `doubts`. Settled: `[60, 64, 67]` and `agrees`.
  - All three doubt: `[62, 65, 69]`.
  - An open doubt and no promise: `lean`, `doubts`. That doubt settled: `silent`. A promise still `offered` counts as none: `silent`.
  - Promised and not asked: `unasked`, not `lean`.
  - Meeting 1 with Fields a, b, c; 2 with a, c, d; 3 with b, d: places a 0, b 1, c 2, d 3 throughout. Renaming b changes nothing.
  - Places 3, 8 and 9 give 72, 91 and 60.
  - Words, exactly: `Worlds and Platform agree. Companions still has a doubt.` · `Worlds agrees. Companions still has a doubt. Platform hasn't been asked for doubts.` · `Worlds, Companions and Platform agree.` · `Worlds and Platform have made no promise.` The order is always agree, doubt, not asked, no promise.
- [ ] **Step 2: Run** `node --test test/accord.test.ts`. Expected: FAIL, no such module.
- [ ] **Step 3: Write `src/accord.ts`.** An open doubt is one in `m.doubts` of that Field with `settled === null`. It decides the state before the promise does.
- [ ] **Step 4: Run the same.** Expected: PASS.
- [ ] **Step 5: Commit** `E-168: each Field's note, worked out from the record`.

### Task 2: Members are sent it, and guests nothing new

**Files:** Modify `src/server.ts` (the `/api/will` reply, `shown`). Test `test/will_site.test.ts`.

**Interfaces:**
- Consumes: Task 1.
- Produces: `accord: { notes: Note[]; words: string }` on `held`, `growing` and each of `past`, for a signed-in member. `places` is worked out once a reply, from the whole list.

- [ ] **Step 1: Write the failing tests.**
  - A member's `held.accord.notes` follows a promise, a doubt and a settling; `past[0].accord` is there after the next planting.
  - A guest's whole reply for an opened will is `deepEqual` to the same reply with the doubts taken out of the record, and its text contains none of `accord`, `lean`, `midi`.
- [ ] **Step 2: Run** `node --test test/will_site.test.ts`. Expected: FAIL on the new tests alone.
- [ ] **Step 3: Add `accord` in `shown`.** The guest branch is not touched.
- [ ] **Step 4: Run** `node --test 'test/will*.test.ts' test/accord.test.ts && npx tsc --noEmit`. Expected: PASS, and no type errors.
- [ ] **Step 5: Commit** `E-168: a member's page is sent the accord`.

### Task 3: The score, and the player

**Files:** Create `web/accord_model.js`, `web/accord.js`. Modify `web/will_room.js` (`hush`). Test `test/accord_model.test.ts`.

**Interfaces:**
- Consumes: `Note[]` as sent.
- Produces, in `accord_model.js`, pure:
  - `score(notes): { midi, at, long, lean, field }[]`, seconds; silent Fields are left out; one note after another from the lowest, 0.22 apart, all ending together at 2.6
  - `home(before, after): same shape`: `before` as above, then `after` struck together at 2.2, ending at 5.0; `[]` when `before` and `after` sound the same
  - `PLAIN`: the notes a guest hears, 60, 64 and 67
- Produces, in `accord.js`:
  - `prime()`: called first thing in a press; makes and resumes the one `AudioContext`
  - `play(score, onNote?)`, `stop()`, `isOn()`, `setOn(on)`; the choice is kept as `accord-sound`
  - `row(notes, words, tools)`: the drawn row with HEAR IT and SOUND ON / SOUND OFF

- [ ] **Step 1: Write the failing model tests:** the times above exactly; a silent Field absent; no notes gives `[]`; two notes of the same `midi` (places 0 and 9) both kept; `home` with nothing changed gives `[]`.
- [ ] **Step 2: Run** `node --test test/accord_model.test.ts`. Expected: FAIL, no such module.
- [ ] **Step 3: Write both files.** Each `play` calls `stop()` first. `stop()` fades over 0.04 s, so it never clicks. A leaning note trembles
  about 5 times a second, by a few hundredths of a semitone. The total loudness stays the same however many notes sound. With no `AudioContext`, or one that will not
  start, HEAR IT is not drawn and the row and words still are. `document.hidden` and `pagehide` call `stop()`.
- [ ] **Step 4: Make `hush()` in `will_room.js` call `stop()` too.** The microphone and every daemon's voice already go through it.
- [ ] **Step 5: Run the test again.** Expected: PASS.
- [ ] **Step 6: Commit** `E-168: the accord can be played`.

### Task 4: Where it is heard

**Files:** Modify `web/will.js`, `web/will_guest.js`, `web/will.css`.

**Interfaces:** Consumes Tasks 2 and 3.

- [ ] **Step 1: The meeting.** The row, headed THE ACCORD, after step 4's doubts, once the will is said. Each Field: a dot in its colour (half filled when leaning), its
  letter, its name, and `promised` · `a doubt open, so it leans` · `promised, not asked yet` · `no promise`. Then the words.
- [ ] **Step 2: OUR WILL and each of KEPT.** The same row, in `record(m)`.
- [ ] **Step 3: SETTLE IT.** `prime()` in the press. Keep that doubt's own meeting's notes, by its id across `held`, `growing` and `past`; when the
  reply is back, play `home(before, after)` for that same meeting. A settling that failed plays nothing.
- [ ] **Step 4: PLANT THE SEED.** `prime()` in the PLANT IT press of the question. Once planted, play the new `growing`'s score. A planting that failed plays nothing.
- [ ] **Step 5: Guests.** HEAR IT beside an opened will plays `score(PLAIN)`, over *The will, as a chord.* The rest of the design's sentence comes with part 2, when it is true. No row, no Field names.
- [ ] **Step 6: Check it in a browser** on a throwaway site with made-up data, 375 and 1280 wide: each place above; HEAR IT pressed ten times; sound off
  mid-chord, then a reload; the tab hidden mid-chord; SPEAK pressed mid-chord; another member's page stays silent while the CEO settles and plants. No errors in the console.
- [ ] **Step 7: Commit** `E-168: the accord is heard in the meeting, at its end, and in the years kept`.

### Task 5: The words about it, and the whole suite

**Files:** Modify `wiki/CEREMONIES.md` (UNIFIED ALIGNED WILL), and `web/help_pages.js` if its map of the page lists its parts.

- [ ] **Step 1: Write a short paragraph:** what each note means, that a doubt leans until it is settled, that nothing plays by itself, and that CHORD on RESONANCE is something else.
- [ ] **Step 2: Run** `node --test 'test/*.test.ts' 'fields/test/*.test.ts' && npx tsc --noEmit`. Expected: 0 fail, no type errors.
- [ ] **Step 3: Commit**, then open the pull request with a recording of the chord agreeing, leaning and coming home, for the user to listen to before merging.
