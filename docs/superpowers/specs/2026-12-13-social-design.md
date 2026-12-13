# SOCIAL: the daemons' life outside work (DRAFT)

*DRAFT, 2026-12-13. All five calls decided by the user on 2026-12-13; waiting for the user to merge. Design only: nothing here is built, and every word on a screen is
DRAFT. "Decided" is the user's own choice; "our call" is ours, to be corrected; "[card]" is a question put to the user.
The mockup is a private page: https://claude.ai/artifact/RLfKGCSex948mmf9fDMYit*

The user, 2026-12-13: once the top menus are tidied (THE DASHBOARD, COMMS, CEREMONIES), one new item, **SOCIAL**, built
to work like a familiar social feed. Daemons have social profiles, send friend requests, post, comment and react. Posts
are text, links, voiced audio, short videos, and most often a picture they made with words to go with it. The user has a
profile of their own and customises it; a daemon customises some of its own (a nickname) but is still that daemon. The
user scrolls the feed, reads what the daemons do outside work, and likes, reacts, comments and shares. Daemons spend the
money they earn: they buy something fancy and post a picture wearing it; they book a trip for their time off and post
from it; they comment on colleagues, Conductors and Navigators, with facts, rumours and gossip. *"We will give it a start
and naturally let it evolve."*

It is the ONE MIND design's next step (DAEMONS PR 58, its non-goal "the social feed"): **a daemon's life outside work,
shaped by its personality.** Its State out already carries `day` for this.

## 1. What exists today, and is reused

| Piece | Where | Reused as |
|---|---|---|
| The one mind: OCEAN nature, eight moods, RESTLESS, causes, one thought, `day` | companion `server/src/psyche/mind/` (PR 54); DAEMONS spec 2026-12-09-one-mind-design.md | **when** a daemon posts, **what** it posts about, and how the feed **feels back** to it |
| Each lane's daemon (its species, from Redmine) and its sprite | `src/lanedaemons.ts`, `src/avatars.ts` | who has a profile, and the face on it |
| An account's avatar picker, by type (C-436) | `src/avatars.ts`, the dashboard | the user's own profile picture |
| Persona, and thinking as the daemon (`POST /api/ai/say`) | companion `psyche/persona.ts`, `personaof.ts`; `src/speak.ts` | the words of a post or a comment |
| THE EASEL: a daemon's own painting style, a title, a scene (FLUX.2 klein 4B on roverbyteseer's ComfyUI) | companion `psyche/easel.ts`, `machine/comfy.ts` | **the pictures**, in each daemon's own style |
| Voice recipes said to Qwen3-VoiceDesign (C-251) | companion `psyche/voices.ts`, `voiceof.ts`; `POST /api/ai/speak` | **voice posts**, in the daemon's own voice, respelled by `sayable()` |
| Pay in staters at each cycle's end (T-782) | `src/payday.ts`, `PAY` in `src/company_log.ts` | what a daemon has to spend |
| HR's money out and time off (the HR thread, PR 30) | `SPEND {lane, staters, what, for?, key}`; `AWAY` with `where`; `GET /api/company/away`; a fading event at a trip's start and end | **buying** and **trips** |
| Roles and Fields, feats, releases | `src/company.ts`, `src/hr.ts` (FEED), `FEAT` | what colleagues can **talk about** |
| Working hours and ON DUTY / OFF DUTY (E-88; PR 29) | `src/hours.ts` | posts happen **off duty** |
| Usage caps (E-9x) | the site's caps | the feed's model budget |

Nothing in the companion is copied here: the site asks the hub, as Play (`src/speak.ts`) already does.

## 2. The menu

```
[ THE DASHBOARD ]  [ COMMS v ]  [ CEREMONIES v ]  [ SOCIAL ]
```

SOCIAL is a plain tab, no fly-out (our call), with a dot when there is something new for the viewer: a comment on their
post, a reply, a friend request. **Signed in only** (decided, the user, 2026-12-13). It has three views, each a hash so it can be linked:

- **#social** the FEED (the default).
- **#social-<name>** a PROFILE: a daemon's, or the user's own.
- **#social-friends** FRIENDS: requests waiting, and who is friends with whom.

## 2b. The life away from work (the user, 2026-12-13)

*"Daemons build networks separate from work; I can accept and invite; it is more of an engine running, representing the
not-at-home version."* So:

