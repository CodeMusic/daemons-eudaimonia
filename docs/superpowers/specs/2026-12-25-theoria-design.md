# THEORIA: the training show (E-171)

DRAFT wording throughout. Episodes one to four are built, with their voices, their quizzes and the ways in to them; the rest of season one is not. Their scripts are beside this:
[The life of a ticket](2026-12-25-theoria-the-life-of-a-ticket.md), [Round the table](2026-12-25-theoria-round-the-table.md),
[The Monday before](2026-12-25-theoria-the-monday-before.md) and [Say it to a daemon](2026-12-25-theoria-say-it-to-a-daemon.md).

## The idea

HELP answers *where is it?* THEORIA answers *how does it go?* You watch the daemons act out one piece of the work, start to
finish. Two or three times the show stops and the next move is yours. By the end you have done it once, on a farm that
isn't real, before you do it on the one that is.

**The name.** Aristotle's word for watching and understanding, a relative of *theatre*, and the partner of *praxis*, doing.
You watch in THEORIA, then you do in PRAXIS. Said *thay-oh-REE-ah*.

**For whom.** First the user, who asked for it. Then anyone who joins the company, and a guest who wants to know what they
are looking at. It must make sense to someone who has never opened the site.

## Asked for, and approved

The user's words (25 December 2026): training beyond the **?**, gamified, *"like it would all be staged"*, going through the
workflows you want to be trained on; it *"feels like a tv-show about the topic"*, *"where you are mostly watching and learning
but also participate"*; modules *"we'd build over time"*. Then approved: the name, the shape below, and this first episode.

| | |
|---|---|
| An episode | 5 to 8 minutes, one workflow, acted by the daemons in their own voices, with a small plot and something going wrong |
| Your part | Two or three moves. A wrong one plays out, then you try again |
| The stage | Pages that look like the site's, on a made-up farm. Nothing touches a real ticket |
| The end | A short quiz and a CALLOW SCHOOL certificate |
| The shelf | Episodes group into seasons. The **?** offers the one for the page you are on |

## Goals

1. After an episode, a person who may do that workflow can do it on the real site without asking, and anyone else can say what
   happens in it and who it waits for. On the stage, everyone plays the farm's owner.
2. A new episode is a script, its voices and at most one new set. It is not a new program.
3. When the site changes, an episode that has gone out of date says so before anyone watches it.

## Non-goals

- A builder for making episodes on the site. They are files, written in a session.
- Tours over your real pages, and video of them.
- Points, streaks, leaderboards, reminders, or training anybody is made to take.
- A live model during an episode. Every line is written, checked and recorded beforehand.

## Anti-goals

A failure even if it works: it feels like compliance training; a move can only be passed by guessing what the author meant;
it shows a button the site doesn't have; anything on the stage could change, or be mistaken for, the real record.

## Ways considered

1. **Sets: small drawings of the pages, in the site's own styles** (chosen). Each set draws only what its scene needs, from
   the episode's file. Quick, safe by construction, and easy to read on a phone. Its cost is drift, met by *Truths* below.
2. The real pages, in a frame, over a pretend company. Never drifts in its looks. But it needs a second server's worth of
   made-up data behind every page, the pages refuse to be framed on purpose, and real write buttons would sit one mistake
   away from the real record.
3. Recorded video. Cheapest to make once, stale the day a page changes, and nobody can take part in it.

The user approved the stage; choosing sets to make it is the author's call.

## An episode

A folder, `theoria/<id>/`, holding `episode.json` and one MP3 a clip. The JSON:

```jsonc
{ "id": "the-life-of-a-ticket", "season": 1, "number": 1, "title": "The life of a ticket", "minutes": 5,
  "line": "One idea, from the moment you have it to the day it is shown.",
  "helps": ["praxis", "refinement", "gameplan", "dashboard", "ready", "showcases"],   // help_pages.js keys that offer it
  "cast": { "orpheus": { "lane": "story", "name": "ORPHEUS", "sprite": 0, "part": "the storyteller" } },
  "scenes": [ { "id": "...", "title": "...", "set": "refinement", "state": { }, "beats": [ ], "truths": [ ] } ],
  "quiz": { "draw": 5, "questions": [ { "id": "q1", "text": "...", "choices": ["...", "..."], "answer": 1, "why": "...", "scene": "..." } ] } }
```

A scene is a set, its opening state, and **beats**, played in order:

| Beat | What it does |
|---|---|
| `say` | One clip: lines by one or more of the cast, `{ speaker, text, start, end }` as a SyncUp's are, and its MP3 |
| `show` | A change to the set's state: a ticket moves, a row appears, a daemon walks in |
| `move` | Stops for you. A prompt, the `spots` you may press, which are `right`, and what each wrong one plays |

