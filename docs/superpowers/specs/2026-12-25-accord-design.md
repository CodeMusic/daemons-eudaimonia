# THE ACCORD (E-168)

**Approved by the user, 2026-12-25.** The name and every word a reader sees are DRAFT.

Hear it: [2026-12-25-accord-sketch.mp3](2026-12-25-accord-sketch.mp3), 36 seconds, a rough sketch and not the final sound. In order: everyone
agreed; Companions doubts, then settles; all three doubt, then settle one by one; the same chord growing from planted to
flowered; four meetings played as a tune.

## What it is for

UNIFIED & ALIGNED WILL (E-83) ends in words and a seed. The company should also be able to **hear** whether it agrees. Each Field has a
note. What it promised, and whether it still doubts, decide what its note does. An *accord* is both an agreement and a chord.

It isn't called THE CHORD because CHORD already means work in progress on RESONANCE. RESONANCE is not changed.

## The notes

| Field | Note | With an open doubt | Colour |
|---|---|---|---|
| Worlds | C | D | red, `#B8443E` |
| Companions | E | F | yellow, `#CFAE34` |
| Platform | G | A | blue, `#3474B0` |

Together they are C major. The colours are THE MANIFOLD's for the same notes (`web/arrival_model.js`).

- **A Field keeps its note for good.** Notes go out in the order Fields first came to a meeting, reading every meeting from the oldest,
  and one that has been given is never given to another. So it is worked out from the record each time: nothing new is stored, old
  meetings have their notes already, and a Field that misses a meeting has its own again when it comes back.
- In order they are middle C, E, G, then the same three an octave up, then another octave; after nine they begin again. Any number
  of Fields still makes C major.
- The site gives a new Field the id of the newest one if that was removed. It then has that one's note too, which does no harm.

## What each Field's note does

| The Field | What is heard |
|---|---|
| Promised, no open doubt | Its own note |
| Any doubt of its own still open | One step higher, so the chord leans |
| No promise accepted, no open doubt | Silence |

- **A doubt is heard even from a Field that promised nothing.** Otherwise the one Field nobody heard would be the one that didn't
  agree. Once it is settled, that Field is silent again.
- **Settling is heard.** When the CEO settles the last of a Field's doubts, the chord plays leaning and then moves to its new shape.
- A doubt belongs to its own meeting. One settled a year later mends that year's chord, not this one's.
- **Not being asked is not agreeing.** A Field that promised but hasn't been asked for doubts sounds the same, and the words say it
  hasn't been asked. "Agrees" is written only of a Field that promised, was asked, and has no doubt open.
- Some leaning chords sound calm by themselves: with Companions and Platform both doubting it is F major. So the chord always plays
  one note at a time from the lowest and then together, a leaning note trembles slightly, and **words always say what it is**:
  *"Worlds and Platform agree. Companions still has a doubt."*

## It grows with the seed

Each Field's note has the seed's five stages, counted the same way (`growth` in `src/will.ts`) from that Field's own promised tickets.

| Stage | The note |
|---|---|
| Planted, or no tickets to count | A soft hum |
| Begun, under way, nearly there | Louder and brighter each time |
| All finished | Full, and rings on |

When the whole seed flowers and nothing leans, one more note joins at the end: the C above the highest note sounding. A finished Field with an open doubt is full, and still leans.

**Harvesting keeps each Field's stage** beside the totals already kept, so an old chord never changes when a ticket moves later. The
totals alone can't give it back. For a meeting harvested before this, every Field uses the whole seed's stage.

## Where it is heard

| Place | What |
|---|---|
| The meeting | A row of the notes, and **HEAR IT**, from when the will is said |
| Settling a doubt | The chord comes home, for the person who settled it |
| PLANT THE SEED | The accord plays once, for the person who planted it. This is how the meeting ends |
| OUR WILL and HOME | **HEAR IT** beside the seed |
| KEPT | **HEAR IT** on each, and **PLAY THE YEAR** |

