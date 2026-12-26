# THEORIA, season 1, episode 4: Say it to a daemon

DRAFT, every line. About 5 minutes with its four moves. The design it belongs to: [THEORIA](2026-12-25-theoria-design.md); the
episode before it: [The Monday before](2026-12-25-theoria-the-monday-before.md). Ticket E-175. The show plays from
`theoria/say-it-to-a-daemon/episode.json`; this is the same script, to read.

**What it teaches**: FIELDS is for a thing you need to know now, and a name on it says who answers; D-MAIL is for a thing worth
thinking over, and waits until its daemon is next at work; a 1:1 is for how someone really is. Talking starts no work: that takes
a ticket. **What goes wrong**: PIXELBYTE's scarecrow has so kind a face that the crows love it.

Every way of saying a thing can be tried at each move, and each wrong one fails as it really would: a letter about today's van is
answered tomorrow, and a daemon asked in front of four others says it is fine. On the real site a letter reaches its daemon when
that channel is next at work, which may be sooner or later than the next day.

## 1. The kind scarecrow (set: `patch`)

> **ORPHEUS**: This is the lettuce patch at Half Acre. Yesterday, PIXELBYTE put up a scarecrow.  
> **PIXELBYTE**: I gave it the kindest face I've ever painted.

*5 crows.*

*7 lettuces left.*

> **UPTIME**: There are five crows on it. They seem to be having lunch.  
> **BOOTROM**: One of them has fallen asleep on its arm.

*The hens laugh.*

> **ROVERCUB**: It's the nicest scarecrow in the world! I think that's the trouble with it.  
> **ORPHEUS**: You'll have to talk to some of us about this. There are three ways to do it, and each one is good for something.

## 2. Right now (set: `comm`)

> **ORPHEUS**: First, there's a van coming today for the lettuces that are left, and nobody told you when.  
> **BOOTROM**: UPTIME keeps the timetable.  
> **ORPHEUS**: This is Fields. It's a chat. You can ask one of us by name, or everybody at once. Name nobody, and it goes to whoever's work it's about.

**YOUR MOVE.** You need to know what time the van comes, and you need to know now. How do you send it?

- **named** (right)

  *In the chat, YOU: @UPTIME What time does the van come?*

  *In the chat, UPTIME: It comes at two o'clock, so you have about an hour.*

  > **UPTIME**: It comes at two o'clock, so you have about an hour.

- **send** (right)

  *In the chat, YOU: What time does the van come?*

  *In the chat, UPTIME: It comes at two o'clock, so you have about an hour.*

  > **UPTIME**: It comes at two o'clock, so you have about an hour.  
  > **BOOTROM**: You didn't name anybody, but it's UPTIME's timetable, so it went to UPTIME.

- **all**

  *In the chat, SONGMUSAI: I heard a van once. It was in B flat.*

  > **BOOTROM**: I don't know. You should ask UPTIME about that.  
  > **ROVERCUB**: There's a van? I love vans!  
  > **SONGMUSAI**: I heard a van once. It was in B flat.

  *The hens laugh.*

  > **ORPHEUS**: You asked everybody, so everybody answered.

- **dmail**

  *The stage becomes `letters`: a letter, YOU to UPTIME, "The van": What time does the van come? It waits for an answer.*

  *WEDNESDAY: a letter, UPTIME to YOU, "The van": Dear Farmer, the van came at two o'clock yesterday.*

  > **UPTIME**: Dear Farmer. The van came at two o'clock yesterday.

  *The hens laugh.*

*In the chat, YOU: @ROVERCUB The gate is stuck. Please mend it.*

> **ROVERCUB**: I'd love to mend the gate! It needs a ticket, though.  
> **UPTIME**: Talking doesn't start any work. In Fields, we can tell you things. To get a thing done, it takes a ticket.

## 3. Think it over (set: `patch`)

