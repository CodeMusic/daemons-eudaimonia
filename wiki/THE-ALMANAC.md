# THE ALMANAC, and GOALS & CAMPAIGN INITIATIVES

*Every word here is DRAFT (T-880, T-890, E-131, E-133, E-134).*

**THE ALMANAC is the game's main screen** (`/almanac`): the year, and what the MANIFOLD is building in it. When you sign in as
an admin, the site opens here. Anyone signed in can read it. Only you change it. (`/goals` still leads here.)

Its bar is [every page's](THE-TOP-BAR). The four squares at the top left open the landing page (`/home`), and the calendar at the
top left of that page brings you back. Only an admin sees the calendar.

## The ladder

| Here | Elsewhere | Holds |
|---|---|---|
| **Campaign Initiative** | epic | Quests |
| **Quest** | project | Challenges |
| **Challenge** | ticket, issue | the work |

**The four PRAXIS projects are Quests already**, each holding every ticket of its own. A smaller Quest is made with [+] on
the QUESTS tab and can take tickets from any project. Each thing is assigned from either end:

- **A Quest's Campaign**: from the Campaign's screen (add one you have, or make one), or from the Quest's own.
- **A Challenge's Quest**: from the Quest's screen (ADD EXISTING CHALLENGES, or A NEW CHALLENGE), or from the Challenge's own,
  here or on THE DASHBOARD.

A ticket is in the Quest it names, else in its project's. Put into a Quest that has a Campaign, it serves that Campaign.

## The year

The year is a window of four panes, one for each **Quarterly-Harvest** (quarter). Each pane holds its two **Revolutions**,
and each Revolution its three cycles, so the year shows eight. They are the real ones, with their dates: a Revolution sits
in the half of the quarter where its middle falls. A **LATENT** cycle is marked ✦ where it falls.

The months are coloured in one scale through the year: January red, February red into orange, March orange, April orange
into yellow, May yellow, June green, July green into blue, August blue, September blue into indigo, October indigo,
November indigo into purple, December purple. A dotted path runs from Revolution to Revolution. ‹ and › change the year.

### What is marked on it

Every Challenge with a cycle, or in a Revolution's backlog, is counted on the map: done/all. Click a count for the list.
**+n planned**, dashed, is what REFINEMENT has chosen and PRAXIS does not have yet; only you see it.

### Placing work

Drag from the list beside the year, or choose from a thing's own screen:

| Drag | Onto | It becomes |
|---|---|---|
| a Campaign | a Revolution (a small one, a cycle) | placed there |
| a Quest | a Revolution | placed there |
| a Challenge | a cycle | in that cycle's **Cycle Backlog** |
| a Challenge | a Revolution, outside its cycles | in its **Revolution Backlog** |

Drag it back to the list to take it off; a Challenge asks first, then goes to the Backlog. **The cycle running now asks
first**: CYCLE BACKLOG, or READY NOW, which hands it to its channel at once (it needs one). Work in hand keeps its status.

Placing a Challenge changes the real ticket. If REFINEMENT still has it open, your pick there changes with it.

## GOALS & CAMPAIGN INITIATIVES

Beside the year, in three tabs: CAMPAIGNS, QUESTS and CHALLENGES, and for an admin a fourth, [DAEMONS](#one-daemon-at-a-time-e-133). A **Campaign** (initiative) is the largest piece of work: why the MANIFOLD is moving. **Its goal** is what
is true when it is done. [+] adds one: a title, its goal, a **term** (SHORT, MEDIUM or LONG) and a **size**:

| Size | Means | On the year it covers |
|---|---|---|
| ◆ **LARGE** | more than a Revolution | a whole Quarterly-Harvest (3 cycles of work in each of its Revolutions) |
| ● **MEDIUM** | about a Revolution | one Revolution (3 cycles of work) |
| ▪ **SMALL** | less than a Revolution | one cycle (1) |

Seven open at most, in your order (↑ ↓). A Campaign not yet placed is **in superposition**: it shimmers in the list until
you set it. **Drag it onto the year** to set it, onto a cycle for a small one. Drag it back to the list to take it off.
Its detail has PLACE IT too.

**How much fits.** The machines connected decide how many channels can run, so how much a Revolution can hold: 3 cycles of
work for each machine, and half as much again at most, since sizes are estimates. A Revolution past the first is
marked; past the second is refused.

## What a Campaign shows

The Challenges (tickets) of its Quests serve it, and so does any that names it in its **Goal** field (PRAXIS's field 103,
beside Band and Field; a ticket's own Goal comes before its Quest's). From them: how many are done, how many at work, **TEMPO** (throughput: closed a week, over two weeks) and **ACCELERANDO**
(acceleration: this week against last; **RITARDANDO** when it slows), and the daemon of each channel holding an open one.
Click a Campaign for all of it.

### Who is building it (E-131)

**WHO IS BUILDING IT**, on a Campaign's screen or a Quest's, opens a chart over the page. The whole MANIFOLD is always there,
in the same places: each band with its Navigator (you, until a daemon has the place), each Field with its Conductor, and the band's workers. Those with a
Challenge in this Campaign are lit; the rest are dimmed.

- **The lights** are its open Challenges, each resting where it is: with a daemon, in a Field, in a band, or under the form
  when no band has it yet. A filled, pulsing one is at work; a ring is waiting. Past twelve in one place, the rest are a number.
- **The form** at the top begins as an outline, each Campaign's its own shape. Each finished Challenge is a piece of it, in
  the colour of the Field that made it (grey: no Field), and it is whole only when every Challenge is done. Past 90
  Challenges, a piece stands for more than one.
- **It is read again each minute.** A Challenge finished meanwhile rises into the form while you watch. With reduced motion
  set on your machine, nothing moves.

Click anyone for its part, beside the chart: what is at work, waiting and done, each opening its Challenge, and a daemon's own
page. A Field, a band or the form adds up everything under it. Anyone signed in can open it (`GET /api/form?of=G-1`).

## One daemon at a time (E-133)

**DAEMONS**, the fourth tab, is an admin's alone, since D-Mail is in it. It lists the daemons by Field. Click one for its card:

- **THE CAMPAIGNS IT SERVES**: how many of its Challenges serve each Campaign, what share of its own work that is, and how many
  serve none. ITS CHALLENGES lists them all.
- **ITS PACE**: [RESONANCE](RESONANCE)'s numbers for it, this cycle (*so far*, while it runs) beside the last. They are counted
  once each working day.

| Number | Counts |
|---|---|
| **PHRASE** | finished in the cycle (throughput) |
| **SUSTAIN** | median, claimed to closed (cycle time) |
| **CHORD** | held at once (work in progress), with the dial it should stay within |
| **ECHOES** | closed, then opened again (rework) |
| **RESPONSE** | median wait for a review |
| **RESTS** | waiting on someone (blocked) |

- **WHAT IT HAS SHARED**: its docs, sheets, decks and files, each with the Field, band or daemon it went to. What it has shared
  with no one is only a number.
- **FIELDS**: your own conversations with it. Another person's are theirs, and are not shown.
- **ITS D-MAIL**: the subject of each letter it wrote or was sent, newest first; one sent to several daemons is one line. The
  words, and any person's address, stay in D-MAIL. A letter still waiting for the week's cap is not here yet.

**No daemon is set beside another, and none is scored or ranked.** Read a card as a question to ask that daemon, not a grade.

## For a channel

```sh
python3 tools/tickets.py goals --lane game                    # the Campaigns and their progress
python3 tools/tickets.py goal T-581 G-2 --lane game          # T-581 serves G-2 (none takes it away)
python3 tools/tickets.py new --lane game --project daemons --title "..." --from "..." --goal G-2
```
