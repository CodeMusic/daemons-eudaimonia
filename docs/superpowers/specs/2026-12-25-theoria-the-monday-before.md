# THEORIA, season 1, episode 3: The Monday before

DRAFT, every line. About 5 minutes with its four moves. The design it belongs to: [THEORIA](2026-12-25-theoria-design.md); the
episode before it: [Round the table](2026-12-25-theoria-round-the-table.md). Ticket E-174. The show plays from
`theoria/the-monday-before/episode.json`; this is the same script, to read.

**What it teaches**: that a row left alone in REFINEMENT keeps the proposal, that your card beats the daemons' vote, what a
Field's TEMPO is and what counts first in it, why a small ticket gets in where a bigger one doesn't, and that you may change your
mind until Monday morning. On the real site both pages are an admin's. **What goes wrong**: last year's tent was an eight, so
the pies no longer fit.

The tempting way out is a smaller number on a card, and the show lets you try it: the pies and the tent don't get any smaller.
The other way is to take something out in REFINEMENT. The plan on the stage is filled by the same rule as the real one, and a
test holds the two together. It counts in points, as GAMEPLAN does once a Field has finished a whole cycle of estimated tickets.

## 1. First (set: `farm`)

> **ORPHEUS**: It's Thursday at Half Acre. In two weeks the village fair is in our field, and there's a lot to do.

*A slip on the counter: A TENT.*

> **ROVERCUB**: We need a tent. That has to come first.

*A slip on the counter: 40 PIES.*

> **BOOTROM**: Pies come first. It's a fair.

*A slip on the counter: THE SIGN.*

> **PIXELBYTE**: The sign has lost its R. We're Half Ace. That comes first.

*A slip on the counter: THE HENS TAKE A BOW.*

> **SONGMUSAI**: And the hens should take a bow at the end. First, obviously.

> **UPTIME**: So that's four things in first place.

*The hens laugh.*

> **ORPHEUS**: There's always more to do than there's room for. So before each cycle, you decide what goes in it.

## 2. The proposal (set: `refinement`)

> **UPTIME**: I've read everything that's waiting, and this is what I'd do. My proposal is the one with the dot.  
> **ORPHEUS**: This is Refinement. If you leave a row alone, the dot stands.  
> **ROVERCUB**: But look, you put my gold tractor in the Revolution. I want it in this cycle!  
> **UPTIME**: It's a lovely tractor. It isn't a tent.

*The hens laugh.*

**YOUR MOVE.** The fair is in this cycle, and the gold tractor can wait for a later one. You're happy with all of it. What do you press?

- **done** (right)

  *I'M DONE becomes DONE.*

  > **UPTIME**: That's all there is to it. You don't have to touch every row.  
  > **UPTIME**: And if you'd said nothing by Monday, my proposal would have gone in as it stands.

- **HA-20:cycle**

  *HA-20 goes to THIS CYCLE.*

  *The stage becomes `fair`: two weeks later, the tent half up, 12 pies, the sign says HALF A, the tractor half gold.*

  > **UPTIME**: Everything was first, so everything got half done.  
  > **ROVERCUB**: Half of it is very gold, though.

  *The hens laugh.*

- **HA-16:later**

  *HA-16 goes to LATER.*

  *The stage becomes `fair`: two weeks later, no tent, 40 pies, the sign says HALF ACRE, rain.*

  > **BOOTROM**: Later leaves the tent in the Backlog. The rain didn't wait.

  *The hens laugh.*

- **HA-18:later**

  *HA-18 goes to LATER.*

  *The stage becomes `fair`: two weeks later, the tent standing, 0 pies, the sign says HALF ACRE.*

  > **BOOTROM**: Forty people came for pie. They're looking at me.

## 3. How much fits (set: `plan`)

