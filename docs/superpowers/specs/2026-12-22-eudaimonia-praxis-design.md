# EUDAIMONIA PRAXIS: the front door (E-160)

DRAFT wording throughout. Worked out on 22 December 2026 by two sessions from one message of the user's, who asked them to
question each other until both understood it, and then to build it.

## The idea

A thought is code. The tune it forms is the feeling, and the pair is the first percept. Every larger percept is made of
earlier pairs, and each pair is a feedback loop in motion. A loop that keeps going looks like a thing: a barn is a song
nobody has stopped singing, and it lasts while someone still carries the note.

So one thing has two views. The **farm** is its run-time: crops, a barn, people and daemons. The **song** is its
developer's view: roots of string, notes and binary. Nobody sees both at once, being part of it. They see each in turn,
and looking is taking part.

**For whom.** A stranger, who feels what this is before understanding it, and then lets themselves in.

## Decided by the user

| | |
|---|---|
| The story | It follows **one idea** from planting to harvest (over a zoom out from one note, or a day on the farm) |
| What the idea is | A seed on a real farm. The music is its first percept, not the whole of it; anything can be grown |
| The colours | 7 pure notes and 5 blends, on a piano named THE MANIFOLD with a barn beside its name |
| The hint | The notes write **guest** and **guest** on the sign-in in green binary; the password turns to five stars; both fade |

## Ways considered

1. **Turning the soil** (chosen by the two sessions). A panel hinges at its horizon: farm above, song below, one lit at a time.
2. Farm and song side by side. Easier to compare, but it shows both at once, which is the thing that can't be done.
3. A film. No turning, so the reader takes no part.

## The path

1. **The button** (daemons-site). Under the hero's three, as wide as them: green binary becomes coloured notes and builds it.
2. **The story** (daemons-site, `/eudaimonia-praxis/`). Each panel leaves its key, in the order the days bring them:
   C CONTRIBUTORS, E FIELDS, G NAVIGATORS, A STAKEHOLDERS, G# HARVEST MAP, D CONDUCTORS, C# 1:1s, D# SYNCUPS,
   F# PARALLAX, F BANDS, B THE FRM, A# UNIFIED & ALIGNED WILL. Then C again, an octave up: the seed kept.
3. **The piano** (daemons-site). Each key opens a public explanation. PRAXIS is the sheet music, and THE DASHBOARD its link.
   The piano, the barn and the name lead to `https://eudaimonia.daemons.codemusic.ca/?from=manifold`.
4. **The arrival** (here). The hint, below.

The tune is C4 E4 G4 A4 G4, F4 D4 B4, and stops there, unfinished, until the harvest gives C5. The hint is its first five.
The colours are DAEMONS' `tools/gensongs.py` NOTE_COLOURS; a black key blends its two neighbours.

**Say who is speaking.** The FRM book asks that a reader always know a daemon from a person, so the daemons in it say so.

## The arrival

- `web/arrival_model.js` says what is where at a given moment, `web/arrival.js` draws it, and `web/front.js` starts it.
- It plays only when all of these hold: the address says `?from=manifold`; nobody is signed in; GUEST ACCESS is on; and its
  password is still the first one. `/api/me` tells a visitor the last two as `guestDoor`. It never points at a shut door.
- It is a picture over the page. Nothing is typed into the fields, nothing is sent, and a click, a key or a filled field ends it.
- With reduced motion the words appear and go, with no flight or flicker. A screen reader is told the hint in a sentence.

## Anti-goals

A failure even if it works: the sign-in is harder to use for anyone; a password manager is confused; the story needs sound,
a mouse or a turned panel to make sense; anything personal, or anything the game asks a player to work out, is told.

## Later, each designed on its own

E-161 what a guest sees, E-162 the farm's brand mark, and E-83 the company-wide meeting. E-161 waits on a ruling: whether
*shared with everyone* reaches a guest, whose password is public.
