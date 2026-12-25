# THEORIA, words only: implementation plan

> Built in one session, task by task, tests first. Steps use checkboxes.

**Goal:** episode one, "The life of a ticket", plays from beginning to end at `/theoria` as words alone.

**Architecture:** an episode is a JSON file the server checks and sends without its answers. The show is a pure module with no
drawing in it; the page draws whatever that module says is on stage, with one function a set.

**Tech stack:** Node 22.18+ running TypeScript directly, `node --test`, plain browser modules, no new package.

**Spec:** `docs/superpowers/specs/2026-12-25-theoria-design.md` and `2026-12-25-theoria-the-life-of-a-ticket.md` (step 1 of "Built
in this order"). Not in this plan: voices, the quiz and certificate, HELP's links, the wiki.

## Global constraints

- Every word is a DRAFT and comes from the script. No em dashes in a line anyone reads.
- Strict CSP: no inline style attribute or script. Colours and shapes come from `theoria.css`.
- Nothing on a set links to the real site, and the page makes no request that changes anything.
- The answers to the quiz are never sent to a browser.
- `HA` is refused as a prefix of a real space or tenancy.

## Review focus

1. A person comes back to a half-watched episode after it was edited: it opens at a scene that exists, or at the start.
2. A double press on a spot, or a press while a consequence plays: the second does nothing.
3. NEXT SCENE pressed in the middle of a consequence: the move counts as the farm's, and the next scene opens clean.
4. A browser with no storage (private window): the show still plays.
5. A phone at 375 pixels: no set scrolls sideways, and every spot can be pressed with a thumb.

1 to 4 are tests of the model; 5 is looked at.

## Tasks

### 1. The episode, and what checks it
Files: `theoria/seasons.json`, `theoria/the-life-of-a-ticket/episode.json`, `src/theoria.ts`, `src/spaces.ts`, `src/tenancies.ts`,
`src/server.ts`, `src/main.ts`, `test/theoria.test.ts`.

Produces `problems(ep): string[]` (empty when sound), `class Theoria(root, log?)` with `list(): Season[]` and
`episode(id): Episode | null` (no `quiz`), `STAGE_PREFIX = "HA"`; `GET /theoria`, `/api/theoria`, `/api/theoria/<id>`.

- [ ] Tests: the shipped episode has no problems; each broken kind is named (a speaker not in the cast, a move with no right spot, a
  set nobody draws, a quiz answer out of range, a `when` nobody sets); a broken file is left out and logged; no reply holds
  `answer` or `why`; every truth is said by its file; `HA` is refused; a visitor may read all three routes.
- [ ] Write them, see them fail, build, see them pass, commit.

### 2. The show
Files: `web/theoria_model.js`, `test/theoria_model.test.ts`.

Produces `begin(ep, kept?)`, `step(ep, s)`, `press(ep, s, spot)`, `showMe(s)`, `goTo(ep, s, n)`, `ending(ep, s)`, `keep(ep, s)`, `pace(beat)`.
All return a new state and change nothing they were given. A state is
`{ scene, on: { set, state }, queue, now, move, back, tries, lit, choices, by, done }`.

- [ ] Tests: every path (right, each wrong, shown, skipped) reaches the end; a wrong press puts the set back; two wrong tries
  light the spot; each choice of `zero` gives its own ending line; a skipped move is the farm's; review focus 1 to 3.
- [ ] Write them, see them fail, build, see them pass, commit.

### 3. The page and its sets
Files: `web/theoria.html`, `web/theoria.js`, `web/theoria_sets.js`, `web/theoria.css`, `test/theoria_page.test.ts`.

Produces `SETS: Record<name, (state, tools) => Element>`, where `tools` is `{ press, spots, lit }`.

- [ ] Test, over a small stand-in for the document: every state every path reaches is drawn without throwing, and at every move
  each spot its beat names is a button on the set.
- [ ] Look at it in a browser: every scene, right and wrong, at a desk's width and at 375, by keyboard alone, and with reduced
  motion. Commit.

### 4. Whole
- [ ] `npm test`, `npx tsc --noEmit`, the secrets check, the pull request, tested by the other session, and a throwaway copy to watch.