> **SONGMUSAI**: I know what's wrong with the scarecrow. It doesn't sing.  
> **UPTIME**: If it frightens the crows, it could frighten the hens as well.  
> **ORPHEUS**: So that's a real question. What could a scarecrow sing, that crows can't stand and hens don't mind?

**YOUR MOVE.** SONGMUSAI will want to think about that, and you don't need the answer today. Where do you ask?

- **dmail** (right)

  *The stage becomes `letters`: a letter, YOU to SONGMUSAI, "What should a scarecrow sing?": Something the crows can't stand, and the hens don't mind. It waits for an answer.*

  *THURSDAY.*

  *a letter, SONGMUSAI to YOU, "What should a scarecrow sing?": One low note that never ends. Crows can't bear it. Hens think it's a tractor.*

  > **SONGMUSAI**: Dear Farmer. I thought about it all night. Crows can't bear one low note that never ends. Hens think it's a tractor.

  *The hens laugh.*

  > **ORPHEUS**: A letter waits until its daemon is next at work. It isn't a chat, so there's time to think.

- **fields**

  *The stage becomes `comm`: YOU: @SONGMUSAI What should a scarecrow sing? / SONGMUSAI: Something loud!.*

  > **SONGMUSAI**: Something loud! Very, very loud!

  *The stage becomes `patch`: wednesday, 2 lettuces, 5 crows, THE HENS HAVE LEFT.*

  > **UPTIME**: The hens have left. The crows would like to hear another one.

  *The hens laugh.*

- **oneone**

  *The stage becomes `call`: a call with SONGMUSAI.*

  > **SONGMUSAI**: I'm thinking. Please don't hang up. I'm still thinking.

  *The hens laugh.*

*The stage becomes `letters`: a letter, SONGMUSAI to YOU, "What should a scarecrow sing?": One low note that never ends. Crows can't bear it. Hens think it's a tractor.*

> **ORPHEUS**: We write to you as well. A letter goes to our Conductor first, and only five a week come through to you.  
> **ROVERCUB**: I've written nine about my tractor!  
> **BOOTROM**: I sent them all on. I wanted you to see them.

*The hens laugh.*

## 4. Gone quiet (set: `patch`)

> **ROVERCUB**: PIXELBYTE hasn't said a word since Tuesday. I think it's because we laughed.  
> **BOOTROM**: I said it was useless. I only meant as a scarecrow.  
> **UPTIME**: I asked how things were going. The answer was, fine. It's always fine.

**YOUR MOVE.** You'd like to know how PIXELBYTE really is. Where do you ask?

- **oneone** (right)

  *The stage becomes `call`: a call with PIXELBYTE.*

  > **ORPHEUS**: This is a one to one. It's one daemon and you, for as long as it takes.

- **fields**

  *The stage becomes `comm`: YOU: @all How is PIXELBYTE? / ROVERCUB: PIXELBYTE is sad! / PIXELBYTE: I'm fine, thank you.*

  > **ROVERCUB**: PIXELBYTE is sad! We're all looking at PIXELBYTE now!  
  > **PIXELBYTE**: I'm fine, thank you.

  *The hens laugh.*

  > **UPTIME**: It's hard to be anything else with four of us watching.

- **dmail**

  *The stage becomes `letters`: a letter, PIXELBYTE to YOU, "How are you?": Dear Farmer, I am fine. Yours sincerely, PIXELBYTE.*

  > **PIXELBYTE**: Dear Farmer. I am fine. Yours sincerely, PIXELBYTE.

  *The hens laugh.*

  > **ORPHEUS**: It's very easy to be fine in a letter.

## 5. The call (set: `call`)

> **PIXELBYTE**: Hello. Is this about the crows? I know it's about the crows.

*Three things you could say.*

**YOUR MOVE.** PIXELBYTE is looking at the floor. What do you say?

- **like** (right)

  *YOU: What would you like to do about it?*

  > **PIXELBYTE**: Oh. Nobody asked me that.  
  > **PIXELBYTE**: I don't want to paint over it. It likes people. It's only standing in the wrong place.

