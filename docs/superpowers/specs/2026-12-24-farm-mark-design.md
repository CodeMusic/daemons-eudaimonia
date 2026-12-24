# The farm's logo (E-162)

DRAFT wording throughout. **Approved by the user 2026-12-24**, with sketch **B**, the sprout. The picture is theirs too: *a seed
that is also a musical note*.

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
- **The quiet logo**, one colour and faint, sits at the bottom right of the WORKSPACE and its tools, FIELDS, D-MAIL, the
  ceremonies and ShowCases, to the left of the ? and the egg and clear of them. It is behind the words, cannot be pressed, and is left out on a narrow screen and in print.
- **With no logo chosen, every page looks as it does today.** The site starts that way.

## Rules

- Only an admin, signed in, draws or chooses one, as with the farm's name.
- Anyone can see the logo in use, and any a ShowCase keeps, signed in or not: the front page asks for the farm's look, and
  ShowCases can be public. So a logo must hold nothing private. **It never contains writing**: the request to the Tiiny says
  so, and the admin sees the drawing before using it. The words that made it are shown to admins only.
- Our own logo is a drawing in lines (SVG) that takes the farm's accent and good colours, so it changes with them. One the
  Tiiny draws keeps the colours it was drawn in.
- **A ShowCase keeps the logo it was made with, in the colours it had then.** Before the logo or the farm's colours change,
  the site notes the outgoing logo (or none) for every cycle that has a ShowCase and no note yet. A ShowCase with no note
  shows the logo in use. Looking at a page never writes anything, and the first logo chosen marks today's ShowCases as
  having none. A logo a ShowCase keeps cannot be discarded.
- **A logo can never cost the farm its name or colours.** A `mark` that is badly written, or whose picture is gone, is read
  as no logo and never refused while the file loads: today one refused value puts the whole farm back to its first state.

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
| Drawings | `src/characters.ts`, one person's own | `src/farm_marks.ts`: the farm's own, 100 in all; a prompt of its own, not the character sheet's; the same one-at-a-time queue |
| Cutting out | `png.ts` `views()` | every piece of the drawing, kept together; a quiet copy in one mid grey, its faintness in the picture itself |
| Serving | `/farm.css` to everyone | `/farm-mark.svg` or `.png`, and its quiet copy: the logo in use and those ShowCases keep, to everyone; the rest to admins. Matched before the site's general file rule |
| On pages | `bar.css` asks for `/farm.css` | the quiet logo is a background rule in `/farm.css`, for pages whose body has its class (FIELDS and D-MAIL gain one). It is sent even while the colours are the first ones, and with weight enough to stand over a page's own background |
| ShowCases | `src/frm.ts` adds the bar as it sends a page | adds that cycle's own rule, not the shared class; no words are added. The notes are kept beside the farm |

- The FRM's pages in the DAEMONS repository are not changed: the site adds the logo as it sends them.
- An older copy of the site reads the new `farm.json`, but drops `mark` if someone saves there. That is accepted.
- `Farm` cannot tell which logos exist, so it is given a check for that.
- A picture cannot read the page's colours, so the site writes the farm's colours into ours as it sends it, never cached.
  In SETTINGS ours is drawn in the page itself, so it changes as a colour is tried.
- The quiet copy is one mid grey because ShowCases have a light page as well as a dark one.
- **The Tiiny was tried on five logos, 2026-12-24** (below: as drawn, cut to the largest piece, quiet and small). About
  twenty seconds each. An apple tree, a fox, a barn and an ear of wheat are usable; the seed that is a note came back as
  an ordinary note, so ours is drawn by hand. Two things follow: every piece is kept, since the largest alone loses the
  barn's walls and the wheat; and a drawn logo stands on a small pale tile, since dark ink is lost on a dark page.

![The five trial logos](2026-12-24-farm-mark-trial.png)

## Not in this

The top bar's farmhouse stays as the way into SETTINGS. The main site, the game and the companion do not take the logo.
UNIFIED & ALIGNED WILL is its own design (E-83): until it is built, the full logo opens nothing.

## Checked by

No logo: every page is the same as before. A guest or a visitor gets the logo in use and those ShowCases
keep, no other, and never the words that made one. A name that is not a
logo's, a non-admin, writing in the farm's file by hand and a discarded logo are all refused safely. The quiet logo never
covers or catches a press meant for the page, at phone and desk widths. A ShowCase keeps its logo and
its colours after the farm changes, even if nobody had opened it. A bad `mark` leaves the name and colours as they were.
The quiet logo can be seen, faintly, on a dark page and a light one.
