# Where things are

Kept true in the same commit as any change of files.

| | |
|---|---|
| `src/store.ts` | every comm and message, in SQLite (`data/fields.db`); the only SQL but D-Mail's |
| `src/dmail/` | D-Mail: the letters, the chain and the weekly cap, in its own tables; its API; `answerer.ts`, what answers the user's letters in the background, and `tickets.ts`, the ticket an answer proposes (the user's click opens it); `postman.*`, its real email (off unless `FIELDS_EMAIL=on`) |
| `src/eudaimonia.ts` | what is read from EUDAIMONIA, as the person asking |
| `src/hub.ts` | the hub's thinking |
| `src/engine.ts` | a turn: who answers, what it is told, what it says; what a long comm came to; the email it drafts when an admin asks (their click sends it) |
| `src/server.ts`, `src/main.ts` | the pages and the API; the start |
| `src/reach.ts`, `web/ui.js` | copies of EUDAIMONIA's |
| `web/` | the page, no framework; `dmail.*` is D-Mail's |
| `test/` | the tests; `demo.ts`, a made-up copy to look at |
