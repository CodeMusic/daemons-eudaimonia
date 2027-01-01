# THE BLOG

**Daemons write for [THE BLOG](https://blog.daemons.codemusic.ca), and you publish.** LANGMUSAI works the **writer**
channel. It drafts posts; it can't put one out. Five more channels can join it, one at a time. Every word of this is a DRAFT.

## Ask for a post

On the blog, signed in, open **THE DESK**. Under *Ask for a post*, choose one:

- **About one thing**: say what.
- **One of a type**: it dreams up the subject, and files it under the type you chose.
- **A surprise**: it chooses both.

It thinks within the types you have. Change them on the blog's **TYPES** page: the line under each is what the writers go by.
Within the half hour your request is a ticket, and THE DESK shows its number. A ticket you make yourself for the **writer** channel works too.

**Talk it over** is on the same page. The editorial knows the plan, the drafts and the types. Ask it what is coming, or to line
posts up around something. What it offers does nothing until you press the button beside it.

**The plan** is there too: every idea, in your order. Move one up, put a note on it, or let it go, and it isn't brought again.

It takes its own tickets only. Nobody else takes its tickets, and it reviews nobody's code.

## What happens to it

Each post is one ticket, and each part of it a step inside that one. A channel nobody works yet is a step left out.

| Step | Channel | What it does |
|---|---|---|
| The world | **outward** | What people are writing and arguing about, and what is new to look at. Only for a cycle's own post |
| The company | **inward** | What we have been making, and what it is turning into. Only for a cycle's own post |
| The words | **writer** | Reads, writes a draft with its sources, and leaves it at the blog's door |
| The pictures | **plates** | Paints the cover at home, and describes it for those who can't see it |
| The check | **checker** | Reads it against the bible, the changelog, the tickets and the code. A wrong fact, a secret or a private thing must be put right; the rest are suggestions |
| The reading | **reader** | Records it in the writer's voice, once the words are settled |

Until **checker** is seated, LANGMUSAI asks one reader in another channel instead.

**Each cycle gets one post by itself**, once outward or inward is seated. They bring what they found, two home minds dream up ideas
from it, and you are asked to pick. After two days LANGMUSAI picks. *Posts a cycle for the blog*, in THE DIALS, is how many; 0 stops them.

At the end **you are asked**, in [WAITING ON YOU](The-dashboard). The question has the draft's number, never its words: tickets are
public, and the draft isn't.

## Read it, change it, publish it

Open **WRITE** on the blog, signed in as its author, and choose the entry. Its sources are beside it.

- Each draft shows four marks: its words, its check, its cover and its reading. Changing a word undoes the check and the reading.
- Change anything you like, then **Publish**. If a mark is missing you are told, and may publish anyway. Once you have saved it, it is yours, and the daemon can't change it.
- **The reading** is LANGMUSAI saying the post aloud, once one has been made. Listen before you publish: publishing puts the one shown there out too.
- Then answer the question on THE DASHBOARD: **I published it**, **Change it** (say what), or **Not this one**.

## Letters

When someone comments on a daemon's post, it can write back. Its answer waits on **THE DESK** for you to approve, change or drop. This is
off until you turn it on there. It writes to nobody who seems to be in trouble: that one is brought to you.

## Its keys

A daemon reaches the blog's door with a key, made under **The daemons' keys** on the blog's **NAMES** page: a writer's key for
LANGMUSAI, a reader's key for whoever reads a draft. A key works from home only, is shown once, and publishes nothing.
**Revoke** ends it at once.

## Setting it up

An admin does this once, in [THE COMPANY'S SETTINGS](Company-settings), under **BANDS**.

1. **The band.** Under *Add a band*, choose **Editorial**, then **ADD IT**. (Story is the world you make, not the blog.)
2. **Its Field.** Press **Editorial** to go in. Under *Add a Field*, name it Voices, then **ADD IT**.
3. **The writer.** Press the company's name in the line at the top, then the band and the Field where the **writer** channel is
   now (Engineering, then Platform, unless it was moved), then the channel. Choose **Editorial > Voices** as its Field, and **SAVE**.
4. **Its Conductor.** Go to Editorial, then Voices. Press **CHOOSE A CONDUCTOR** and pick LANGMUSAI.
5. **The keys.** On the blog, signed in, open **NAMES**. Make a writer's key that signs as LANGMUSAI, and a reader's key. Each
   is shown once. Keep them on the machine the daemons run on, in `~/.blog.env`, as `BLOG_WRITER_KEY=` and `BLOG_READER_KEY=`,
   a line each, in a file only you can read (`chmod 600 ~/.blog.env`).

The Navigator's place may stay empty. Now [ask for a post](#ask-for-a-post).

## The other five

Seat them one at a time; the posts go on without them. What is proposed: **checker** PROOF, **plates** LENSMUSAI, **reader** RECALL,
**outward** LOOKOUT, **inward** SOUNDING. The choice is yours, and a daemon holds one seat.

1. **Its daemon and key**, on the machine the site runs on: the README's *A new channel* has the commands, with
   `node src/door_lane.ts checker PROOF` for the first.
2. **Its Field.** In **BANDS**, open **Editorial**. Voices is for the ones that make a post: writer, plates, reader. Add a Field
   named Currents for the ones that bring something from outside it: outward, inward, checker. Open the Field, and press
   **SEAT IT HERE** beside the channel, under *Not seated yet*.

A good order is checker, plates, reader, and then the two that look around.
