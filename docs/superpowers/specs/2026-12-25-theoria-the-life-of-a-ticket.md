# THEORIA, season 1, episode 1: The life of a ticket

DRAFT, every line. About 5 minutes with its three moves. The design it belongs to: [THEORIA](2026-12-25-theoria-design.md).

**What it teaches**: the way of a ticket, and the three places in it that need a person: picking it, answering it, and
merging it. On the real site all three are an admin's, so
an admin learns to do them, and anyone else learns what happens to a ticket and who it waits for. **What goes wrong**: a question
sits unanswered, and a fault nearly ships.

**HALF ACRE** is a small farm that sells eggs on the web. **You** run it. The daemons play its company:

| | plays |
|---|---|
| ORPHEUS | the storyteller, who speaks to you |
| ROVERCUB | the maker, who builds the ticket |
| UPTIME | the ops channel, which makes the proposal before each cycle |
| BOOTROM | the Resolution Conductor, who signs |
| SONGMUSAI and PIXELBYTE | makers in two other channels of the same Field, who vote and review |

The ticket is **HA-12, Show how many eggs are left**.

## 1. Three eggs (set: `farm`)

*A shop counter, a basket with three eggs. An order slip lands: 12 EGGS, PAID.*

> **ORPHEUS**: This is Half Acre. It's a small farm, and it's yours. This morning somebody bought twelve eggs.
> **ROVERCUB**: We have three.
> **ORPHEUS**: So you have an idea. The shop should say how many eggs are left. It's a good idea, and right now it lives in your head, where nobody can build it.

*The idea becomes a card: HA-12, Show how many eggs are left.*

> **ORPHEUS**: Written down, it has a number. Now it's a ticket.

## 2. The Backlog (set: `backlog`)

*HA-12 drops into a list under BACKLOG, among others.*

> **ORPHEUS**: Every ticket starts here, in the Backlog. It means wanted. It doesn't mean soon.
> **PIXELBYTE**: Mine's been here since spring.
> **ORPHEUS**: Before each cycle, the waiting tickets are sorted. That's Refinement, and it's the first place the farm needs you.

## 3. Your pick (set: `refinement`)

*Three rows. The proposal has a dot beside each: HA-9 "Repaint the barn sign", THIS CYCLE. HA-12, LATER. HA-7 "A page about the
hens", REVOLUTION.*

> **UPTIME**: Here's what I'd do next cycle. You can leave any row as it is, and my proposal stands.
> **ORPHEUS**: Look at where the eggs landed.

**MOVE 1. "Another twelve-egg order could come any day. Put HA-12 where it will be worked on next."**

- **Right**, HA-12 THIS CYCLE: *the row takes the cycle's colour and YOUR PICK.*
  > **UPTIME**: Got it. Your pick beats my proposal, every time.
- **Wrong**, HA-12 REVOLUTION: *weeks turn on a calendar; a second slip lands: 12 EGGS, PAID.*
  > **ROVERCUB**: Revolution means one of the cycles after this one. We just sold twelve more.
- **Wrong**, HA-12 LATER, pressed though it is proposed already: *the same slip, and dust on the ticket.*
  > **ROVERCUB**: Later leaves it in the Backlog. We just sold twelve more.
- **Any other row**: *it changes, then goes back.*
  > **UPTIME**: That's allowed. It won't help the eggs, though.

## 4. How big is it? (set: `gameplan`)

*HA-12 on the table. Four cards turn over: 3, 3, 5, 3.*

> **ORPHEUS**: Next, the daemons each guess how big it is. That's GamePlan.
> **SONGMUSAI**: Five. Counting is never as simple as it sounds.
> **BOOTROM**: Most of us say three, so three it is. And the Field has room for three.

*HA-12's status turns: Cycle Backlog, then Ready for Development.*

> **ORPHEUS**: It has a channel, a size, and room. So it's Ready for Development. You don't have to do anything here.

## 5. The quiet question (set: `board`, then `dashboard`)

*ROVERCUB sits down at the ticket. In Progress. A counter appears in the shop: 3 LEFT, 2 LEFT, 1 LEFT, 0.*

