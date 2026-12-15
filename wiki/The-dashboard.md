# THE DASHBOARD

**The work under way, drawn as the daemons doing it.** Anyone who reaches the site can open it, at `/dashboard`: the
front door has SIGN IN, REGISTER and a link here. The one thing it changes is a ticket that waits on the
user, when a signed-in admin answers it. Every word of it is a DRAFT (E-1).

**HOME** is where signing in lands: four panels (DASHBOARD, FIELDS & D-MAIL, CEREMONIES and THE DIALS) around a glowing
green circle, **PRAXIS**, which opens THE SPACES on this page (E-82, E-86).

## What it shows

- **Each project's progress**: DAEMONS, THE COMPANION, EUDAIMONIA and DAEMONS EMBODIED, closed against open, and how many tickets are at
  work.
- **THE LANES**: one tile for each lane (game, story, audio, art, app, hub, esp32, pi-zero, playground, body, docs, ops), drawn
  with **its daemon**.
  - **At work**: a session of the lane is working now (E-48), so its daemon types at a keyboard. The tile names its ticket.
  - **Getting a coffee**: it finished its turn and waits, or has been quiet for a few minutes.
  - **Away**: quiet for half an hour or more. The daemon looks out of the window.
  - **Offline**: quiet for three hours or more, or never seen. The daemon sleeps.
  - **Its modal**: AT WORK, NEXT (its ready tickets in order) and LATELY DONE.
- **WAITING ON YOU**: every ticket that needs the user's decision, or is blocked on them, drawn with the player from the
  game: the grey monkey in the hat. On a phone this panel comes first.
