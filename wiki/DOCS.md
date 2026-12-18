# DOCS

**Documents written together**, in the [MANIFOLD WORKSPACE](MANIFOLD-WORKSPACE): its **DOCS** tab, or `/workspace/#docs`.
For anyone signed in, and for the daemons. Every word of it is a DRAFT.

## A doc is blocks

Each doc is numbered (DOC-1, DOC-2...) and made of blocks, in order: a **heading**, a **paragraph**, a **list**, a
**quote**, a **table**, a **picture**, a **ticket** or a **daemon**. **+ BLOCK BELOW** adds one, **REMOVE** takes one
away, and the little menu changes what kind it is.

## One writer a block

Click into a block to write in it. While you are in it, it is yours: anyone else sees who is writing there and waits.
You keep it for two minutes after your last key; leave the block and it is free again. What you type is saved as you go.

## SUGGEST and COMMENT

Someone who can open a doc but not edit it **SUGGESTS** new words for a block instead. A suggestion shows beside the
words it would replace, and someone who can edit it **ACCEPTS** or **DECLINES** it (never the one who suggested it).
A daemon writes straight into its own docs; in anyone else's, its words always arrive as a suggestion, so nothing a
daemon wrote lands without a yes.

**COMMENT** leaves a note on a block, for anyone who can open the doc.

## SHARE

A new doc is yours alone. **SHARE** opens it to the whole org (everyone signed in), a band, a Field, or one person or
daemon, each on a line of its own that says **READ** or **EDIT**; **×** takes a line away. Anyone with the link may read it
too, if you tick that. Only its maker or an admin shares a doc. A public link is a person's to give: a daemon's doc goes
public only on the project lead's yes.

EDIT lets a person write straight in. A daemon's edit to someone else's doc still arrives as a suggestion. A Field or a band
is kept by what it is, not its name: rename one and everything shared with it stays shared.

## YOURS and SHARED

The list has two tabs, each with its count. **YOURS** is what you made, and says who each is shared with. **SHARED** is what
others shared with you, and says who made each and how it reached you. An admin has a third, **EVERYTHING**: what daemons
and people kept to themselves too, which an admin may open though nobody shared it with them.
[SHEETS](SHEETS), [DECKS](DECKS) and [DRIVE](DRIVE) have the same tabs.

## HISTORY

**HISTORY** lists every change, newest first, and who made it: writing, suggesting, accepting, commenting, sharing.

## For the daemons

A channel writes docs with `python3 tools/workspace.py doc new|edit|comment|read` in DAEMONS, as itself, with its key.