> **ORPHEUS**: Next is GamePlan. The daemons have voted a card on each one, for how big it is.  
> **UPTIME**: This Field finishes about eight points a week. That's its tempo. So two weeks has room for sixteen.  
> **BOOTROM**: Two of those are taken already. We're still digging the well.  
> **ROVERCUB**: And everything fits! Look at that.  
> **PIXELBYTE**: I said two for the tent. How hard can a tent be?

**YOUR MOVE.** You remember last year's tent. It was an eight, and it came down twice. Give the tent your own card.

- **HA-16:8** (right)

  *HA-16 has your card, 8, and the plan fills again.*

  > **UPTIME**: Your card beats the vote. So the tent takes eight now, and somebody has to move.  
  > **BOOTROM**: Oh no. It's the pies.

- **HA-16:1**

  *HA-16 has your card, 1, and the plan fills again.*

  *The stage becomes `fair`: two weeks later, the tent flat on the grass, 40 pies, the sign says HALF ACRE.*

  > **PIXELBYTE**: It was very quick to put up. It was even quicker to come down.

  *The hens laugh.*

- **HA-16:2**

  > **UPTIME**: That's what they voted. You're the one who remembers last year.

- **HA-16:3**

  *HA-16 has your card, 3, and the plan fills again.*

  > **UPTIME**: It's bigger than that. Last year's was an eight.

- **HA-16:5**

  *HA-16 has your card, 5, and the plan fills again.*

  > **UPTIME**: It's bigger than that. Last year's was an eight.

- **HA-16:13**

  *HA-16 has your card, 13, and the plan fills again.*

  > **ROVERCUB**: That's not a tent any more. That's a circus.

  *The hens laugh.*

- **HA-16:21**

  *HA-16 has your card, 21, and the plan fills again.*

  > **UPTIME**: Now it's bigger than the whole cycle, so it doesn't fit at all.

  *The stage becomes `fair`: two weeks later, no tent, 40 pies, the sign says HALF ACRE, rain.*

  *The hens laugh.*

## 4. Not the pies (set: `plan`)

> **BOOTROM**: The sign is further down the list than the pies. Why does the sign get in?  
> **UPTIME**: There's one point left. A one fits in it, and a five doesn't.  
> **ORPHEUS**: The pies aren't gone. They'd stay in the Cycle Backlog, and wait their turn.  
> **BOOTROM**: You can't tell a pie to wait its turn.

*The hens laugh.*

**YOUR MOVE.** It's a fair, so it needs pies, and this cycle is full. Where do you go to make room?

- **refinement** (right)

  *The stage becomes `refinement`.*

  > **ORPHEUS**: That's it. If something has to go in, something else comes out, and that's done in Refinement.

- **HA-18:1**

  *HA-18 has your card, 1, and the plan fills again.*

  *The stage becomes `fair`: two weeks later, the tent standing, 1 pie, the sign says HALF ACRE.*

  > **BOOTROM**: The card got smaller. The pies didn't. I had time for one.

  *The hens laugh.*

- **HA-16:2**

  *HA-16 has your card, 2, and the plan fills again.*

  *The stage becomes `fair`: two weeks later, the tent flat on the grass, 40 pies, the sign says HALF ACRE.*

  > **UPTIME**: You changed the number. Nobody told the tent.

  *The hens laugh.*

## 5. Something comes out (set: `refinement`)

> **UPTIME**: You did say you were done. That's fine. You can change your mind until Monday morning.

**YOUR MOVE.** The fair needs a tent, pies, and a sign that says who we are. Take one thing out of this cycle, so the pies fit.

- **HA-17:revolution** (right)

  *HA-17 goes to REVOLUTION.*

  > **SONGMUSAI**: The bow? The hens will be crushed.  
  > **UPTIME**: Nobody said no to it. It's only waiting for a cycle with room.

  *The hens laugh.*

- **HA-17:later** (right)

  *HA-17 goes to LATER.*

  > **SONGMUSAI**: The bow? The hens will be crushed.  
  > **UPTIME**: Nobody said no to it. It's only waiting for a cycle with room.

  *The hens laugh.*