**PLAY THE YEAR** plays the meetings planted in the last twelve months, oldest first and the growing one last, about a second and a
half each, lighting each as it sounds. It shows when there are two or more. Pressing it again stops it.

```
 THE ACCORD                      [ HEAR IT ]  [ SOUND ON ]
  ● C  Worlds       promised, begun
  ◐ F  Companions   one doubt open, so it leans
  ● G  Platform     promised, not asked yet
 Worlds agrees. Companions still has a doubt. Platform hasn't been asked.
```

## Rules

- **Nothing sounds on its own.** Every sound follows a press by the person hearing it. Nobody else's page makes a sound.
- **SOUND ON / SOUND OFF** beside HEAR IT, remembered in that browser. Off stops it at once.
- Leaving the page or hiding the tab stops it, and so does pressing SPEAK, so the microphone never hears it. It waits for no daemon's voice: a voice
  starting stops it.
- **Never by sound or colour alone.** The words and letters carry all of it. Nothing flashes, and reduced motion is respected.
- **It judges nobody.** It never says a chord is bad, compares Fields or gives a score. Leaning is honest, not wrong.
- **Guests** hear only an opened will, and always the same plain C E G, grown by the whole seed's stage, which they are sent already.
  It has no Field names, no leaning and no gaps, and its words are *"The will, as a chord. It grows as the promised work is
  finished."* So it can't show that a Field doubts, promised nothing, or has something kept back, and **the site sends a guest nothing new**.
  They have HEAR IT and not PLAY THE YEAR.
- For members, the site works out the notes and sends them. The page only plays what it is sent.
- If the tickets can't be read, every growing note is a soft hum and the words say the growth can't be counted just now.
- A browser that can't play it still shows the notes and the words.
- It adds no power: nothing here changes a promise, a doubt or a ticket.

## Ways to make the sound

| | | Trade-off |
|---|---|---|
| A. **The browser makes it** (recommended) | Built from pure tones as it plays | Any chord, at any stage, with no files. It sounds like a soft organ, not a real instrument |
| B. Recorded notes | A few real notes, played together | Warmer, but every note needs recordings at five stages |
| C. Recorded chords | One file for each chord | The best sound, but far too many combinations once Fields are added |

**A**, with one small file that only knows how to play notes. If the user wants a warmer sound later, B can replace that file alone.

## How it is built

Two pull requests, each useful alone:

1. **THE ACCORD**: the notes, leaning, settling, planting, HEAR IT in the meeting, OUR WILL and KEPT, the words, and guests. Every note is played
   at one middle fullness.
2. **IT GROWS**: each Field's stage, kept at harvest; HEAR IT on HOME; the last high note; PLAY THE YEAR.

## Not in this

- A note for each of the twelve channels. All of them at once would clash, so it would need a design of its own.
- Sound on RESONANCE or THEORIA, background music, or choosing a Field's note by hand.

## Left to whoever builds it

The exact tone and trembling, how loud each stage is, the length of the fades (none may click), and where the row sits on a narrow screen.

## How we will know it works

- Three promises and no doubts give C E G. A doubt from Companions gives C F G. Settling it gives C E G again.
- A Field with neither a promise nor a doubt is silent. One with only a doubt is heard leaning.
- Renaming, adding or removing a Field changes no other Field's note, nor does missing a meeting.
- A Field that wasn't asked for doubts is never said to agree.
- An old record without stages still opens and plays, and is not rewritten just by being read.
- Moving a ticket after the harvest changes no kept chord.
- What a guest is sent is exactly what it was before this, checked on the reply itself.
- Nothing plays when a page opens, when someone else plants or settles, or when the sound is off.
- On a phone it plays from the first press, and it fits 375 wide.
- **The user has listened**, and says that it is pleasant and that leaning is easy to tell from agreeing.