- **AGENTS TALKING** (E-31): how many questions wait between the lanes. One lane's daemon asks another's in the ticket
  itself, with a note that starts `Requesting Feedback From: @<lane>`, and the other answers there. A ticket whose
  newest question asks only lanes waits on them, not on you, so it stays out of WAITING ON YOU.
  - **Its modal**: ACTIVE (still waiting) or ALL. Each row is the ticket's number, linking to Redmine, then two lines:
    the question beside the asking daemon, and the answer beside the answering one.
  - **A row** opens in full, with a back arrow to the list.
  - **CONSULTS** (E-103): a daemon that is unsure asks the daemon whose lane worked there before, for up to three
    rounds, until it writes a **Settled** line. The widget counts them first ("2 daemons are consulting, 1 review
    waits"), and its bubble moves only while one is live. The chips **CONSULTS**, **REVIEWS** and **CHECK-INS** sit
    beside ACTIVE and ALL. A consult's row shows its topic, its rounds as dots and its latest turn or Settled line;
    opened, it shows **What it brought** (its ticket and commits) and **What it was shown** (the tickets and commits
    the other daemon's answer rests on), then the turns as speech bubbles, each answer marked Sure, Likely or Guess.
- **A daemon speaks** (E-29): hover a lane's daemon -- on its tile, in its modal, in its full view -- and press **▶**.
  It says what it is doing, in its own voice: on the tile one sentence ("Hi, I am ..."), in the modal a paragraph with
  what the sentence left out, in the full view a few paragraphs and the questions it has waiting on you. Its words show
  as it speaks. While it thinks the button is **STOP**; while it speaks, **HUSH**. One daemon at a time: pressing
  another while one is still preparing asks first (PROCEED or WAIT).
  - The words are thought, and the voice made, by the companion's hub, as the daemon the companion talks with: its
    persona and its voice recipe, and the house's own thinkers only. Without the hub it says the dashboard's own facts
    in a plain sentence, and with no voice its words stay up long enough to read.
  - What it is told is what the dashboard already shows. Its lane's IN MIND is told only to someone signed in.
  - Its words are kept while its lane's work stands still, so pressing ▶ again plays them at once. Anyone asking for new
    words is held to six in ten minutes.
- **THE RELEASES**: the newest five and every one after them.
  - A release opens its notes.
  - A sealed group opens the PDF that holds all of its notes.

## Nothing leaves the page

A lane, a ticket, a release or the lanes' questions open in a **modal**. **FULL VIEW ↗** opens the same thing alone in a new tab, filling it.
Those addresses can be kept and shared:

| | |
|---|---|
| `/dashboard#ticket=T-465` | one ticket: its words, its fields, its latest notes |
| `/dashboard#release=v11.411.1` | one release's notes |
| `/dashboard#releases` | every release |
| `/dashboard#lane=game` | one lane |
| `/dashboard#talk`, `/dashboard#talk=all` | the questions between the lanes: those still waiting, or every one |
| `/dashboard#talk=T-673/1` | one question and its answer |

## A lane's daemon

A lane's daemon is the avatar of its **agent account**: an agent named for the lane ([Accounts and sign-in](Accounts-and-sign-in)).

- **A lane with no account yet** is drawn as a question mark.
- **To give a lane its daemon**, an admin opens the lane and chooses **GIVE IT A DAEMON**. The agent account is made, and
  its key is shown once.
- **To change it**, choose **ANOTHER DAEMON FOR IT**.
- **ACCOUNTS** does the same.

## Where it reads from

**The tickets come from PRAXIS** (E-9), not from Redmine. The always-on replica on the house's server mirrors Redmine's
four projects into PRAXIS every two minutes, reading only; the site keeps a replica of its own and takes what it lacks
from that one every minute. Away from the always-on replica, the site shows the tickets as they stood at the last pull,
marked as old after five minutes. Until its first pull has brought them, it reads Redmine directly, as
it did before.

- **Redmine is still where they are written**, until the cut-over (E-11): a mirrored ticket is read here and changed
  there. The site reads Redmine itself only to answer what waits on you, and to follow each lane's daemon.
  The cut-over is built and rehearsed, and not yet made.
- **The key**: the site's server reads Redmine with the playground lane's key, from `~/.redmine.env` (`REDMINE_URL`,
  `REDMINE_KEY_PLAYGROUND`; or another file named by `$REDMINE_ENV`). The key is never logged and never sent to a page.
- **What a page sees** is what the TODO mirrors already publish: each ticket's id, title, status, lane, fields and notes.
  A note's author is shown as its lane, *a session*, or *a person*, and never by name.
- **The releases** come from DAEMONS' `ROM RELEASE/`, read when asked for. Only their notes are read: never a ROM.

**The whole of it, for someone using the site** -- THE SPACES, PRAXIS, ARETE, each lane's working memory and THE TRIAL
before the cut-over -- is the manual, [THE SITE](https://github.com/CodeMusic/DAEMONS/blob/main/docs/DAEMONS-eudaimonia-site-manual.pdf) (PDF, 34 pages).

**INITIATIVES** sit above a space's tickets: what a group of them is *for*, with its outcome, why it matters, how we will
know, a status, an owner and a target, numbered on their own (`HOMEI-1`). A space's modal has an INITIATIVES tab; a
ticket's page chooses the one it serves. On an initiative's form the sparkles ask the house model to make the words
clearer -- every block at once from the gold one, or one block from its own -- and you choose ORIGINAL, ENHANCED (your
edits kept) or CANCEL. In a space of your own now; in the four Redmine projects from the cut-over.

## Answering what waits on you

**A ticket that waits on you is answered in its modal.** That is one that needs your decision, or is blocked on you.
Sign in as an admin, and past the first password, and YOUR ANSWER appears under the ticket:

- **Its choices**, as buttons, when the ticket gives some; and **your own words**, as well or instead.
- **ANSWER** adds it to the ticket as a note, in the project's way of quoting you:
  `**The user's answer** (*the user, 2026-11-21, on THE DASHBOARD*): **the choice** -- your words`.
  It also moves the ticket back to **In progress**, so its lane picks it up again.
- **It still waits on me** leaves only the note, and the ticket keeps waiting.

Nobody else can answer, and nothing else on the page writes to Redmine (`src/answers.ts`).

**Whose name a note is under.** Until your own Redmine key is on the server, the note is written as *Claude sessions*, and
its words say it is yours (the user, 2026-11-21, by multiple choice). Once you add your Redmine account's API key to
`~/.redmine.env` as `REDMINE_KEY_USER=…`, every answer after that is under your own account. Restart the site after
adding it.

**How a lane gives you choices.** From DAEMONS, a lane puts the question with its choices:

```sh
python3 tools/tickets.py ask T-581 --lane game --question "Which way?" --choice "One way" --choice "The other"
```

The ticket moves to *Awaiting Feedback* and gets a note with a `Choices:` line and a list under it, which the dashboard draws
as buttons, at most eight of them. A ticket written by hand can do the same.

## For whoever runs it

| | |
|---|---|
| `GET /api/board` | the projects, the lanes (each with its daemon) and what waits on the user |
| `GET /api/ticket/<id>` | one ticket, by its id |
| `GET /api/releases` | every release, newest first |
| `GET /api/release/<name>` | one release's notes |
| `GET /release/<group>/notes.pdf` | a sealed group's notes |
| `GET /art/player.png` | the player's picture, from the companion's art |
| `POST /api/ticket/<id>/answer {text, choice?, keep?}` | an admin's answer to a ticket that waits on the user |
