# THE ALMANAC, and GOALS & CAMPAIGNS

*Every word here is DRAFT (T-880, T-890).*

**THE ALMANAC is the game's main screen** (`/almanac`): the year, and what the MANIFOLD is building in it. When you sign in as
an admin, the site opens here. Anyone signed in can read it. Only you change it. (`/goals` still leads here.)

## The year

The year is a window of four panes, one for each **Quarterly-Harvest** (quarter). Each pane holds its two **Revolutions**,
and each Revolution its three cycles, so the year shows eight. They are the real ones, with their dates: a Revolution sits
in the half of the quarter where its middle falls. A **LATENT** cycle is marked ✦ where it falls.

The months are coloured in one scale through the year: January red, February red into orange, March orange, April orange
into yellow, May yellow, June green, July green into blue, August blue, September blue into indigo, October indigo,
November indigo into purple, December purple. A dotted path runs from Revolution to Revolution. ‹ and › change the year.

## GOALS & CAMPAIGNS

Beside the year. A **Campaign** (initiative) is the largest piece of work: why the MANIFOLD is moving. **Its goal** is what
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

The Challenges (tickets) that serve it name it in their **Goal** field (PRAXIS's field 103, beside Band and Field). From
them: how many are done, how many at work, **TEMPO** (throughput: closed a week, over two weeks) and **ACCELERANDO**
(acceleration: this week against last; **RITARDANDO** when it slows), and the daemon of each channel holding an open one.
Click a Campaign for all of it.

## For a channel

```sh
python3 tools/tickets.py goals --lane game                    # the Campaigns and their progress
python3 tools/tickets.py goal T-581 G-2 --lane game          # T-581 serves G-2 (none takes it away)
python3 tools/tickets.py new --lane game --project daemons --title "..." --from "..." --goal G-2
```

## Coming

Quests on Revolutions and Challenges on cycles (the FRM v2 design, T-892), the org chart of who is building a Campaign
(E-131), YOURS and SHARED in the d-Suite (E-132), and a daemon's own metrics (E-133).
