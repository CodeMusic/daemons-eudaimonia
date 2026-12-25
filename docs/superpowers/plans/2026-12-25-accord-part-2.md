# THE ACCORD, part 2, IT GROWS: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The chord grows as each Field finishes what it promised, is heard on HOME, and the year's wills play as a tune.

**Architecture:** `src/will.ts` keeps each Field's stage at harvest; `src/accord.ts` gives each note its stage and says whether the whole
flowers. `web/accord_model.js` turns stages into fullness, the last high note and the year; `web/accord.js` only plays what it is given.

**Tech Stack:** as part 1. No new package, no sound files.

**Spec:** `docs/superpowers/specs/2026-12-25-accord-design.md`. Part 1's plan and its Global Constraints still hold.

## Global Constraints

- A guest is sent not one field more than before. What they hear is worked out from the seed's stage, which they are sent already.
- A record without stages opens, plays, and is not rewritten by being read. A kept chord never changes when a ticket moves later.
- Nothing sounds without a press by the person hearing it.

## Calls made here (the design left them open)

- In the meeting itself nothing has been planted, so every note keeps part 1's middle fullness. The soft hum begins with the seed.
- A Field with a doubt and no promise: when its last doubt is settled it is heard once at its own note, softly, before it falls silent.
- An open doubt of a harvested will is answered under DOUBTS STILL OPEN FROM BEFORE only; KEPT shows it without a box.
- KEPT says *not asked since the promises changed* of a Field that doubted, and was not asked about the promises as they are.

## Review Focus

1. A ticket opened again after the harvest, or cancelled: the kept chord is the same (Task 1).
2. Tickets that can't be read: soft hums, and words that say so; a harvested chord still has its stages (Task 1).
3. One Field finished and doubting: full, and still leaning; no high note (Tasks 1 and 2).
4. PLAY THE YEAR pressed again, HEAR IT pressed during it, or the page redrawn: one thing sounds, and the button says what it does (Task 3).
5. A guest's chord at every stage is the same whatever the Fields did (Tasks 1 and 3).

### Task 1: Each Field's stage

**Files:** `src/will.ts`, `src/accord.ts`, `src/server.ts` (the `/api/will` reply), `test/accord.test.ts`, `test/will_site.test.ts`

**Interfaces:** `Growth & { at; fields?: Record<string, number> }` for `harvested`; `stagesOf(m, tickets): Record<string, number>`;
`accord(m, at, stages: Record<string, number> | null)`; `Note.stage: number | null` (null: can't be counted); `flowers(notes, stage): boolean`;
`accordWords(notes, uncounted?)`. The reply's `accord: { notes, words, flowers }`.

- [ ] Tests: a Field's own tickets give its own stage; harvest keeps them; a ticket moved afterwards changes nothing; an old record uses the
  whole seed's stage, and its file is byte for byte the same after being read; a bad `fields` is a broken record; held notes are stage 2.
- [ ] Flowers only when the whole seed is at 4, something sounds, and nothing leans. A guest's reply has none of `fields`, `flowers`, `accord`.
- [ ] Make them pass. Commit.

### Task 2: Fullness, the last note, the year

**Files:** `web/accord_model.js`, `test/accord_model.test.ts`

**Interfaces:** `score(notes, { flowers }?)`, `home(before, after, flowers?)`, `plain(stage)` in place of `PLAIN`, `year(meetings, now)`; each
struck note is `{ id?, field, midi, lean, full: 0..4, at, long }`.

- [ ] Tests: `full` is the stage, null is 0; the high note is the next C above the highest, joins at 2.0 and all end at 3.8; `year` takes those
  planted in the last twelve months, oldest first, 1.5 s each, a silent one keeping its place; fewer than two is `[]`.
- [ ] Make them pass. Commit.

### Task 3: Where it is heard

**Files:** `web/accord.js`, `web/will.js`, `web/will_guest.js`, `web/will.css`, `web/home.html`, `web/home.js`, `wiki/CEREMONIES.md`

- [ ] Five loudnesses and five tones, soft to bright; a full note rings on. The softest is still easily heard.
- [ ] HEAR IT on HOME beside the seed, outside its link. PLAY THE YEAR in KEPT, lighting each will; pressed again it stops.
- [ ] In a browser: every stage, the flower, the year, stopping it, HOME as a member and a guest, 375 and 1280 wide.
- [ ] The whole suite; a recording; the pull request.