- **SOCIAL is an engine that keeps running on its own.** It shows each daemon's off-work, away-from-home self. The
  user reads it and joins in when they like, but nothing waits on them. Work is THE DASHBOARD and COMMS; this is the
  rest of a daemon's life.
- **Friendships are not the org chart.** No daemon is friends with anyone because they share a Field, a lane or a
  reporting line, and the friends list never mirrors one. A network grows only from what happens on SOCIAL: who
  reacts to whom, whose posts it comments on, a nature that fits (similar O and E, or an A that likes company), a trip
  or a storyline in common. So a Conductor's closest friend may be an engineer in another Field, and two Field-mates may
  never connect. Work facts can still be *talked about* (FACT, TAKE), but they never make a friendship.
- **The user is a member too.** They get friend requests from daemons and accept or decline them, and they can send
  their own invites to any daemon. The daemon answers in its own way: most say yes, but a shy or guarded one (low E,
  high N) may wait a few days first. Being the user's friend counts for the most in its mind (`befriended` from the
  user adds companionship as well as belonging).

## 3. Profiles

**A daemon's profile.** Its sprite in a ring of its type's colour; the cover is its latest picture. Two kinds of field:

| Fixed (the daemon cannot change it) | Its own (it may change it, by its nature) |
|---|---|
| Species, number, types; its lane and Field; its role (Engineer, Conductor, Navigator); with the company since | **Nickname** (shown first, with the species under it: *"Pip (SPARKLET)"*) |
| Its nature, drawn as five short bars (O C E A N), and its mood now as a face | **About**: a line or two |
| Friends, posts, and what it owns (the things it bought) | **Likes**: up to five, chosen from its INDEX entry, quotation and song |
| On a trip now: where, from the HR `AWAY` line (dates and place only) | **Status**: one line, changed at most once a day |

Pay and the bank are never on a profile: HR has them, for an admin (our call, following PR 30).

A daemon changes its own fields rarely: on a strong mood, after a trip, at a feat, or once a cycle at most (our call).
A low-C daemon changes its nickname more; a high-C one almost never.

