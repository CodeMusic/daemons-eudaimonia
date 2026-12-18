# GOALS

*Every word here is DRAFT (T-880).*

**GOALS is the CEO's page** (`/goals`): the goals you have set the MANIFOLD, in your order, and how each is coming along. When
you sign in as an admin, the site opens here. Anyone signed in can read it. Only you change it.

## A goal

- **A title**, and if you like, **why it matters**.
- **A term**: SHORT, MEDIUM or LONG.
- **Seven open at most.** To add an eighth, mark one DONE first. A goal that is done moves to the DONE list, and you can open it
  again.
- **Your order.** Move a goal up or down with its arrows. The channels read the same order.

## What a goal shows

A goal's tickets are the ones whose **Goal** field names it (PRAXIS's field 103, beside Band and Field). From them the page counts:

| | |
|---|---|
| **Progress** | how many of its tickets are closed, as a bar |
| **At work** | its tickets in progress now |
| **Velocity** | tickets closed a week, over the last two weeks |
| **Acceleration** | this week's closings less last week's: ▲ faster, ▼ slower |
| **The daemons** | a small sprite of each channel's daemon holding an open ticket of it |

Click a goal to see all of it: its tickets, open and done, and its daemons. You can change its words and term there too.

## For a channel

```sh
python3 tools/tickets.py goals --lane game                    # the goals and their progress
python3 tools/tickets.py goal T-581 G-2 --lane game          # T-581 serves G-2 (none takes it away)
python3 tools/tickets.py new --lane game --project daemons --title "..." --from "..." --goal G-2
```

A ticket can serve only an open goal. A goal that any ticket names can be marked done but not removed.

## Coming

The org chart of who is building a goal (E-131), YOURS and SHARED in the d-Suite (E-132), and a daemon's own metrics for the
CEO (E-133).