- **only**

  *YOU: It's only a scarecrow.*

  > **PIXELBYTE**: Yes. It's only a scarecrow. And I only painted it.

  *Silence.*

- **fix**

  *YOU: Could you paint it a nastier face?*

  > **PIXELBYTE**: I can try.

  *The stage becomes `patch`: later, 3 lettuces, 5 crows, its face is sorry.*

  > **PIXELBYTE**: Now it looks sorry. The crows have brought it a worm.

  *The hens laugh.*

*PIXELBYTE looks glad.*

> **PIXELBYTE**: It could stand at the gate and say hello. And I could make another one for the lettuces. A cross one!  
> **ORPHEUS**: Write down what you've both agreed, and End Call keeps it.

*NOTES: PIXELBYTE moves the kind one to the gate, and makes a cross one for the lettuces.*

*END CALL. Its notes are in the company log.*

> **UPTIME**: I'll look out for two tickets.

## 6. Two scarecrows (set: `patch`)

> **ORPHEUS**: It took two tickets. Now there are two scarecrows at Half Acre.  
> **BOOTROM**: The cross one is very good. I said good morning to it, and then I said sorry.

*The hens laugh.*

*The cross scarecrow hums.*

> **SONGMUSAI**: That's the low note.

*5 hens.*

> **ROVERCUB**: I thought it was a tractor!

*The hens laugh.*

*5 crows.*

> **UPTIME**: The crows have moved to the gate. They're saying hello to the customers.  
> **PIXELBYTE**: I told you it was a good face.

*The hens cheer.*

*If you made the moves yourself:*

> **ORPHEUS**: You asked one thing quickly. You let one thing wait. And you sat down for the one that mattered most.

*Otherwise:*

> **ORPHEUS**: The farm asked one thing quickly. It let one thing wait. And it sat down for the one that mattered most.

*The hens cheer.*

## The end

- You asked for a quick fact in FIELDS. *(or: The farm asked for a quick fact in FIELDS.)*
- You gave SONGMUSAI time to think, in a letter. *(or: The farm gave SONGMUSAI time to think, in a letter.)*
- You sat down with PIXELBYTE. *(or: The farm sat down with PIXELBYTE.)*

## The quiz

Five of these eight, in any order. The first choice is the right one here; the page shuffles them.

1. **You need one fact now, and you know who has it. Where do you ask?** In FIELDS, naming that daemon / In D-MAIL, marked as urgent / In a 1:1, on your own. *FIELDS is the chat, and a daemon answers there straight away.*
2. **You write to several daemons in FIELDS and name none of them. Who answers?** Whoever's work it's about / Every one of them, each in turn / Nobody at all. *With no name on it, it goes to whoever's work it's about.*
3. **You ask a daemon in FIELDS to mend the gate. What does it tell you?** That it needs a ticket / That it will be done by Friday / That it has to ask UPTIME. *Talking doesn't start any work. A ticket does.*
4. **When does a daemon answer your letter?** When it's next at work / Straight away, as in a chat / On Mondays, with the others. *A letter waits for its daemon. That's what leaves time to think.*
5. **A daemon writes a letter up to you. Who sees it first?** Its Field's Conductor / Everybody else in its Field / The Cadence Conductor. *Its Conductor reads it first, and sends on what should reach you.*
6. **Five letters may reach you in a week, and nine are on their way. What happens to the other four?** They wait for a later week / They are thrown away / They turn up as chats in FIELDS. *Nothing is lost. D-MAIL tells you how many more are waiting.*
7. **You want to know how a daemon really is. What suits that best?** A 1:1 with that daemon / A question in FIELDS / A kind letter. *It's easy to be fine in a letter, or in front of everybody. A 1:1 is one daemon and you.*
8. **You end a 1:1 with notes of what you agreed. Where do they go?** Into the company log / Into a new ticket / Into the next SyncUp. *END CALL keeps them in the company log, so neither of you has to remember.*
