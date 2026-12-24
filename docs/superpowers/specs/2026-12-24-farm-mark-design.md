# The farm's logo (E-162)

DRAFT wording throughout. **Waiting for the user's approval.** The user chose the picture on 2026-12-24: *a seed that is
also a musical note*. Nothing here is built.

![Three sketches of the mark](2026-12-24-farm-mark-sketches.png)

## What it is for

The farm has a name and colours (E-144) but no picture. A logo beside the name makes the company's pages look like one
company's, and it opens UNIFIED & ALIGNED WILL (E-83, designed next). The seed is the idea planted; the note is what it
grows into.

## What a person sees

- **THE FARM, in the company's SETTINGS**, gains ITS LOGO under its colours. It shows the logo in use, large, and beside it
  the quiet version on a piece of a page. Below are the logos to choose from: ours first, then any drawn here.
- **DRAW ONE**: an admin describes a logo in words, as with YOUR CHARACTER, and the Tiiny draws it. Every drawing is kept.
  USE THIS ONE puts it on the site; an older one can be chosen again; NO LOGO takes it off.
- **The full logo**, in colour, stands beside the farm's name at the head of SETTINGS, and opens UNIFIED & ALIGNED WILL.
- **The quiet logo**, one colour and faint, sits in the bottom corner of the WORKSPACE and its tools, FIELDS, D-MAIL, the
  ceremonies and ShowCases. It is behind the words, cannot be pressed, and is left out on a narrow screen and in print.
- **With no logo chosen, every page looks as it does today.** The site starts that way.

## Rules

- Only an admin, signed in, draws or chooses one, as with the farm's name.
- Guests see the logo in use, so it must hold nothing private. **It never contains writing**: the request to the Tiiny says
  so, and the admin sees the drawing before using it. The words that made it are shown to admins only.
- Our own logo is a drawing in lines (SVG) that takes the farm's accent and good colours, so it changes with them. One the
  Tiiny draws keeps the colours it was drawn in.
- **A ShowCase keeps the logo it was first shown with.** The site notes which logo was in use when a cycle's ShowCase first
  appears, and puts that one on the page each time. ShowCases from before this has a logo have none. A logo a ShowCase uses
  cannot be discarded.

## Approaches

1. **Ours drawn by hand, and the Tiiny for others** (recommended). Ours is sharp at every size and follows the colours; any
   farm can still have its own from words. Two kinds of picture to handle.
2. **Only the Tiiny's drawings**, as E-162's words read. One kind of picture, but the drawing model here is made for
   character sheets; small, simple marks are not what it is good at, and ours would be blurred at 16 dots.
3. **An uploaded file.** Simple, but it lets any file onto every page, and it is not what was asked for.

## How it is built

| Part | Today | New |
|---|---|---|
| The choice | `farm.json`: name, colours | `mark`: the id of the logo in use, or none |
| Drawings | `src/characters.ts`, one person's own | `src/marks_farm.ts`: the farm's own, same limits and one-at-a-time queue |
| Cutting out | `png.ts` `views()` | the largest view only; a quiet copy with every colour made white |
| Serving | `/farm.css` to everyone | `/farm-mark.svg` or `.png`, and its quiet copy: the logo in use, to everyone; others to admins |
| On pages | `bar.css` asks for `/farm.css` | the quiet logo is a background rule in `/farm.css`, on pages that ask for it by class |
| ShowCases | `src/frm.ts` adds the bar as it sends a page | adds that cycle's logo in the same place; which one is kept beside the farm |

- The FRM's pages in the DAEMONS repository are not changed: the site adds the logo as it sends them.
- An older copy of the site reads the new `farm.json` and ignores `mark`.
- **First step: try the Tiiny.** Ask it for five logos from plain descriptions. If fewer than three are usable, DRAW ONE
  waits and ours ships alone; the user is shown the five either way.

## Not in this

The top bar's farmhouse stays as the way into SETTINGS. The main site, the game and the companion do not take the logo.
UNIFIED & ALIGNED WILL is its own design (E-83): until it is built, the full logo opens nothing.

## Checked by

No logo: every page is the same as before. A guest gets the logo in use and no other, nor its words. A name that is not a
logo's, a non-admin, writing in the farm's file by hand and a discarded logo are all refused safely. The quiet logo never
covers or catches a press meant for the page, at phone and desk widths. A ShowCase keeps its logo after the farm changes.

## The user's to decide

Which sketch: **A** plain, **B** sprout or **C** opening seed. B is recommended: it looks most like something growing, and
still reads as a note when small.
