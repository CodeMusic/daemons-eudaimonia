# UNIFIED & ALIGNED WILL, part 1: THE WILL (E-83)

**Spec:** `docs/superpowers/specs/2026-12-24-aligned-will-design.md` (approved 2026-12-24). **Goal:** a typed meeting that
leaves a will, promises, doubts and a seed that grows from tickets.

| File | Holds |
|---|---|
| `src/will.ts` | The record (`will.json`) and every rule; growth; what a daemon is told, and how its answer is read. No network |
| `src/server.ts` | `/will`, `GET` and `POST /api/will`, `POST /api/will/ask` |
| `web/seed.js` | The five drawings of the seed, for the page and HOME |
| `web/will.html`, `web/will.js` | The meeting, the seed, the year kept |
| `web/home.js`, `web/company.js`, `web/ceremony_kinds.js` | The seed on HOME; the logo and a CEREMONIES card open `/will` |
| `test/will.test.ts`, `test/will_site.test.ts` | The rules; who may do what over HTTP |

**Choices the design left open**
- Growth counts distinct promised tickets: finished ones, out of those not cancelled. Tickets that can't be read are said to
  be uncounted, never zero, and nothing is planted or promised until they can.
- New words for the will send every promise back to be accepted again and clear each "no doubts": they answered other words.
- A daemon's answer is kept only if the meeting is still open on the same words when it comes back.
- Planting needs the will, and no promise left undecided. A Field never asked is recorded as *not asked*.
- A daemon's promise never lands over one decided while it was thinking. A "no doubts" goes when an accepted promise changes,
  and only those words alone count as one; a doubt stays.
- A guest is given nothing at all in this part, the seed on HOME included.
- An unreadable `will.json` shuts the meeting and is never written over.

**Waits for part 2:** slides, live hands, D-MAIL, the microphone, and what a guest sees (until then a guest is given nothing).

**Watch for:** two daemons answering at once; a page left open while the will changes; a Field renamed or removed since; a
ticket finished before it is promised; a daemon that names a ticket it was never shown.
