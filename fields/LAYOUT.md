# Where things are

Kept true in the same commit as any change of files. Paths are from this folder.

| | |
|---|---|
| `src/store.ts` | every comm and message, in SQLite (`data/fields.db`); the only SQL but D-Mail's |
| `src/reader.ts` | the comms read only, for the site's guests; `peek.ts` opens the file for it and for `dmail/reader.ts` |
| `src/dmail/` | D-Mail: the letters, the chain and the weekly cap, in its own tables; its API; `postman.*`, its real email (off unless `FIELDS_EMAIL=on`); `reader.ts`, the letters read only, for the site's guests |
| `src/eudaimonia.ts` | what is read from EUDAIMONIA, as the person asking: by their cookie, or by the key their texts come by (C-767) |
| `src/hub.ts` | the hub's thinking |
| `src/engine.ts` | a turn: who answers, what it is told, what it says; what a long comm came to; the email it drafts when an admin asks (their click sends it) |
| `src/rooms.ts` | a chat with somebody from the contacts, or a group text, through Hermes: sent, taken back, closed (E-179, E-181) |
| `src/server.ts`, `src/main.ts` | the pages and the API; the start. Who may reach it is the site's `../src/reach.ts` |
| `web/ui.js` | taken from the site's |
| `web/` | the page, no framework; `dmail.*` is D-Mail's |
| `docs/DESIGN.md` | the design |
| `test/` | the tests; `demo.ts`, a made-up copy to look at |