A beat may ask what was chosen (`"when": { "zero": "hide" }`) and who made a move (`"by": { "zero": "you" }`, or `"farm"` for one that was
skipped); if either is not so, its `else` beats play instead. So the show never credits you with what you passed over.

**A move.** Its prompt says what you want, never which button. Every spot is a real control on that page.
- **Right**: its `then` beats play and the show goes on. More than one spot may be right, and each may set a **choice**
  (`"zero": "sold-out"`) that later beats read, so the ending shows what you decided.
- **Wrong**: its `then` beats play the consequence, the set goes back to how it stood at the move, and you try again.
- After two wrong tries, or at any time by pressing **SHOW ME**, the right spot is lit. It still waits for your press.
- Nothing is timed, and wrong tries are neither counted nor kept.

## The stage

**The page**, `/theoria`: the seasons and their episodes, each a card with its title, its line, its length and its cast.
A finished one shows its certificate; an unwritten one says **COMING**, and has no link.
**An episode** opens at `/theoria#<id>`: the set in the middle, the cast along its foot with the speaker lit, the words
beneath, then **PLAY / PAUSE**, **BACK A SCENE**, **NEXT LINE**, **NEXT SCENE** and the scenes as dots. NEXT SCENE may skip a move: this is
a show, and nobody is held in it.

**It says it is a stage.** A strip above every set reads **ON STAGE · HALF ACRE, A MADE-UP FARM**. Its tickets are numbered
`HA-`, a prefix `src/spaces.ts` will refuse to a real space from now on (nothing stops one today), and nothing on a set links to the real site. The way there comes at the end.

**The end card**: what you did, in three lines; your certificate or the quiz; and **NOW DO IT FOR REAL**, which links to the
real pages that person may open.

**Sets**, one function each in `web/theoria_sets.js`, `(state, press) => element`, drawn with the site's own classes and
colours. Episode one needs seven: `farm` (the shop's counter), `backlog`, `refinement`, `gameplan`, `board` (a ticket and
where it stands), `dashboard` (four of its parts) and `ready`. The ShowCase at the end is
`farm` again, and `ready` also draws GitHub's page with its one button, because that is where the merging is done. Episode two adds one, `table`: a SyncUp's seats, its hands and your question. Episode three adds two: `plan`, GAMEPLAN for one Field, filled by the same
rule as the real page, and `fair`, the village fair as good as the cycle before it. Episode four adds four: `patch`, a lettuce patch and its
scarecrows, and `comm`, `letters` and `call`: FIELDS, D-MAIL and a 1:1.

**Voices.** Each clip is recorded beforehand, once the user has said the words are right. Every member of the cast has one
sample, `theoria/voices/<speaker>.mp3`, designed once from that daemon's own recipe, and every line is spoken from it, so a
voice stays the same through an episode and from one episode to the next (DAEMONS `tools/theoria.py`). A clip is named by who
says it and what is said, so a line whose words change is shown and not heard until it is recorded again. The episode's
`narrator` says each move's prompt. With no clip, or no sound allowed, the words play alone at a speaking pace, as a SyncUp does.

**It plays like a television show.** PLAY at the start raises the titles over the stage, with the theme and the cast. Each new
scene has a card of its own and a sting. A beat may have a `sound`: a stamp, a bell, a gate. **The laughing audience is the
hens**, a beat of its own after a joke. Whoever is speaking moves. A press answers with a chord, or with a hen. The end has its
tune and its credits. All of it is made by the same tool from numbers alone, so nothing in it is anybody else's recording.
SOUND ON is a button beside ALL EPISODES, on until you say otherwise and remembered on that device; with it off, the beats that
are only a sound take no time.

**For everyone.** The words are always on screen. The whole show works by keyboard: Space plays and pauses outside a
control, and focus moves to the stage, named by the prompt, when a move opens, so Tab goes on to the choices. A screen reader hears each line once. With reduced motion things change place
without travelling. At 375 pixels wide nothing scrolls sideways.

## Quiz and certificate

Five questions drawn from the episode's eight, shown one at a time, handed in together and marked by code. **80 passes** (four of five), as everywhere in
CALLOW SCHOOL. Each answer then says why, naming the scene to watch again. You may sit it as often as you like, with a new
draw each time, and the better mark stands.

- The certificate is the school's own (`school.certifyCourse`), its course **THEORIA: The life of a ticket**, its teacher the
  episode's storyteller, in the one CS- series with its public check page. It earns no ARETE.
- **Length gives nothing away**: always picking the longest choice, or the shortest, passes no oftener than guessing. A test holds it.
- Before a member takes it, the page says that a pass makes a public page with their @name and mark.
- The choices are shuffled as they are drawn: the file lists the right one first, and it is in a public repository.
- **A sitting** is held by the server in memory for an hour, with what was drawn: the answers never reach the browser before
  they are marked. A sitting is marked once. A restart forgets it, and the page draws another.
