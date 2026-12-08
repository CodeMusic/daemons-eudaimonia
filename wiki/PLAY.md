# PLAY: LevelUp++, Fine-Tuning and GamePlan

`/play` holds a retro or a GamePlan with anyone. An admin starts one, or a person an admin made a **HOST** in [ACCOUNTS](Accounts-and-sign-in)
(a host may start sessions, and sees the rest of the site as a visitor does). It gives a link and a six-letter code;
whoever has either joins with a name and no account, on a phone too.

- **GamePlan**: everyone picks a card in secret, and the votes are read as a poker hand.
- **LevelUp++**: start, keep and stop doing. **Fine-Tuning** adds the dials to turn. Or both at once.

Ending it downloads everything to the host's computer, and any guest may download it too. Nothing stays: the session's one
file (`~/.cache/daemons/play/`) goes as it ends, the rest half an hour later, and one left alone goes after a day.

## Linear

A host connects their own, adds its tickets to a GamePlan and saves each number back, and sends
a finished retro there. To set it up for your site:

1. In Linear, open **Settings**, then **API**, then **New OAuth application**.
2. Give it any name, and this callback address: `https://your.public.name/play/linear`.
3. Start EUDAIMONIA with its client id in `EUDAIMONIA_LINEAR_CLIENT` (and its secret in `EUDAIMONIA_LINEAR_SECRET`, if it has
   one). If your site's first public name is not that address, put the whole address in `EUDAIMONIA_LINEAR_BACK`.
4. On `/play`, sign in and press **CONNECT LINEAR**. Your workspace's admin may have to approve the application.

It asks to read, and to make tickets (`read,issues:create`). If Linear refuses to save a number, start it with
`EUDAIMONIA_LINEAR_SCOPE=read,write` and connect again.
