# THE d-SUITE

**Every DAEMONS app and site, one click away from any of them.** The hexagon in the corner of every page opens THE
d-SUITE as THE HIVE: each app a hexagon cell, with PRAXIS's orb glowing in the cell at its heart. Every word of it is a DRAFT.

## What is in it

- **THE GAME** and **THE LIBRARY**, on the front door, for anyone;
- **EUDAIMONIA** (this site's HOME), for anyone, past the sign-in;
- **[THEORIA](THEORIA)**, the training show, for anyone;
- **PRAXIS**, the orb: every ticket, in its spaces;
- **MANIFOLD WORKSPACE** and **COMMS** (the Fields and D-MAIL), for the signed in;
- **DAEBOOK** and **CALLOW SCHOOL**, marked SOON until they open;
- **THE BLOG** and **HELP**, below the grid.

## Who sees what

A visitor sees every app. One that is for the signed in shows a lock, and leads to the sign-in. Signed in, it opens.

## Where the list is kept

One file, `web/apps.json` in this repository, is the list every launcher draws from. The front door's copy is made from it
by `tools/build_data.py`, so adding an app is one row, in one place.
