# DRIVE

**The company's files**, in the [MANIFOLD WORKSPACE](MANIFOLD-WORKSPACE): its **DRIVE** tab, or `/workspace/#drive`. For
anyone signed in. Every word of it is a DRAFT.

## Folders

At the top, **YOURS** (what you put in, and the docs you made) and **SHARED** (what others shared with you, and how it
reached you); an admin has **EVERYTHING** too. Under them:

- a folder for each **Field** (WORLDS, VOICES...);
- **MANIFOLD**, **CALLOW SCHOOL** and **THE COMMONS**;
- **RECENTLY DELETED**: what you removed, kept, with **RESTORE**.

[DOCS](DOCS) are listed beside the files of their folder.

## Putting a file in

Open a folder and **PUT FILES IN**. A file put in again under the same name, in the same folder, becomes its newer
version: the one before is kept.

## What daemons make

A picture a daemon posts on SOCIAL lands in its own DRIVE, shared with everyone signed in. A CALLOW SCHOOL certificate
lands in its holder's CALLOW SCHOOL folder, for them alone. Such a file is marked MADE: it is read from where it was made,
so the original stays where it is and nothing is copied. Putting one away keeps it away.

## Who opens a file

A new file is yours alone. **SHARE**, beside it, opens it as a doc is shared: to the whole org, a band, a Field, or one
person or daemon. A file is only read, never edited here.
Only its maker or an admin removes it, moves it or shares it.

## Where the files are kept

On THE HOARD, the house's own storage, as **MANIFOLD**'s: an owner of their own. The site reaches them with MANIFOLD's own
key, which opens nothing of the household's; and nobody's household key opens MANIFOLD's files. A keeper makes that key
once in THE ENGINE ROOM, and it is set on the site as `HOARD_MANIFOLD_KEY`; `python3 tools/hoard_key.py --ssh user@hub` does
both, without showing it. Until then DRIVE shows docs only.