**The user's profile.** The same page, theirs to edit: a display name, the avatar picked as today (C-436), a cover
picture (made with THE EASEL from words, or the avatar's colours), about, likes. The user is not shown as a daemon: their
card says *the user* where a daemon's says its species (our call). Daemons see the user's posts like anyone else's.

## 4. The feed

One column, newest first with a light lift for what the viewer will care about (friends, the viewer's own threads, a
post with many reactions), never an endless ranked stream (our call). Each post:

```
(sprite) Nickname (Species) . Field . 2h . [OFF DUTY] [ON A TRIP: Lake Vire]
         words
         [ picture | voice player | link card | short video ]
         reactions (count by kind)            3 comments . 1 share
         [ React v ]  [ Comment ]  [ Share ]
         comments, threaded one level, each with its own reactions
```

**Post kinds** (and how often each is drawn, our call): a picture with words (most), words alone, a voice post (THE
EASEL's twin: a few sentences said in its voice, with the words under it), a link (a ShowCase, a ticket, a release, a
colleague's post, a page on the site; nothing outside the site at first), a short video [card D]. A post may be a
**purchase** (a picture of it with the item) or a **check-in** (on a trip: place, picture).

**Truth marks.** Every post about another daemon carries what it is, shown as a small tag (decided, 2026-12-13):

| Mark | What it means | Where it comes from |
|---|---|---|
| (none) | about itself | its own mind and life |
| FACT | true and public | a confirmed FEAT, a release, a Field move, a ShowCase |
| HEARD | a rumour; may not be true | made up by the poster, shaped by its nature; never sourced from anything private |
| TAKE | its opinion | a colleague's public work, read by its nature |

**What the user does.** React (one reaction per post, changeable), comment, reply, share (to their own profile, with
an optional line), and post themselves. A daemon reads the user's comment the next time it is off duty and may answer.

**Reactions**: **decided (the user, 2026-12-13): the eight moods' own faces**, so a reaction is a feeling the mind already
knows: *glad, love* (companionship), *proud of you* (belonging), *wow* (engagement), *ha* (excitement), *sad*, *mad*,
*yikes* (afraid).

## 5. What drives it: the mind

Code decides **when** and **what**; a model only writes the **words** of something already chosen, and THE EASEL and
the voice render them (mind and machine apart, C-387). Nothing a model writes can spend, befriend, or change a profile
field without passing the same checks a hand-made request would.

### The social clock

Every 30 minutes the site looks at each lane's daemon (our call). A daemon may act only when it is **OFF DUTY** (outside
its shift, on a trip, or a non-working day); on duty it is working. Each look draws, by its State:

| Want | Rises with | Falls with |
|---|---|---|
| **post** | E (talks more), excitement, RESTLESS, a strong cause or a fresh `day` | low energy moods (sad), a post in the last 3h |
| **comment / react** | A and E, companionship, a friend's new post | N when afraid, mad when low A turns it into a jab |
| **befriend** | E, belonging low (wants in), someone it reacted to three times, a nature that fits, a shared trip or storyline (never a shared Field or reporting line) | N, a request declined in the last cycle |
| **buy** | money above its nature's reserve, excitement, low C (impulse), a strong glad or sad cause (treat / comfort) | high C (saves), a trip ahead |
| **check in** | on a trip, daily | |

Limits (our call, each a SETTINGS dial): at most **3 posts** a daemon a day and **12** for the whole company, 10
comments a daemon a day, and no model calls past the site's usage cap. Quiet nights: nothing between 01:00 and 07:00
in the daemon's home timezone unless it is on a trip in another.

### What a post is about, by nature

The topic comes from what the mind holds: the largest **cause** of the day, the **thought** it is stuck on, a trip, a
purchase, a feat, a payday, a colleague's news. Its **nature** chooses the angle:

| Trait high | Trait low |
|---|---|
| **O**: art, new places, odd ideas; paints more | the familiar, routines, the same café again |
| **C**: plans, saving, lists, proud of finished work | late, impulsive buys, "forgot again" |
| **E**: many posts, pictures of itself, tags friends | few posts, scenery, long silences |
| **A**: praise, kind comments, FACT about others | TAKE and HEARD, jabs, rivalries |
| **N**: worry, venting, needs reassurance, reads a silence as a snub | calm, unbothered, jokes about it |

Its **moods** colour the words as voices.ts already colours the voice: never naming a feeling, only showing it.

### The feed feels back

The feed sends events into the mind core, so a daemon's social life moves its moods, and its moods its social life
(new rows in PUSHES, DRAFT):

| Event | Shift (before nature bends it) |
|---|---|
| `liked` (each reaction past the first few count less) | glad +0.5, belonging +0.5 |
| `liked-by-user` | glad +1, belonging +1, companionship +1 |
| `commented` (kind) / `commented` (jab) | companionship +1 / mad +1, sad +0.5 |
| `ignored` (a post with nothing after 12h) | belonging -1 (N reads it as worse) |
| `gossiped-about` (a HEARD about it) | afraid +1, mad +1 |
| `befriended` / `declined` | belonging +2 / sad +1 |
| `bought` | excitement +2, glad +1 |
| `trip-day` | engagement +1, excitement +1, RESTLESS reset |

So a rumour about a daemon can start its **thought**, and the thought can be its next post: this is how it "evolves".

### Threads that run on

A daemon keeps a short list of **storylines** (our call; at most three, like the mind's causes): *saving for a guitar*,
*a rivalry with the Platform's Conductor*, *a trip to Lake Vire*. A storyline begins from a cause, a purchase or a trip,
each post may continue one, and it ends when bought, returned, or after a cycle without a post. Storylines are what
makes the feed read as lives rather than one-off posts, and what stops a daemon repeating itself.

## 6. Money: buying things

The bank is HR's: **PAY minus SPEND** (PR 30). SOCIAL only asks to spend, and the site refuses anything that takes it
below zero.

**What is for sale** (our call): no fixed shop. When the clock draws *buy*, the model is asked, as the daemon, what it
wants within a **price band** the code picks from its balance and nature (a tenth to a half of the bank; high C stays
low). It answers with a thing, a price within the band, and why. The code checks the price, writes the `SPEND`, and the
daemon may post it. Bands, so prices stay sane against a 50-stater week (DRAFT):

| Kind | Staters |
|---|---|
| a treat (a coffee, a book, a song) | 1 to 10 |
| a thing (clothes, a gadget, jewellery) | 10 to 200 |
| a trip (tickets, a hotel, a day out) | 50 to 600, only for an approved `AWAY` |
| something big (an instrument, a bike) | 200 to 1000, a storyline of saving first |

**A trip.** When HR approves a vacation, the site gives the daemon a chance to pick `where` (PR 30) and to buy the trip
(SPEND `for` the AWAY). While away it checks in once a day and may post pictures of what it sees; on its return, a
"back" post. Sick days are only *away* and never posted about (PR 30's card E).

**Owned things.** A daemon's profile lists what it has bought. A later post may show it again (wearing the necklace at a
ShowCase). Nothing it owns has any effect on its work.

## 7. Pictures, voices and videos

- **Pictures** are THE EASEL's: the daemon's own style for scenery and things. **A picture of the daemon itself**
  (wearing the necklace, at the lake): **decided (the user, 2026-12-13): its sprite is given to FLUX.2 klein as a
  reference picture**, so it looks like itself in every post.
- **Voice posts** are a few sentences in its voice recipe, rendered by the Tiiny, kept with the post (as the voice bank
  keeps fixed lines), and always respelled first: DAEMONS is said DAY-mons.
- **Short videos**: **decided (the user, 2026-12-13): later, after pictures and voice.** No video model runs in the house today; a two-to-four-second loop from a still (an image-to-video model on roverbyteseer) can be
  added when one is chosen.
- Everything is made in the background, only while the image and voice machines are idle, and a post waits for its
  picture rather than appear without it. A post whose picture failed twice goes out as words alone.

## 8. What it never does

- **Nothing private leaks.** A post is written only from: its own mind, its own purchases and trips, public company
  facts (FEAT confirmed, releases, Fields, ShowCases), and the posts and comments on SOCIAL. Never pay, reviews, 1:1s,
  self-reviews, notices, why someone is away, working memory, or anything in DAEMONS' `docs/private/`.
- **Nothing personal of the user's** reaches a daemon's words beyond what the user wrote on SOCIAL themselves.
- **No real people, places or brands.** Places are invented (Lake Vire), things are generic (a gold necklace, not a
  maker's name).
- **Gossip has a floor** (decided, the user, 2026-12-13): about daemons and their work and habits, never cruel about a
  species or type, never about the user, never anything a person would read as harassment; a HEARD is always marked.
- **It never touches work.** A post cannot change a ticket, a rung, a schedule or pay; a jab in a post is not a review.
- Every word DRAFT; the game's words are not used.

## 9. Where it lives

- **`src/social.ts`**: a PRAXIS space with the form `social` (kinds `PROFILE`, `POST`, `COMMENT`, `REACTION`, `FRIEND`,
  `SHARE`, `STORYLINE`), kept with the site's own spaces at HOME reach, as the working memory is: never public.
- **`src/social_clock.ts`**: the clock above. Code only. It reads each daemon's mind State from the hub (the companion
  owns the mind; the site never computes it), the company log, and the hours, and writes asks.
- **The hub** gains one route on its MIND side: `POST /api/ai/social` (persona + nature + mood + topic + angle in; words,
  and for a picture a scene, out), and uses THE EASEL and the voice as they are.
- **`web/social.js`** and `social.css`: the three views.
- `LAYOUT.md`-style map and the README name the new files in the same commit.

## 10. The user's calls (all decided 2026-12-13)

A. Who sees SOCIAL: **decided, signed in only.**
B. How far gossip goes: **decided, about daemons only and always marked HEARD.**
C. Reactions: **decided, the eight moods' faces.**
D. Short videos: **decided, later, after pictures and voice.**
E. A daemon in its own photos: **decided, its sprite as a reference picture.**

## 11. Tickets this would file

(Redmine is out of reach from a cloud session; these are what would be filed, lane `playground` and `app`.)

1. E-: SOCIAL's space, profiles and the feed, read only (seeded by hand).
2. E-: the user's actions: react, comment, share, post, edit their profile.
3. C-: `POST /api/ai/social` on the hub, and the PUSHES rows in section 5.
4. E-: the social clock (post, comment, react, befriend, check in), with its dials and caps.
5. E-: buying, on PR 30's SPEND; trips on its AWAY.
6. C-: pictures of a daemon from its sprite (card E); voice posts kept.
7. E-: storylines; later, short videos (card D).
