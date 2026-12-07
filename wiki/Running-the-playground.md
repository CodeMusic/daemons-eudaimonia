# Running the playground

## What it needs

- **DAEMONS beside it**: `~/Projects/DAEMONS` and `~/Projects/daemons-eudaimonia`, as DAEMONS' `setup.sh` arranges
  (it links this repository in as `DAEMONS/eudaimonia`). The ROMs are read from DAEMONS' `ROM RELEASE/`, so a release
  must have been built on this machine.
- **Python 3.8 or newer**, nothing to install, for the playground itself.
- **For the COMPANION tab**: daemons-companion beside DAEMONS (linked as `DAEMONS/companion`), `npm install` once in its
  `server/` and its `app/`, and Node 24. Without it the game still plays.

## Start it

```bash
./bindEudaimonia.sh
```

Then open `http://localhost:4740/`, or the tailnet address it prints to play from a phone. Nothing else needs to be
running. The same command starts EUDAIMONIA beside it on port 4741 ([Accounts and sign-in](Accounts-and-sign-in)),
when Node 22.18 or newer is there; without it the playground runs alone. EUDAIMONIA's [easter egg](The-easter-egg) plays
its carts in this playground's page.

| | |
|---|---|
| `./bindEudaimonia.sh --build` | DAEMONS' own `engineGba` build instead of the latest release, to try a change before it is released |
| `./bindEudaimonia.sh --port 8000` | another port for the playground |
| `./bindEudaimonia.sh playground` | the playground alone, with any of the options here |
| `./bindEudaimonia.sh --companion URL` | the COMPANION tab's site from somewhere else -- `http://localhost:8081/` is the Expo dev server's, to work on the companion and see each change at once |
| `./bindEudaimonia.sh --no-companion` | no companion of the playground's own |
| `./bindEudaimonia.sh --companion-port 4731` | the first of the four companions' ports |
| `./bindEudaimonia.sh always` | keep both running: a login agent starts them at login and again if they stop, their output in `data/playground.log` (it does not keep the Mac awake) |
| `./bindEudaimonia.sh never` | stop doing that |
| `DAEMONS_ROOT=/path/to/DAEMONS` | DAEMONS somewhere other than beside this repository |
| `COMPANION_ROOT=/path/to/daemons-companion` | the companion somewhere other than `DAEMONS/companion` |

## Who it answers

**Only this machine, a private network and the tailnet.** Anything else is refused before a byte is read. Keep it that
way: the ROMs run Nintendo's engine, and the playground exists to show the game to people on your own network.

## The game in play, on the hub

While a game runs, the playground tells the household's hub about it (C-494), and THE ENGINE ROOM lists it among the
games in play, from THE PLAYGROUND. Every five seconds it sends a heartbeat, with the save whenever it has changed. The
hub reads the save the way the trainer card does, and keeps it nowhere. The screen goes every half minute, and a
goodbye when the page is left.

- **The page never holds the hub's key.** It sends to the playground's own server, which adds the key its machine
  keeps: `DAEMONS_HUB_URL` and `DAEMONS_HUB_KEY` in its environment, or else in `$PLAYGROUND_HUB_ENV`,
  `~/.eudaimonia-site.env` or `~/.redmine.env`.
- **With no key, nothing is reported.** `--no-inplay` turns it off.
- **When the hub asks a game to end, it only stops reporting.** The game goes on being played.

## THE WIRE, in the page

In the game, THE WIRE lets a person in a town answer in words of their own, when something outside the cartridge is
listening. In the playground the page is what listens (E-22), as a script does in mGBA on a Mac. It finds the game's
memory inside the emulator, keeps the game's handshake, and when the game asks for a line it asks the household's hub,
whose mind writes the line and whose checker wraps it to the message box. The person then says it.

- **Only with THE WIRE turned on in the game.** With it off the game never asks, and everyone says their written lines.
- **Never a silence.** If the hub is away, slow, or its line is refused, the person says the line written for them.
  After a line could not be had, the page stops listening for a minute, so nobody waits on a hub that is not there.
- **The same hub and the same key as above**, added by the playground's server and never held by the page. With no key
  there is no host. `--no-wire` turns it off.
- **Not from away.** A game opened by the playground's public name has no host.
- **One line at a time.** The hub's mind is one small machine.

## Its files

`data/` is ignored by git and is this machine's alone: the saves the browser posts (`data/saves/`), the companions'
databases (`data/companions/`), the export of the companion's site (`data/companion-site/`), the commit it was made from
(`data/companion-src/`) and its log (`data/companion-site.log`), and each
companion's own log (`data/companions/<build>/server.log`).