- At most 2,000 sittings are held at once, the oldest going first, and one address may start 30 an hour.

## Who may see it

| | watches | sits the quiz | is given a certificate |
|---|---|---|---|
| Signed out, or the guest | yes | yes | no, and is told a member's sign-in would |
| Observer | yes | yes | no: an observer changes nothing |
| Contributor, admin | yes | yes | yes |

It is as public as HELP: made up from end to end. How far you got is kept in this browser and nowhere else. No list of who
watched what is kept, for an admin or for anyone.

## Truths: how an episode stays true

Each scene lists what it relies on: `{ "file": "web/refinement.js", "says": "THIS CYCLE" }`. A test reads every episode and
fails when a file no longer says it, naming the episode and scene. So whoever renames a button is told, in the same change,
which scene to mend, and one scene's clips can be recorded again without the rest. It can't catch a page whose words
stay while what they do changes, so each move is walked on the real site before its scene is recorded; `web/help_pages.js` has the same limit, and the same rule: the scene moves in the same commit.

## Parts

| Part | Does |
|---|---|
| `theoria/<id>/` | an episode's file and its clips |
| `src/theoria.ts` | reads and checks the episodes, leaves the answers out of what it sends, holds and marks sittings |
| `web/theoria_model.js` | the show with no drawing: where it stands, what a press does, what a choice changes. Tested alone |
| `web/theoria_sets.js`, `web/theoria.js`, `.html`, `.css` | the sets, the player and the page |
| `web/theoria_quiz.js` | the quiz's questions, its marks and the certificate |
| DAEMONS `tools/theoria.py` | records an episode's clips with `syncup.record`, refusing any scene whose words nobody has checked |

Routes: `GET /theoria`, `GET /api/theoria`, `GET /api/theoria/<id>`, `GET /api/theoria/<id>/<clip>.mp3`,
`POST /api/theoria/<id>/quiz` (`{}` draws, `{ sitting, answers }` marks). A guest's POST goes as a visitor's.
An episode that fails its check is left off the page and logged. It never stops the site from starting.

**Ways in**: a line on HELP's page for each key in `helps` (**WATCH: THE LIFE OF A TICKET · 5 MIN**), a link at HELP's top, and
a row in the d-SUITE's list. Not the top bar, which is full.

## Season one, proposed

1. **The life of a ticket**: one idea, to its ShowCase.
2. **Round the table**: a SyncUp, a raised hand, and what PARKED means.
3. **The Monday before**: REFINEMENT and GAMEPLAN, when there is too much to do.
4. **Say it to a daemon**: FIELDS, D-MAIL or a 1:1, and which is for what.
5. **The open gate**: what a guest sees, and opening or locking one thing.
6. **When it goes wrong**: STOP, *Not yet*, and a ticket opened again.

The first four are made. The rest are titles, for the user to change, and each is its own ticket when its turn comes.

## Season two, proposed: who does what

Asked for by the user, 31 December 2026: shows about bands, Fields and daemon channels, and one about the blog, *"if that aligns
with our harvest map"*. Titles only, for the user to change. No script is written until a title is chosen, and none is in the list as COMING yet.

1. **Whose field is it?** Bands, Fields and channels, a Conductor and a Navigator: a ticket comes to the wrong gate and finds its way.
   Helps: `company`, `hr`. New set: `company`.
2. **A new hand at Half Acre**: a channel planned, given its daemon and its Field, and its first ticket. What goes wrong: it is woken
   before it has a Field. Helps: `company`, `dashboard`.
3. **News from the farm**: a post, from a ticket to PUBLISH: the draft, its one reader, and who has the last word. Helps: `dashboard`. New
   set: `write`. Written after the first real post, so that it shows what truly happens.

## Built in this order

1. The model, the sets and the player, with episode one playing as words alone. **The user watches it on a throwaway
   copy of the site**, because words are cheap to change and recordings are not. Nothing is on the live site until they say yes.
2. The voices, once the user has said the words are right.
3. The quiz and certificate, HELP's links, the wiki page and the glossary's words. Then it goes live, on the user's yes.

**How we know it works.** The model: every path through episode one, right, wrong, shown and skipped, reaches the end. The
truths. The server: answers never sent, a sitting marked once, who is given a certificate. By eye: a guest and a member, a
desk and a phone's width, sound off, keyboard only. And the real test: the user
watches it, then someone who has never used the site does, and says back what happened to the ticket and who it waited for.

## Left to the builder

How a set is laid out, how the cast moves, the dots, the pace of the words when there is no clip, and names inside the code.
