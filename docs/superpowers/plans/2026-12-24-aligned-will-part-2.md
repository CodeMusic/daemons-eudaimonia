# UNIFIED & ALIGNED WILL, part 2: THE ROOM (E-83)

**Spec:** `docs/superpowers/specs/2026-12-24-aligned-will-design.md` (approved 2026-12-24). **Goal:** the meeting opens with
slides a daemon presents, daemons raise their hands at what the CEO says, and guests see a will its caller opened.

| File | Holds |
|---|---|
| `src/will_room.ts` | The room: slides, what the CEO said, the hands; its rules and what a daemon is told. No network |
| `src/will.ts` | The room is part of a meeting's record; who may open it to guests; what a guest is given |
| `src/will_later.ts` | LATER: the CEO's letter to the daemon and its answer, through Fields |
| `src/speak.ts` | `read()`: a voice for words already written |
| `src/server.ts`, `src/main.ts` | `/api/will/voice`, `/api/will/hear`, the new things done and asked, a guest's `GET /api/will` |
| `web/will_room.js`, `web/mic.js` | The slide with its hands at the corners; the microphone |
| `web/will.js`, `web/will_guest.js`, `web/home.js` | The page, a guest's page, the seed on HOME |

**Choices the design left open**
- Three slides, made by code from tickets: NEWS (finished since the last will, or in 90 days), FEATURES (in progress) and
  PRODUCTS (each project's count). The daemon is asked only for the words it says over one.
- Hands: the Fields are asked one after another, a different one first each time, until four are up or all have answered.
  A daemon with a hand up isn't asked again. A hand's words are not sent to any page until it is heard.
- Only the words "No hand" count as none.
- LATER: the CEO's own letter asks that daemon, and the daemon answers it, so it never uses the week's cap on letters or stops
  at a Conductor. If the answer can't be sent, the daemon still has the letter and answers it itself.
- A meeting is opened to guests only once its seed is planted, by whoever called it, and only if they said its will too.
  A promise another person wrote stays kept back: a person's words are only theirs to open (E-161). Any admin can shut it.
- A guest is told that something is kept back, never how much: no ticket count, and no meeting's number.
- LATER looks for its letter before it sends one, so an answer lost on the way never makes two.
- What was said in the room stays with members, as doubts do: a raised hand is often a doubt.
- A record kept by part 1 has no room; it is read as an empty one.
- A Field asked for doubts again keeps its mark while its own doubt is open.

**Watch for:** a hand that comes back when four are up; slides made again while one is being written; LATER pressed twice; the
page redrawn while the microphone is on; a guest's answer naming a doubt, a hand or a person.

## What it waits on

The hub refuses its hearing (`POST /api/ai/hear`) to this site's key, which may only think and speak. The companion opens that one path to
it in a change of its own. Until that change is live on the hub, SPEAK answers "The house can't hear just now. You can type it."
