# The company's SETTINGS (E-137, part 4)

DRAFT wording throughout. **Approved by the user 2026-12-21**, from a clickable mock-up, with these answers: build it as
shown; other harnesses are *set up and tested now*, the part that lets them do a channel's work is its own ticket; no
picture of Ty until there is one the user likes.

One window for the whole company. It opens over whatever page you are on, from the company's icon in the top bar, at the
tab you pressed. It takes the place of THE COMPANY's one long page (E-59, E-88, E-95, E-120, E-121).

## The window

```
THE FARMERY MANIFOLD · SETTINGS                                          ?  ✕
FARMERY   WORKING HOURS   BANDS   HARNESSES   REPORTING
THE FARMERY MANIFOLD (you) → Band: Engineering → Field: Worlds → Channel: BOOTROM
```

- With no name kept, the head reads YOUR COMPANY SETTINGS.
- The tabs are the fly-out's own list (`web/bar_model.js`), so the two cannot differ.
- Each page saves whole, with SAVE. Leaving it changed, by ✕, Escape, a tab or a crumb, asks SAVE, DON'T SAVE or GO BACK.
  Adding, removing, drawing and testing act at once.
- Every question is the site's own dialog (`web/ask.js`), never the browser's.

## What exists today, and is reused

| Part | Today | New |
|---|---|---|
| Bands, Fields, channels | `src/company.ts`, `fields.json` | places in each, common bands, retiring a channel |
| Conductors | the company log's ROLE, one to a Field | as many as the Field has places; TEMP |
| Navigators | the first admin, for everything | a daemon in a band's place, by the same ROLE |
| Hours, caps, wakes, FERMATA | `src/hours.ts`, the company's | a channel's own, where it has them |
| Who reports to whom | `reporting.json` and `lines()` | a channel's own choice among several Conductors |
| Harnesses | `providers`: a name, an address, a model | a kind, a symbol, a key kept apart, a test |
| Your face | a daemon (`account.avatar`) | a character, drawn or stock (`account.picture`) |

## Data

- **`fields.json` stays version 2**, with more in it, so an older copy of the site still reads it: a band's `navigators`
  and a Field's `conductors` (how many places, 1 at least); `retired` channels, each with the Field it left; `nicknames` by
  daemon; a channel's `hours`, `fermata`, `limit`, `reports` and `temp`; a harness's `kind` and `icon`.
- **Who holds a place** is a ROLE in the company log, as a Conductor is now, with `temp` and (a Navigator) `band`. It
  names the daemon. A daemon with no channel can hold a place; what needs a channel's key then falls to the user, as it
  does today in a Field with no Conductor.
- **`farm.json`**: the farm's name, what it is for, where, since when, and its colours. The site ends `style.css` and
  `bar.css` with the colours, so every page takes them.
- **An account** keeps `first` and `last` (its own person and the admins see them) and `picture`.
- **Characters** are PNGs in a folder beside the accounts, each with the words that made it. A drawing is one small sheet
  cut into views, and you choose which view is your face.
- **Harness keys** are in a file of their own outside the site's data and its backups, readable by the site alone. The
  site says only that a key is kept. A harness whose address moves to another host loses its key, so a key is never sent
  anywhere but where it was meant for.

## Rules

- **A daemon Navigator** follows `FRM/COMPANY.md`: 1:1s and letters for its band, and no approval until a rung is granted.
  Merges stay the user's. A band with none is navigated by the user.
- **Several Conductors**: any of them signs for the Field. A channel with no preference reports to whichever has fewest.
- **TEMP**: works and is recorded; no pay, days off, reviews or nickname. It lapses when another daemon takes the place.
- **Removing a channel retires it**: its open tickets go back up to its Field, it is woken no more, its history stays,
  and it can come back. Removing a band or a Field that holds anything says what is at work and asks for that to move first.
- **A planned channel** works once it has a PRAXIS user and key, which are given outside this window.
- **A channel's own limit** is a percent of the plan's week, a percent of the credits, or wakes a day. The company's still
  hold above it. Claude does not say how much one channel used, so a percent reads the whole plan.
- **A linked session** keeps THE METRONOME from waking a second one beside it.
- **Only a harness that runs is woken.** The others can be chosen, and the page says why they are not. (E-152 brought the runner: `2026-12-21-harness-runner-design.md`.)

## Built in this order

1. The window, tabs, dialogs, WORKING HOURS and REPORTING (E-143, E-146, E-151). 2. FARMERY (E-144). 3. YOUR CHARACTER
(E-145). 4. The daemon picker, bands and Fields (E-148, E-147). 5. Channels (E-149). 6. Harnesses (E-150). 7. THE
METRONOME reads each channel's hours, FERMATA and limit (DAEMONS `tools/metronome.py`, with E-149).

Each is tested on a copy, and the site's data is backed up before it goes live.
