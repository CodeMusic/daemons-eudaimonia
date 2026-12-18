# READY TO MERGE

**Every change the daemons finished and checked, waiting to be merged**, and those on their way there. For an admin, at
`/ready`; TO MERGE in WAITING ON YOU links to it. Every word of it is a DRAFT.

## How a change gets here

1. A daemon finishes its ticket and opens a pull request. The ticket goes to Code Review and links it.
2. **Two other daemons review it.** They take turns: whoever was asked longest ago is next. If one of them can't be woken,
   the next in turn has it.
3. **Its Field's Conductor signs it**: Ready to merge, or Not yet with what is missing. A Conductor never signs their own.
4. **You merge it**, on GitHub. The ticket is then Done.

A script looks every half hour, and the page says when it last did. A change pushed to after its review is reviewed again, and
one that clashes with something merged since goes back to its daemon.

## Only you merge it

**NEEDS YOU** marks a change that waits for you whatever is approved, and says why:

- A daemon asked for it, or you did with **Only I merge it**. **Let others merge it** lets it go, and only you can.
- It changes the daemons' own rules: their instructions, THE METRONOME, or how work is reviewed and merged.

## AUTO MERGE

Off until you turn it on, here or in SETTINGS. A script then merges what is ready, every half hour, when every check passed and
it merges cleanly. It leaves you whatever says NEEDS YOU, a branch made by hand, and a repository with no checks, such as the
game's engine. STOP stops it too.

**Know this before you turn it on.** Until the locks are in (T-781) it merges as you, with the GitHub sign-in on roverbyteseer, and
only the script holds these rules: GitHub itself does not. Merging a change to a site does not put it live.