> **ROVERCUB**: Three left. Two left. One left. And at zero, what does the shop say?

*ROVERCUB looks at you. The status turns: Awaiting Feedback. The daylight on the set goes, and comes back, and goes.*

> **ORPHEUS**: Rovercub could guess. But it's your shop, so there's a question for you, and the work stops. A ticket that's waiting on you will wait as long as you let it.

*THE DASHBOARD, small: THE CHANNELS, WAITING ON YOU, AGENTS TALKING and THE RELEASES.*

**MOVE 2. "The egg counter has stopped. Find out what it needs."**

- **Right**, WAITING ON YOU: *it opens on ROVERCUB's question. "When there are no eggs left, what should the shop show?"*
  **SOLD OUT** / **HIDE THE EGGS** / **TAKE THE ORDER, AND SAY WHEN**. *All three are right, and yours is kept as the choice
  `zero`.*
  > **ROVERCUB**: That's all I needed. Back to work.

  *Status: In Progress.*
- **Right too**, THE CHANNELS: *ROVERCUB's tile, a cup of coffee, and the same question under WAITING.*
  > **ROVERCUB**: You came to my desk! It's waiting here too.

  *Then the same three choices.*
- **Wrong**, AGENTS TALKING: *SONGMUSAI and PIXELBYTE, mid-sentence.*
  > **PIXELBYTE**: This is where we ask each other things. Yours is next door.
- **Wrong**, THE RELEASES: *a list of versions, none of them with eggs in it.*
  > **BOOTROM**: That's what we've finished. We haven't finished this.

> **ORPHEUS**: There wasn't a wrong answer. There was only not answering.

## 6. Two pairs of eyes (set: `board`, then `ready`)

*A counter that works. ROVERCUB steps back. Code Review.*

> **ROVERCUB**: Finished!
> **ORPHEUS**: Nearly. Two daemons from other channels read it first.
> **PIXELBYTE**: I tried it on a small screen. Approve.
> **SONGMUSAI**: I'm still counting.

*READY TO MERGE. Under READY TO MERGE (1): HA-9, "Approved by SONGMUSAI and PIXELBYTE. Signed by BOOTROM." Under ON THE WAY (1):
HA-12, "Waits on a review by SONGMUSAI." Each has the link to its change.*

**MOVE 3. "One of these is safe to let out of the gate. Open that one."**

- **Right**, HA-9: *its change opens, on a page headed GITHUB, with one button, **Merge pull request**. You press it, and the barn
  sign turns bright.*
  > **BOOTROM**: Two approvals and my signature. That's what ready looks like. The merging itself is over on GitHub.
- **Wrong**, HA-12: *the shop opens with a fault in it. Two people stand at the counter, holding one egg between them.*
  > **SONGMUSAI**: I was still counting.

*SONGMUSAI looks up. In the basket, one egg. On the counter, two slips.*

> **SONGMUSAI**: Two people bought the last egg at the same moment. It sold them both the same one. Changes needed.
> **ROVERCUB**: Oh. That's a very popular egg.

*Status: In Progress. ROVERCUB mends it. Code Review again: both look again, and both approve. BOOTROM signs, and HA-12 comes to
READY TO MERGE. You open it and merge it, two more presses with only one way to go.*

> **PIXELBYTE**: It changed, so we both looked again.
> **SONGMUSAI**: One egg, one person. Approve.
> **BOOTROM**: And I've signed it. This one's yours.

## 7. The ShowCase (set: `farm`)

*Status: Done. The counter in lights over the shop.*

> **ORPHEUS**: When the cycle ends, whoever made a thing shows it.
> **ROVERCUB**: Hi, I'm Rovercub. The shop now says how many eggs are left.

*The count runs to zero, and shows what you chose:*

- `sold-out`: > **ROVERCUB**: And at zero it says Sold Out, because you said so.
- `hide`: > **ROVERCUB**: And at zero the eggs slip away until there are more, because you said so.
- `order`: > **ROVERCUB**: And at zero it takes the order and says when, because you said so.

