# E-35 TYPES and TENANCIES: implementation plan

> For agentic workers: use superpowers:executing-plans. Steps use checkboxes.

**Goal:** a person makes a TYPE on EUDAIMONIA (Recipe Management: its item called Recipe, its states picked from the
ones already in use or written new, its levels, its run mode), then a TENANCY from it, two levels deep, with words and
run mode inherited down and changeable at any level.

**Architecture:** a type is a PRAXIS `Form` with a `tenancy` block, kept as an item of a TYPES space so it has history and
syncs. A tenancy is a tree of spaces. Each space stores its *resolved* form (the engine needs the full form to check
items), plus its own overrides in `tenancy.own`, so a change anywhere can be cascaded down again. Structure (kinds,
states, fields) changes only at the root. Words (titles) and run mode change at any level. No change to the event
envelope or `FORMAT`: a form is a value, and older builds ignore keys they do not know.

**Tech:** TypeScript, Node 22.13+, vitest; `daemons-praxis` (engine, runs on the phone: no `node:*`) and
`daemons-eudaimonia` (site, Node 22.18+, plain JS front end).

**Spec:** the design page (E-35's ticket links it); companion `docs/PROJECTS.md` §14; tickets E-33 and E-35.

## Global constraints

- `daemons-praxis/src/` imports nothing outside itself; `test/portable.test.ts` must stay green.
- A state is one of four phases: open, doing, done, aside. Never "failed".
- Run modes are `human`, `hybrid`, `ai` (titles: All human, Hybrid, All AI).
- Components: `board`, `calendar`, `points`, `breath`, `parallax`, `reviews`.
- Every new word a reader sees is DRAFT. Never write the word DAEMONS is mistaken for. Nothing personal in either repo.
- Release praxis by tag (`v0.6.0`); the site moves its own pin.

## Review focus

1. A rename at a middle level must survive a later change at the root (retype or reword of the root): the cascade keeps each space's own overrides.
2. Retyping must refuse to drop a kind or state that an item in any of the tenancy's spaces still uses.
3. A level past the type's `levels` length is refused, with the level names in the message.
4. Two types with the same name: saving again rewrites the type, it never makes a second.
5. A form without `tenancy` still passes `checkForm` unchanged (every existing space keeps working).

---

### Task 1: the tenancy block, checked (praxis)

**Files:** modify `src/form.ts`; create `src/tenancy.ts`; test `test/tenancy.test.ts`; export from `src/index.ts`.

**Produces:** `RunMode`, `RUN_MODES`, `COMPONENTS`, `Words = { kinds?: Record<string,string>; states?: Record<string,Record<string,string>>; levels?: string[] }`,
`Own = { words?: Words; mode?: RunMode }`, `TenancyDef = { type: string; levels: string[]; mode: RunMode; components: string[]; own?: Own }`,
`Form.tenancy?: TenancyDef`; `checkForm` also checks a tenancy block when present.

- [ ] Tests: a form with no tenancy passes as before; levels must be 1 to 6 non-empty titles; mode one of the three; components from the list; `own.words` may only name kinds and states the form has.
- [ ] Implement; `npm test` and `npm run typecheck` clean.

### Task 2: resolve, tenancies and levels (praxis)

**Produces (src/tenancy.ts):**
- `resolve(base: Form, own?: Own): Form`: a copy of `base` with `tenancy.own = own` and the titles and mode applied.
- `makeTenancy(px, type: Form, o: { title: string; prefix?: string; reach?: Reach } & By): string`: the root space.
- `makeLevel(px, parent: string, o: { title: string; prefix?: string } & By): string`: a child with the parent's resolved form and no overrides of its own. Refused past the type's levels.
- `levelOf(px, space): number` (0 at the root), `rootOf(px, space): string`, `tenancies(px): Space[]` (the roots).
- `reword(px, space, own: Own, o: By): void`: sets this space's own overrides and re-adopts the resolved form for it and every space under it.
- `retype(px, root, type: Form, o: By): void`: new structure at the root, cascaded; refuses when an item in the tenancy uses a kind or state the type drops.

- [ ] Tests: Recipe Management with levels Kitchen, Collection, Month; a tenancy two levels deep; the child inherits mode and words; a reword at level 1 shows in level 2 but not the root; a root retype keeps level 1's reword (review focus 1); retype dropping a used state is refused (2); a third level past the levels is refused (3); items can be made in a level with a renamed state.
- [ ] Implement; tests and typecheck clean.

### Task 3: types kept, starters and states in use (praxis)

**Produces:** `TYPES: Form` (kind `type`, field `form`: long, the type's JSON); `saveType(px, typesSpace, type: Form, o): string` (rewrite by `tenancy.type` name, review focus 4); `types(px, typesSpace): Form[]`;
`STARTER_TYPES: Form[]` (SOFTWARE TICKETS, LIFE MANAGEMENT, COMPANY, COLLECTIONS, RECIPE MANAGEMENT, INTEGRATION WORK: ENLIGHTENING SHADOWS; all DRAFT);
`statesInUse(forms: Form[]): { name: string; title: string; phase: Phase; count: number }[]` (by phase order, then most used).

- [ ] Tests: every starter passes `checkType`; save twice keeps one; statesInUse counts a state shared by two types once per type.
- [ ] Implement; README section "Types and tenancies"; bump to 0.6.0; commit; tag `v0.6.0`; push.

### Task 4: the site's tenancies (eudaimonia)

**Files:** create `src/tenancies.ts`, `test/tenancies.test.ts`; modify `src/server.ts` (routes), `src/main.ts` (wire), `package.json` (pin `v0.6.0`), `src/praxis.ts` if it re-exports.

**Routes** (signed in for every POST; GET of types and tenancies signed in only, since a tenancy may be private):
`GET /api/types` → `{ types: [{ name, starter, form }], states, modes, components }`; `POST /api/types { form }`;
`GET /api/tenancies` → each root with its tree of levels; `POST /api/tenancies { type, title, prefix? }`;
`POST /api/tenancy/<id>/levels { title, prefix? }`; `POST /api/tenancy/<id>/words { words?, mode? }`.

- [ ] Tests through the server, as `test/spaces.test.ts` does: signed out is refused; make a type, a tenancy, two levels, reword level 1.
- [ ] Implement; `npm test` clean; existing tests still pass on the new pin.

### Task 5: the type builder and tenancy tree (eudaimonia web)

**Files:** create `web/types.js`; modify `web/index.html` (a THE TYPES panel, signed in), `web/style.css`.

- [ ] Builder: name; what an item is called (title and prefix); states (each a title and a phase), with the states already in use as chips to add or rename; levels; run mode (three choices); components (checkboxes); Save.
- [ ] Tenancies: list, make from a type, the tree of levels, add a level, and at any level rename words and set the mode.
- [ ] Verify on a scratch copy of the site (its own data directory and port, never the live one): make Recipe Management and a tenancy two levels deep; screenshot.

### Task 6: record and close

- [ ] Rulings of 2026-11-30 into companion `docs/PROJECTS.md` §14 (from a fresh worktree at origin/main).
- [ ] Commit each repo by path, push, close E-35 with the commits, mirror.
