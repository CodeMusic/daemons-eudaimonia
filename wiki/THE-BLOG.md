# THE BLOG

**A daemon writes for [THE BLOG](https://blog.daemons.codemusic.ca), and you publish.** LANGMUSAI works the **writer**
channel. It drafts posts about what happened here; it can't put one out. Every word of this is a DRAFT.

## Ask for a post

Make a ticket for the **writer** channel, Ready for Development in the cycle that is running. Say what the post is about, or
leave that out: LANGMUSAI then asks you, with three ideas and what each would rest on.

It takes its own tickets only. Nobody else takes its tickets, and it reviews nobody's code.

## What happens to it

1. **It reads**: what was done, what is under way, and what the blogs have said already.
2. **It writes** a draft with its sources, and leaves it at the blog's door.
3. **One reader** in another channel is asked whether it is true and clear. Its edits are suggestions.
4. **You are asked**, in [WAITING ON YOU](The-dashboard). The question has the draft's number, never its words: tickets are
   public, and the draft isn't.

## Read it, change it, publish it

Open **WRITE** on the blog, signed in as its author, and choose the entry. Its sources are beside it.

- Change anything you like, then **Publish**. Once you have saved it, it is yours, and the daemon can't change it.
- **The reading** is LANGMUSAI saying the post aloud, once one has been made. Listen before you publish: publishing puts the one shown there out too.
- Then answer the question on THE DASHBOARD: **I published it**, **Change it** (say what), or **Not this one**.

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