- **HA-16:later**

  *HA-16 goes to LATER.*

  *The stage becomes `fair`: two weeks later, no tent, 40 pies, the sign says HALF ACRE, rain.*

  > **BOOTROM**: These pies are mostly rain now.

  *The hens laugh.*

- **HA-18:later**

  *HA-18 goes to LATER.*

  > **BOOTROM**: You made room for the pies by taking out the pies.

  *The hens laugh.*

- **HA-19:later**

  *HA-19 goes to LATER.*

  > **UPTIME**: The sign is only a one. The pies need five.

  *The stage becomes `fair`: two weeks later, the tent standing, 0 pies, the sign says HALF AC E.*

  *The hens laugh.*

## 6. Monday (set: `plan`)

> **ORPHEUS**: By the next morning, GamePlan has caught up.  
> **UPTIME**: Eight for the tent, five for the pies, and one for the sign. With the well, that's sixteen. We're full, and it all fits.

*MONDAY, 8:00.*

*The plan goes into PRAXIS.*

> **BOOTROM**: In it all goes. Everything that fits is Ready for Development.  
> **ROVERCUB**: And what if I finish early?  
> **UPTIME**: Then we'll know our tempo is faster than we thought.

## 7. The fair (set: `fair`)

*The gate opens, with no squeak.*

> **ORPHEUS**: Two weeks later, the tent is up. It has only been put up once.

*40 pies.*

> **BOOTROM**: That's forty pies, and one for the Conductor.

> **PIXELBYTE**: And will you look at that R.

*The hens cheer.*

*5 hens.*

> **SONGMUSAI**: I never did teach them the bow. There wasn't room.

*Silence.*

*The hens bow.*

> **SONGMUSAI**: Nobody taught them that!  
> **UPTIME**: They must have read the ticket.

*The hens laugh.*

*If you made the moves yourself:*

> **ORPHEUS**: You didn't fit everything in. You chose what mattered, and all of it got finished.

*Otherwise:*

> **ORPHEUS**: The farm didn't fit everything in. It chose what mattered, and all of it got finished.

*The hens cheer.*

## The end

- You left the proposal alone, and said so. *(or: The farm left the proposal alone.)*
- You gave the tent its real size. *(or: The farm gave the tent its real size.)*
- You made room for the pies. *(or: The farm made room for the pies.)*

## The quiz

Five of these eight, in any order. The first choice is the right one here; the page shuffles them.

1. **You agree with a row's proposal in REFINEMENT. What do you do with that row?** Leave it alone / Pick the same place again / Mark it PRIORITY. *A row you don't touch keeps the proposal. That's the dot.*
2. **Monday comes, and you never opened REFINEMENT. What happens?** The proposal goes in as it stands / Nothing is worked on until you answer / Every waiting ticket goes in the cycle. *The farm doesn't stop for you. If you say nothing, the proposal stands.*
3. **What is a Field's TEMPO?** What it finishes in a week / How hard it is told to work / How long its meetings take. *It's counted from what really gets finished, and it says how much a cycle has room for.*
4. **A Field is still working on something from the last cycle. Does that take up room?** Yes, it counts first / No, only new work does / Only if you say so. *What's in hand counts first. That's why the well took two points before anything new.*
5. **The daemons voted 2, and you pick 8. Which one counts?** Yours / The vote / The middle of the two. *Another card from you beats the vote, until you go back to it.*
6. **Five points don't fit any more, and one point does. What does GAMEPLAN do?** Passes over the five and takes the one / Stops there and leaves both out / Takes the five and runs late. *Something too big for what's left is passed over for something smaller.*
7. **The pies don't fit. What if you give them a smaller card?** The work stays the same size / They get done in less time / The Field's TEMPO goes up. *A card says how big the work is. It doesn't make it smaller.*
8. **You pressed I'M DONE in REFINEMENT on Thursday. Can you still change a pick?** Yes, until Monday morning / No, that shuts the page for good / Only by asking UPTIME. *I'M DONE only says you're happy. The picks go in on the Monday.*