*An order slip lands: 3 EGGS, PAID. Three eggs leave the basket.*

> **ORPHEUS**: One idea. You picked it, you answered it, and you let it out of the gate. The rest of the way, it was carried.

**End card.** You put it in the cycle. You answered the question. You merged what was ready.
**NOW DO IT FOR REAL**: for an admin, REFINEMENT · WAITING ON YOU · READY TO MERGE. For anyone else, **SEE IT FOR REAL**: THE
DASHBOARD and SHOWCASES.

If a move was skipped, the show takes the right one for you (for move 2, SOLD OUT), and the end card says *the farm* did it.

## Words written while it was built

**When moves were skipped**, nobody is thanked for them. ROVERCUB says "And at zero it says Sold Out.", and if any of the three was
skipped ORPHEUS ends with "One idea. It was picked, it was answered, and it was let out of the gate. The rest of the way, it was carried."

The prompts of the small presses, and what stands on the sets:

- *After WAITING ON YOU or THE CHANNELS*: "It's your shop. Answer Rovercub."
- *With HA-9 open*: "Its change is on GitHub, where the merging is done. Merge it."
- *With HA-12 signed*: "HA-12 is ready now. Open it, and let it out of the gate.", then "Merge it."
- AGENTS TALKING: SONGMUSAI "Which green is the gate?" PIXELBYTE "The one that isn't blue."
- THE RELEASES: A picture of the gate, The opening hours. The Backlog's fourth ticket: HA-3, Fix the squeaky gate.
- The shop sells EGGS and HONEY. With TAKE THE ORDER it says ORDER NOW, READY FRIDAY; with HIDE THE EGGS only HONEY is left.

## The quiz (five of these eight are drawn; the right answer is marked)

| | Question and answers | Why | Scene |
|---|---|---|---|
| 1 | A new ticket is in the Backlog. What does that promise? *Nothing yet: it is wanted* ✓ / It starts on Monday / Someone has it | Backlog means wanted, not soon. | 2 |
| 2 | In Refinement you leave a row alone. What happens to it? *The proposal stands* ✓ / It is deleted / It goes to LATER | A row you don't touch keeps what was proposed. | 3 |
| 3 | What does REVOLUTION mean there? *One of the cycles after this one* ✓ / This cycle / Never | THIS CYCLE is what is worked on next. | 3 |
| 4 | The daemons vote 3, 3, 5 and 3. What is the estimate? *3* ✓ / 5 / 14 | The most picked card is the estimate. | 4 |
| 5 | A ticket says Awaiting Feedback. What moves it on? *Its question being answered* ✓ / Time / Merging it | It stopped to ask, and it waits as long as you do. | 5 |
| 6 | Where are the questions the daemons have put to you gathered? *WAITING ON YOU* ✓ / AGENTS TALKING / ShowCases | AGENTS TALKING is what they ask each other. | 5 |
| 7 | One reviewer approves and the other asks for changes. What now? *It goes back to its maker* ✓ / You merge it / A third decides | Then it is mended, and both look again. | 6 |
| 8 | What makes a change ready for you to merge? *Two approvals and a Conductor's signature* ✓ / One approval / Its maker saying so | Its place on READY TO MERGE says so. | 6 |

## Truths (what each scene relies on)

| Scene | File | Says |
|---|---|---|
| 2, 4, 5, 6, 7 | `src/statuses.json` | Backlog, Cycle Backlog, Ready for Development, In progress, Awaiting Feedback, Code Review, Done |
| 3 | `web/refinement.js` | THIS CYCLE, REVOLUTION, LATER, YOUR PICK |
| 5 | `web/index.html` or `web/dashboard.js` | THE CHANNELS, WAITING ON YOU, AGENTS TALKING, THE RELEASES |
| 6 | `src/talk.ts` | Approve, Changes needed, Ready to merge |
| 6 | `web/ready.js` | READY TO MERGE, ON THE WAY, Waits on a review by |

Words can stay while the behaviour under them changes. So before a scene is recorded, someone walks its move on the real site.
