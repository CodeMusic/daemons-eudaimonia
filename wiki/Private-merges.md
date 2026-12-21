# PRIVATE MERGES

**For whoever keeps private files the same on two machines.** When one file is changed on both before they meet, a gold
button beside the bell, in THE DASHBOARD's bar, says so: **1 PRIVATE MERGE**. Anyone can see how many there are. Only a signed-in admin can open
them.

## Settle one

1. Press the button, and **OPEN** a file.
2. **TAKE ALL OF** one machine's, and it is done. Or tick the parts you want on each side: every part starts ticked.
3. The file they make is below, and you can type in it. **SAVE**, and you are back at the list.

**Both files are kept as they were**, on the site's own machine, whatever you choose. **FULL SCREEN** gives you more room.

## For whoever runs it

| | |
|---|---|
| `GET /api/private-merges/count` | how many wait, for anyone |
| `GET /api/private-merges`, `GET /api/private-merges/<id>` | the files, and one of them: an admin's |
| `POST /api/private-merges/<id>` | an admin's choice; refused if either file has changed since it was read |

The code is `src/private_merges.ts`.
