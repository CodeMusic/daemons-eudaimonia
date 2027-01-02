// EUDAIMONIA's server: the front page's frame (C-439), sign-in and the accounts (C-436). No framework, no package at
// run time -- Node 24 runs this TypeScript as it is. It answers only this machine, a home network and the tailnet
// (reach.ts) until the site goes public (C-408), and keeps that rule for the first password after it does.
//
//   GET  /                       the front page (web/)        GET  /sprite/<id>.png   a daemon's front sprite
//   GET  /api/me                 who is signed in, or no one  GET  /api/avatars       the daemons, grouped by type (E-36: and which an agent holds)
//   POST /api/signin  {name, password}                        POST /api/signout
//   POST /api/password {old, new}                             POST /api/avatar  {avatar}
//   GET  /api/accounts           (admin) every account        POST /api/accounts {name, kind, admin?, avatar?, level?}
//   GET  /api/guest  POST /api/guest {on?, areas?, password?}   (admin) E-127: GUEST ACCESS, the shared read-only sign-in (guest.ts)
//   POST /api/register {name, password}   E-78: someone asks for an account, and waits
//   POST /api/accounts/waiting/<id> {do: approve, level} | {do: refuse}   (admin) E-78
//   /fields/...                  E-78: FIELDS and D-MAIL, to the signed in, relayed from Fields' own server (fields.ts)
//   GET  /fields/api/faces       COMMS: each lane's mood face at work, the site's own (fields.ts workFace)
//   POST /api/accounts/<id>      (admin) {action: reset | disable | enable | admin | member | avatar | level | remove, avatar?, level?}
//   GET  /api/company            (admin) E-59, a stub: the Fields and the Navigator, read-only (company.ts)
//   GET  /api/company/log        (admin, or a lane by its Redmine key) E-61, the company log (company_log.ts)
//   POST /api/company/log {do}   a lane asks, as itself; a signed-in admin rules
//   GET  /api/private-merges/count   E-24: how many private files are in conflict, for anyone
//   GET  /api/private-merges, /api/private-merges/<id>  POST /<id> {take | text, hereWas, otherWas}   (admin) private_merges.ts
//   GET  /api/notices (admin) E-63: what the log has to tell the user   POST /api/notices {read: [id]}   the fading ones read
//   GET  /api/company  (admin)  POST /api/company {field, name, about}   (admin) E-59: the Fields
//   GET  /api/company/org  (a lane by its key) T-875: the bands, Fields, lanes, Conductors and workers, for DAEMONS' tools
//   GET  /api/routing  POST /api/routing {ticket, band | field | lane | back, sure?}   (an admin; a lane by its key) E-119
//   GET  /api/ticket/<id>/route  (signed in) E-119: where a ticket is in the org, and where it can go
//   GET  /api/react?on=<id>  POST /api/react {on, face}   E-170: a guest's face on what they can read; a member reads a ceremony's count
//   POST /api/ceremonies/guests {id, read}   E-164: whether a guest reads a ceremony: a lane its own part, a person their own meeting, an admin the whole
//   POST /api/social {do: guests, id, read}   E-163: whether a guest reads a post or comment, its writer's say; a guest's GET is guestView (social.ts)
//   GET  /api/social/picture/<id>.png  (signed in)   a post's picture, painted by the hub (social_clock.ts)
//   GET  /api/social/voice/<id>.mp3  (signed in) and /api/daebook/voice/<id>.mp3 (whoever may read it)   HEAR IT: a post or
//        comment in its speaker's voice, kept or made now (social_voice.ts)
//   GET  /api/social/family  (signed in)   FAMILIES: relationships, askings and children, for the family tree (social.ts)
//   GET  /api/social[?before=&by=]  (signed in, or a lane by its Redmine key)  POST /api/social {do}   SOCIAL (social.ts): a person as themselves, a lane's daemon as itself
//   POST /api/daebook/visitor {avatar?}   DAEBOOK (daebook.ts): a visitor's profile, made on the app's first open: {handle, token}
//   GET  /api/daebook/me | feed?side=life|work&before= | profile/<lane> | people | family (members) | experiment | map | picture/<id>.png   (a visitor's
//        token in X-Daebook-Visitor, or an account by its key, cookie or DAEBOOK app token)   POST /api/daebook {do}: react,
//        follow, save, report, block, rename, avatar, join {name, password, why} (a visitor), claim {visitor}, and a member's
//        comment, post, befriend, unfriend, remove   DELETE /api/daebook/me   (a visitor)   GET /api/daebook/joins (admin)
//   GET  /api/school | /api/school/lesson/<n.n>   POST /api/school {do: enrol|read|quiz|sit|answer}   CALLOW SCHOOL
//        (school.ts): the house course, a learner's marks and certificate (a person, or a DAEBOOK visitor by its token)
//   GET  /api/school/courses | course/<id> | course-lesson/<id> | chat/<module> | paper/<id>   POST /api/school {do: start|
//        another-teacher|rename|regenerate|lesson-done|decide|course-quiz|course-exam|course-answer|ask-teacher}: a member's
//        own course and its teacher, relayed to the hub (courses.ts, stage 4; a visitor is refused, card C)
//   GET  /cs/<number>   a CALLOW SCHOOL certificate's public check page ("not a real qualification")
//   GET  /privacy   the daemon apps 8.2: what the site and its apps keep, and the contact ($EUDAIMONIA_CONTACT), for anyone
//   GET  /api/daebook/reports  POST /api/daebook/reports/<id> {remove}   (admin) what was reported in the app, ruled on
//   GET  /api/hr  (anyone; more to an admin)  POST /api/hr {dial, role?, to}   (admin) E-65: the company of daemons, and its dials
//   GET  /api/company/ladders/<lane>   (admin) E-64: a daemon's rungs, what each may become, and what was said of it
//   GET  /api/company/away  (signed in) PR 30: time away asked for or approved, its place and what the trip cost, for SOCIAL
//   GET  /api/company/available  (the same) which lanes are on shift now, and the company's working hours (E-88)
//   POST /api/company {reporting: conductor | navigator}   (admin) E-95: who the engineers report to, for the 1:1s (company.ts)
//   GET  /api/company/lines      (a lane by its Redmine key) E-95: every reporting line
//   POST /api/company {hours: {days?, start?, end?, fermata?, usageCap?, creditCap?}}   (admin) E-88: the working hours, and FERMATA (hours.ts)
//   GET  /api/duty (signed in)  POST /api/duty {on}   (an admin, a person) the DUTY toggle: call the daemons in, or send them home (hours.ts)
//   GET  /almanac (T-890; /goals goes there)  GET /api/goals[?year=2027] (signed in; a channel by its Redmine key)  POST /api/goals (admin) {do: add | edit | move | done | remove}   T-880: the user's goals; E-134: their Quests, {do: quest-add | quest-edit | quest-campaign | quest-done | quest-remove | quest-place | quest-unplace}
//   GET  /api/challenges[?id= &quest= &campaign= &on= &status= &open=1 &q= &from=] (signed in)  POST /api/challenges (admin) {ticket(s), quest | cycle, ready? | revolution | backlog} | {new, quest}   E-134
//   GET  /api/refinement[?cycle=R2C1F] (admin; the ops lane by its Redmine key: the picks)  POST (admin) {cycle, ticket, place, lane} | {cycle, reset: lane} | {cycle, done, band?}; (ops) {cycle, applied: true}   E-129
//   GET  /api/dials[?field=field-1] (signed in, or a lane by its Redmine key)  POST (admin) {dial, to, why?}   T-786; 6.3 a Field's
//   GET  /api/commands  POST /api/commands {command, arg?}   (an admin, a person) E-87: THE DIALS' COMMANDS, run here
//   GET  /api/metronome (admin, or a lane by its Redmine key)  POST (admin) {lanes?, after?, merge?, ticket?, on?}   E-57, T-896
//   GET  /api/stop  POST /api/stop {which: all | lane, on}   E-58: STOP, seen signed in, turned by an admin
//   POST /api/workspace/guests {id, read}   E-165: whether a guest reads a doc, sheet, deck or file: its maker's say, a person's for their own words in it
//   GET  /workspace/, /api/workspace/home|search   THE MANIFOLD WORKSPACE: signed in only, read from what the site keeps
//   GET  /help, /api/help       HELP: each page's own, and every page of the wiki and the house words searched, for anyone (help.ts)
//   GET  /theoria, /api/theoria[/<id>[/<clip>.mp3]]  E-171: THEORIA, the training show, for anyone (theoria.ts)
//   POST /api/theoria/<id>/quiz   {} draws its quiz, { sitting, answers } marks it; a member's pass is given a certificate
//   GET  /glossary              E-141: THE GLOSSARY, every house word A to Z, for anyone
//   GET  /frm/...                E-27: the FRM's index, demos and retros (frm.ts), for anyone unless SETTINGS says not
//   GET  /api/frm  POST /api/frm {kind, public}   (admin) which of them are public
//   POST /api/frm/ask {cycle, feature, question, history?, voice?}   E-28: a daemon answers about its feature, for anyone; E-81: its code read first (code.ts)
//   POST /api/frm/feedback {cycle, items}         (admin) a demo's feedback: tickets and notes
//   GET  /api/resonance[?cycle=R1C3H]         E-106: (signed in) RESONANCE's numbers, its LINER NOTES and its Revolution
//   POST /api/copilot/say {species, context, talk?, text}   GET /api/copilot/talks[?context=]  /api/copilot/talks/:id
//                                             T-662: (a person signed in, from home) a daemon talks with you about a ticket or a project
//   GET  /api/resonance/solos                 E-108: (signed in) each lane's SOLOS, newest first, for HR
//   GET  /api/ceremonies                          E-90: (signed in) each CEREMONIES item, its rows and how many are NEW to you
//   GET  /api/ceremonies/:kind                    E-90: (signed in) one item's rows, newest first, each NEW or not to you
//   POST /api/ceremonies/seen {ids}               E-90: (signed in) you opened them: no longer NEW to you
//   GET  /api/syncup/:cycle/:field/:wd            E-93: (signed in) one SyncUp, each seat with its daemon
//   GET  /api/syncup/:cycle/:field/:file.mp3      E-93: (signed in) a seat's or a raised hand's voice
//   POST /api/syncup/ask {cycle, field, wd, lane, question, history?, voice?}   E-93: (signed in) your raised hand: the seat's daemon answers, live
//   POST /api/syncup/park {cycle, field, wd | adhoc, lane, history}   E-94: (a person) three rounds unsettled: parked, in WAITING ON YOU
//   GET  /api/oneone/:cycle/:pair  (.mp3)         E-96: (admin) one 1:1 (pair: manager-report), its talk so far, its voice
//   POST /api/oneone/say {cycle, pair, said, voice?}   E-97: (an admin, a person) your turn at a live 1:1: the daemon answers
//   POST /api/oneone/end {cycle, pair, notes?}    E-97: (an admin, a person) the live 1:1 ended: its notes to the company log
//   POST /api/oneone/request {report, manager?}   E-98: (an admin, a person) REQUESTED: oneone.py makes one, in the background
//   GET  /api/parallax/plan                       E-100: (signed in) THE YEAR'S PLAN: the pairs still to come, the user's changes laid on
//   POST /api/parallax/plan {do: drop|restore|swap, pair, with?}   E-100: (an admin, a person) drop or restore a pair, or swap two's days
//   GET  /api/parallax/changes                    E-100: (a lane by its Redmine key) the user's changes, for tools/parallax.py
//   GET  /api/parallax/:cycle/:pair  (.mp3)       E-100: (signed in) one Parallax (pair: a-b), its talk so far, its voice
//   POST /api/parallax/say {cycle, pair, said}    E-100: (an admin, a person) your turn at a live Parallax: the daemon answers
//   POST /api/parallax/end {cycle, pair, notes?, sparked?}   E-100: ended; a spark is offered as an IDEA in WAITING ON YOU
//   POST /api/parallax/request {a, b?}            E-100: (an admin, a person) REQUESTED: parallax.py makes one, in the background
//   POST /api/adhoc/call {topic, question, invite: [Field or lane], ticket?}   E-101: (a person, signed in) an ad-hoc meeting,
//                                                 made by adhoc.py in the background
//   GET  /api/adhoc/:cycle/:id  (.mp3)            E-101: (signed in) one, as a SyncUp; RAISE HAND is /api/syncup/ask with {adhoc}
//   GET  /api/latent  (signed in, or a lane by its Redmine key)   E-102: LATENT cycles in credit, the next, and the calls
//   POST /api/latent/call {why?}                  E-102: (an admin, a person) call the next cycle LATENT, spending a credit
//   GET  /api/egg  POST /api/egg {password}   (admin) THE EASTER EGG's password: set or not, and when
//
// THE EASTER EGG (C-437, egg.ts), for anyone who finds it -- no sign-in:
//   POST /api/egg/open {password}             its door: a pass for this browser, as the cookie eudaimonia-egg
//   GET  /api/egg/carts                       the release, the two carts and the patches that make them, the player's port
//   GET  /egg/patch/<release>/<file>.bps      a release's BPS patch, for a player's own cart (published anyway)
//   POST /api/egg/rom {edition, agreed}       the release's own ROM: with the pass, and the backups ticked
//
// THE DASHBOARD (E-1), for anyone who reaches the site (the user, 2026-11-21, by multiple choice) -- read-only:
//   GET  /api/lane/<lane>            one lane's page: a daemon employee's work, ARETE and history (E-6, redmine.ts)
//   GET  /api/daemon[/<lane>]       E-133: the daemons by Field; one daemon\'s card, to an admin (daemon_card.ts)
//   GET  /api/board                  the lanes at work, what waits on the user, each project's progress (redmine.ts)
//   GET  /api/ticket/<T-n|C-n|E-n>   one ticket: its words, fields and last notes, for its modal
//   GET  /api/talk                   E-31: the questions between lanes' agents and their answers, each lane's daemon
//   POST /api/speak {lane, depth}    E-29: what a lane's daemon says it is doing, at a depth (home, modal, full)
//   GET  /api/speak/<id>             E-29: whether its voice is made yet   GET /api/speak/<id>/voice   the voice itself
//   GET  /api/releases               every release, newest first   GET /api/release/<name>   one release's notes
//   POST /api/ticket/<id>/answer {text, choice?, keep?}   (an admin) answer a ticket that waits on the user (answers.ts)
//   POST /api/ticket/<id>/state {state, why?, of?}   T-893: (an admin) Done, Duplicate (of), Cancelled (why) or Re-Open (why)
//   GET  /will  /api/will                        E-83: (signed in, never a guest) UNIFIED & ALIGNED WILL: the seed, the meeting being held, the doubts, the year kept
//   POST /api/will {do: call | say | pledge | none | settle | plant}   (an admin, a person) the CEO's part
//   POST /api/will {do: slides | tell | hear | down | later | guests}   (the same) THE ROOM: the slides, what is said, the hands, and who lets guests in
//   POST /api/will/voice {id, slide | hand}          (signed in) the voice of words said in the room, as /api/speak's
//   POST /api/will/hear {audioBase64, audioMime}     (an admin, a person) the microphone: what was said, as words. Neither is kept
//   POST /api/will/ask {id, what: words | promise | doubt | hand | slide | answer, field?, slide?, hand?, said?}     (an admin, a person) one Field's daemon is asked, and its answer kept
//   GET  /api/gameplan[?cycle=R2C2F]  POST {cycle, ticket, estimate}   T-894: (an admin) the next cycle's estimates; (ops, by its key) POST {cycle, fields, tickets} | {cycle, applied: true}
//   GET  /api/ready   POST {rows}   T-896: (an admin) every pull request in Code Review, and AUTO MERGE; (ops, by its key) what reviews.py found
//   POST /api/ticket/<id>/approval {approval}        T-896: (an admin) why only the user merges it; "" lets it go
//   POST /api/ticket/<id>/step {title, body?, lane?, project?}  /step-of {of}  /link {to, as, off?}  /qa {do, failed?, why?}   T-897: (an admin) Waysteps, links, and a QA ticket's set
//   POST /api/ticket/<id>/estimate {estimate}        T-894: (an admin) an open ticket's estimate
//   POST /api/ticket/<id>/testing {testing}          T-893: (an admin) how a Done ticket's testing stands
//   GET  /release/<group>/notes.pdf  a sealed group's notes          GET /art/player[/reason|/instinct].png   the player
//   GET  /api/machines               E-26: each machine's load (its sessions and agents to the signed in)
//   POST /api/machines               E-26: a machine's sample, with the machines' key (X-Machines-Key)
//   POST /api/names {first?, last?}   E-144: (a person) their own two names, told to them and the admins alone
//   GET  /api/characters            E-145: (an admin) their characters, the stock, and which is their face; POST {do: draw | upload | wear | discard}
//   GET  /face/<picture>.png         E-145: one of them, to anyone signed in
//   GET  /farm-mark, /farm-mark-quiet  E-162: the farm's logo in use, or ?cycle= the one a ShowCase keeps, to anyone; ?id= any, to an admin
//   GET  /api/farm-marks             E-162: (an admin) the farm's logos; POST {do: draw | discard}; choosing one is POST /api/company {farm: {mark}}
//   GET  /farm.css                     E-144: the site's colours, where the farm has changed them (farm.ts)
//   POST /api/alias {alias}         E-128: (a person) a second name of their own, or null for none: it signs in too, and is the one shown
//   GET  /api/player                 E-8: which player WAITING ON YOU draws, and why   POST /api/player {player} (signed in)
//   GET  /api/changes                what was pushed lately in each repository, and the open pull requests, each with
//                                    the lane whose daemon is to review it (changes.ts)
//   GET  /api/tests                  E-54: each repository's and suite's latest result (tests.ts)
//
// THE SPACES (E-10): every space PRAXIS holds, its tickets and each ticket's page -- the mirrored ones (Redmine's, until
// the cut-over) for anyone, a space of the site's own when signed in or public; changes only to the site's own:
//   GET  /api/spaces                 every space: its counts, kinds and states        GET /api/space/<PREFIX>   its tickets
//   GET  /api/item/<HANDLE>          one ticket: every field and note, its links and history, whether it can be changed
//   POST /api/spaces {title, prefix, reach?}                   (signed in) a space of the site's own
//   POST /api/space/<PREFIX>/items {kind?, title, description?, lane?, priority?, order?, ...}   (signed in) a ticket
//   POST /api/item/<HANDLE> {action: set | state | note, field?, value?, state?, text?}   (signed in) a change
//   POST /api/space/<PREFIX> {public: true | false}   (its maker or an admin) E-4: made public, or private again
//   GET  /api/space/<PREFIX>/initiatives    INITIATIVES: a space's, each with its tickets counted
//   POST /api/space/<PREFIX>/initiatives {title, outcome?, why?, description?, measures?, owner?, target?, state?}   (signed in)
//   POST /api/enhance {what, blocks: {key: words}, only?}   (signed in) the house model's rewrite of a form's blocks, a job;
//   GET  /api/enhance/job/<ID>             its answer when it has one: {state, result: {blocks, model}}
//
// TYPES and TENANCIES (E-35, tenancies.ts): a type of management, and the tree of spaces made from it -- signed in only:
//   GET  /api/types                  every type (kept and starter), the states in use, the run modes and components
//   POST /api/types {form}           a type kept, or rewritten under its name
//   GET  /api/tenancies              every tenancy, as its tree of levels
//   POST /api/tenancies {type, title, prefix?}                  a tenancy made from a type
//   POST /api/tenancy/<id>/levels {title, prefix?}             a level under one of its spaces
//   POST /api/tenancy/<id>/words {words?, mode?}               a level's own words and run mode, carried down
//   POST /api/tenancy/<id>/act {do: make | state | set | note | ask, ...}   E-38: a change, routed by the level's run mode:
//                                    done, or proposed to WAITING ON YOU; what leaves the walls is always asked; STOP refuses
//   GET  /api/tenancies/waiting      E-38: WAITING ON YOU across every tenancy   POST {proposal, take}  a person rules on one
// DRAFTED BY DESCRIPTION (E-42, drafted.ts): the house model drafts, nothing is kept until a person takes it:
//   POST /api/drafts/type {sentence}      a job: a draft type for the builder, and what it guessed
//   POST /api/drafts/agent {role}         (admin) a job: a draft agent -- a free daemon that fits, its voice, walls and mind
//   GET  /api/drafts/job/<id>             the asker's own job: {state: thinking | done | failed, result?, error?}
//   POST /api/drafts/agent/take {draft}   (admin) the agent hired: its account made and its hire card kept
//   GET  /api/hires                       (admin) every hire card
//
// WORKING MEMORY for the agents (E-12, mind.ts): what each lane's daemon has in mind now, written as the lane by
// tools/tickets.py with the lane's own Redmine key (X-Redmine-Key), shown on its page and tile to someone signed in:
//   GET  /api/mind/<lane>            what it holds        POST /api/mind/<lane> {hold, about?, from?, private?} or {letGo: about | true}
//   GET  /api/minds                  what a guest reads of it (E-169, mind_guests.ts)
//   POST /api/minds/guests {about | id, read}   the channel opens one of its own to guests, or locks it; an admin {lane, id, read} locks any, and lifts that
//
// PRESENCE (E-48, presence.ts): whether a lane's agent is at its keyboard, from the heartbeats its sessions post as they
// work (DAEMONS' tools/presence_beat.py, a Claude Code hook), with the lane's own Redmine key; shown on THE DASHBOARD:
//   POST /api/presence/<lane> {session, beat: working | waiting | ended}
//
// C-767: RoverByte calls it with X-Text-Key, on this machine, for what the project lead texted and said yes to (bytext.ts).
// An agent calls the API with `Authorization: Bearer <its key>`; a person's browser with the session cookie. A POST
// from a browser must come from a page of this site (its Origin is this Host), as JSON -- another site's page cannot
// sign anyone in, out or anywhere else.
import { ties } from "./waysteps.ts";   // T-897
import { comms, letters, pace, serves, sharedBy } from "./daemon_card.ts";   // E-133
import { pieces, seats } from "./form.ts";   // E-131
import { askHub, relayed, STUDIO_CSP, STUDIO_FILES, throughRelay, type Hub } from "./downdrift.ts";   // C-507
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { pipeline } from "node:stream";
import { createReadStream, readFileSync, existsSync, statSync } from "node:fs";
import { extname, join } from "node:path";
import { Agreed, type Lead, type Voice } from "./agreed.ts";   // E-166
import { LetterGuests } from "./letter_guests.ts";
import { bytesOf, NO_SUCH, OneOneGuests, recording, type Told } from "./oneone_guests.ts";
import type { LetterReader } from "../fields/src/dmail/reader.ts";
import type { CommReader } from "../fields/src/reader.ts";
import { CommGuests } from "./comm_guests.ts";   // E-167
import { byText, mayByText } from "./bytext.ts";   // C-767
import { moodWord } from "./mood_words.ts";
import { askFields, fieldsCall, fieldsPage, workFeeling } from "./fields.ts";   // E-78
import { inward, outward, type Aliases } from "./alias.ts";
import { type Account, type Accounts, isPlayer, LEVELS, levelOf, type Kind, Refused, calledOf, faceOf, namesOf, shown, shownToSelf } from "./accounts.ts";
import { appList, appMay } from "./apps.ts";
import { type GamePlayer, which } from "./player.ts";
import { type Machines, shaped } from "./machines.ts";
import { createHash, timingSafeEqual } from "node:crypto";
import type { Avatars } from "./avatars.ts";
import { company, type Fields, fieldsNow, type LaneNote, lines, openAdmins, type Reporting, providerUrl, retiredNow, unseatedNow } from "./company.ts";   // E-59, E-95
import { endpoints, goesOut, type HarnessKeys, keyOf, kindOf, KINDS, money, readiness, tryHarness } from "./harnesses.ts";   // E-150
import type { WorkingHours } from "./hours.ts";   // E-88
import type { CompanyLog } from "./company_log.ts";   // E-61
import { forCadence, forChannel, forPlace } from "../web/company_held.js";   // E-155: one rule for the pickers and for here
import type { Notices } from "./notices.ts";   // E-63
import type { Hr } from "./hr.ts";   // E-65
import type { TeacherCard } from "./faculty.ts";   // the CALLOW SCHOOL design
import { type Egg, isEdition } from "./egg.ts";
import { ESTIMATES, isDone, isFinal, isSetAside, TESTING, byQueue, LANES, PROJECTS, TICKET_ID, waitsOnUser } from "./redmine.ts";
import type { Tickets } from "./tickets.ts";
import { chain, type May, placeOf, placeSaid, type Sends, sendTo } from "./routing.ts";   // THE ROUTE: band > Field > lane
import { isActive, newestAsks } from "./talk.ts";   // E-47: newestAsks
import { DEPTHS, type Depth, type Speaker } from "./speak.ts";
import type { Sight } from "./sight.ts";   // E-80
import { Guest } from "./guest.ts";   // E-127
import type { People } from "./people.ts";   // E-177
import { type AdHoc, ADMIN_ONLY, CEREMONIES, type Ceremonies, ceremonyAt, isCeremony, ITEMS, type Parallax, reported, type Row as CeremonyRow, oneoneAbout, oneoneHow, parallaxAbout, parallaxHow, syncupAbout, syncupHow } from "./ceremonies.ts";   // E-90, E-93, E-96, E-100
import { CeremonyGuests } from "./ceremony_guests.ts";   // E-164
import { type PlanChanges, yearView } from "./parallax.ts";   // E-100
import type { Latent } from "./latent.ts";   // E-102
import type { LiveOneOnes, RunOneOne } from "./oneones.ts";   // E-97, E-98
import type { Seen } from "./seen.ts";   // E-90
import { garbled } from "./mind.ts";
import { MindGuests } from "./mind_guests.ts";   // E-169
import { actorOf, type Spaces } from "./spaces.ts";
import type { LevelView, Tenancies } from "./tenancies.ts";
import type { Theoria } from "./theoria.ts";
import { px } from "./praxis.ts";
import { type Answers, ticketChoices, ticketQuestion, doorSaid } from "./answers.ts";
import type { Releases } from "./releases.ts";
import { type Held as InMind, isLane, type Minds } from "./mind.ts";
import { handleFrom, FACES, isAway, MARKS, type Social } from "./social.ts";   // SOCIAL (plan stage 2)
import { forAnyone, type Resonance } from "./resonance.ts";   // E-106: RESONANCE
import { pictureBytes } from "./social_clock.ts";   // SOCIAL stage 4
import { saidIn, type Said, type SocialVoices } from "./social_voice.ts";   // HEAR IT
import { GUEST_FACES_AN_HOUR, unpriced, type Daebook, type Viewer } from "./daebook.ts";
import { Held, isName, sameName, tells, type Check } from "./guest_safe.ts";
import { experiment, type ExperimentSource } from "./experiment.ts";
import { checkPage, type School } from "./school.ts";
import type { Courses } from "./courses.ts";   // CALLOW SCHOOL stage 4: a member's own course and its teacher   // CALLOW SCHOOL, the daemon apps stage 3   // DAEBOOK stage 1: the filter and the door
import { BEATS, type Beat, type Presences } from "./presence.ts";
import { type Inline, Jobs, type Tiiny } from "./tiiny.ts";
import { draftAgent, draftType, Hires, said } from "./drafted.ts";   // E-42
import { type Copilot, Refusal } from "./copilot.ts";
import type { Changes } from "./changes.ts";
import type { Tests } from "./tests.ts";   // E-54
import { MERGE_BODY_MOST, type PrivateMerges } from "./private_merges.ts";   // E-24
import { type Ready, since, toMerge } from "./merges.ts";   // E-58, T-896
import type { Dials } from "./dials.ts";   // T-786
import type { Refinement } from "./refinement.ts";   // E-129
import type { GamePlan } from "./gameplan.ts";   // T-894
import { accord, accordWords, flowers, places, stagesOf } from "./accord.ts";   // E-168
import { accepting, agreed as agreedNow, could, growth, guestWill, heard, OFFERS_MOST, promised, SHOWN_MOST, stands, told, WILL_MOST, type FieldNow, type Voice as Speaks, type Wills } from "./will.ts";   // E-83
import type { Later } from "./will_later.ts";
import type { WillKind } from "./social_clock.ts";
import * as theRoom from "./will_room.ts";
import { BACKLOGS, FRM_CYCLE, type Mark, type Marks, revolutionOf } from "./marks.ts";   // E-134
import { almanac, GOALS_MOST, HORIZONS, roomFor, SIZES, THIRDS, type Goals } from "./goals.ts";   // T-880, T-890
import { cycles as frmCycles } from "./calendar.ts";
import type { Commands } from "./commands.ts";   // E-87
import type { MetronomeChoices } from "./metronome.ts";   // E-57
import type { Stops } from "./stop.ts";   // E-58
import type { Play } from "./play_server.ts";   // E-66
import type { CodeReader } from "./code.ts";   // E-81
import { askAbout, askHow, bestSuited, type Frm, type Kind as FrmKind, type Run } from "./frm.ts";   // E-27, E-28
import type { Help } from "./help.ts";   // HELP
import type { Farm } from "./farm.ts";   // E-144
import { askedMark, type FarmMarks } from "./farm_marks.ts";   // E-162
import type { Characters, Draws } from "./characters.ts";   // E-145
import { home as workspaceHome, search, tabsFor, tabsForGuest, unread } from "./workspace.ts";
import { guestAnswer, WorkspaceGuests } from "./workspace_guests.ts";   // E-165
import { type Docs, docsAnswer } from "./docs.ts";   // DOCS (d-Suite stage 3)
import { type Sheets, sheetsAnswer } from "./sheets.ts";   // SHEETS (d-Suite stage 7)
import { type Commons, commonsAnswer } from "./commons.ts";   // THE COMMONS (d-Suite stage 6)
import type { Places } from "./places.ts";   // THE MAP (DAEBOOK)
import { type Decks, decksAnswer } from "./decks.ts";   // DECKS (d-Suite stage 7.4)
import { employersOf, placed, type Viewer as ShareViewer } from "./share.ts";
import { addressOf, directory, DOMAIN, MemberAddresses, resolve as resolveAddress } from "./addresses.ts";   // d-Suite stage 5   // sharing: who works for whom (share.ts)
import type { Drive } from "./drive.ts";   // DRIVE (d-Suite stage 4.2)
import { calendar, DAY, type OwnEvents } from "./calendar.ts";   // CALENDAR (d-Suite stage 4.4)
import { Readable } from "node:stream";   // THE MANIFOLD WORKSPACE (d-Suite stage 2)
import { allowed, forwardedFor, home, ourHost, proxied, publicName } from "./reach.ts";

export const COOKIE = "eudaimonia", EGG_COOKIE = "eudaimonia-egg";
const HEARD_MOST = 3 * 1024 * 1024;   // E-83
const PICTURE_MOST = 256 * 1024, BODY_MOST = 16 * 1024, FAILS_MOST = 8, CHECKS_MOST = 30, FAILS_WINDOW_MS = 15 * 60 * 1000, TALK_MOST = 200, PLAN_MOST = 512 * 1024;
const TYPES: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
                                        ".css": "text/css; charset=utf-8", ".png": "image/png", ".svg": "image/svg+xml",
                                        ".json": "application/json; charset=utf-8", ".wav": "audio/wav" };
const PRIVATE_MERGE = /^\/api\/private-merges\/([0-9a-f]{16})$/;   // E-24
const HOST_PATHS = /^\/api\/(me|signin|signout|password|play(\/.*)?)$/;   // E-66
// E-78: what an OBSERVER may send: their own sign-in and password, and what anyone without an account may. Nothing else.
const OBSERVER_POSTS = /^\/api\/(apps\/(signout|handoff|delete-account)|alias|signin|signout|register|password|speak|frm\/ask|ceremonies\/seen|syncup\/(ask|park)|egg\/(open|rom)|play\/.+|theoria\/[a-z0-9-]{1,60}\/quiz)$/;
const QUIZZES_AN_HOUR = 30;   // E-171: sittings of THEORIA's quizzes, from one address
const WRITES_MOST = 120, WRITES_WINDOW_MS = 10 * 60 * 1000;   // E-80
const ASKS_MOST = 5, ASKS_ALL = 30, ASKS_WINDOW_MS = 60 * 60 * 1000;   // E-78: registering, from one address and from everywhere, in an hour
const HEADERS = {
  "Content-Security-Policy": "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "X-Frame-Options": "DENY",
};

export type Options = { accounts: Accounts; avatars: Avatars; web: string; log?: (line: string) => void; now?: () => number;
                        hub?: Hub | null;   // C-507: the companion hub, for THE DOWNDRIFT STUDIO (downdrift.ts)
                        /** E-8: the player chosen in the household's game (player.ts; null: none known) */
                        gamePlayer?: GamePlayer | null;
                        /** E-26: the machines' latest samples, and the key another machine reports with (machines.ts) */
                        machines?: Machines | null; machinesKey?: string | null;
                        fields?: Fields;   // E-59
                        harnessKeys?: HarnessKeys | null; harnessFetch?: typeof fetch;   // E-150: the keys, apart from all else
                        addresses?: MemberAddresses | null;   // d-Suite stage 5: the members' addresses (addresses.ts)
                        /** E-88: the company's working hours, and FERMATA */
                        hours?: WorkingHours | null; farm?: Farm | null; farmMarks?: FarmMarks | null; characters?: Characters | null; draws?: Draws | null;
                        /** E-24: the private files in conflict (null: none kept here) */ merges?: PrivateMerges | null;
                        egg?: Egg; player?: number;
                        /** E-1: the tickets (null: no key to read them with) -- PRAXIS's replica once it holds them (E-9),
                         *  Redmine until then -- the releases, the companion's art folder */
                        redmine?: Tickets | null; releases?: Releases; art?: string;
                        /** E-1's second slice: the one write, answering a ticket that waits on the user (null: no key) */
                        answers?: Answers | null;
                        /** E-10: every space PRAXIS holds, and changes to the site's own (null: no PRAXIS here) */
                        spaces?: Spaces | null;
                        /** E-35: types and tenancies (null: no PRAXIS here) */
                        tenancies?: Tenancies | null;
                        /** E-12: the lanes' working memory, and which lane a Redmine key is (null: none kept here) */
                        guest?: Guest;   // E-127: GUEST ACCESS
                        people?: People | null;   // E-177: who the daemons may reach (null: not here)
                        /** E-83: LATER, and the microphone: a recording made into words */
                        later?: Later; /** E-83, THE FEELING: the meeting moved these channels' daemons */ feels?: (lanes: string[], kind: WillKind) => void; hears?: (audioBase64: string, audioMime: string) => Promise<string | null>;
                        ceremonyGuests?: CeremonyGuests;   // E-164: what a guest reads of the ceremonies
                        agreed?: Agreed; letters?: LetterReader; comms?: CommReader;   // E-166: the 1:1s and the letters everyone in them opened to guests
                        sight?: Sight;   // E-80: who sees what is inside
                        /** THE ROUTE: writes a ticket's band, Field and lane on the ticket (routing.ts; null: no key to write with) */
                        route?: Pick<Sends, "put"> | null;
                        minds?: Minds | null; laneOf?: ((key: string) => Promise<string | null>) | null;
                        /** E-61: the company log (null: none kept here) */
                        companyLog?: CompanyLog | null;
                        /** E-106: RESONANCE, the company's numbers and LINER NOTES (resonance.ts), signed in only */
                        resonance?: Resonance | null;
                        /** SOCIAL: the daemons' life away from work (social.ts), signed in only */
                        social?: Social | null;
                        /** E-161: what no guest may be shown (guest_safe.ts) */
                        secrets?: readonly RegExp[];
                        held?: Held;   // E-163: names once held here
                        /** DAEBOOK: the filter and the door the app talks to (daebook.ts) */
                        daebook?: Daebook | null;
                        /** DAEBOOK stage 6: what THE EXPERIMENT reads (experiment.ts) */
                        experiment?: ExperimentSource | null;
                        /** CALLOW SCHOOL: the house course, marks and certificates (school.ts; the daemon apps, stage 3) */
                        school?: School | null;
                        /** CALLOW SCHOOL stage 4: a member's new courses, relayed to the hub's teacher (courses.ts) */
                        courses?: Courses | null;
                        /** SOCIAL stage 4: where the pictures of posts are kept (social_clock.ts) */
                        socialPictures?: string | null;
                        /** HEAR IT: the voices of posts and comments, kept beside the pictures (social_voice.ts) */
                        socialVoices?: SocialVoices | null;
                        /** E-63: what the log has to tell the user */ notices?: Notices | null;
                        /** E-65: the company as people read it */ hr?: Hr | null;
                        /** the CALLOW SCHOOL design (2026-12-20): a candidate teacher as the hire card shows it (faculty.ts) */
                        hireCard?: ((whose: string) => TeacherCard | null) | null;
                        /** E-42: the agents hired from a drafted role, each with its hire card (null: none kept here) */
                        hires?: Hires | null;
                        /** E-48: each lane's presence, from its sessions' heartbeats (null: none kept here) */
                        presence?: Presences | null;
                        /** T-661: THE TIINY for Redmine's readers, and which Redmine user a key is (null: no model here) */
                        tiiny?: Tiiny | null; redmineUser?: ((key: string) => Promise<string | null>) | null;
                        /** T-662: THE COPILOT's conversations, each person's own (null: no hub or no PRAXIS here) */
                        copilot?: Copilot | null;
                        /** E-1's last slice: the commits pushed and the pull requests open (null: none read here) */
                        changes?: Changes | null;
                        /** E-54: each suite's latest result */ tests?: Tests | null;
                        /** E-19: public names this site answers through the house's proxy (dashboard.daemons.codemusic.ca) */
                        publicHosts?: readonly string[];
                        /** E-20: the player's public address, for a page asked by a public name (https://play.daemons.codemusic.ca) */
                        publicPlayer?: string | null;
                        /** each lane's daemon kept in Redmine: the admin's choice here is written back there (lanedaemons.ts) */
                        laneDaemons?: { push(lane: string, id: number): Promise<boolean> } | null;
                        /** E-29: the lanes' daemons say what they are doing, through the hub (speak.ts; null: they cannot) */
                        speaker?: Speaker | null;
                        /** E-66, T-785: the sessions at /play (null: none here) */
                        play?: Play | null;
                        /** E-27: the FRM's demos and retros, and their feedback (null: none here) */
                        frm?: Frm | null;
                        ceremonies?: Ceremonies | null; seen?: Seen | null;   // E-90
                        reporting?: Reporting | null;   // E-95
                        live?: LiveOneOnes | null; oneonePy?: RunOneOne | null;   // E-97, E-98
                        planChanges?: PlanChanges | null; parallaxPy?: RunOneOne | null;   // E-100
                        adhocPy?: RunOneOne | null;   // E-101
                        latent?: Latent | null;   // E-102
                        /** HELP (the user, 2026-12-13): the index /help searches (help.ts) */ help?: Help | null;
                        /** E-171: THEORIA, the training show (theoria.ts) */ theoria?: Theoria | null;
                        /** DOCS (d-Suite stage 3, docs.ts) */ docs?: Docs | null;
                        /** SHEETS (d-Suite stage 7, sheets.ts) */ sheets?: Sheets | null;
                        /** THE COMMONS (d-Suite stage 6, commons.ts) */ commons?: Commons | null;
                        /** THE MAP (places.ts): the game's region grid, for DAEBOOK */ places?: Places | null;
                        /** DECKS (d-Suite stage 7.4, decks.ts) */ decks?: Decks | null;
                        /** DRIVE and CALENDAR (d-Suite stage 4) */ drive?: Drive | null; events?: OwnEvents | null;
                        /** E-81: what a daemon reads of the code before it answers about its feature (null: nothing) */
                        code?: Pick<CodeReader, "read"> | null;
                        /** E-78: Fields' own server, on this machine (null: none here) */
                        fieldsUrl?: string | null;
                        /** COMMS: each lane's moods as the social clock last read them at the hub, for GET /fields/api/faces */
                        laneMoods?: () => Map<string, Record<string, number>>;
                        /** d-Suite 6.5: each lane's mind as last read (nature and mood), for its hand at THE COMMONS */
                        laneMinds?: () => Map<string, import("./commons.ts").HandMind>;
                        /** the daemon apps 8.2: who to write to about one's data (/privacy); $EUDAIMONIA_CONTACT, never in the repository */
                        contact?: string | null;
                        /** C-767: the file with the key the project lead's texts come by (bytext.ts; null: none) */
                        textKey?: string | null;
                        /** E-58: STOP, where THE METRONOME runs (null: not here) */
                        stops?: Stops | null;
                        /** E-57: THE METRONOME's two choices (null: none kept here) */
                        metronome?: MetronomeChoices | null;
                        /** T-786: THE DIALS */ dials?: Dials | null; /** E-129 */ refinement?: Refinement | null; /** T-894 */ gameplan?: GamePlan | null; /** E-83 */ wills?: Wills | null; /** T-896 */ ready?: Ready | null; /** T-880 */ goals?: Goals | null;
                        /** E-134: writes a ticket's Quest and cycle on it (null: no key to write with); and DAEMONS' tickets.py, which opens one */ marks?: Pick<Marks, "put" | "move" | "testing" | "estimate" | "approval" | "stepOf" | "link" | "qa"> | null; tickets?: Run | null; /** E-87: its COMMANDS */ commands?: Commands | null };

type Who = { account: Account; limited: boolean; session?: string | null; app?: string } | null;

export function makeServer(o: Options): Server {
  const say = o.log ?? ((l: string) => console.log("eudaimonia: " + l)), log = (l: string) => say(l.replace(/[\x00-\x1f\x7f\u2028\u2029]+/g, " "));   // one line, whatever is in it
  const now = o.now ?? (() => Date.now());
  const fails = new Map<string, number[]>();
  const publics = (o.publicHosts ?? []).map((s) => s.trim().toLowerCase()).filter(Boolean);
  // E-19: a request by a public name, through the proxy in the house: the Host is that name and the hops are said
  const isPublic = (req: IncomingMessage) => proxied(req.headers) && publicName(req.headers.host, publics);
  // d-Suite 6.3: THE DIALS read for a Field (?field=field-1 or its name): the values its CHARTER holds
  const heldBy = (url: URL) => {
    const want = url.searchParams.get("field");
    if (!want) return null;
    const f = (o.fields?.view() ?? fieldsNow()).find((x) => x.id === want || x.name.toLowerCase() === want.toLowerCase());
    if (!f) throw new Refused("There is no such Field.", 404);
    return { name: f.name, held: o.commons ? o.commons.held(f.id) : {} };
  };
  const drawings = new Jobs({ keepMs: 10 * 60_000 });   // E-145
  // E-162: the logo in use, the one a cycle's ShowCase keeps, and where a page finds its quiet one ("" where it has none)
  const wornNow = () => { const f = o.farm?.view(); return f ? { mark: f.mark, colours: f.colours } : null; };
  const wornAt = (cycle: string | null) => (cycle !== null && o.farmMarks?.noted(cycle)) || wornNow();
  const quietFor = (cycle: string | null) => (o.farmMarks && wornAt(cycle)?.mark ? `/farm-mark-quiet${cycle ? `?cycle=${cycle}` : ""}` : "");
  const tiinyJobs = new Jobs();   // T-661
  const enhanceJobs = new Jobs();
  const draftJobs = new Jobs();   // E-42: drafts by description, each the asking account's alone   // INITIATIVES: the sparkles' rewrites, each the asking account's alone
  const secure = (req: IncomingMessage) => (isPublic(req) ? "; Secure" : "");
  // the front page frames the playground's page, on this same host, as THE EASTER EGG's player (egg.js)
  const port = o.player ?? 4740;
  const publicPlayer = o.publicPlayer ? new URL(o.publicPlayer).origin : null;
  const page = { "Content-Security-Policy": HEADERS["Content-Security-Policy"] + `; frame-src http://*:${port} https://*:${port}${publicPlayer ? " " + publicPlayer : ""}` };

  // a try is counted before it is checked, so many at once are still so many; one that proves right is taken off again
  const failed = (addr: string) => {
    if (fails.size > 5000) for (const [a, ts] of fails) if (!ts.some((x) => now() - x < FAILS_WINDOW_MS)) fails.delete(a);
    const t = now(), recent = (fails.get(addr) ?? []).filter((x) => t - x < FAILS_WINDOW_MS);
    recent.push(t);
    fails.set(addr, recent);
    return t;
  };
  const passed = (addr: string, t: number) => { const ts = fails.get(addr), i = ts?.indexOf(t) ?? -1; if (i >= 0) ts!.splice(i, 1); if (!ts?.length) fails.delete(addr); };
  // E-78: every password checked for one address, right or wrong, since even a right one is work
  const checks = new Map<string, number[]>();
  const checking = (addr: string) => {
    const t = now();
    if (checks.size > 5000) for (const [a, ts] of checks) if (t - ts.at(-1)! >= FAILS_WINDOW_MS) checks.delete(a);
    const recent = (checks.get(addr) ?? []).filter((x) => t - x < FAILS_WINDOW_MS);
    if (recent.length >= CHECKS_MOST) throw new Refused("Too many tries. Wait a quarter of an hour and try again.", 429);
    checks.set(addr, [...recent, t]);
  };
  const throttled = (addr: string) => (fails.get(addr) ?? []).filter((x) => now() - x < FAILS_WINDOW_MS).length >= FAILS_MOST;

  const asks: { t: number; addr: string }[] = [];   // E-78: registrations asked in the last hour
  const badAsks: typeof asks = [];   // those that could never be kept: they count against whoever sent them, not against everyone
  const askedTooMuch = (addr: string, good: boolean) => {
    const t = now();
    for (const list of [asks, badAsks]) while (list.length && (t - list[0].t >= ASKS_WINDOW_MS || list.length > 5000)) list.shift();
    if ((good && asks.length >= ASKS_ALL) || [...asks, ...badAsks].filter((a) => a.addr === addr).length >= ASKS_MOST) return true;
    (good ? asks : badAsks).push({ t, addr });
    return false;
  };

  // E-80: how much a contributor may change in a while: each change is kept for good, and goes to the replica
  const wrote = new Map<string, number[]>();
  // SOCIAL's feed for one reader, with who everyone is: a lane's daemon by its species (fixed), lane, Field and role, read
  // where they are kept; a person by their name and avatar. Never pay, never why anyone is away.
  const ROLE_NAMES: Record<string, string> = { engineer: "Engineer", "resolution-conductor": "Resolution Conductor" };
  // d-Suite stage 5: the house's addresses, made from the record each time (addresses.ts)
  const addressBook = () => {
    const hr = o.hr?.view(false), head = o.companyLog?.staff().find((x) => x.rungs.some((r) => r.rung === "head-of-floor" && r.held));
    return directory({
      lanes: laneCards().map((c) => ({ lane: c.lane, daemon: c.species })),
      fields: (hr?.fields ?? []).map((f) => ({ name: f.name, conductor: f.conductor })),
      schoolHead: head ? (head.lane ?? (head.daemon != null ? `daemon:${head.daemon}` : null)) : null,
      members: o.addresses?.view() ?? {},
    });
  };
  const laneCards = () => {
    const agents = o.accounts.agents(), all = o.fields?.view() ?? fieldsNow(), fieldNames = new Map(all.map((f) => [f.id, f.name]));
    return LANES.filter((l) => !unseatedNow(l)).map((l) => {
      const id = agents.get(l) ?? null, d = id == null ? null : o.avatars.daemon(id), f = all.find((x) => (x.lanes as readonly string[]).includes(l));
      return { who: `lane:${l}`, kind: "daemon", lane: l, daemon: id, species: d?.name ?? null, types: d?.types ?? [], category: d?.category ?? null,
               colour: (d && o.avatars.groups.find((g) => g.type === d.types[0])?.colour) ?? null,
               field: f ? fieldNames.get(f.id) ?? f.name : null, role: ROLE_NAMES[o.companyLog?.role(l) ?? "engineer"] ?? "Engineer" };
    });
  };
  // THE ORG for an admin: MANIFOLD > band > Field > lane, each lane with its daemon, what it works on, where it is now
  // and its session's page (the one its hook said, else the one an admin wrote); a planned lane has a name and no harness
  /** E-148: what the user calls a daemon, if anything */
  const calls = (daemon: number | null) => o.fields?.nickname(daemon) || null;
  /** E-155: refused, with where it is, when a daemon held elsewhere is given another channel or place (web/company_held.js) */
  const free = (daemon: number | null, blocked: Map<number, string>) => {
    const why = daemon === null ? undefined : blocked.get(daemon);
    if (why) throw new Refused(`${o.avatars.daemon(daemon!)?.name ?? "That daemon"} is ${why}. A daemon works in one channel, and holds one place at most.`, 409);
  };
  const orgNow = () => {
    const agents = o.accounts.agents(), accounts = o.accounts.list();
    const own = (n: LaneNote) => ({ hours: n.hours, fermata: n.fermata, limit: n.limit, reports: n.reports });   // E-149
    const lane = (l: string) => {
      const n = o.fields!.note(l), id = agents.get(l) ?? (n.daemon || null);   // E-154: one with no PRAXIS user yet keeps it in its note
      return { lane: l, harness: true, account: accounts.find((a) => a.kind === "agent" && a.name === l)?.id ?? null, daemon: id,
               daemonName: id == null ? null : o.avatars.daemon(id)?.name ?? null, nickname: calls(id), temp: id != null && n.temp === id, role: o.companyLog?.role(l) ?? "engineer",
               title: n.title, duty: n.role, worker: n.worker, link: n.session, about: n.about, ...own(n), session: o.presence?.link(l) ?? (n.session || null), presence: o.presence?.of(l) ?? null };
    };
    // E-147: the places for a Navigator or a Conductor, and who holds each
    const seats = (places: number, at: { band: string } | { field: string }) => ({ places, holders: (o.companyLog?.holders(at) ?? []).map((h) => ({
      ...h, daemonName: h.daemon === null ? h.lane : o.avatars.daemon(h.daemon)?.name ?? h.lane, nickname: calls(h.daemon) })) });
    const fields = o.fields!.view();
    return { company: "MANIFOLD", nicknames: o.fields!.nicknames(), bands: o.fields!.bands().map((b) => ({ ...b, navigators: seats(b.navigators, { band: b.id }), fields: fields.filter((f) => f.band === b.id).map((f) => ({
      id: f.id, name: f.name, about: f.about, icon: f.icon, band: f.band, conductors: seats(f.conductors, { field: f.id }), lanes: [...f.lanes.map(lane),
        ...f.planned.map((p) => { const n = o.fields!.note(p.lane), id = n.daemon || null;   // E-154: a planned channel's daemon, kept in its note
          return { lane: p.lane, harness: false, account: null, daemon: id, daemonName: id == null ? null : o.avatars.daemon(id)?.name ?? null, nickname: calls(id), temp: id != null && n.temp === id, role: o.companyLog?.role(p.lane) ?? "engineer", title: n.title, duty: n.role, worker: n.worker, link: n.session, about: p.about, ...own(n), session: n.session || null, presence: null }; })] })) })),
      retired: o.fields!.retired().map((r) => ({ ...lane(r.lane), field: r.field, at: r.at })), unseated: o.fields!.unseated().map((l) => ({ lane: l, ready: lane(l).account !== null })), workers: o.fields!.workers(), kinds: KINDS, cadence: o.companyLog?.cadence() ?? null, cadenceName: ((d) => (d == null ? null : o.avatars.daemon(d)?.name ?? null))(o.companyLog?.cadence() ?? null),   // E-157: REPORTING names it
      providers: o.fields!.providers().map((p) => { const today = o.fields!.ledger.today(p.id);   // E-150: that a key is kept, and never the key; E-152: whether it is ready, and its day
        return { ...p, keyed: o.harnessKeys?.has(p.id, p.url) ?? false, asks: endpoints(p.kind, p.url), out: goesOut(p), today: { ...today, spent: money(today.spent) }, ...readiness(p, today.spent) }; }) };
  };
  // E-123: each lane's daemon by name, for whatever says who leads or reports
  /** T-880: the goals, each with its progress and the daemons of the channels at work on it */
  /** T-890: the machines reporting now decide how much a Revolution holds */
  const machinesUp = () => Math.max(1, (o.machines?.view().machines ?? []).filter((m) => !m.stale).length);
  // E-134: every ticket on the ladder (its Quest, its Campaign) and on the year (its cycle, or the Revolution it waits for)
  const utcDay = () => new Date(now()).toISOString().slice(0, 10);
  const cyclesFrom = (from: string, to: string) => frmCycles(from, to, o.latent ? o.latent.view().calls : []);
  const challengesNow = async (mine: boolean) => {
    const all = (await o.redmine?.every?.()) ?? (await o.redmine?.goaled?.());
    if (!all) return null;
    const today = utcDay(), running = cyclesFrom(today, today)[0]?.name, thisRev = running ? revolutionOf(running) : null;
    let plan: ReturnType<Refinement["planned"]> = null;
    if (mine) try { plan = o.refinement?.planned() ?? null; } catch { /* picks no one can read plan nothing */ }
    return o.goals!.ladder(all).map((t) => {
      const waits = t.status === "Revolution Backlog", cycle = !waits && t.cycle && FRM_CYCLE.test(t.cycle) ? t.cycle : null;
      const place = plan && !t.closed && BACKLOGS.slice(0, 3).includes(t.status) ? plan.places.get(t.id) : undefined;
      return { ...t, cycle, revolution: waits ? t.revolution || thisRev : null,
               planned: place === "cycle" && cycle !== plan!.cycle ? plan!.cycle : place === "revolution" && !waits ? revolutionOf(plan!.cycle) : null };
    });
  };
  /** how many Challenges a list holds at a time */
  const CHALLENGES_MOST = 60;
  const goalsNow = async (mine: boolean, year?: number) => {
    const tickets = await challengesNow(mine), agents = o.accounts.agents();
    const y = year ?? new Date().getUTCFullYear(), room = roomFor(machinesUp());
    const panes = almanac(y, frmCycles(`${y - 1}-10-01`, `${y + 1}-03-31`, o.latent ? o.latent.view().calls : []))
      .map((p) => ({ ...p, used: o.goals!.used(y, p.slot) }));
    const face = (lane: string) => { const id = agents.get(lane), d = id == null ? null : o.avatars.daemon(id); return { lane, name: d?.name ?? lane, sprite: d?.id ?? null }; };
    return { mine, most: GOALS_MOST, horizons: HORIZONS, sizes: SIZES, thirds: THIRDS, counted: tickets !== null,
             year: y, panes, room, machines: machinesUp(), channels: [...agents.keys()].length,
             goals: o.goals!.list().map((g) => { const p = o.goals!.progress(g.id, tickets ?? []);
               return { ...g, progress: p, daemons: p.lanes.map(face),
                        tickets: (tickets ?? []).filter((t) => t.goal === g.id).sort((a, b) => Number(!!a.closed) - Number(!!b.closed) || b.updated.localeCompare(a.updated))
                          .slice(0, CHALLENGES_MOST).map(({ id, title, status, lane, closed }) => ({ id, title, status, lane, closed })) }; }),
             quests: o.goals!.quests().map((q) => { const p = o.goals!.count((tickets ?? []).filter((t) => t.quest === q.id)); return { ...q, progress: p, daemons: p.lanes.map(face) }; }),
             // what is marked for each cycle and Revolution: in PRAXIS, and (the user's alone) chosen in REFINEMENT and not there yet
             marked: marksIn(tickets ?? []), cycles: cyclesFrom(utcDay(), `${new Date(now()).getUTCFullYear() + 1}-12-31`).map(({ name, long, start, end }) => ({ name, long, start, end })) };
  };
  type Challenge = NonNullable<Awaited<ReturnType<typeof challengesNow>>>[number];
  const marksIn = (ts: Challenge[]) => {
    const out: Record<string, { total: number; closed: number; planned: number }> = {}, at = (k: string) => (out[k] ??= { total: 0, closed: 0, planned: 0 });
    for (const t of ts) {
      if (isSetAside(t.status)) continue;
      const on = t.cycle ?? t.revolution;
      if (on) { at(on).total++; if (t.closed) at(on).closed++; }
      if (t.planned) at(t.planned).planned++;
    }
    return out;
  };
  // E-135: REFINEMENT's lists: the backlog a ticket is in, or goes into once the picks do
  const LISTED = ["Backlog", "Revolution Backlog", "Cycle Backlog", "Latent Backlog"];
  const backlogOf = (t: Challenge) => (t.closed ? null : t.planned ? (FRM_CYCLE.test(t.planned) ? "Cycle Backlog" : "Revolution Backlog") : LISTED.includes(t.status) ? t.status : null);
  /** the list behind each tab, cycle, Quest and backlog: ?quest= ?campaign= ?lane= ?on= (a cycle or Revolution) ?status= ?open=1 ?q= ?from= */
  const challengeList = async (mine: boolean, q: URLSearchParams) => {
    const quests = new Map(o.goals!.quests().map((x) => [x.id, x.title])), words = (q.get("q") ?? "").trim().toLowerCase(), from = Math.max(0, Number(q.get("from")) || 0);
    const is = (k: string, f: (t: Challenge, v: string) => boolean) => { const v = q.get(k); return (t: Challenge) => !v || f(t, v); };
    const tests = [is("id", (t, v) => t.id === v), is("quest", (t, v) => t.quest === v), is("campaign", (t, v) => t.goal === v), is("lane", (t, v) => t.lane === v), is("on", (t, v) => t.cycle === v || t.revolution === v || t.planned === v),
                   is("status", (t, v) => t.status === v), is("backlog", (t, v) => backlogOf(t) === v), is("open", (t) => !t.closed), (t: Challenge) => !words || `${t.id} ${t.title} ${t.lane ?? ""}`.toLowerCase().includes(words)];
    const all = (await challengesNow(mine)) ?? [];
    const backlogs = q.get("backlog") || q.get("backlogs") ? Object.fromEntries(LISTED.map((b) => [b, all.filter((t) => backlogOf(t) === b).length])) : undefined;
    const found = all.filter((t) => tests.every((f) => f(t)))
      .sort((a, b) => Number(!!a.closed) - Number(!!b.closed) || (a.closed ? b.closed!.localeCompare(a.closed) : byQueue(a, b)) || a.id.localeCompare(b.id, "en", { numeric: true }));
    return { total: found.length, from, backlogs, tickets: found.slice(from, from + CHALLENGES_MOST).map(({ id, project, title, status, lane, closed, quest, goal, cycle, revolution, planned, stepOf }) =>
      ({ stepOf, id, project, title, status, lane, closed, quest, questTitle: quest && quests.get(quest), goal, cycle, revolution, planned })) };
  };
  /** a ticket opened with DAEMONS' tickets.py; `of`: as a Waystep of that Challenge (T-897), whose channel, Quest and cycle it starts with */
  const openTicket = async (n: Record<string, unknown>, where: string, of?: string): Promise<string> => {
    const line = (v: unknown, most: number) => String(v ?? "").replace(/\s+/g, " ").replace(/\s\|(?=\s|$)/g, " /").trim().slice(0, most);
    const title = line(n.title, 200), body = line(n.body, 3000), project = PROJECTS.find((p) => p.ident === n.project), what = of ? "Waystep" : "Challenge";
    if (!o.tickets) throw new Refused(`No ${what} can be opened from here: DAEMONS is not beside this site.`, 503);
    if (!title) throw new Refused(`A ${what} needs a title.`);
    if (!project || !((LANES as readonly unknown[]).includes(n.lane) || (of && !n.lane))) throw new Refused("Choose its project and its channel.");
    const out = await o.tickets(["new", "--lane=playground", ...(n.lane ? [`--to=${String(n.lane)}`] : []), ...(of ? [`--step-of=${of}`] : []), `--project=${project.ident}`, `--title=${title}`, ...(body ? [`--body=${body}`] : []), `--from=the user, ${utcDay()}, on ${where}`])
      .catch((e) => { const m = (e as Error).message; throw new Refused(`It could not be opened: ${doorSaid(m) ?? m}`, 502); });
    const made = /^([TCEB]-\d+): opened/m.exec(out)?.[1];
    if (!made) throw new Refused("It may have been opened, but its number was not said: look before trying again.", 502);
    return made;
  };
  /** one change to a Challenge, or several into a Quest, or a new one: {tickets, quest} | {ticket, cycle, ready?} | {ticket, revolution} | {ticket, backlog: true} | {ticket, latent: true} | {new: {title, body?, lane, project}, quest} */
  const markChallenges = async (by: string, b: Record<string, unknown>) => {
    if (!o.marks) throw new Refused("This site has no key to change a ticket with.", 503);
    const ids = (Array.isArray(b.tickets) ? b.tickets : b.ticket === undefined ? [] : [b.ticket]).map(String), m: Mark = {}, said: string[] = [];
    if (ids.length > CHALLENGES_MOST) throw new Refused(`${CHALLENGES_MOST} Challenges at a time at most.`);
    if (b.quest !== undefined) {
      const q = o.goals!.quest(b.quest);
      if (q.done) throw new Refused("That Quest is done: open it again first.", 409);
      for (const id of ids) if (q.project && PROJECTS.find((p) => p.prefix === id.split("-")[0])?.ident !== q.project) throw new Refused(`${id} is another project's: a ticket stays in its project.`, 409);
      m.quest = q.project ? "" : q.id;
      if (q.campaign) m.goal = "";
      said.push(`In the Quest ${q.title} (${q.id})`);
    }
    if (b.cycle !== undefined) {
      const c = cyclesFrom(utcDay(), `${new Date(now()).getUTCFullYear() + 3}-12-31`).find((x) => x.name === b.cycle);
      if (!c) throw new Refused("Choose the cycle running now, or one to come.");
      if (b.ready === true && !(c.start <= utcDay())) throw new Refused("Only a Challenge of the cycle running now is made Ready here.", 409);
      m.when = { cycle: c, ready: b.ready === true };
      said.push(`${b.ready === true ? "Ready in" : "Into the Cycle Backlog of"} ${c.name} (${c.long})`);
    } else if (b.revolution !== undefined) {
      const r = String(b.revolution);
      if (!cyclesFrom(utcDay(), `${new Date(now()).getUTCFullYear() + 3}-12-31`).some((x) => /C\d/.test(x.name) && revolutionOf(x.name) === r)) throw new Refused("Choose the Revolution running now, or one to come.");
      m.when = { revolution: r };
      said.push(`Into the Revolution Backlog of ${r}`);
    } else if (b.backlog === true) { m.when = { backlog: true }; said.push("Back to the Backlog"); }
    else if (b.latent === true) { m.when = { latent: true }; said.push("Into the Latent Backlog"); }
    let made: string | null = null;
    if (b.new && typeof b.new === "object") {
      const n = b.new as Record<string, unknown>;
      if (b.quest !== undefined) { const q = o.goals!.quest(b.quest); if (q.project && q.project !== n.project) throw new Refused("That Quest is another project.", 409); }
      made = await openTicket(n, "THE ALMANAC");
      ids.push(made);
    }
    if (!ids.length) throw new Refused("Say which Challenge.");
    if (!said.length && !made) throw new Refused("Send {ticket(s), quest | cycle | revolution | backlog | latent} or {new}.");
    const done: string[] = [];
    try { if (said.length) for (const id of ids) { await o.marks.put(id, m, `${said.join(". ")}. Set by ${by} on THE ALMANAC.`); done.push(id); } }
    catch (e) {
      const kept = made ? `${made} was opened, but not marked: ` : done.length ? `${done.join(", ")} done, then: ` : "";
      throw e instanceof Refused ? new Refused(kept + e.message, e.status) : e;
    } finally {
      if (m.when) agree(done, m.when);
      for (const id of done.length ? done.slice(-1) : made ? [made] : []) await o.redmine?.forget(id);
    }
    return { ids, made };
  };
  // a Challenge placed while its cycle's picks are still open is that pick too, so `refinement.py apply` does not move it back
  const agree = (ids: string[], when: NonNullable<Mark["when"]>) => {
    try {
      const plan = o.refinement?.planned();
      if (!plan) return;
      const place = "cycle" in when ? (when.cycle.name === plan.cycle ? "cycle" : "later") : "revolution" in when && when.revolution === revolutionOf(plan.cycle) ? "revolution" : "later";
      for (const id of ids) if (plan.places.has(id)) o.refinement!.pick(plan.cycle, id, place, o.refinement!.view(plan.cycle).picks[id]?.lane ?? null);
    } catch (e) { log(`REFINEMENT did not take a pick from THE ALMANAC: ${(e as Error).message}`); }
  };
  const daemonNames = () => Object.fromEntries([...o.accounts.agents()].flatMap(([l, id]) => { const n = id == null ? null : o.avatars.daemon(id)?.name; return n ? [[l, n]] : []; }));
  // share.ts's viewer for a lane's daemon, by its sign-in or its key: its Field and band as the org stands, and who it works for
  const sharedWith = () => ({ bands: o.fields?.bands() ?? [], fields: o.fields?.view() ?? [] });
  const laneViewer = (lane: string): NonNullable<ShareViewer> => {
    const f = sharedWith().fields.find((x) => x.lanes.includes(lane));
    return { actor: `agent:${lane}`, admin: false, fields: f ? [f.id] : [], bands: f ? [f.band] : [], employers: employersOf("agent", o.companyLog?.job(lane) ? ["callow"] : []) };
  };
  // a share asked for names its Fields and bands; it is kept by their ids (E-132)
  const withShare = (b: Record<string, any>) => (b?.share === undefined || !o.fields ? b : { ...b, share: placed(b.share, sharedWith()) });
  // THE ROUTE reads the org as it stands, and who conducts each Field
  const routeNow = () => ({ org: { bands: o.fields!.bands(), fields: o.fields!.view(), retired: [...o.fields!.retired(), ...o.fields!.unseated().map((lane) => ({ lane, field: "", at: "" }))] },
    conductorOf: (f: { lanes: string[] }) => f.lanes.find((l) => o.companyLog?.role(l) === "resolution-conductor") ?? null });
  /** any of a Field's Conductors acts for it (E-147) */
  const conducts = (f: { lanes: string[] } | null, lane: string) => !!f && f.lanes.includes(lane) && o.companyLog?.role(lane) === "resolution-conductor";
  // one ticket sent to a band, a Field or a lane: worked out against the org now, written on the ticket in PRAXIS, and read again
  const sendTicket = async (by: string, b: Record<string, unknown>, may: May) => {
    if (!o.route) throw new Refused("This site has no key to change a ticket with.", 503);
    const { org } = routeNow(), t = (await o.redmine!.open!()).find((x) => x.id === b.ticket);
    if (!t) throw new Refused("No such open ticket.", 404);
    const at = placeOf(t, org), to = sendTo(at, b, org, may);
    if (to.band !== at.band || to.field !== at.field || to.lane !== at.lane) {
      await o.route.put(t.id, at, to, `Sent by ${by} on THE ROUTE: from ${placeSaid(at, org)} to ${placeSaid(to, org)}.`, b.sure === true);
      await o.redmine!.forget(t.id);
    }
    return to;
  };
  // E-128
  const aliases = () => o.accounts.aliases();
  const asked = (url: URL, k: string) => { const v = url.searchParams.get(k); return v === null ? undefined : inward(v, aliases()); };
  // E-161: what a guest may read, checked against every name a member has here
  const held = o.held ?? new Held(null);
  const memberNames = () => [
    ...o.accounts.list().filter((a) => a.kind === "person").flatMap((a) => [a.name, a.alias ?? "", a.names.first, a.names.last, a.names.first + a.names.last]),
    ...(o.social?.personNames() ?? [])];
  let checked: { of: string; check: Check } | null = null;
  const guestCheck = (): Check => {
    // a name that only waits is covered while it waits, never held: anyone may ask to join by any word
    const names = memberNames(), waiting = o.accounts.waiting().filter((w) => w.kind === "person").map((w) => w.name), of = JSON.stringify([names, waiting]);
    if (checked?.of !== of) { held.learn(names); checked = { of, check: tells({ names, waiting, secrets: o.secrets, held }) }; }
    return checked.check;
  };
  o.accounts.changed = () => { guestCheck(); o.daebook?.fresh(); };
  if (o.daebook) o.daebook.check = guestCheck;
  guestCheck();
  // E-164: the ceremonies as a guest is given them (ceremony_guests.ts)
  const forGuests = o.ceremonyGuests ?? new CeremonyGuests(null);
  const putOff = new Set<string>();   // E-83: the hands whose letters are on their way
  // E-166: a 1:1 and a letter, shut to a guest until everyone in it agrees (agreed.ts)
  const leadId = (): Lead | null => { const all = openAdmins(o.accounts); return all[0] ? { who: `person:${all[0].id}`, alone: all.length === 1 } : null; };
  const agreed = o.agreed ?? new Agreed(null), oneGuests = new OneOneGuests(agreed, leadId), mailGuests = o.letters ? new LetterGuests(o.letters, agreed, leadId) : null;
  // E-167: a conversation in FIELDS, shut until whose it is and every daemon in it agree
  const commGuests = o.comms ? new CommGuests(o.comms, agreed, (id) => o.accounts.list().some((a) => a.id === id && a.kind === "person" && !a.disabled && a.level !== "guest" && a.level !== "observer")) : null;
  // E-169: a memory a daemon holds, shut until it opens it
  const mindGuests = o.minds ? new MindGuests(o.minds, agreed) : null;
  const voiceOf = (a: { id: string; admin: boolean; kind: string }): Voice => ({ who: `person:${a.id}`, admin: a.admin && a.kind === "person" });
  /** a 1:1 as it stands: its file, what was said live, and its recording; null when there is none */
  const toldOf = (cycle: string, pair: string): Told | null => { const one = o.ceremonies!.oneone(cycle, pair); return one && { one, talk: o.live?.of(`${cycle}/${pair}`).talk ?? [], voice: recording(o.ceremonies!.oneoneAudio(cycle, `${pair}.mp3`)) }; };
  const oneForGuest = (cycle: string, pair: string) => { const t = toldOf(cycle, pair); return t && oneGuests.view(`oneones:${cycle}-${pair}`, t, guestCheck()); };
  // E-165: THE MANIFOLD WORKSPACE as a guest is given it (workspace_guests.ts)
  const wsGuests = o.docs ? new WorkspaceGuests(o.docs, { sheets: o.sheets ?? null, drive: o.drive ?? null }) : null;
  /** what a member is told beside a thing they opened */
  const withGuests = <T extends object>(r: T, v: ShareViewer): T => {
    const x = r as Record<string, any>;
    for (const k of ["doc", "sheet", "deck"]) if (x[k]?.handle && wsGuests) x[k] = { ...x[k], guests: wsGuests.state(v, x[k].handle, guestCheck()) };
    return r;
  };
  const pageShut = (kind: FrmKind, cycle: string | null) => {
    const words = o.frm?.words(kind, cycle) ?? null;
    return words === null || guestCheck()(words) !== null || (kind !== "index" && forGuests.pageLocked(`${kind === "retro" ? "feedback" : "showcases"}:${cycle}`));
  };
  /** the row a guest is given, or null */
  const guestRow = (r: CeremonyRow): CeremonyRow | null => {
    const cer = o.ceremonies!, at = ceremonyAt(r.id), ok = guestCheck();
    if (!at) return null;
    const row = { id: r.id, kind: r.kind, cycle: r.cycle, long: r.long, dates: r.dates, heading: r.heading, when: r.when, href: r.href, week: r.week, day: r.day };
    if (at.kind === "syncups") {
      const s = cer.syncup(at.cycle, at.field, at.at), v = s && forGuests.syncup(r.id, s, ok);
      return v ? { ...row, field: r.field, covers: reported(v) } : null;
    }
    if (at.kind === "adhoc") {
      const m = cer.adhoc(at.cycle, at.at), v = m && forGuests.meeting(r.id, m, ok);
      return v ? { ...row, covers: v.topic, by: v.by, invited: v.invited, ticket: v.ticket } as CeremonyRow : null;
    }
    if (at.kind === "parallax") {
      const p = cer.parallax(at.cycle, at.at), v = p && forGuests.parallax(r.id, p, ok);
      return v ? { ...row, covers: String(v.about).slice(0, 200), a: v.a, b: v.b, group: v.group, live: false, pair: at.at, sparked: v.sparked } as CeremonyRow : null;
    }
    if (at.kind === "oneones") {
      const v = oneForGuest(at.cycle, at.at);
      return v ? { ...row, covers: v.about.slice(0, 200), manager: v.manager, report: v.report, group: v.group, live: false, pair: at.at } as CeremonyRow : null;
    }
    if (at.kind === "showcases" || at.kind === "feedback") {
      const kind = at.kind === "feedback" ? "retro" : "demo";
      return o.frm?.public()[kind] && !pageShut(kind, at.cycle) && ok(`${r.covers}\n${r.long}`) === null ? { ...row, covers: r.covers } : null;
    }
    return null;
  };
  /** what a member is told of it: what a guest reads now, and whether they may change it */
  const guestsOf = (id: string, me: { name: string; admin: boolean; kind: string }) => {
    const cer = o.ceremonies!, at = ceremonyAt(id)!, ok = guestCheck(), person = me.kind === "person";
    const m = at.kind === "adhoc" ? cer.adhoc(at.cycle, at.at) : null, theirs = !!m && !isLaneName(m.by);
    const v = at.kind === "adhoc" ? m && forGuests.meeting(id, m, ok) : at.kind === "syncups" ? forGuests.syncup(id, cer.syncup(at.cycle, at.field, at.at)!, ok) : forGuests.parallax(id, cer.parallax(at.cycle, at.at)!, ok);
    const locked = forGuests.lockedAll(id), shutToAll = at.kind === "parallax" && !!cer.parallax(at.cycle, at.at)?.live;
    const may = person && !shutToAll && (theirs && m!.by === me.name ? me.admin || !locked : me.admin && (!theirs || locked || !!v));
    return { id, read: v ? ("locked" in v && v.locked ? "part" : "all") : "none", may };
  };
  /** a lane's say over its own part, or a person's over their meeting, or an admin's over the whole */
  const guestsSay = (who: { lane: string } | { me: { id: string; name: string; admin: boolean; kind: string } }, b: Record<string, unknown>) => {
    const cer = o.ceremonies, at = ceremonyAt(b.id), id = String(b.id);
    if (typeof b.read !== "boolean") throw new Refused("read is true or false.");
    if (cer && at?.kind === "oneones") {
      const t = toldOf(at.cycle, at.at);
      if (!t) throw new Refused(NO_SUCH, 404);
      return { id, ...oneGuests.say(id, t, "lane" in who ? { who: who.lane, admin: false } : voiceOf(who.me), b.read, guestCheck()) };
    }
    const s = cer && at ? (at.kind === "syncups" ? cer.syncup(at.cycle, at.field, at.at) : at.kind === "adhoc" ? cer.adhoc(at.cycle, at.at) : null) : null;
    const p = cer && at?.kind === "parallax" ? cer.parallax(at.cycle, at.at) : null;
    const page = at && !at.at && (at.kind === "showcases" ? "demo" : at.kind === "feedback" ? "retro" : null);
    if (!at || !(s || p || (page && o.frm?.words(page, at.cycle) != null))) throw new Refused(NO_SUCH, 404);
    if ("lane" in who) {
      const there = s ? s.seats.some((x) => x.lane === who.lane) || (s.hands ?? []).some((h) => h.by === who.lane) : p ? p.a === who.lane || p.b === who.lane : page === "retro" || !!o.frm?.lanesAt(at.cycle).includes(who.lane);
      if (!there) throw new Refused("Your channel wasn't in that one.", 403);
      forGuests.lock(id, who.lane, !b.read);
      return;
    }
    const { me } = who, m = at.kind === "adhoc" ? s as AdHoc : null, theirs = !!m && !isLaneName(m.by), mine = theirs && m!.by === me.name;
    if (me.kind !== "person" || (!me.admin && !mine)) throw new Refused(theirs ? "Whoever called it says that, or an admin." : "A daemon says that of its own part, or an admin of the whole.", 403);
    if (mine && !b.read) return forGuests.open(id, m!, me.name, false, guestCheck());
    if (!b.read) return forGuests.lockAll(id, true);
    const was = forGuests.lockedAll(id);
    if (!mine && ((theirs && !was) || p?.live)) throw new Refused("There is a person in it, and only they can open it.", 403);
    if (me.admin && was) forGuests.lockAll(id, false);
    if (mine) forGuests.open(id, m!, me.name, true, guestCheck());
  };
  const socialGuest = (url: URL, session: string | null) => {
    const v = o.social!.guestView(guestCheck(), { before: url.searchParams.get("before") ?? undefined, by: url.searchParams.get("by") ?? undefined });
    const faces = <T extends { id: string; reactions: object }>(x: T): T => (o.daebook ? { ...x, reactions: facesFor(session, x.id, (x.reactions as { counts: Record<string, number> }).counts) } : x);
    return { ...v, reacts: !!o.daebook, posts: v.posts.map((p) => ({ ...faces(p), words: unpriced(p.words), comments: p.comments.map((c) => ({ ...faces(c), words: unpriced(c.words) })) })),
             people: [...laneCards(), ...awayCards(v.profiles)], faces: FACES, marks: MARKS };
  };
  // E-125: a daemon with no lane now is still who wrote its posts
  const awayCards = (profiles: { who: string }[]) => profiles.flatMap((p) => { const d = isAway(p.who) ? o.avatars.daemon(Number(p.who.slice(7))) : null;
    return d ? [{ who: p.who, kind: "daemon", lane: null, daemon: d.id, species: d.name, types: d.types ?? [], category: d.category ?? null,
                  colour: o.avatars.groups.find((g) => g.type === d.types[0])?.colour ?? null, field: null, role: "no lane now" }] : []; });
  const socialView = (me: string, url: URL) => {
    const v = o.social!.view(me, { before: url.searchParams.get("before") ?? undefined, by: asked(url, "by") });
    const lanes = laneCards();
    const people = o.accounts.list().filter((a) => a.kind === "person" && !a.disabled && a.level !== "guest")
      .map((a) => ({ who: `person:${a.name}`, kind: "person", name: a.alias ?? a.name, daemon: a.avatar, picture: a.picture }));
    const open = o.social!.readable(guestCheck()), heldBack = o.social!.heldBack(), shown = v.posts.flatMap((p) => [p.id, ...p.comments.map((c) => c.id)]);
    const outside = <T extends { id: string }>(x: T) => ({ ...x, outside: o.daebook?.outside(x.id).counts ?? {} });   // E-170
    return { ...v, posts: v.posts.map((p) => ({ ...outside(p), comments: p.comments.map(outside) })), people: [...lanes, ...awayCards(v.profiles), ...people], faces: FACES, marks: MARKS,
             guestsRead: shown.filter((id) => open.has(id)), guestsHeld: shown.filter((id) => heldBack.has(id)) };
  };
  // E-170: a guest's face. Every guest is the one account, so a face is a sign-in's, known by a one-way mark of its session
  const guestMark = (session: string | null) => `guest:${createHash("sha256").update(`a guest's face ${session}`).digest("base64url").slice(0, 22)}`;
  const facesGiven = new Map<string, number[]>();
  const quizzesTaken = new Map<string, number[]>();
  const satTooMany = (addr: string) => {
    const t = now(), mine = (quizzesTaken.get(addr) ?? []).filter((x) => t - x < 3_600_000), full = mine.length >= QUIZZES_AN_HOUR;
    if (quizzesTaken.size > 5000) quizzesTaken.clear();
    quizzesTaken.set(addr, full ? mine : [...mine, t]);
    return full;
  };
  const gaveTooMany = (addr: string) => {
    const t = now(), mine = (facesGiven.get(addr) ?? []).filter((x) => t - x < 3_600_000);
    if (facesGiven.size > 5000) facesGiven.clear();
    if (mine.length < GUEST_FACES_AN_HOUR) mine.push(t); else { facesGiven.set(addr, mine); return true; }
    facesGiven.set(addr, mine);
    return false;
  };
  /** whose a thing is, where this guest can open it; "house" for a ceremony, which is nobody's alone */
  const reactable = (id: unknown): string | null => {
    if (typeof id !== "string") return null;
    const areas = o.guest?.areas ?? [], at = ceremonyAt(id);
    if (!at) return o.social && areas.includes("social") ? o.social.guestMayReact(id, guestCheck()) : null;
    const r = o.ceremonies && areas.includes("ceremonies") ? o.ceremonies.rows(at.kind).find((x) => x.id === id) : null;
    return r && guestRow(r) ? "house" : null;
  };
  /** the faces on a thing as a guest is shown them: the daemons' own and those from outside, never a member's */
  const facesFor = (session: string | null, id: string, theirs: Record<string, number> = {}) => {
    const { counts, mine } = o.daebook!.outside(id, guestMark(session)), all = { ...theirs };
    for (const [f, n] of Object.entries(counts)) all[f] = (all[f] ?? 0) + n;
    return { counts: all, mine };
  };
  // DAEBOOK: visitors made from one address in an hour (the app's first open; a crowd shares the proxy, so it is generous)
  const visitorsMade = new Map<string, number[]>();
  const madeTooMany = (addr: string) => {
    const t = now(), mine = (visitorsMade.get(addr) ?? []).filter((x) => t - x < 3_600_000);
    if (visitorsMade.size > 5000) visitorsMade.clear();
    visitorsMade.set(addr, [...mine, t]);
    return mine.length >= 10;
  };
  const wroteTooMuch = (id: string) => {
    const t = now(), mine = (wrote.get(id) ?? []).filter((x) => t - x < WRITES_WINDOW_MS);
    if (mine.length < WRITES_MOST) mine.push(t); else { wrote.set(id, mine); return true; }
    wrote.set(id, mine);
    return false;
  };

  return createServer(async (req, res) => {
    aliasesOf.set(req, aliases).set(res, aliases);
    const addr = req.socket.remoteAddress ?? "";
    if (!allowed(addr) || !(ourHost(req.headers.host) || isPublic(req))) {
      res.writeHead(403, { "Content-Type": "text/plain", ...HEADERS }).end("not an address of this site's\n");
      req.destroy();
      return;
    }
    try {
      // failed sign-ins are counted per visitor: through the proxy every visitor shares its one address
      await route(req, res, addr, isPublic(req) ? forwardedFor(req.headers) ?? addr : addr);
    } catch (e) {
      if (e instanceof Refused) return json(res, { error: e.message }, e.status);
      log(`${addr} ${req.method} ${req.url}: ${(e as Error).stack ?? e}`);
      json(res, { error: "Something went wrong on the server." }, 500);
    }
  });

  async function route(req: IncomingMessage, res: ServerResponse, addr: string, client: string) {
    const url = new URL(req.url ?? "/", "http://site");
    const path = url.pathname, method = req.method ?? "GET";

    // E-127: a guest is a visitor but for what GUEST ACCESS opens, so their cookie is taken off everything else, before any
    // route reads it. Without GUEST ACCESS on, a guest's session opens nothing.
    const guest = !!o.accounts.who(cookie(req, COOKIE), null)?.account.guest;
    if (guest) {
      const asks = o.guest?.on ? o.guest.asks(method, path) : "visitor";
      if (asks === "refused") throw new Refused("A guest looks, and changes nothing.", 403);
      if (asks === "visitor") req.headers.cookie = without(req, COOKIE);
    }

    // C-507: THE DOWNDRIFT STUDIO -- the hub's, served here to someone signed in, its calls to the hub relayed (downdrift.ts)
    const studioName = /^downdrift\./i.test(req.headers.host ?? "");
    if (path === "/downdrift" || path.startsWith("/downdrift/") || (studioName && path === "/")) {
      const who = o.accounts.who(cookie(req, COOKIE), null), signedIn = !!who && !who.limited && (who.account.admin);   // E-78: the household's, so an admin's
      if (studioName && path === "/") {
        if (signedIn) { res.writeHead(302, { Location: "/downdrift/", ...HEADERS }).end(); return; }
        return file(res, join(o.web, "index.html"), "no-cache", page);   // the site's own sign-in; then on to the studio (app.js)
      }
      if (path === "/downdrift") { res.writeHead(308, { Location: "/downdrift/", ...HEADERS }).end(); return; }
      if (!signedIn) {
        if (path.startsWith("/downdrift/hub/")) throw new Refused("Sign in to EUDAIMONIA first.", 401);
        res.writeHead(302, { Location: "/", ...HEADERS }).end(); return;
      }
      if (!o.hub) throw new Refused("This site has no hub to reach (DAEMONS_HUB_URL and DAEMONS_HUB_KEY).", 503);
      const hubPath = relayed(method, path);
      if (hubPath) {
        let body: string | undefined;
        if (method === "POST") {   // from the studio's own page, as JSON -- as every browser POST here is
          if (!req.headers.origin || !sameSite(req.headers.origin, req.headers.host, isPublic(req) ? publics : [])) throw new Refused("Not from a page of this site's.", 403);
          body = JSON.stringify(await read(req));
          if (!o.accounts.who(cookie(req, COOKIE), null)?.account.admin) throw new Refused("Sign in to EUDAIMONIA first.", 401);   // closed meanwhile
          log(`${who!.account.name} asks the hub ${hubPath === "/api/reverie/render" ? "for a render" : "to save or choose a drift"} through THE DOWNDRIFT STUDIO`);
        }
        const r = await askHub(o.hub, method, hubPath, body);
        res.writeHead(r.status, { "Content-Type": r.headers.get("content-type") ?? "application/octet-stream", "Cache-Control": "no-store", ...HEADERS });
        return res.end(method === "HEAD" ? undefined : Buffer.from(await r.arrayBuffer()));
      }
      if ((method === "GET" || method === "HEAD") && STUDIO_FILES.has(path)) {
        const r = await askHub(o.hub, "GET", path === "/downdrift/index.html" ? "/downdrift/" : path);
        if (!r.ok) return notFound(res);
        const index = path === "/downdrift/" || path === "/downdrift/index.html";
        const data = index ? Buffer.from(throughRelay(await r.text())) : Buffer.from(await r.arrayBuffer());
        res.writeHead(200, { "Content-Type": r.headers.get("content-type") ?? "application/octet-stream", "Cache-Control": "no-cache",
                             ...HEADERS, "Content-Security-Policy": STUDIO_CSP }).end(method === "HEAD" ? undefined : data);
        return;
      }
      return notFound(res);
    }

    // E-78: FIELDS and D-MAIL, for a person signed in. Fields' server is asked with their sign-in and nothing else of the
    // request's, so a lane's key is no way in here; it decides for itself too, and only what fields.ts lists is asked for.
    if (path === "/fields" || path.startsWith("/fields/")) {
      // the daemon apps, stage 6.2: the COMMS app carries its token, never a cookie, and reaches only Fields' calls; Fields is
      // asked with a short cookie the site keeps for that token (accounts.ts relayCookie), never anything of the app's
      const appToken = /^Bearer (eua_\S+)$/.exec(req.headers.authorization ?? "")?.[1] ?? null;
      const byApp = appToken ? o.accounts.who(null, appToken) : null;
      if (appToken && (!byApp || !appMay(byApp.app!, path) || !path.startsWith("/fields/api/"))) throw new Refused("That app's sign-in opens only its own part of the site.", 403);
      const w = byApp ?? o.accounts.who(cookie(req, COOKIE), null), level = w && !w.limited ? levelOf(w.account) : null;
      const inside = level !== null && level !== "host", api = path.startsWith("/fields/api/");
      if (!inside) {
        if (api) throw new Refused("Sign in first.", 401);
        res.writeHead(302, { Location: "/", "Cache-Control": "no-store", ...HEADERS }).end(); return;
      }
      if (path === "/fields/api/faces" && method === "GET") {   // the site's own, beside Fields' calls (fields.ts workFeeling); `feels` is the word for it (T-831), left out with no words read
        const faces: Record<string, string> = {}, feels: Record<string, string> = {};
        for (const [lane, mood] of o.laneMoods?.() ?? []) {
          const f = workFeeling(mood), word = f && moodWord(f.axis, f.value);
          if (f) faces[lane] = f.face;
          if (word) feels[lane] = word;
        }
        return json(res, { faces, feels });
      }
      if (path === "/fields") { res.writeHead(302, { Location: "/fields/", "Cache-Control": "no-store", ...HEADERS }).end(); return; }
      const to = api ? fieldsCall(method, path, url.searchParams) : method === "GET" || method === "HEAD" ? fieldsPage(path) : null;
      if (!to) return notFound(res);
      let body: string | undefined;
      if (method === "POST") {
        const origin = req.headers.origin;   // an app's token is no cookie a page could be made to send: no origin to check
        if (!byApp && (!origin || !sameSite(origin, req.headers.host, isPublic(req) ? publics : []))) throw new Refused("Not from a page of this site's.", 403);
        if (!/^application\/json\b/.test(req.headers["content-type"] ?? "")) throw new Refused("Send JSON.", 415);
        if (level === "observer") throw new Refused("An observer looks, and changes nothing.", 403);
        body = JSON.stringify(await read(req));
      }
      if (to.startsWith("/api/dmail") && level !== "admin") throw new Refused("D-Mail is the project lead's.", 403);
      if (!o.fieldsUrl) throw new Refused("This site has no Fields.", 503);
      const asked = byApp ? o.accounts.relayCookie(appToken!) : cookie(req, COOKIE);
      if (!asked) throw new Refused("That app's sign-in opens only its own part of the site.", 403);
      const r = await askFields(o.fieldsUrl, method, to, `${COOKIE}=${encodeURIComponent(asked)}`, body);
      if (!r) throw new Refused("Fields isn't answering. Try again in a minute.", 502);
      res.writeHead(r.status, { "Content-Type": r.type, "Cache-Control": api ? "no-store" : "private, no-cache", ...HEADERS }).end(method === "HEAD" ? undefined : r.data);
      return;
    }

    // E-27: the FRM's pages (frm.ts) -- for anyone, unless an admin keeps a kind of page to the signed in
    if (o.frm && (method === "GET" || method === "HEAD") && (path === "/frm" || path.startsWith("/frm/"))) {
      if (path === "/frm" || path === "/frm/") { res.writeHead(302, { Location: "/frm/FRM/index.html", ...HEADERS }).end(); return; }
      const f = o.frm.find(path.slice("/frm/".length));
      if (!f) return notFound(res);
      const shut = (f.page || !!f.cycle) && pageShut(f.kind, f.cycle);   // E-164
      const open = o.frm.public()[f.kind] && !shut, cache = open && !f.page && !f.cycle ? "public, max-age=3600" : "private, no-cache";
      if (!open) {
        const w = o.accounts.who(cookie(req, COOKIE), null);
        if (!w || w.limited || w.account.host) {
          if (f.page) { res.writeHead(302, { Location: "/", "Cache-Control": "no-store", ...HEADERS }).end(); return; }
          return notFound(res);
        }
      }
      if (!f.page) return ranged(req, res, f.path, f.type, cache);
      const { body: html, csp } = o.frm.html(f, quietFor(f.kind === "demo" ? f.cycle : null));   // E-162
      res.writeHead(200, { "Content-Type": f.type, "Cache-Control": cache, ...HEADERS, "Content-Security-Policy": csp }).end(method === "HEAD" ? undefined : html);
      return;
    }

    if (method === "GET" || method === "HEAD") {
      // E-67: the front door is a sign-in, with REGISTER; THE DASHBOARD, which anyone may read, is past it. Someone signed in
      // is sent on to HOME (E-82), and anyone at the name dashboard.* to THE DASHBOARD. A link with a # keeps it (front.js, or the browser itself).
      if (path === "/" || path === "/index.html") {
        const front = path === "/" && !/^dashboard\./i.test(req.headers.host ?? "");
        const w = front ? o.accounts.who(cookie(req, COOKIE), null) : null;
        if (front && !w) return file(res, join(o.web, "front.html"), "no-store");
        // T-880: the CEO, an admin who is a person, comes in at GOALS
        const ceo = !!o.goals && !!w && w.account.admin && w.account.kind === "person" && !w.limited;
        res.writeHead(302, { Location: front ? (ceo ? "/almanac" : "/home") : "/dashboard", "Cache-Control": "no-store", ...HEADERS }).end(); return;
      }
      if (path === "/home") return file(res, join(o.web, "home.html"), "no-cache");
      // THE MANIFOLD WORKSPACE (d-Suite stage 2, workspace.ts): signed in only; anyone else is sent to the front door
      if (path === "/workspace") { res.writeHead(308, { Location: "/workspace/", ...HEADERS }).end(); return; }
      if (path === "/workspace/") {
        const w = o.accounts.who(cookie(req, COOKIE), null);
        if (!w || w.limited || w.account.host) { res.writeHead(302, { Location: "/", "Cache-Control": "no-store", ...HEADERS }).end(); return; }
        return file(res, join(o.web, w.account.guest ? "workspace_guest.html" : "workspace.html"), "no-cache");
      }
      // PRIVACY (the daemon apps 8.2; App Review 5.1.1(i)): for anyone, every app links here; the contact is the site's own
      if (path === "/privacy") {
        if (!existsSync(join(o.web, "privacy.html"))) return notFound(res);
        const c = (o.contact ?? "").trim(), at = c ? (/^[^\s@<>"]+@[^\s@<>"]+$/.test(c) ? `<a href="mailto:${c}">${c}</a>` : c.replace(/[<>&"]/g, "")) : "REPORT in DAEBOOK";
        const html = Buffer.from(readFileSync(join(o.web, "privacy.html"), "utf8").replace("{{CONTACT}}", at));
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Content-Length": html.length, "Cache-Control": "no-cache", ...HEADERS }).end(method === "HEAD" ? undefined : html);
        return;
      }
      if (path === "/help") return o.help ? file(res, join(o.web, "help.html"), "no-cache") : notFound(res);   // HELP, for anyone
      if (path === "/glossary") return o.help ? file(res, join(o.web, "glossary.html"), "no-cache") : notFound(res);   // E-141: THE GLOSSARY, for anyone
      if (path === "/theoria") return o.theoria ? file(res, join(o.web, "theoria.html"), "no-cache") : notFound(res);   // E-171: for anyone
      if (path === "/almanac") return o.goals ? file(res, join(o.web, "almanac.html"), "no-cache") : notFound(res);   // T-890: THE ALMANAC
      if (path === "/goals") { res.writeHead(308, { Location: "/almanac", ...HEADERS }).end(); return; }   // T-880's page lives in it
      if (path === "/ceremonies") return file(res, join(o.web, "ceremonies.html"), "no-cache");   // E-84
      if (path === "/ready") return o.ready ? file(res, join(o.web, "ready.html"), "no-cache") : notFound(res);   // T-896
      if (path === "/will") return o.wills ? file(res, join(o.web, "will.html"), "no-cache") : notFound(res);   // E-83
      if (path === "/gameplan") return o.gameplan ? file(res, join(o.web, "gameplan.html"), "no-cache") : notFound(res);   // T-894
      if (path === "/refinement") return o.refinement ? file(res, join(o.web, "refinement.html"), "no-cache") : notFound(res);   // E-129
      if (path === "/dials") return o.dials ? file(res, join(o.web, "dials.html"), "no-cache") : notFound(res);
      if (path === "/dashboard") return file(res, join(o.web, "index.html"), "no-cache", page);
      if (path === "/dashboard/") { res.writeHead(308, { Location: "/dashboard", ...HEADERS }).end(); return; }
      if (path === "/play" || /^\/play\/[A-Za-z0-9]{1,12}$/.test(path)) return o.play ? file(res, join(o.web, "play.html"), "no-cache", page) : notFound(res);   // E-66
      const m = /^\/sprite\/(\d+)\.png$/.exec(path);
      if (m) {
        const p = o.avatars.sprite(Number(m[1]));
        return p ? file(res, p, "public, max-age=86400") : notFound(res);
      }
      const worn = /^\/face\/([a-z0-9-]{3,40})\.png$/.exec(path);   // E-145: a character someone wears, to anyone signed in; the stock ones are the game's
      if (worn) {
        const b = worn[1].startsWith("stock-") || o.accounts.who(cookie(req, COOKIE), null) ? o.characters?.picture(worn[1]) : null;
        if (!b) return notFound(res);
        res.writeHead(200, { "Content-Type": "image/png", "Content-Length": b.length, "Cache-Control": "private, max-age=86400", ...HEADERS }).end(method === "HEAD" ? undefined : b); return;
      }
      if (path === "/farm-mark" || path === "/farm-mark-quiet") {   // E-162
        const cycle = url.searchParams.get("cycle"), id = url.searchParams.get("id"), who = o.accounts.who(cookie(req, COOKIE), null);
        // a ShowCase's own only to whoever may open its page; to anyone else it is as a cycle with none, or they would learn it is there
        const mine = cycle !== null && ((!!who && !who.limited && !who.account.host && !who.account.guest) || (!!o.frm?.public().demo && !pageShut("demo", cycle)));
        const worn = id === null ? wornAt(mine ? cycle : null) : who && !who.limited && who.account.admin && who.account.kind === "person" && o.farm ? { mark: id, colours: o.farm.view().colours } : null;
        const p = worn && o.farmMarks ? o.farmMarks.picture(worn.mark, path === "/farm-mark-quiet", worn.colours) : null;
        if (!p) return notFound(res);
        res.writeHead(200, { "Content-Type": p.type, "Content-Length": p.body.length, "Cache-Control": "no-cache", ...HEADERS }).end(method === "HEAD" ? undefined : p.body); return;
      }
      if (path === "/farm.css") { res.writeHead(200, { "Content-Type": TYPES[".css"], "Cache-Control": "no-cache", ...HEADERS }).end(method === "HEAD" ? undefined : o.farm?.css() ?? ""); return; }   // E-144: the site's colours, as the farm has them
      if (/^\/[a-z0-9_-]+\.(js|css|svg|png|json|wav)$/.test(path)) return file(res, join(o.web, path.slice(1)), "no-cache");   // E-29: silence.wav
      // the player as the game draws them, from the companion's art: ours, never Nintendo's. INSTINCT, the striding one
      // (E-8, the user 2026-11-22: "INSTINCT for E-8")
      // E-8: REASON or INSTINCT by name; /art/player.png is the default, REASON
      const pl = /^\/art\/player(?:\/(reason|instinct))?\.png$/.exec(path);
      if (pl) return o.art ? file(res, join(o.art, `player_${pl[1] ?? "reason"}.png`), "public, max-age=86400") : notFound(res);
      const sealed = /^\/release\/(v[0-9]+\.[0-9]+\.x)\/notes\.pdf$/.exec(path);
      if (sealed) {
        const p = o.releases?.pdf(sealed[1]);
        return p ? stream(res, p, "application/pdf", "public, max-age=3600",
                          { "Content-Security-Policy": "frame-ancestors 'none'", "Content-Disposition": `inline; filename="ReleaseNotes_${sealed[1]}.pdf"` })
                 : notFound(res);
      }
      const bps = /^\/egg\/patch\/(v[0-9.x]+)\/([^/]+\.bps)$/.exec(path);
      if (bps) {
        let name = "";
        try { name = decodeURIComponent(bps[2]); } catch { /* not a name */ }
        const p = name && o.egg?.patch(bps[1], name);   // only a name its PATCHES/ lists
        return p ? stream(res, p, "application/octet-stream", "public, max-age=31536000, immutable") : notFound(res);
      }
    }

    // CALLOW SCHOOL: a certificate's public check page, for anyone (school.ts)
    const csAt = /^\/cs\/([A-Za-z0-9-]{1,12})$/.exec(path);
    if (csAt && (method === "GET" || method === "HEAD")) {
      if (!o.school) return notFound(res);
      const c = o.school.check(csAt[1]);
      res.writeHead(c ? 200 : 404, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", ...HEADERS });
      return void res.end(checkPage(c, csAt[1]));
    }
    if (!path.startsWith("/api/")) return notFound(res);
    // E-12: a lane's working memory, by the lane itself -- its Redmine key proves which, never an account's
    const mindAt = /^\/api\/mind\/([a-z0-9-]{1,20})$/.exec(path);
    if (mindAt && (method === "GET" || method === "POST")) {
      if (!o.minds || !o.laneOf) throw new Refused("This site keeps no working memory.", 503);
      const key = String(req.headers["x-redmine-key"] ?? ""), lane = key ? await o.laneOf(key) : null;
      if (!lane || lane !== mindAt[1]) throw new Refused("Only the channel itself, with its own Redmine key, keeps its working memory.", 403);
      const told = (now: InMind[]) => json(res, { lane, held: now.map((h) => ({ ...h, guests: mindGuests!.state(lane, h, { who: lane, admin: false }, guestCheck()) })) });
      if (method === "GET") return told(o.minds.held(lane));
      const b = await read(req);
      if (b.letGo !== undefined) { const left = o.minds.letGo(lane, b.letGo === true ? undefined : String(b.letGo)); mindGuests!.tidy(lane); return told(left); }
      if (typeof b.hold !== "string" || !b.hold.trim()) throw new Refused("Send {hold: words, about?, from?, private?} or {letGo: about | true}.", 400);
      log(`${lane} holds something in mind`);   // never the words: a handoff's are private
      const now = o.minds.hold(lane, b.hold, { about: typeof b.about === "string" ? b.about : undefined,
                                               from: typeof b.from === "string" ? b.from : undefined,
                                               private: typeof b.private === "boolean" ? b.private : undefined });
      mindGuests!.tidy(lane);
      return told(now);
    }
    // E-169: a channel opens a memory of its own to guests, or keeps it for members
    if (path === "/api/minds/guests" && method === "POST" && req.headers["x-redmine-key"] !== undefined) {
      if (!mindGuests || !o.laneOf) throw new Refused("This site keeps no working memory.", 503);
      const lane = await o.laneOf(String(req.headers["x-redmine-key"]));
      if (!lane) throw new Refused("That key is no channel's.", 403);
      const b = await read(req), r = mindGuests.say({ who: lane, admin: false }, lane, { id: b.id, about: b.about }, b.read, guestCheck());
      log(`${lane} ${b.read ? "opened" : "locked"} something in mind for guests`);
      return json(res, { ok: true, ...r });
    }
    // T-875: the org as it stands, for DAEMONS' tools (tools/org.py), by a lane's key
    if (path === "/api/company/org" && method === "GET") {
      if (!o.fields) throw new Refused("This site keeps no org.", 503);
      if (!(await o.laneOf?.(String(req.headers["x-redmine-key"] ?? "")))) throw new Refused("That key is no channel's.", 403);
      const { org, conductorOf } = routeNow();
      return json(res, { company: "MANIFOLD", bands: org.bands.map((b) => ({ id: b.id, name: b.name })),
                         fields: org.fields.map((f) => ({ id: f.id, name: f.name, band: f.band, lanes: f.lanes, conductor: conductorOf(f), conductors: f.lanes.filter((l) => conducts(f, l)) })), daemons: daemonNames(),
                         workers: Object.fromEntries(org.fields.flatMap((f) => f.lanes).map((l) => [l, o.fields!.note(l).worker])),   // E-121: what works each channel
                         // E-152: the others, and whether each may be woken now; never a key, and not whether there is one
                         harnesses: o.fields.providers().map((p) => { const r = readiness(p, o.fields!.ledger.today(p.id).spent); return { id: p.id, name: p.name, kind: p.kind, url: p.url, model: p.model, code: p.code, price: p.price, most: p.most, tested: p.tested, out: goesOut(p), ...r }; }) });
    }
    // THE ROUTE (routing.ts), for a lane by its key: GET, a Field's Resolution Conductor, what waits at its Field;
    // POST {ticket, lane | back}: a Conductor gives its Field's tickets on, and never one that is being worked.
    // `sent` is always empty now: a ticket sent to a lane is that lane's at once (E-119)
    if (path === "/api/routing" && req.headers["x-redmine-key"] !== undefined && (method === "GET" || method === "POST")) {
      if (!o.fields || !o.redmine?.open || !o.laneOf) throw new Refused("This site keeps no routes.", 503);
      const lane = await o.laneOf(String(req.headers["x-redmine-key"]));
      if (!lane) throw new Refused("That key is no channel's.", 403);
      const r = routeNow(), mine = r.org.fields.find((f) => f.lanes.includes(lane)) ?? null;
      if (method === "POST") {
        const b = await read(req);
        if (!mine || !conducts(mine, lane)) throw new Refused("Only a Field's Resolution Conductor gives its tickets on.", 403);
        const sent = await sendTicket(`the ${lane} lane`, { ...b, sure: false }, { all: false, field: mine.id });
        log(`${addr} the ${lane} lane sent ${String(b.ticket)} to ${sent.lane ?? "its Field"}`);
      }
      const f = chain(await o.redmine.open(), r.org, r.conductorOf).bands.flatMap((x) => x.fields).find((x) => x.lanes.some((l) => l.lane === lane));
      return json(res, { lane, sent: { count: 0, tickets: [] },
                         field: f && conducts(mine, lane) ? { id: f.id, name: f.name, waiting: f.waiting } : null });
    }
    // E-48: a session of a lane says it is at work, waiting, or gone -- as the lane, with its own key
    const beatAt = /^\/api\/presence\/([a-z0-9-]{1,20})$/.exec(path);
    if (beatAt && method === "POST") {
      if (!o.presence || !o.laneOf) throw new Refused("This site keeps no presence.", 503);
      const key = String(req.headers["x-redmine-key"] ?? ""), lane = key ? await o.laneOf(key) : null;
      if (!lane || lane !== beatAt[1]) throw new Refused("Only the channel itself, with its own Redmine key, says where it is.", 403);
      const b = await read(req), beat = (BEATS as readonly string[]).includes(String(b.beat)) ? (b.beat as Beat) : "working";
      return json(res, { lane, presence: o.presence.beat(lane, String(b.session ?? ""), beat, b.url) });
    }
    // E-66: /play, for a lane -- by its key too, so no browser's page can do it for one
    if ((path === "/api/play" || path.startsWith("/api/play/")) && req.headers["x-redmine-key"] !== undefined) {
      if (!o.play || !o.laneOf) throw new Refused("This site takes no channels at /play.", 503);
      const lane = await o.laneOf(String(req.headers["x-redmine-key"]));
      if (!lane) throw new Refused("That key is no channel's.", 403);
      return o.play.route({ req, res, path, method, body: method === "POST" ? await read(req) : {}, account: null, lane, client, secure: secure(req),
                            cookie: (n) => cookie(req, n), json: (v, status) => json(res, v, status), headers: HEADERS });
    }
    // E-61: the company log, for a lane -- its Redmine key says which, and a request with a key is never anyone else's
    const logAt = path === "/api/company/log" || path === "/api/company/available" || path === "/api/company/lines";   // E-95: lines, for tools/oneone.py
    const linesNow = (c: CompanyLog) => ({ engineers: o.reporting?.engineers ?? "conductor", lines: lines((l) => c.role(l), o.reporting?.engineers ?? "conductor", c.cadence(), { navigators: (b) => c.navigators(b), prefers: (l) => o.fields?.note(l).reports ?? "" }), names: daemonNames() });
    // whether each channel is on, and why not only where that is the company's own doing: a daemon's time off is its own.
    // E-149: its own hours, its limit, what works it, and a session of its own that is still open
    const channelNow = (l: string, v: { on: boolean }) => {
      if (!o.fields) return { on: v.on };
      const n = o.fields.note(l), hours = o.hours?.lane(n), works = o.fields.workers().find((w) => w.id === n.worker), at = o.presence?.of(l).state;
      const why = o.fields.retired().some((r) => r.lane === l) ? "retired" : o.fields.unseated().includes(l) ? "not seated yet" : works && !works.runs ? `worked by ${works.name}: ${works.why}`
        : hours && !hours.on && n.hours ? hours.why : null;
      return { on: v.on && !why, ...(why ? { why } : {}), ...(n.session && at && at !== "offline" ? { busy: "its linked session is still open" } : {}), ...(hours ? { hours: { on: hours.on, why: hours.why, fermata: hours.fermata } } : {}), ...(n.limit ? { limit: n.limit } : {}) };
    };
    const onNow = (c: CompanyLog) => ({ lanes: Object.fromEntries(Object.entries(c.available()).map(([l, v]) => [l, channelNow(l, v)])),
                                        ...(o.hours ? { hours: { ...o.hours.now(), days: o.hours.view().days }, caps: { usage: o.hours.view().usageCap, credit: o.hours.view().creditCap, wakes: o.hours.view().wakes } } : {}) });   // E-88: the company's, for every lane at once; T-835: its days, for the SyncUps
    if (logAt && req.headers["x-redmine-key"] !== undefined) {
      if (!o.companyLog || !o.laneOf) throw new Refused("This site keeps no company log.", 503);
      const lane = await o.laneOf(String(req.headers["x-redmine-key"]));
      if (!lane) throw new Refused("That key is no channel's.", 403);
      if (method === "GET") return json(res, path === "/api/company/available" ? onNow(o.companyLog) : path === "/api/company/lines" ? linesNow(o.companyLog) : { you: lane, ...o.companyLog.view({ lane }), daysOff: o.companyLog.daysOff(lane) });   // E-95: lines; HR's time off: its own days left
      if (method !== "POST" || path !== "/api/company/log") return notFound(res);
      const b = await read(req);
      o.companyLog.asLane(lane, b);
      log(`${lane} wrote to the company log: ${String(b.do)}`);   // never the words
      return json(res, { ok: true });
    }
    // DOCS, for a lane's daemon (DAEMONS tools/workspace.py): its Redmine key says which; it is agent:<lane>, as by its sign-in
    if ((path === "/api/workspace/docs" || path.startsWith("/api/workspace/docs/")) && req.headers["x-redmine-key"] !== undefined) {
      if (!o.docs || !o.laneOf) throw new Refused("This site keeps no DOCS.", 503);
      const lane = await o.laneOf(String(req.headers["x-redmine-key"]));
      if (!lane) throw new Refused("That key is no channel's.", 403);
      const b = withShare(method === "POST" ? await read(req) : {});
      const r = docsAnswer(o.docs, laneViewer(lane), method, path.slice("/api/workspace/docs".length), b, url.searchParams);
      if (method === "POST") log(`${lane} in DOCS: ${String(b.do ?? "new")}`);   // never the words
      return r ? json(res, withGuests(r, laneViewer(lane))) : notFound(res);
    }
    // E-165: a lane's daemon says whether a guest reads what it made
    if (path === "/api/workspace/guests" && method === "POST" && req.headers["x-redmine-key"] !== undefined) {
      if (!wsGuests || !o.laneOf) throw new Refused("This site keeps no WORKSPACE.", 503);
      const lane = await o.laneOf(String(req.headers["x-redmine-key"]));
      if (!lane) throw new Refused("That key is no channel's.", 403);
      const b = await read(req), guests = await wsGuests.say(laneViewer(lane), b.id, b.read, guestCheck());
      log(`${lane} ${b.read ? "opened" : "locked"} ${String(b.id)} for guests`);
      return json(res, { guests });
    }
    // THE COMMONS, for a lane's daemon (DAEMONS tools/commons.py): it proposes, and runs THE CALL and THE LOOK BACK
    if (path === "/api/commons" && req.headers["x-redmine-key"] !== undefined) {
      if (!o.commons || !o.laneOf) throw new Refused("This site keeps no COMMONS.", 503);
      const lane = await o.laneOf(String(req.headers["x-redmine-key"]));
      if (!lane) throw new Refused("That key is no channel's.", 403);
      const b = method === "POST" ? await read(req) : {};
      const r = commonsAnswer(o.commons, { actor: `agent:${lane}`, admin: false, lane }, method, b, o.laneMinds ?? null);
      if (method === "POST") log(`${lane} in THE COMMONS: ${String(b.do)}`);   // never the words
      return json(res, r);
    }
    // SOCIAL, for a lane's daemon: its Redmine key says which, and it does only what a person's hand may (social.ts)
    if (path === "/api/social" && req.headers["x-redmine-key"] !== undefined) {
      if (!o.social || !o.laneOf) throw new Refused("This site keeps no SOCIAL.", 503);
      const lane = await o.laneOf(String(req.headers["x-redmine-key"]));
      if (!lane) throw new Refused("That key is no channel's.", 403);
      if (method === "GET") return json(res, { social: socialView(`lane:${lane}`, url) });
      if (method !== "POST") return notFound(res);
      const b = await read(req), r = o.social.asLane(lane, b, guestCheck());
      if (b.do === "guests" || b.do === "profile") o.daebook?.fresh();
      log(`${lane} on SOCIAL: ${String(b.do)}`);   // never the words
      return json(res, { ok: true, ...(r && typeof r === "object" ? r : {}) });
    }
    // E-164: a lane's daemon says whether a guest reads its own part of a ceremony
    if (path === "/api/ceremonies/guests" && method === "POST" && req.headers["x-redmine-key"] !== undefined) {
      if (!o.ceremonies || !o.laneOf) throw new Refused("This site keeps no CEREMONIES.", 503);
      const lane = await o.laneOf(String(req.headers["x-redmine-key"]));
      if (!lane) throw new Refused("That key is no channel's.", 403);
      const b = await read(req), guests = guestsSay({ lane }, b);
      log(`${lane} ${b.read ? "freed" : "locked"} its part of ${String(b.id).split(":")[0]} for guests`);
      return json(res, { ok: true, ...(guests ? { guests } : {}) });
    }
    // E-166: and whether a guest reads a letter it wrote or was sent
    if (path === "/api/dmail/guests" && method === "POST" && req.headers["x-redmine-key"] !== undefined) {
      if (!mailGuests || !o.laneOf) throw new Refused("This site keeps no D-MAIL.", 503);
      const lane = await o.laneOf(String(req.headers["x-redmine-key"]));
      if (!lane) throw new Refused("That key is no channel's.", 403);
      const b = await read(req), guests = mailGuests.say({ who: lane, admin: false }, b.id, b.read, guestCheck());
      log(`${lane} ${b.read ? "opened" : "locked"} a letter for guests`);
      return json(res, { ok: true, guests });
    }
    // E-167: and the conversations in FIELDS that wait for its yes
    if (path === "/api/fields/guests" && (method === "GET" || method === "POST") && req.headers["x-redmine-key"] !== undefined) {
      if (!commGuests || !o.laneOf) throw new Refused("This site keeps no FIELDS.", 503);
      const lane = await o.laneOf(String(req.headers["x-redmine-key"]));
      if (!lane) throw new Refused("That key is no channel's.", 403);
      if (method === "GET") return json(res, { waiting: commGuests.waiting(lane, guestCheck()) });
      const b = await read(req), guests = commGuests.say({ who: lane, admin: false }, b.id, b.read, b.upto, guestCheck());
      log(`${lane} ${b.read ? "opened" : "locked"} a conversation for guests`);
      return json(res, { ok: true, guests });
    }
    // E-57: THE METRONOME reads its choices as a lane, and never writes them
    if (path === "/api/metronome" && req.headers["x-redmine-key"] !== undefined) {
      if (!o.metronome || !o.laneOf) throw new Refused("This site keeps no choices for THE METRONOME.", 503);
      if (method !== "GET" || !(await o.laneOf(String(req.headers["x-redmine-key"])))) throw new Refused("Only a channel reads them, and only an admin chooses.", 403);
      return json(res, o.metronome.view());
    }
    // T-786: a lane reads THE DIALS, and turns none
    if (path === "/api/dials" && req.headers["x-redmine-key"] !== undefined) {
      if (!o.dials || !o.laneOf) throw new Refused("This site keeps no dials.", 503);
      if (method !== "GET" || !(await o.laneOf(String(req.headers["x-redmine-key"])))) throw new Refused("Only a channel reads them, and only an admin turns them.", 403);
      return json(res, { dials: o.dials.view(heldBy(url)) });
    }
    // T-880: a channel reads the goals by its key, to know what its tickets serve
    if (path === "/api/goals" && req.headers["x-redmine-key"] !== undefined) {
      if (!o.goals || !o.laneOf) throw new Refused("This site keeps no goals.", 503);
      if (!(await o.laneOf(String(req.headers["x-redmine-key"])))) throw new Refused("That key is no channel's.", 403);
      if (method !== "GET") throw new Refused("Only the user changes the goals.", 403);
      return json(res, await goalsNow(false));
    }
    // E-129: tools/refinement.py reads the picks as the ops lane, and says when they are in PRAXIS; it never makes one
    if (path === "/api/refinement" && req.headers["x-redmine-key"] !== undefined) {
      if (!o.refinement || !o.laneOf) throw new Refused("This site keeps no FRM REFINEMENT.", 503);
      if ((await o.laneOf(String(req.headers["x-redmine-key"]))) !== "ops") throw new Refused("Only the ops channel reads the picks.", 403);
      if (method === "GET") return json(res, o.refinement.picks(url.searchParams.get("cycle") ?? ""));
      const b = method === "POST" ? await read(req) : {};
      if (b.applied !== true) throw new Refused("The ops channel says only that the picks were applied.", 403);
      o.refinement.applied(String(b.cycle ?? ""));
      log(`${addr} lane ops put the picks for ${String(b.cycle)} into PRAXIS`);
      return json(res, { ok: true });
    }
    // T-894: tools/gameplan.py puts the daemons' votes here as the ops lane, reads the user's numbers, and says when they are in PRAXIS
    if (path === "/api/gameplan" && req.headers["x-redmine-key"] !== undefined) {
      if (!o.gameplan || !o.laneOf) throw new Refused("This site keeps no GAMEPLAN.", 503);
      if ((await o.laneOf(String(req.headers["x-redmine-key"]))) !== "ops") throw new Refused("Only the ops channel holds GAMEPLAN.", 403);
      if (method === "GET") return json(res, o.gameplan.tool(url.searchParams.get("cycle") ?? ""));
      if (method !== "POST") return notFound(res);
      const b = await read(req, PLAN_MOST);
      if (b.applied === true) { o.gameplan.applied(String(b.cycle ?? "")); log(`${addr} lane ops put the estimates for ${String(b.cycle)} into PRAXIS`); }
      else o.gameplan.voted(b);
      return json(res, { ok: true });
    }
    // T-896: tools/reviews.py puts here how each pull request in Code Review stands
    if (path === "/api/ready" && req.headers["x-redmine-key"] !== undefined) {
      if (!o.ready || !o.laneOf) throw new Refused("This site keeps no READY TO MERGE.", 503);
      if (method !== "POST" || (await o.laneOf(String(req.headers["x-redmine-key"]))) !== "ops") throw new Refused("Only the ops channel says what is ready.", 403);
      o.ready.put((await read(req, PLAN_MOST)).rows);
      return json(res, { ok: true });
    }
    // E-102: a lane reads whether the next cycle was called LATENT
    if (path === "/api/latent" && req.headers["x-redmine-key"] !== undefined) {
      if (!o.latent || !o.laneOf) throw new Refused("This site keeps no LATENT credit.", 503);
      if (method !== "GET" || !(await o.laneOf(String(req.headers["x-redmine-key"])))) throw new Refused("Only a channel reads it, and only an admin calls one.", 403);
      return json(res, o.latent.view());
    }
    // E-100: tools/parallax.py reads the user's swaps and drops as a lane
    if (path === "/api/parallax/changes" && req.headers["x-redmine-key"] !== undefined) {
      if (!o.planChanges || !o.laneOf) throw new Refused("This site keeps no Parallax plan.", 503);
      if (method !== "GET" || !(await o.laneOf(String(req.headers["x-redmine-key"])))) throw new Refused("Only a channel reads them, and only an admin makes them.", 403);
      return json(res, o.planChanges.view());
    }
    // E-26: a machine of the house reports its load, with the machines' key (never a browser's)
    if (path === "/api/machines" && method === "POST") {
      const k = String(req.headers["x-machines-key"] ?? ""), digest = (v: string) => createHash("sha256").update(v).digest();
      if (!o.machines || !o.machinesKey || !k || !timingSafeEqual(digest(k), digest(o.machinesKey)))
        throw new Refused("Not a machine of this house's.", 403);
      const s = shaped(await read(req));
      if (!s) throw new Refused("That is not a machine's sample.", 400);
      o.machines.take(s);
      return json(res, { ok: true });
    }
    // T-661: THE TIINY IN REDMINE -- the plugin asks for its reader, with the reader's own Redmine key; never by a public name.
    // The Tiiny thinks for minutes, so an asking answers at once with a job, and the asker comes back for it.
    const tiinyAt = /^\/api\/tiiny\/(flesh|ask|job\/([0-9a-f]{24}))$/.exec(path);
    if (tiinyAt && (method === "POST" || (method === "GET" && tiinyAt[2]))) {
      if (isPublic(req)) return notFound(res);
      if (!o.tiiny || !o.redmineUser) throw new Refused("This site has no model to ask (LITELLM_KEY, or roverbyteseer's ~/.litellm.env).", 503);
      const key = String(req.headers["x-redmine-key"] ?? ""), login = key ? await o.redmineUser(key) : null;
      if (!login) throw new Refused("Only someone of this house's Redmine, with their own key, may ask the Tiiny.", 403);
      if (tiinyAt[2]) {
        const j = tiinyJobs.get(login, tiinyAt[2]);
        if (!j) throw new Refused("No such asking of yours (it may have been let go after half an hour).", 404);
        return json(res, j);
      }
      const b = await read(req);
      const tiiny = o.tiiny;
      if (tiinyAt[1] === "flesh") {
        const id = typeof b.ticket === "string" ? b.ticket : "";
        const it = b.item as Inline | undefined;
        const t = id ? await o.redmine?.ticket(id) : null;
        const inline = !t && it && typeof it.title === "string" && it.title.trim()
          ? { title: it.title.slice(0, 300), description: String(it.description ?? "").slice(0, 20_000),
              notes: Array.isArray(it.notes) ? it.notes.slice(-5).map((n) => String(n).slice(0, 4000)) : [] } : null;
        if (!t && !inline) throw new Refused(id ? `${id} is not a ticket this site holds yet.` : "Send {ticket: \"T-12\"} or {item: {title, description, notes}}.", 404);
        log(`the Tiiny fleshes out ${id || "a ticket"} for ${login}`);
        return json(res, { job: tiinyJobs.start(login, async () => ({ draft: await tiiny.fleshOut(t ?? { ...inline!, id }) })) }, 202);
      }
      const project = typeof b.project === "string" ? b.project : "", question = typeof b.question === "string" ? b.question.trim() : "";
      if (!question) throw new Refused("Ask a question.", 400);
      const corpus = o.redmine?.corpus ? await o.redmine.corpus(project) : null;
      if (!corpus) throw new Refused(`The project "${project}" is not one PRAXIS holds yet, so the Tiiny has nothing to read.`, 404);
      log(`the Tiiny answers a question about ${project} for ${login}`);   // never the question: it may be private
      return json(res, { job: tiinyJobs.start(login, async () => ({ answer: await tiiny.ask(project, corpus, question) })) }, 202);
    }
    // DRIVE (d-Suite 4.2): a file put in is its bytes, not JSON -- from this site's own page, by someone signed in
    if (path === "/api/workspace/drive/upload" && method === "POST") {
      const origin = req.headers.origin;
      if (!origin || !sameSite(origin, req.headers.host, isPublic(req) ? publics : [])) throw new Refused("Not from a page of this site's.", 403);
      const w = o.accounts.who(cookie(req, COOKIE), null);
      if (!w || w.limited || w.account.host) throw new Refused("Sign in first.", 401);
      if (w.account.observer) throw new Refused("An observer looks, and changes nothing.", 403);
      if (!o.drive) throw new Refused("This site keeps no DRIVE.", 503);
      const q = url.searchParams, size = Number(req.headers["content-length"] ?? 0);
      const handle = await o.drive.put({ actor: actorOf(w.account), admin: !!w.account.admin, fields: [], bands: [], employers: [] },
                                       { name: q.get("name"), mime: q.get("mime") ?? req.headers["content-type"], folder: q.get("folder") ?? "", size }, req);
      log(`${addr} ${w.account.name} put a file in DRIVE: ${handle}`);   // never its name: it may be private
      return json(res, { handle });
    }
    // DAEBOOK (daebook.ts): the app talks to these and nothing else. A visitor carries its token in X-Daebook-Visitor and is
    // no account; an account (a member, or the user) reads by its key or cookie. Everything given passes the filter.
    if (path === "/api/daebook" || path.startsWith("/api/daebook/")) {
      // the daemon apps (apps.ts): DAEBOOK answers before the app gate below, so it keeps it here too; an app token
      // opens DAEBOOK only if it is DAEBOOK's
      const early = /^Bearer (eua_\S+)$/.exec(req.headers.authorization ?? "")?.[1];
      const app = early ? o.accounts.who(null, early)?.app : undefined;
      if (app && !appMay(app, path)) throw new Refused("That app's sign-in opens only its own part of the site.", 403);
      const db = o.daebook;
      if (!db) throw new Refused("This site keeps no DAEBOOK.", 503);
      if (path === "/api/daebook/reports" || path.startsWith("/api/daebook/reports/") || path === "/api/daebook/joins") {}   // the admin's: below, signed in
      else {
        if (path === "/api/daebook/visitor" && method === "POST") {
          if (madeTooMany(client)) throw new Refused("A lot of visitors from here. Try again in an hour.", 429);
          const b = await read(req);
          const v = db.visitor(b.avatar);
          log(`DAEBOOK: a visitor came, ${v.handle}`);
          return json(res, v, 201);
        }
        const token = req.headers["x-daebook-visitor"];
        const acct = token === undefined ? o.accounts.who(cookie(req, COOKIE), /^Bearer (\S+)$/.exec(req.headers.authorization ?? "")?.[1] ?? null) : null;
        const viewer: Viewer | null = token !== undefined ? db.who(String(token))
          : acct && !acct.limited && acct.account.kind === "person" && !acct.account.host
            ? { kind: acct.account.admin ? "user" : "member", actor: `person:${acct.account.name}` } : null;
        if (!viewer) throw new Refused("Open DAEBOOK first: a visitor's profile is made then.", 401);
        if (method === "GET" || method === "HEAD") {
          if (path === "/api/daebook/me") return json(res, { me: { ...db.me(viewer), ...(viewer.kind === "visitor" ? {} : { handle: calledOf(acct!.account) }) } });
          if (path === "/api/daebook/family") return json(res, { family: db.family(viewer) });   // FAMILIES: members only
          if (path === "/api/daebook/people") return json(res, { people: laneCards().map((c) => ({ ...c, followers: db.followers(c.who) })) });
          if (path === "/api/daebook/feed") {
            const side = url.searchParams.get("side") === "work" ? "work" : "life", before = url.searchParams.get("before") ?? undefined;
            return json(res, side === "work" ? db.workFeed(viewer, { before }) : db.feed(viewer, "life", { before, by: asked(url, "by") }));
          }
          // THE MAP (places.ts): the game's region grid, OFF THE CLOCK's trips pinned on it, through the same filter as the feed
          if (path === "/api/daebook/map") {
            if (!o.places) return notFound(res);
            return json(res, db.map(viewer, o.places));
          }
          // stage 6: THE EXPERIMENT (experiment.ts): the census, the mood weather, WHAT EMERGED, HOW IT WORKS
          if (path === "/api/daebook/experiment") {
            if (!o.experiment) return notFound(res);
            return json(res, experiment(viewer.kind === "visitor" ? db.openExperiment(o.experiment) : o.experiment, viewer.kind !== "visitor"));
          }
          const prof = /^\/api\/daebook\/profile\/([a-z0-9-]{1,30})$/.exec(path);
          if (prof) {
            if (!(LANES as readonly string[]).includes(prof[1])) return notFound(res);
            // d-Suite 5.3: its address on the work side, to members only, never a visitor
            return json(res, { profile: db.profile(viewer, prof[1]), card: laneCards().find((c) => c.lane === prof[1]) ?? null,
                               address: viewer.kind === "visitor" ? null : addressOf(addressBook(), `agent:${prof[1]}`) });
          }
          // HEAR IT: a post or comment said in its speaker's voice, to a viewer who may read it, as they read it
          const hear = /^\/api\/daebook\/voice\/([0-9a-f-]{36})\.mp3$/.exec(path);
          if (hear) {
            const said = o.socialVoices ? db.said(viewer, hear[1]) : null;
            return said ? sendVoice(res, o.socialVoices!, said) : notFound(res);
          }
          const pic = /^\/api\/daebook\/picture\/([0-9a-f]{16})\.png$/.exec(path);
          if (pic) {
            const png = o.socialPictures && db.pictureVisible(viewer, pic[1]) ? pictureBytes(o.socialPictures, pic[1]) : null;
            if (!png) return notFound(res);
            res.writeHead(200, { "content-type": "image/png", "cache-control": viewer.kind === "visitor" ? "no-store" : "private, max-age=86400", "x-content-type-options": "nosniff" });
            return void res.end(png);
          }
          return notFound(res);
        }
        if (method === "DELETE" && path === "/api/daebook/me") { db.forget(viewer); log("DAEBOOK: a visitor left"); return json(res, { ok: true }); }
        if (method !== "POST" || path !== "/api/daebook") return notFound(res);
        if (!/^application\/json\b/.test(req.headers["content-type"] ?? "")) throw new Refused("Send JSON.", 415);
        const b = await read(req), side = b.side === "work" ? "work" : "life";
        // E-78's rule holds here too (E-128); what an observer may still do is keep someone away, and say why
        if (acct?.account.observer && !["report", "block", "unblock"].includes(String(b.do))) throw new Refused("An observer looks, and changes nothing.", 403);
        const taken = (h: string) => !!o.social?.handles().has(h) || !!o.accounts.byName?.(h);
        switch (b.do) {
          case "react": db.react(viewer, side, b.on, b.face ?? null); break;
          case "follow": case "unfollow": db.follow(viewer, b.whom, b.do === "follow"); break;
          case "save": case "unsave": db.save(viewer, b.post, b.do === "save"); break;
          case "report": return json(res, { ok: true, report: db.report(viewer, side, b.on, b.why) });
          case "block": case "unblock": db.block(viewer, b.whom, b.do === "block"); break;
          case "rename": return json(res, { ok: true, ...db.rename(viewer, b.handle, taken) });
          case "avatar": db.setAvatar(viewer, b.avatar); break;
          // stage 5: a member writes (daebook.ts write: SOCIAL's rules, the words filtered, 15 people a daemon)
          case "comment": case "post": case "befriend": case "unfriend": case "remove": return json(res, { ok: true, result: db.write(viewer, b) });
          // ASK TO JOIN (5.1): a visitor asks for an account by REGISTER (E-78), the admin approves it in NOTICES as today
          case "join": {
            if (viewer.kind !== "visitor") throw new Refused("A member has joined already.");
            o.accounts.couldRegister(String(b.name ?? ""), String(b.password ?? ""));
            if (askedTooMuch(client, true)) throw new Refused("Too many people asked just now. Try again in an hour.", 429);
            const kept = await o.accounts.register(String(b.name ?? ""), String(b.password ?? ""));
            if (kept) db.joined(viewer, String(b.name ?? ""), b.why);
            log(`DAEBOOK: ${viewer.handle} asked to join${kept ? "" : ", by a name that is taken"}`);
            return json(res, { waiting: true }, 202);   // the same for a name that is taken
          }
          // a member signed in where they were a visitor: what the visitor did becomes theirs (5.1)
          case "claim": return json(res, { ok: true, ...db.claim(viewer, typeof b.visitor === "string" ? b.visitor : null) });
          default: throw new Refused("DAEBOOK takes: react, follow, unfollow, save, unsave, report, block, unblock, rename, avatar, join, claim; a member also comment, post, befriend, unfriend, remove.");
        }
        return json(res, { ok: true });
      }
    }
    // CALLOW SCHOOL (school.ts; the daemon apps, stage 3): the school's door the CALLOW SCHOOL app talks to. A learner is a person (by the app's token, a key or the cookie) or a DAEBOOK visitor (its
    // token in X-Daebook-Visitor): card C, the house course is open to both.
    if (path === "/api/school" || path.startsWith("/api/school/")) {
      const early = /^Bearer (eua_\S+)$/.exec(req.headers.authorization ?? "")?.[1];
      const app = early ? o.accounts.who(null, early)?.app : undefined;
      if (app && !appMay(app, path)) throw new Refused("That app's sign-in opens only its own part of the site.", 403);
      const school = o.school;
      if (!school) throw new Refused("This site keeps no school.", 503);
      const token = req.headers["x-daebook-visitor"];
      const visitor = token !== undefined ? o.daebook?.who(String(token)) ?? null : null;
      const acct = token === undefined ? o.accounts.who(cookie(req, COOKIE), /^Bearer (\S+)$/.exec(req.headers.authorization ?? "")?.[1] ?? null) : null;
      const learner = visitor?.kind === "visitor" ? { who: `visitor:${visitor.handle}` }
        : acct && !acct.limited && acct.account.kind === "person" && !acct.account.host ? { who: `person:${acct.account.name}` } : null;
      if (!learner) throw new Refused("Sign in, or open DAEBOOK first: a visitor takes the house course too.", 401);
      if (method === "GET" || method === "HEAD") {
        if (path === "/api/school") return json(res, school.view(learner));
        const les = /^\/api\/school\/lesson\/(\d\.\d)$/.exec(path);
        if (les) return json(res, { lesson: school.lesson(les[1]) });
        // stage 4: a member's own courses (courses.ts); a visitor is refused there (card C)
        const cs = o.courses;
        if (path === "/api/school/courses") return json(res, { courses: cs ? cs.courses(learner) : [] });
        const at = /^\/api\/school\/(course|course-lesson|chat|paper)\/([0-9a-zA-Z-]{8,64})$/.exec(path);
        if (at && cs) {
          if (at[1] === "course") return json(res, cs.view(learner, at[2]));
          if (at[1] === "course-lesson") return json(res, await cs.lesson(learner, at[2]));
          if (at[1] === "chat") return json(res, { chat: cs.chat(learner, at[2]) });
          return json(res, cs.readPaper(learner, at[2]));
        }
        return notFound(res);
      }
      if (method !== "POST" || path !== "/api/school") return notFound(res);
      if (acct?.account.observer) throw new Refused("An observer looks, and changes nothing.", 403);   // E-78, E-128
      if (!/^application\/json\b/.test(req.headers["content-type"] ?? "")) throw new Refused("Send JSON.", 415);
      const b = await read(req);
      switch (b.do) {
        case "enrol": return json(res, school.enrol(learner));
        case "read": return json(res, school.read(learner, String(b.lesson ?? "")));
        case "quiz": return json(res, school.quiz(learner));
        case "sit": return json(res, school.sit(learner));
        case "answer": return json(res, school.answer(learner, String(b.id ?? ""), b.answers));
      }
      const cs = o.courses;
      if (!cs) throw new Refused("CALLOW SCHOOL takes: enrol, read, quiz, sit, answer.");
      switch (b.do) {
        case "start": return json(res, await cs.begin(learner, b.subject));   // the CALLOW SCHOOL design: its discipline asked first
        case "another-teacher": return json(res, await cs.anotherFor(learner, b.course));
        case "rename": return json(res, cs.rename(learner, b.id, b.title));
        case "regenerate": return json(res, cs.regenerate(learner, b.course, b.module === undefined ? undefined : { module: b.module, lesson: b.lesson }));
        case "lesson-done": return json(res, cs.done(learner, b.lesson));
        case "decide": return json(res, cs.decide(learner, b.proposal, b.accept !== false));
        case "course-quiz": return json(res, cs.paper(learner, b.course, "quiz"));
        case "course-exam": return json(res, cs.paper(learner, b.course, "exam"));
        case "course-answer": return json(res, await cs.answer(learner, b.id, b.answers));
        case "ask-teacher": return json(res, await cs.say(learner, b.module, b.said));
        default: throw new Refused("CALLOW SCHOOL takes: enrol, read, quiz, sit, answer, start, another-teacher, rename, regenerate, lesson-done, decide, course-quiz, course-exam, course-answer, ask-teacher.");
      }
    }
    const bearer = /^Bearer (\S+)$/.exec(req.headers.authorization ?? "")?.[1] ?? null;
    // C-767: the project lead, by text
    const textKey = req.headers["x-text-key"], texter = textKey === undefined ? null : byText(o.textKey, String(textKey), addr, req.headers, o.accounts);
    // the daemon apps, stage 1: an app signs in with JSON and gets its token in the answer, never a cookie
    const appSignIn = path === "/api/apps/signin" && method === "POST";
    if (method !== "GET" && method !== "HEAD" && !bearer && !texter && !appSignIn) {
      // a browser's POST: from this site's own page, as JSON
      const origin = req.headers.origin;
      if (!origin || !sameSite(origin, req.headers.host, isPublic(req) ? publics : [])) throw new Refused("Not from a page of this site's.", 403);
      if (!/^application\/json\b/.test(req.headers["content-type"] ?? "")) throw new Refused("Send JSON.", 415);
    }
    // read before it is asked who sent it: a level taken away, or an account closed, meanwhile counts (E-78)
    // E-24: a private file merged is longer than anything else sent here, and is an admin's alone
    const long = method === "POST" && PRIVATE_MERGE.test(path) && !!o.accounts.who(cookie(req, COOKIE), null)?.account.admin;
    // E-83: a minute of the CEO's voice, from an admin alone
    const recorded = method === "POST" && path === "/api/will/hear" && !!o.accounts.who(cookie(req, COOKIE), null)?.account.admin;
    // E-36: a picture to make into a person's sprite, from an admin alone (the browser sends it small)
    const pictured = method === "POST" && path === "/api/characters" && !!o.accounts.who(cookie(req, COOKIE), null)?.account.admin;
    const body = method === "POST" ? await read(req, long ? MERGE_BODY_MOST : recorded ? HEARD_MOST : pictured ? PICTURE_MOST : BODY_MOST) : {};
    const textMay = !!texter && mayByText(method, path, body);
    if (texter && !textMay && method !== "GET" && method !== "HEAD") throw new Refused("That is not done by text.", 403);
    // anything else it reads, it reads as a visitor
    const signed: Who = texter ? (textMay ? { account: texter, limited: false } : null) : o.accounts.who(cookie(req, COOKIE), bearer);
    if (signed?.account.admin) { const l = leadId(); if (l) agreed.theirs(l, ""); }   // E-166: before an admin says anything as the project lead (D-MAIL asks /api/me first)
    // E-66: a HOST is a visitor everywhere but /play and their own sign-in
    const who: Who = signed?.account.host && !HOST_PATHS.test(path) ? null : signed;
    if (bearer && !signed) throw new Refused("That key opens no account.", 401);
    // the daemon apps, stage 1: an app's token opens its own part of the site, and nothing else (apps.ts)
    if (signed?.app && !appMay(signed.app, path)) throw new Refused("That app's sign-in opens only its own part of the site.", 403);
    const observer = !!signed?.account.observer;   // E-78
    if (observer && method !== "GET" && method !== "HEAD" && !OBSERVER_POSTS.test(path)) throw new Refused("An observer looks, and changes nothing.", 403);
    const inside = !!who && !who.limited;
    // E-78: what was the house's alone while nobody else could sign in stays so: an admin's, and the house's agents'. E-12's
    // working memory, what a machine is at. E-80: the spaces, types and tenancies are read by everyone signed in; a
    // contributor changes only what they made, the house anyone's. A daemon that registered itself is not the house's.
    const house = inside && (who!.account.admin || who!.account.kind === "agent");
    const changes = inside && !observer, mine = who ? actorOf(who.account) : "";
    // E-80: or everyone signed in, where an admin has let them; a private memory's words are only ever an admin's
    const sees = house || (inside && o.sight?.to === "observers");
    const mindOf = (lane: string) => (sees && o.minds ? o.minds.held(lane).map((h) => (who!.account.admin ? { ...h, guests: mindGuests!.state(lane, h, voiceOf(who!.account), guestCheck()) } : garbled(h))) : null);
    // E-48: where a lane is -- working, idle, away or offline, and when it was last seen (null: no presence kept here)
    const presenceOf = (lane: string) => o.presence?.of(lane) ?? null;

    if (path === "/api/me" && method === "GET")
      return json(res, { account: who ? shownToSelf(who.account) : null, limited: !!who?.limited, avatars: o.avatars.count,
                         fields: !!o.fieldsUrl, ...(inside && who!.account.admin ? { waiting: o.accounts.waiting().length } : {}),
                         ...(guest && who ? { guest: o.guest?.areas ?? [] } : {}),   // E-127: what is open to them
                         ...(!who && o.guest?.opensToAnyone ? { guestDoor: true } : {}) });   // E-160: a visitor may be shown the way in

    if (path === "/api/play" || path.startsWith("/api/play/")) {
      if (!o.play) return notFound(res);
      return o.play.route({ req, res, path, method, body, account: inside ? who!.account : null, client, secure: secure(req),
                            cookie: (n) => cookie(req, n), json: (v, status) => json(res, v, status), headers: HEADERS });
    }

    if (path === "/api/signin" && method === "POST") {
      if (throttled(client)) throw new Refused("Too many tries. Wait a quarter of an hour and try again.", 429);
      checking(client);
      const at = failed(client);
      try {
        const r = await o.accounts.signIn(String(body.name ?? ""), String(body.password ?? ""), home(addr, req.headers));
        passed(client, at);
        log(`${addr} signed in as ${r.account.name}${r.account.mustChange ? " (its password to be changed)" : ""}`);
        setCookie(res, r.session, r.account.mustChange, secure(req));
        return json(res, { account: shownToSelf(o.accounts.get(r.account.id)!), limited: r.account.mustChange });
      } catch (e) {
        if (e instanceof Refused && e.status === 503) passed(client, at);
        if (e instanceof Refused) log(`${addr} sign-in refused for ${JSON.stringify(String(body.name ?? "").slice(0, 32))}: ${e.message}`);
        throw e;
      }
    }

    // the daemon apps, stage 1 (apps.ts): one account for every app
    if (appSignIn) {
      if (!/^application\/json\b/.test(req.headers["content-type"] ?? "")) throw new Refused("Send JSON.", 415);
      if (throttled(client)) throw new Refused("Too many tries. Wait a quarter of an hour and try again.", 429);
      checking(client);
      const at = failed(client);
      try {
        const r = await o.accounts.signInApp(String(body.name ?? ""), String(body.password ?? ""), String(body.app ?? ""), home(addr, req.headers));
        passed(client, at);
        log(`${addr} signed in to the ${r.app} app as ${r.account.name}`);
        return json(res, { token: r.token, account: shownToSelf(o.accounts.get(r.account.id)!), app: r.app, apps: appList() });
      } catch (e) {
        if (e instanceof Refused && e.status === 503) passed(client, at);
        throw e;
      }
    }
    if (path === "/api/apps/me" && method === "GET") {
      if (!signed?.app) throw new Refused("Sign in from an app.", 401);
      return json(res, { account: shownToSelf(signed.account), app: signed.app, apps: appList() });
    }
    if (path === "/api/apps/handoff" && method === "POST") {   // daemons-kit 1.4: one sign-in, a token for each app
      const r = o.accounts.handOffApp(bearer, String(body.app ?? ""));
      return json(res, { token: r.token, app: r.app, account: shownToSelf(o.accounts.who(null, r.token)!.account) });
    }
    // the user, 2026-12-15 (card): a member deletes their own account from an app's ME, with their password again
    if (path === "/api/apps/delete-account" && method === "POST") {
      if (!signed?.app) throw new Refused("Sign in from an app.", 401);
      const who = `person:${signed.account.name}`;
      await o.accounts.deleteOwn(signed.account, String(body.password ?? ""));
      o.daebook?.forgetMember(who);
      o.social?.forget(who as `person:${string}`);
      o.school?.forget({ who });
      log(`${client} a member deleted their own account from an app`);   // never the name: it is gone
      return json(res, { ok: true });
    }
    if (path === "/api/apps/signout" && method === "POST") {
      o.accounts.signOutApp(bearer);
      return json(res, { ok: true });
    }

    if (path === "/api/register" && method === "POST") {   // E-78
      let wrong: unknown = null, pick: number | null = null;
      const daemon = body.kind === "daemon";   // E-80, experimental
      try { if (daemon) { o.accounts.couldName(String(body.name ?? "")); pick = avatar(body.avatar ?? null); } else o.accounts.couldRegister(String(body.name ?? ""), String(body.password ?? "")); } catch (e) { wrong = e; }
      if (askedTooMuch(client, !wrong)) throw new Refused("Too many people asked just now. Try again in an hour.", 429);
      if (wrong) throw wrong;
      if (daemon) {
        const d = o.accounts.registerDaemon(String(body.name ?? ""), pick);
        log(`${client} asked for a daemon's account${d.kept ? "" : ", by a name that is taken"}`);
        return json(res, { waiting: true, key: d.key }, 202);
      }
      const kept = await o.accounts.register(String(body.name ?? ""), String(body.password ?? ""));
      log(`${client} asked for an account${kept ? "" : ", by a name that is taken"}`);
      return json(res, { waiting: true }, 202);   // the same for a name that is taken
    }

    if (path === "/api/signout" && method === "POST") {
      o.accounts.signOut(cookie(req, COOKIE));
      res.setHeader("Set-Cookie", `${COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secure(req)}`);
      return json(res, { ok: true });
    }

    if (path === "/api/avatars" && method === "GET") {   // E-36: with every daemon an agent holds; its holder only to the signed in
      const named = !!who && !who.limited;
      return json(res, { groups: o.avatars.groups, held: [...o.accounts.holders()].map(([id, by]) => (named ? { id, by } : { id, by: null })) });
    }
    // E-8: WAITING ON YOU's player -- the game's choice, else the signed-in person's own, else REASON (player.ts)
    if (path === "/api/player" && method === "GET") {
      const mine = who && !who.limited && who.account.kind === "person" ? who.account.player ?? null : null;
      return json(res, { ...which(o.gamePlayer ? await o.gamePlayer.player() : null, mine), own: mine });
    }

    // ---- THE DASHBOARD: read-only, for anyone --------------------------------------------------------------------------
    if (path === "/api/board" && method === "GET") {
      if (!o.redmine) return json(res, { board: null, why: "This site has no key to read the tickets with." });
      const board = await o.redmine.board(), agents = o.accounts.agents();
      return json(res, { board: { ...board, lanes: board.lanes.filter((l) => !retiredNow(l.lane)).map((l) => {
        const daemon = agents.get(l.lane) ?? null;
        return { ...l, account: agents.has(l.lane), daemon, daemonName: daemon == null ? null : o.avatars.daemon(daemon)?.name ?? null, ...(who && !who.limited ? { nickname: calls(daemon) } : {}),
                 mind: mindOf(l.lane), presence: presenceOf(l.lane) };
      }) } });
    }
    // E-170: a guest's face on what they can read, and how many a ceremony has. What is locked answers as what isn't there
    if (path === "/api/react" && (method === "GET" || method === "POST")) {
      if (!who || who.limited) throw new Refused("Sign in first.", 401);
      const db = o.daebook, id = method === "GET" ? url.searchParams.get("on") : body.on, nothing = () => new Refused("Nothing like that to react to.", 404);
      if (!db) throw new Refused("This site keeps no DAEBOOK.", 503);
      if (guest) {
        if (method === "POST" && body.face !== null && body.face !== "" && gaveTooMany(client)) throw new Refused("A lot of faces from here. Try again in an hour.", 429);
        const owner = reactable(id), mark = guestMark(signed?.session ?? null);
        if (!owner) throw nothing();
        if (method === "POST") db.guestReact(mark, String(id), body.face, owner);
        const post = ceremonyAt(id) ? null : o.social!.guestFaces(String(id));
        return json(res, { reactions: facesFor(signed?.session ?? null, String(id), post ?? {}) });
      }
      if (method === "POST") throw new Refused("This is a guest's: a member reacts on SOCIAL.", 403);
      const at = ceremonyAt(id);
      if (!at || (ADMIN_ONLY.includes(at.kind) && !who.account.admin) || !o.ceremonies?.rows(at.kind).some((r) => r.id === id)) throw nothing();
      return json(res, { reactions: { counts: db.outside(String(id)).counts, mine: null } });
    }
    // E-169: what the daemons have in mind as a guest reads it, and an admin's say over that
    if (path === "/api/minds" && method === "GET") {
      if (!who || who.limited) throw new Refused("Sign in first.", 401);
      if (!guest && !sees) throw new Refused("What the daemons have in mind isn't open to you.", 403);
      if (!mindGuests) throw new Refused("This site keeps no working memory.", 503);
      return json(res, { lanes: mindGuests.view(LANES.filter((l) => !retiredNow(l)), guestCheck()) });
    }
    if (path === "/api/minds/guests" && method === "POST") {
      if (!who || who.limited) throw new Refused("Sign in first.", 401);
      const me = who.account;
      if (!me.admin || me.kind !== "person") throw new Refused("Only the channel itself opens what it has in mind, and only an admin keeps it from guests.", 403);
      if (!mindGuests) throw new Refused("This site keeps no working memory.", 503);
      if (typeof body.lane !== "string" || !isLane(body.lane)) throw new Refused("No such channel.", 404);
      const { guests } = mindGuests.say(voiceOf(me), body.lane, { id: body.id }, body.read, guestCheck());
      log(`${addr} ${me.name} ${body.read ? "unlocked" : "locked"} something ${body.lane} has in mind, for guests`);
      return json(res, { guests });
    }
    // E-31: AGENTS TALKING -- the questions one lane's agent put to another in a ticket, and the answers (talk.ts)
    if (path === "/api/talk" && method === "GET") {
      if (!o.redmine?.talk) return json(res, { talk: [], active: 0, why: "The questions between lanes are read from PRAXIS, which this site has not reached yet." });
      const all = await o.redmine.talk(), agents = o.accounts.agents();
      const face = (lane: string | null) => {
        const daemon = lane == null ? null : agents.get(lane) ?? null;
        return { daemon, name: daemon == null ? null : o.avatars.daemon(daemon)?.name ?? null };
      };
      const live = all.filter(isActive);   // E-103: consults first, then reviews
      return json(res, { at: new Date(now()).toISOString(), active: live.length,
        consults: live.filter((t) => t.kind === "consult").length, reviews: live.filter((t) => t.kind === "review").length,
        talk: all.slice(0, TALK_MOST).map((t) => ({ ...t, active: isActive(t), asker: face(t.from), answerer: face(t.to) })) });
    }
    // E-29: a lane's daemon says what it is doing, at the depth it is seen at; its voice follows its words (speak.ts)
    if (path === "/api/speak" && method === "POST") {
      if (!o.speaker) throw new Refused("The daemons can't speak here: this site has no tickets to tell them.", 503);
      const lane = String(body.lane ?? ""), depth = String(body.depth ?? "home") as Depth;
      if (!(LANES as readonly string[]).includes(lane) || !DEPTHS.includes(depth)) throw new Refused("speak {lane, depth: home | modal | full}", 400);
      return json(res, await o.speaker.speak(lane, depth, { inside: house, client }));
    }
    // E-28: ask a daemon about a feature it presents -- anyone who can read the demo
    if (path === "/api/frm/ask" && method === "POST") {
      if (!o.frm || !o.speaker) throw new Refused("The daemons can't answer here.", 503);
      if (!o.frm.public().demo && !inside) throw new Refused("Sign in first.", 401);
      const f = o.frm.feature(body.cycle, body.feature), ask = String(body.question ?? "").trim();
      if (!f || (!inside && pageShut("demo", String(body.cycle)))) throw new Refused("No such feature in that demo.", 404);
      if (!ask) throw new Refused("Ask a question.", 400);
      if (ask.length > 600) throw new Refused("That is a long question: 600 letters at most.", 400);
      const by = bestSuited(f, ask), d = o.avatars.byName(by.daemon);
      if (!d) throw new Refused(`${by.daemon} isn't in the INDEX here.`, 503);
      const tickets = o.redmine ? (await Promise.all(f.tickets.map((t) => o.redmine!.ticket(t).catch(() => null)))).filter((t) => t !== null) : [];
      const history = (Array.isArray(body.history) ? body.history : []).slice(-6).filter((t) => typeof t?.said === "string" && typeof t?.answer === "string")
        .map((t) => ({ said: t.said.slice(0, 600), answer: t.answer.slice(0, 1000) }));
      const r = await o.speaker.answer({ daemon: { species: d.id, name: d.name }, how: askHow(d.name, by.lane, f.name), about: async () => { const found = await o.code?.read(`${f.name}. ${f.feature ?? ""}`, tickets, ask, history.slice(-2).map((h) => h.said)) ?? ""; return { about: askAbout(f, tickets, found), plain: found }; },   // E-81
                                         ask, history, voice: body.voice === true, client });
      if (!inside && guestCheck()(r.text) !== null) throw new Refused("I can only say that to a member.", 403);   // E-164
      return json(res, { ...r, daemon: by.daemon, sprite: d.id });   // the question is never logged
    }
    const spoken = /^\/api\/speak\/([0-9a-f]{24})(\/voice)?$/.exec(path);
    if (spoken && method === "GET") {
      const v = o.speaker?.voiceOf(spoken[1]);
      if (!v) throw new Refused("Those words are gone: press play again.", 404);
      if (!spoken[2]) return json(res, { voice: v.voice });
      if (v.voice !== "ready" || !v.audio) throw new Refused("Its voice isn't made.", 404);
      res.writeHead(200, { ...HEADERS, "Content-Type": v.mime ?? "audio/mpeg", "Content-Length": v.audio.length, "Cache-Control": "private, max-age=1800" });
      res.end(v.audio);
      return;
    }
    const ticket = /^\/api\/ticket\/([A-Z]-[0-9]+)$/.exec(path);
    if (ticket && method === "GET") {
      if (!o.redmine) throw new Refused("This site has no key to read the tickets with.", 503);
      const t = TICKET_ID.test(ticket[1]) ? await o.redmine.ticket(ticket[1]) : null;
      if (!t) throw new Refused(`No ticket ${ticket[1]} here.`, 404);
      const waiting = waitsOnUser(t.status, t.fields.find((f) => f.name === "Blocked on")?.value ?? null) && newestAsks([...t.notes].reverse()) !== "lanes";   // E-47: not a question only between lanes
      return json(res, { ticket: { ...t, waiting, choices: waiting ? ticketChoices(t) : [], question: waiting ? ticketQuestion(t) : null,
                                   answerable: !!o.answers, kept: !!o.answers?.waiting(t.id),   // E-52
                                   canState: !!o.marks && !observer && !!who?.account.admin && who.account.kind === "person", done: isDone(t.status), final: isFinal(t.status), tests: TESTING, sizes: ESTIMATES, lanes: LANES, ties: ties((await o.redmine.every?.()) ?? [], t.id) } });   // T-893
    }
    // E-119: where a ticket is in the org, and the org to choose from; `canSend`: an admin may move it
    const routeOf = /^\/api\/ticket\/([A-Z]-[0-9]+)\/route$/.exec(path);
    if (routeOf && method === "GET") {
      if (!inside) throw new Refused("Sign in first.", 401);
      if (!o.fields || !o.redmine?.open) throw new Refused("This site keeps no routes.", 503);
      const { org } = routeNow(), t = (await o.redmine.open()).find((x) => x.id === routeOf[1]), agents = o.accounts.agents();
      const nameOf = (l: string) => { const d = agents.get(l); return d == null ? null : o.avatars.daemon(d)?.name ?? null; };
      const p = t ? placeOf(t, org) : null;
      return json(res, { at: p && { band: p.band, field: p.field, lane: p.lane, status: p.status }, canSend: !!o.route && !observer && who!.account.admin && who!.account.kind === "person",
        bands: org.bands.map((b) => ({ id: b.id, name: b.name, icon: b.icon, fields: org.fields.filter((f) => f.band === b.id).map((f) => ({
          id: f.id, name: f.name, icon: f.icon, lanes: f.lanes.map((l) => ({ lane: l, daemon: nameOf(l) })) })) })) });
    }
    const lane = /^\/api\/lane\/([a-z0-9-]{1,20})$/.exec(path);
    if (lane && method === "GET") {
      if (!o.redmine) throw new Refused("This site has no key to read the tickets with.", 503);
      const l = await o.redmine.lane(lane[1]);
      if (!l) throw new Refused(`No channel ${lane[1]} here.`, 404);
      const agents = o.accounts.agents(), daemon = agents.get(l.lane) ?? null;
      return json(res, { lane: { ...l, account: agents.has(l.lane), daemon,
                                 daemonName: daemon == null ? null : o.avatars.daemon(daemon)?.name ?? null, ...(who && !who.limited ? { nickname: calls(daemon) } : {}), mind: mindOf(l.lane), presence: presenceOf(l.lane) } });
    }
    // ---- THE SPACES (E-10): read by anyone, a space of the site's own only when signed in or public -----------------
    // ---- TYPES and TENANCIES (E-35): signed in only, since a tenancy may hold a life ------------------------------------
    if (path === "/api/tenancies/waiting" && method === "GET") {   // E-38
      if (!inside) throw new Refused("Sign in to see what waits.", 401);
      if (!o.tenancies) throw new Refused("This site keeps no PRAXIS.", 503);
      const rules = changes && who!.account.kind === "person";
      return json(res, { waiting: o.tenancies.waiting().map((w) => ({ ...w, canRule: rules && (w.hat === mine || !!who!.account.admin) })) });
    }
    if ((path === "/api/types" || path === "/api/tenancies") && method === "GET") {
      if (!inside) throw new Refused("Sign in to see the types and tenancies.", 401);
      if (!o.tenancies) throw new Refused("This site keeps no PRAXIS.", 503);
      const types = path === "/api/types" ? o.tenancies.types() : [];
      if (path === "/api/types")
        return json(res, { types: types.map(({ maker, ...t }) => ({ ...t, canEdit: changes && (house || maker === mine) })), canMake: changes, states: o.tenancies.states(types), modes: px.RUN_MODES, components: px.COMPONENTS,
                           phases: px.PHASES, levelsMost: px.LEVELS_MOST });
      const may = ({ maker, children, ...l }: LevelView): object => ({ ...l, canEdit: changes && (house || maker === mine), children: children.map(may) });
      return json(res, { tenancies: o.tenancies.list().map(may) });
    }
    if (path === "/api/spaces" && method === "GET") {
      if (!o.spaces) return json(res, { spaces: [], canMake: false, why: "This site keeps no PRAXIS." });
      return json(res, { spaces: o.spaces.list(inside), canMake: changes });
    }
    const spaceAt = /^\/api\/space\/([A-Z][A-Z0-9]{0,9})$/.exec(path);
    if (spaceAt && method === "GET") {
      if (!o.spaces) throw new Refused("This site keeps no PRAXIS.", 503);
      const s = o.spaces.space(spaceAt[1], inside);
      return json(res, { space: o.spaces.view(s), rows: o.spaces.rows(s), canEdit: changes && !o.spaces.mirrored(s),
                         canReach: changes && o.spaces.canReach(s, mine, who!.account.admin) });
    }
    const itemAt = /^\/api\/item\/([A-Z][A-Z0-9]{0,9}-[0-9]{1,6})$/.exec(path);
    if (itemAt && method === "GET") {
      if (!o.spaces) throw new Refused("This site keeps no PRAXIS.", 503);
      const it = o.spaces.page(itemAt[1], inside);
      return json(res, { item: it, canEdit: changes && o.spaces.canChange(it.id, mine, house) });
    }
    const initiativesAt = /^\/api\/space\/([A-Z][A-Z0-9]{0,9})\/initiatives$/.exec(path);
    if (initiativesAt && method === "GET") {   // INITIATIVES
      if (!o.spaces) throw new Refused("This site keeps no PRAXIS.", 503);
      const s = o.spaces.space(initiativesAt[1], inside);
      return json(res, { space: o.spaces.view(s), initiatives: o.spaces.initiatives(s), canMake: changes && !o.spaces.mirrored(s) });
    }
    // E-80: the decisions that wait on whoever asks: the site's own tickets they made. One made by someone who can't answer
    // it here -- closed, an observer now, a lane's agent -- waits on the admins.
    if (path === "/api/waiting" && method === "GET") {
      if (!inside) throw new Refused("Sign in first.", 401);
      const answers = new Set(o.accounts.list().filter((a) => !a.disabled && (a.level === "admin" || a.level === "contributor")).map(actorOf));
      const rows = (o.spaces?.waiting() ?? []).filter((r) => changes && (r.maker === mine || (who!.account.admin && !answers.has(r.maker))));
      return json(res, { waiting: rows.map(({ maker, ...r }) => r) });
    }

    if (path === "/api/hr/teacher" && method === "GET") {   // the CALLOW SCHOOL design: who a candidate teacher is, to an admin alone
      const a = who && !who.limited ? who.account : null;
      if (!a?.admin || a.kind !== "person") return json(res, { error: "Admins hire." }, 403);
      const whose = url.searchParams.get("whose") ?? "";
      if (!/^([a-z][a-z0-9-]{1,15}|daemon:\d{1,4})$/.test(whose)) return json(res, { error: "whose: a lane, or daemon:<number>" }, 400);
      const card = o.hireCard?.(whose) ?? null;
      return card ? json(res, { card }) : json(res, { error: "No such daemon." }, 404);
    }
    if (path === "/api/hr" && method === "GET") {   // E-65: the company of daemons; what is private of it, to an admin alone
      if (!o.hr) return json(res, { hr: null });
      const a = who && !who.limited ? who.account : null, v = o.hr.view(!!a?.admin && a.kind === "person"), agents = o.accounts.agents();
      const book = a ? addressBook() : null;
      return json(res, { hr: { ...v, cadence: { daemon: v.cadence, daemonName: v.cadence == null ? null : o.avatars.daemon(v.cadence)?.name ?? null },
        fields: v.fields.map((f) => ({ ...f, conductors: f.conductors.map((h) => ({ ...h, daemonName: h.daemon === null ? null : o.avatars.daemon(h.daemon)?.name ?? null, ...(a ? { nickname: calls(h.daemon) } : {}) })) })), people: v.people.map((p) => { const daemon = agents.get(p.lane) ?? null; return { ...p, daemon, daemonName: daemon == null ? null : o.avatars.daemon(daemon)?.name ?? null, ...(a ? { nickname: calls(daemon), temp: o.companyLog?.temp(p.lane) ?? false } : {}),
        // d-Suite 5.3: its address, to the signed in only
        address: a ? addressOf(book!, `agent:${p.lane}`) : null }; }) } });
    }
    if (path === "/api/company/away" && method === "GET") {   // PR 30: who is away, when and where, for SOCIAL; never why, never pay
      if (!inside) throw new Refused("Sign in first.", 401);
      if (!o.companyLog) throw new Refused("This site keeps no company log.", 503);
      if (!guest) return json(res, { away: o.companyLog.away() });
      const ok = guestCheck();   // a trip taken, never one only asked for, nor what it cost
      return json(res, { away: o.companyLog.away().filter((a) => a.state === "approved" && a.kind === "vacation")
        .map((a) => ({ lane: a.lane, from: a.from, to: a.to, where: a.where && ok(a.where) === null ? a.where : null, now: a.now })) });
    }
    // THE LINEAGE (d-Suite 6.9, commons.ts): every line of every culture and what became of it, for anyone; never who said what
    if (path === "/api/commons/lineage" && method === "GET") {
      if (!o.commons) throw new Refused("This site keeps no COMMONS.", 503);
      const all = o.commons.lineage(), ok = guestCheck();   // for anyone, so nothing that names a member
      return json(res, { ...all, lines: all.lines.filter((l) => ok(l.line) === null) });
    }
    if (path === "/api/help" && method === "GET")   // HELP: every entry, for anyone (help.ts)
      return json(res, o.help ? { entries: o.help.entries() } : { entries: [], why: "This site keeps no help." });
    // THEORIA (E-171): the show, for anyone, as HELP is
    // its certificate is the school's, for a member: an observer changes nothing, and a daemon has its own exams
    const pupil = changes && who!.account.kind === "person" && o.school ? { who: `person:${who!.account.name}` } : null;
    const certified = (id: string | undefined) => { const c = pupil && id ? o.theoria?.course(id) : null; return c ? o.school!.certificateFor(pupil!, c.course) ?? undefined : undefined; };
    if (path === "/api/theoria" && method === "GET")
      return json(res, { seasons: (o.theoria?.list() ?? []).map((s) => ({ ...s, episodes: s.episodes.map((e) => ({ ...e, certificate: certified(e.id) })) })) });
    const clip = (method === "GET" || method === "HEAD") && /^\/api\/theoria\/([a-z0-9-]{1,60})\/([a-z0-9]{1,40})\.mp3$/.exec(path);
    if (clip) { const p = o.theoria?.sound(clip[1], clip[2]); return p ? ranged(req, res, p, "audio/mpeg", "public, max-age=3600") : notFound(res); }
    const show = method === "GET" && /^\/api\/theoria\/([a-z0-9-]{1,60})$/.exec(path);
    if (show) {
      const ep = o.theoria?.episode(show[1]);
      if (!ep) throw new Refused("There is no such episode.", 404);
      return json(res, { ...ep, certifies: !!pupil, certificate: certified(show[1]) });
    }
    const quiz = method === "POST" && /^\/api\/theoria\/([a-z0-9-]{1,60})\/quiz$/.exec(path);
    if (quiz) {
      const id = quiz[1], c = o.theoria?.course(id);
      if (!c) throw new Refused("There is no such episode.", 404);
      if (body.sitting === undefined) {
        if (satTooMany(client)) throw new Refused("That's a lot of quizzes from here. Try again in an hour.", 429);
        return json(res, o.theoria!.draw(id));
      }
      const m = o.theoria!.mark(id, body.sitting, body.answers);
      const certificate = pupil ? m.passed ? o.school!.certifyCourse(pupil, c.course, m.mark, c.teacher) : certified(id) ?? null : null;
      const note = pupil || !m.passed || !o.school ? undefined
        : observer ? "An observer changes nothing here, so no certificate was made."
        : who?.limited ? "Choose a new password first, and the next quiz you pass gives you a certificate." : "A certificate needs a member's sign-in. Sign in, and the next quiz you pass gives you one.";
      return json(res, { ...m, certificate, note });
    }
    if (path === "/api/tests" && method === "GET")
      return json(res, o.tests ? { tests: await o.tests.view() } : { tests: null, why: "This site reads no tests." });
    if (path === "/api/changes" && method === "GET") {
      if (!o.changes) return json(res, { changes: null, why: "This site reads no repositories." });
      const v = await o.changes.view(), agents = o.accounts.agents();
      const named = <P extends { reviewer: string | null }>(p: P) => {
        const daemon = p.reviewer ? agents.get(p.reviewer) ?? null : null;
        return { ...p, daemon, daemonName: daemon == null ? null : o.avatars.daemon(daemon)?.name ?? null };
      };
      // E-58, T-896: and those that wait on the user to merge
      const merges = o.ready ? toMerge(since(o.ready.view(), o.changes)) : [];
      return json(res, { changes: { ...v, pulls: v.pulls.map(named), merges: merges.map((p) => named({ ...p, title: o.changes!.titleOf(p.name), reviewer: p.lane })) } });
    }
    // E-26: how much work each machine is doing -- the numbers for anyone, its sessions and agents to the signed in
    if (path === "/api/machines" && method === "GET") {
      const v = o.machines?.view() ?? { machines: [], tiiny: null };
      const inside = sees;
      return json(res, { ...v, machines: v.machines.map((m) => (inside ? m : { ...m, sessions: [], agents: [], reviews: m.reviews && { ...m.reviews, why: "" } })), detail: inside });
    }
    if (path === "/api/releases" && method === "GET") return json(res, { releases: o.releases?.list() ?? [] });
    const release = /^\/api\/release\/(v[0-9]+\.[0-9]+\.(?:[0-9]+|x))$/.exec(path);
    if (release && method === "GET") {
      const r = o.releases?.notes(release[1]);
      if (!r) throw new Refused(`No release ${release[1]} here.`, 404);
      return json(res, r);
    }

    // ---- THE EASTER EGG: no sign-in, its own password ----------------------------------------------------------------
    if (path === "/api/egg/carts" && method === "GET") {
      if (!o.egg) throw new Refused("No releases here.", 404);
      return json(res, { ...o.egg.carts(), pass: o.accounts.hasEggPass(cookie(req, EGG_COOKIE)), player: o.player ?? 4740,
                         playerUrl: isPublic(req) ? publicPlayer : null });
    }
    if (path === "/api/egg/open" && method === "POST") {
      if (throttled(client)) throw new Refused("Too many tries. Wait a quarter of an hour and try again.", 429);
      checking(client);
      const at = failed(client);
      try {
        const t = await o.accounts.eggPass(String(body.password ?? ""));
        passed(client, at);
        log(`${addr} opened THE EASTER EGG`);
        res.setHeader("Set-Cookie", `${EGG_COOKIE}=${encodeURIComponent(t)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${30 * 24 * 60 * 60}${secure(req)}`);
        return json(res, { pass: true });
      } catch (e) {
        if (e instanceof Refused && (e.status === 403 || e.status === 503)) passed(client, at);   // shut, or busy: not a wrong answer
        throw e;
      }
    }
    if (path === "/api/egg/rom" && method === "POST") {
      if (!o.egg) throw new Refused("No releases here.", 404);
      if (!o.accounts.hasEggPass(cookie(req, EGG_COOKIE))) throw new Refused("The password first.", 401);
      if (body.agreed !== true) throw new Refused("Tick that these are backups of carts you own.");
      if (!isEdition(body.edition)) throw new Refused("No such cart.");
      const rom = o.egg.rom(body.edition);
      if (!rom || !existsSync(rom.path)) throw new Refused("No release has that cart yet.", 404);
      log(`${addr} played ${body.edition} from the release, ${rom.release}, its backup ticked`);
      res.setHeader("X-Release", rom.release);
      return stream(res, rom.path, "application/octet-stream", "no-store");
    }

    if (path === "/api/private-merges/count" && method === "GET") return json(res, { count: o.merges?.count() ?? 0 });   // E-24: anyone, how many
    if (!who) throw new Refused("Sign in first.", 401);
    const me = who.account;
    // THE MANIFOLD WORKSPACE's viewer (share.ts): who, an admin or not, and a lane's Field from HR
    const viewerOf = (a: typeof me): NonNullable<ShareViewer> => a.kind === "agent" ? { ...laneViewer(a.name), actor: actorOf(a), admin: !!a.admin }
      : { actor: actorOf(a), admin: !!a.admin, employers: employersOf(a.kind), fields: [], bands: [] };

    // d-Suite stage 5: the house's addresses, to anyone signed in; an admin gives a member theirs (addresses.ts)
    if (path === "/api/addresses" && method === "GET") {
      const book = addressBook();
      return json(res, { domain: DOMAIN, me: addressOf(book, actorOf(me)), addresses: book });
    }
    if (path === "/api/addresses" && method === "POST") {
      if (!me.admin || me.kind !== "person") throw new Refused("Only an admin gives an address.", 403);
      if (!o.addresses) throw new Refused("This site keeps no addresses.", 503);
      const person = aliases().real.get(String(body.person ?? "")) ?? String(body.person ?? "");
      if (!o.accounts.list().some((a) => a.kind === "person" && a.level !== "guest" && a.name === person)) throw new Refused("No such member.", 404);
      const given = o.addresses.give(person, body.local ?? "", addressBook());
      log(`${addr} ${me.name} ${given ? `gave ${person} the address ${given}` : `took back ${person}'s address`}`);
      return json(res, { address: given });
    }
    if (path === "/api/addresses/resolve" && method === "GET") {
      const a = resolveAddress(addressBook(), url.searchParams.get("address") ?? "");
      return a ? json(res, { address: a }) : notFound(res);
    }

    if (path === "/api/password" && method === "POST") {
      checking(client);
      const r = await o.accounts.changePassword(me, String(body.old ?? ""), String(body.new ?? ""));
      log(`${addr} ${me.name} changed their password`);
      setCookie(res, r.session, false, secure(req));
      return json(res, { account: shownToSelf(me), limited: false });
    }
    if (who.limited) throw new Refused("Change the password first.", 403);
    // SOCIAL (decided 2026-12-13: signed in only). A person acts as themselves; an agent's account acts by its lane's key, above
    // HEAR IT: a post or comment of SOCIAL said in its speaker's voice, for someone signed in
    const hear = /^\/api\/social\/voice\/([0-9a-f-]{36})\.mp3$/.exec(path);
    if (hear && method === "GET") {
      const social = o.social, said = social && o.socialVoices ? (["life", "work"] as const).map((side) =>
        saidIn(socialPages((before) => social.view("visitor:", { side, most: 100, before })), hear[1])[0]).find(Boolean) : null;
      return said ? sendVoice(res, o.socialVoices!, said) : notFound(res);
    }
    // SOCIAL stage 4: a post's picture, painted by the hub and kept here (social_clock.ts), for someone signed in
    const pic = /^\/api\/social\/picture\/([0-9a-f]{16})\.png$/.exec(path);
    if (pic && method === "GET") {
      const png = o.socialPictures && (!guest || o.social?.carries(o.social.readable(guestCheck()), pic[1])) ? pictureBytes(o.socialPictures, pic[1]) : null;
      if (!png) return notFound(res);
      res.writeHead(200, { "content-type": "image/png", "cache-control": guest ? "no-store" : "private, max-age=86400", "x-content-type-options": "nosniff" });
      return void res.end(png);
    }
    // DAEBOOK: what was reported in the app, for an admin to REMOVE (taken down on SOCIAL) or KEEP
    if (path === "/api/daebook/joins" && method === "GET") {   // stage 5.1: who asked to join from the app, and why
      if (!o.daebook || !who.account.admin) throw new Refused("An admin's.", 403);
      return json(res, { joins: o.daebook.joins() });
    }
    if (path === "/api/daebook/reports" && method === "GET") {
      if (!o.daebook || !who.account.admin) throw new Refused("An admin's.", 403);
      return json(res, { reports: o.daebook.reports() });
    }
    const rep = /^\/api\/daebook\/reports\/(\d{1,9})$/.exec(path);
    if (rep && method === "POST") {
      if (!o.daebook || !o.social || !who.account.admin) throw new Refused("An admin's.", 403);
      o.daebook.rule(rep[1], body.remove === true, (item) => o.social!.remove(`person:${who.account.name}`, item, true));
      log(`${addr} ${who.account.name} ruled on a DAEBOOK report: ${body.remove === true ? "removed" : "kept"}`);
      return json(res, { ok: true });
    }
    // T-662: THE COPILOT -- a signed-in person's own conversations with a daemon about a ticket or a project; from home only
    const copilotAt = /^\/api\/copilot\/(say|talks)(?:\/([0-9A-Za-z_-]{6,64}))?$/.exec(path);
    if (copilotAt && ((method === "POST" && copilotAt[1] === "say" && !copilotAt[2]) || (method === "GET" && copilotAt[1] === "talks"))) {
      if (isPublic(req)) return notFound(res);
      if (me.kind !== "person" || me.host) throw new Refused("THE COPILOT is for a person of this house.", 403);
      if (!o.copilot) throw new Refused("This site keeps no copilot (it needs PRAXIS and the hub).", 503);
      try {
        if (method === "GET" && copilotAt[2]) {
          const t = o.copilot.talk(me.name, copilotAt[2]);
          if (!t) throw new Refused("No such conversation of yours.", 404);
          return json(res, t);
        }
        if (method === "GET") return json(res, { talks: o.copilot.talks(me.name, url.searchParams.get("context") ?? undefined) });
        log(`${me.name} talks with a daemon`);   // never the words: they may be private
        return json(res, await o.copilot.say(me.name, body as Parameters<Copilot["say"]>[1]));
      } catch (e) {
        if (e instanceof Refusal) throw new Refused(e.message, e.status);
        throw e;
      }
    }
    // E-106: RESONANCE, signed in only; no rank of lanes (resonance.ts takes out any key that would make one)
    if (path === "/api/resonance/solos" && method === "GET") {   // E-108: each lane's SOLOS, for HR
      if (!o.resonance) throw new Refused("This site keeps no RESONANCE.", 503);
      return json(res, { solos: o.resonance.solos() });
    }
    if (path === "/api/resonance" && method === "GET") {
      if (!o.resonance) throw new Refused("This site keeps no RESONANCE.", 503);
      try {
        const v = o.resonance.view(url.searchParams.get("cycle"));
        return json(res, { resonance: me.admin && me.kind === "person" ? v : forAnyone(v) });   // a 1:1's own are an admin's, as in CEREMONIES
      }
      catch (e) { throw new Refused((e as Error).message, 400); }
    }
    // FAMILIES (DAEMONS families design, plan stage 2): who is with whom, who asked whom, and every child, for the family tree
    if (path === "/api/social/family" && method === "GET") {
      if (!o.social) throw new Refused("This site keeps no SOCIAL.", 503);
      return json(res, { family: guest ? o.social.guestFamily(guestCheck()) : o.social.family() });
    }
    if (path === "/api/social") {
      if (!o.social) throw new Refused("This site keeps no SOCIAL.", 503);
      if (method === "GET" && guest) return json(res, { social: socialGuest(url, who?.session ?? null) });
      if (method === "GET") return json(res, { social: socialView(me.kind === "person" ? `person:${me.name}` : `lane:${me.name}`, url) });
      if (method !== "POST") return notFound(res);
      if (me.kind !== "person") throw new Refused("A daemon writes on SOCIAL with its channel's key.", 403);
      const r = o.social.asPerson(`person:${me.name}`, body, me.admin, guestCheck());
      if (body.do === "guests" || body.do === "profile") o.daebook?.fresh();
      log(`${addr} ${me.name} on SOCIAL: ${String(body.do)}`);
      return json(res, { ok: true, ...(r && typeof r === "object" ? r : {}) });
    }

    if (path === "/api/avatar" && method === "POST") return json(res, { account: (o.accounts.setAvatar(me, avatar(body.avatar)), shownToSelf(me)) });
    if (path === "/api/alias" && method === "POST") {   // E-128: a person's own, or none (null)
      const want = body.alias === null ? null : String(body.alias ?? ""), h = handleFrom(want ?? ""), who = `person:${me.name}` as const;
      const theirs = h && o.social?.handles().get(h);
      if (h && ((theirs && theirs !== who) || o.daebook?.isVisitor(h))) throw new Refused("That name is taken.", 409);
      const a = o.accounts.setAlias(me, me.id, want);
      o.social?.rename(who, calledOf(a));
      log(`${addr} ${me.name} ${a.alias ? `is shown as ${a.alias}` : "has no alias now"}`);
      return json(res, { account: shownToSelf(a) });
    }
    // E-145: YOUR CHARACTER. SETTINGS is an admin's, and so is asking the Tiiny to draw
    const logos = /^\/api\/farm-marks(?:\/job\/([0-9a-f]{24}))?$/.exec(path);   // E-162
    if (logos && o.farmMarks && o.farm && (method === "GET" || method === "POST")) {
      const m = o.farmMarks, farm = o.farm, all = () => ({ marks: m.list().map((x) => ({ ...x, stays: x.id === "sprout" || m.keeps(x.id) })), now: farm.view().mark, draws: !!o.draws });
      if (!me.admin || me.kind !== "person") throw new Refused("Only an admin, signed in, can do that.", 403);
      if (method === "GET") {
        if (!logos[1]) return json(res, all());
        const j = drawings.get(me.id, logos[1]); if (!j) throw new Refused("That drawing is not kept any more. Ask again.", 404);
        return json(res, j);
      }
      if (body.do === "draw") {
        const words = m.words(body.words), draws = o.draws; if (!draws) throw new Refused("This site cannot reach the Tiiny to draw.", 503);
        log(`${addr} ${me.name} asked for a logo`);
        return json(res, { job: drawings.start(me.id, async () => ({ id: m.add(words, await draws(words, askedMark)) })) }, 202);
      }
      if (body.do !== "discard") throw new Refused("Send {do: draw | discard}.");
      m.discard(body.id, farm.view().mark);
      log(`${addr} ${me.name} discarded a logo`);
      return json(res, all());
    }
    const drawn = /^\/api\/characters(?:\/job\/([0-9a-f]{24}))?$/.exec(path);
    if (drawn && o.characters && (method === "GET" || method === "POST")) {
      const ch = o.characters, all = () => ({ mine: ch.of(me.id), stock: ch.stock(), draws: !!o.draws, now: me.picture ?? null });
      if (!me.admin || me.kind !== "person") throw new Refused("Only an admin, signed in, can do that.", 403);
      if (method === "GET") {
        if (!drawn[1]) return json(res, all());
        const j = drawings.get(me.id, drawn[1]); if (!j) throw new Refused("That drawing is not kept any more. Ask again.", 404);
        return json(res, j);
      }
      if (body.do === "draw") {
        const words = ch.words(me.id, body.words), draws = o.draws; if (!draws) throw new Refused("This site cannot reach the Tiiny to draw.", 503);
        log(`${addr} ${me.name} asked for a character`);
        return json(res, { job: drawings.start(me.id, async () => ch.add(me.id, words, await draws(words))) }, 202);
      }
      if (body.do === "upload") {   // E-36: made a sprite at once; nothing of the picture itself is kept
        const c = ch.upload(me.id, body.png);
        log(`${addr} ${me.name} made a character from a picture`);
        return json(res, { ...all(), made: c });
      }
      if (body.do === "wear") o.accounts.setPicture(me, body.picture === null ? null : ch.wearable(me.id, body.picture));
      else if (body.do === "discard") { const id = ch.discard(me.id, body.id); if (me.picture?.startsWith(id)) o.accounts.setPicture(me, null); }
      else throw new Refused("Send {do: draw | upload | wear | discard}.");
      log(`${addr} ${me.name} ${body.do === "wear" ? "chose a face" : "discarded a character"}`);
      return json(res, { ...all(), account: shownToSelf(me) });
    }
    if (path === "/api/names" && method === "POST") return json(res, { account: shownToSelf(o.accounts.setNames(me, body)) });   // E-144: a person's own first and last
    if (path === "/api/player" && method === "POST") {   // E-8: a person's own player, or none
      if (body.player !== null && !isPlayer(body.player)) throw new Refused("A player is REASON or INSTINCT, or none.");
      return json(res, { account: (o.accounts.setPlayer(me, body.player === null ? null : body.player), shownToSelf(me)) });
    }

    // ---- THE SPACES' changes (E-10): each one written as this account, a person or an agent ---------------------------
    if (method === "POST" && !house && /^\/api\/(spaces?|item|types|tenanc(ies|y)|enhance)(\/|$)/.test(path) && wroteTooMuch(me.id))
      throw new Refused("That's a lot of changes. Wait ten minutes.", 429);
    if (o.spaces && method === "POST") {
      if (path === "/api/spaces") {
        const s = o.spaces.makeSpace(actorOf(me), body);
        log(`${addr} ${me.name} made the space ${s.title} (${s.prefix}-)`);
        return json(res, { space: s }, 201);
      }
      // E-4: a space of the site's own made public, or kept to the signed in again
      const reachAt = /^\/api\/space\/([A-Z][A-Z0-9]{0,9})$/.exec(path);
      if (reachAt) {
        if (typeof body.public !== "boolean") throw new Refused("Send {public: true | false}.");
        const v = o.spaces.setReach(actorOf(me), reachAt[1], body.public, me.admin);
        log(`${addr} ${me.name} made ${v.title} (${v.prefix}-) ${v.reach === "public" ? "public" : "private again"}`);
        return json(res, { space: v });
      }
      const made = /^\/api\/space\/([A-Z][A-Z0-9]{0,9})\/initiatives$/.exec(path);
      if (made) {   // INITIATIVES
        const handle = o.spaces.makeInitiative(actorOf(me), made[1], body);
        log(`${addr} ${me.name} made the initiative ${handle}`);
        return json(res, { item: o.spaces.page(handle, true), canEdit: true }, 201);
      }
      const items = /^\/api\/space\/([A-Z][A-Z0-9]{0,9})\/items$/.exec(path);
      if (items) {
        const handle = o.spaces.make(actorOf(me), items[1], body);
        log(`${addr} ${me.name} made ${handle}`);
        return json(res, { item: o.spaces.item(handle, true), canEdit: true }, 201);
      }
      const change = /^\/api\/item\/([A-Z][A-Z0-9]{0,9}-[0-9]{1,6})$/.exec(path);
      if (change && body.action === "delete") {   // E-80
        o.spaces.remove(mine, change[1], house);
        log(`${addr} ${me.name} deleted ${change[1]}`);
        return json(res, { deleted: true });
      }
      if (change) return json(res, { item: o.spaces.alter(mine, change[1], body, house), canEdit: true });
    }

    // INITIATIVES: ENHANCE, the sparkles. The house model rewrites a form's blocks as a DRAFT; the page shows it beside the
    // writer's own and writes nothing unless they choose it, through the form's usual save. Only someone who may change things.
    const enhanceAt = /^\/api\/enhance(?:\/job\/([0-9a-f]{24}))?$/.exec(path);
    if (enhanceAt) {
      if (!changes) throw new Refused("Only someone who can change things asks for this.", 403);
      if (!o.tiiny) throw new Refused("This site has no model to ask (LITELLM_KEY, or roverbyteseer's ~/.litellm.env).", 503);
      if (enhanceAt[1] && method === "GET") {
        const j = enhanceJobs.get(mine, enhanceAt[1]);
        if (!j) throw new Refused("No such job (they are kept half an hour).", 404);
        return json(res, j);
      }
      if (!enhanceAt[1] && method === "POST") {
        const blocks = body.blocks;
        if (!blocks || typeof blocks !== "object" || Array.isArray(blocks)) throw new Refused("Send {what, blocks: {key: words}, only?}.");
        const clean = Object.fromEntries(Object.entries(blocks as Record<string, unknown>).map(([k, v]) => [k, String(v ?? "")]));
        const what = String(body.what ?? "initiative").replace(/[^a-z ]/gi, "").slice(0, 30) || "initiative";
        const only = typeof body.only === "string" && body.only ? body.only : undefined;
        if (only && !(only in clean)) throw new Refused(`No block ${only} was sent.`);
        const tiiny = o.tiiny;
        log(`${addr} ${me.name} asked the house model to enhance a ${what}${only ? ` (${only})` : ""}`);
        return json(res, { job: enhanceJobs.start(mine, () => tiiny.enhance(what, clean, only)) }, 202);
      }
    }

    // E-42: DRAFTED BY DESCRIPTION. A sentence becomes a draft type for the builder, a role a draft agent; the house model
    // suggests the words, code picks a free daemon and the walls, and nothing exists until a person keeps the type or an admin
    // takes the agent (which makes its account here, as POST /api/accounts does, and keeps its hire card).
    const draftAt = /^\/api\/drafts\/(type|agent|agent\/take|job\/([0-9a-f]{24}))$/.exec(path);
    if (draftAt && o.hires !== undefined) {
      const admin = inside && !!me.admin && me.kind === "person";
      if (draftAt[2] && method === "GET") {
        const j = draftJobs.get(mine, draftAt[2]);
        if (!j) throw new Refused("No such draft (they are kept half an hour).", 404);
        return json(res, j);
      }
      if (method !== "POST") throw new Refused("Send it as a POST.", 405);
      if (!o.tenancies) throw new Refused("This site keeps no PRAXIS.", 503);
      const tenancies = o.tenancies.list().map((t) => ({ title: t.title, prefix: t.prefix }));
      if (draftAt[1] === "agent/take") {
        if (!admin || !o.hires) throw new Refused("Only an admin hires an agent.", 403);
        const d = body.draft as { name?: unknown; daemon?: { id?: unknown } } | undefined;
        if (o.fields && d?.daemon?.id != null) free(avatar(d.daemon.id), forChannel(orgNow(), String(d.name ?? "")));   // E-155
        const r = await o.hires.take(me, body.draft, o.accounts, { avatars: o.avatars, tenancies });
        log(`${addr} ${me.name} hired the agent ${r.account.name} (${r.hire.role})`);
        if (r.account.avatar != null) await toRedmine(r.account.name, r.account.avatar);
        return json(res, r, 201);
      }
      if (!o.tiiny) throw new Refused("This site has no model to ask (LITELLM_KEY, or roverbyteseer's ~/.litellm.env).", 503);
      const tiiny = o.tiiny, think = (s: string, u: string, n: number) => tiiny.think(s, u, n);
      if (draftAt[1] === "type") {
        if (!changes) throw new Refused("Sign in fully first: this account can change nothing yet.", 403);   // DRAFT
        const inUse = o.tenancies.states();
        log(`${addr} ${me.name} asked for a type drafted from a sentence`);
        return json(res, { job: draftJobs.start(mine, async () => ({ type: await draftType(body.sentence, think, inUse) })) }, 202);
      }
      if (!admin || !o.hires) throw new Refused("Only an admin hires an agent.", 403);
      said(body.role, "the agent is for");   // refused now, not in the job
      const taken = o.accounts.holders(), names = (n: string) => !!o.accounts.byName(n);
      log(`${addr} ${me.name} asked for an agent drafted from a role`);
      return json(res, { job: draftJobs.start(mine, async () => ({ agent: await draftAgent(body.role, think, { avatars: o.avatars, taken, names, tenancies }) })) }, 202);
    }
    if (path === "/api/hires" && method === "GET") {   // E-42
      if (!inside || !me.admin || me.kind !== "person") throw new Refused("Only an admin, signed in, can do that.", 403);
      return json(res, { hires: o.hires?.list() ?? [] });
    }

    if (o.tenancies && method === "POST") {
      const acting = /^\/api\/tenancy\/([0-9a-f-]{36})\/act$/.exec(path);   // E-38
      if (acting) {
        if (!changes) throw new Refused("Sign in fully first: this account can change nothing yet.", 403);   // DRAFT
        const a = o.tenancies.act(mine, acting[1], body, house);
        log(`${addr} ${me.name} ${a.route === "act" ? "did" : a.route === "ask" ? "asked" : "proposed"} ${String(body.do)} in a tenancy (${a.mode})`);
        return json(res, { acted: a }, a.route === "act" ? 200 : 202);
      }
      if (path === "/api/tenancies/waiting") {
        if (!changes) throw new Refused("Sign in fully first: this account can change nothing yet.", 403);   // DRAFT
        const w = o.tenancies.rule(mine, body.proposal, body.take, !!me.admin && me.kind === "person");
        log(`${addr} ${me.name} ${body.take ? "took" : "declined"} what waited in ${w.tenancy.title}: ${w.what.slice(0, 80)}`);
        return json(res, { ruled: w });
      }
      if (path === "/api/types") {
        const t = o.tenancies.saveType(mine, body.form, house);
        log(`${addr} ${me.name} kept the type ${t.name}`);
        return json(res, { type: t }, 201);
      }
      if (path === "/api/tenancies") {
        const t = o.tenancies.make(actorOf(me), body);
        log(`${addr} ${me.name} made the tenancy ${t.title} (${t.prefix}-) from ${t.type}`);
        return json(res, { tenancy: t }, 201);
      }
      const at = /^\/api\/tenancy\/([0-9a-f-]{36})\/(levels|words)$/.exec(path);
      if (at && at[2] === "levels") {
        const l = o.tenancies.addLevel(mine, at[1], body, house);
        log(`${addr} ${me.name} made the level ${l.title} (${l.prefix}-)`);
        return json(res, { level: l }, 201);
      }
      if (at) {
        const l = o.tenancies.reword(mine, at[1], body, house);
        log(`${addr} ${me.name} changed the words of ${l.title} (${l.prefix}-)`);
        return json(res, { level: l });
      }
    }

    if (logAt) {   // E-61: the user's side. An agent's account never rules, admin or not
      if (!me.admin || me.kind !== "person") throw new Refused("Only an admin, signed in, can do that.", 403);
      if (!o.companyLog) throw new Refused("This site keeps no company log.", 503);
      if (method === "GET") return json(res, path === "/api/company/available" ? onNow(o.companyLog) : o.companyLog.view("user"));
      if (method !== "POST" || path !== "/api/company/log") return notFound(res);
      if (body.do === "cadence") { const d = avatar(body.daemon); if (o.fields) free(d, forCadence(orgNow())); }   // T-777: a daemon there is; E-155: and held nowhere else
      o.companyLog.asUser(actorOf(me), body);
      log(`${addr} ${me.name} ruled in the company log: ${String(body.do)}`);
      return json(res, o.companyLog.view("user"));
    }
    const ladderAt = /^\/api\/company\/ladders\/([a-z0-9-]+)$/.exec(path);   // E-64: a daemon's rungs, as the user's switches
    if (ladderAt && method === "GET") {
      if (!me.admin || me.kind !== "person") throw new Refused("Only an admin, signed in, can do that.", 403);
      if (!o.companyLog) throw new Refused("This site keeps no company log.", 503);
      if (!isLane(ladderAt[1])) return notFound(res);
      return json(res, { ladders: o.companyLog.switches(ladderAt[1]) });
    }
    if (path === "/api/hr" && method === "POST" && o.hr) {   // E-65
      if (!me.admin || me.kind !== "person") throw new Refused("Only an admin, signed in, can do that.", 403);
      const settings = o.hr.settings.set(body);
      log(`${addr} ${me.name} set HR's ${String(body.dial)}`);
      return json(res, { settings });
    }
    if (path === "/api/private-merges" || PRIVATE_MERGE.test(path)) {   // E-24: a signed-in admin's alone
      if (!me.admin || me.kind !== "person") throw new Refused("Only an admin, signed in, can do that.", 403);
      const id = PRIVATE_MERGE.exec(path)?.[1];
      if (!o.merges) return notFound(res);
      try {
        if (!id) return method === "GET" ? json(res, { files: o.merges.list(), cut: o.merges.cut() }) : notFound(res);
        if (method === "GET") return json(res, o.merges.view(id));
        if (method !== "POST") return notFound(res);
        const r = o.merges.settle(id, body);
        log(`${addr} ${me.name} settled a private merge; ${r.left} left`);   // never its name nor its words
        return json(res, r);
      } catch (e) {
        if (e instanceof Refused) throw e;
        throw new Refused(`The file could not be read or written (${(e as NodeJS.ErrnoException).code ?? "it failed"}).`, 500);   // its path is in the error
      }
    }
    if (path === "/api/notices" && o.notices) {   // E-63: the user's, like the log's own
      if (!me.admin || me.kind !== "person") throw new Refused("Only an admin, signed in, can do that.", 403);
      if (method === "POST") o.notices.markRead(me.id, body.read);
      else if (method !== "GET") return notFound(res);
      const v = o.notices.view(me.id), agents = o.accounts.agents();
      const named = <N extends { lane: string }>(n: N) => { const daemon = agents.get(n.lane) ?? null; return { ...n, daemon, daemonName: daemon == null ? null : o.avatars.daemon(daemon)?.name ?? null }; };
      return json(res, { standing: v.standing.map(named), fading: v.fading.map(named) });
    }
    // THE ROUTE, for the Navigator (an admin, signed in): GET the whole chain; POST {ticket, band | field | lane | back}
    if (path === "/api/routing" && (method === "GET" || method === "POST")) {
      if (!me.admin || me.kind !== "person") throw new Refused("Only an admin, signed in, can do that.", 403);
      if (!o.fields || !o.redmine?.open) throw new Refused("This site keeps no routes.", 503);
      if (method === "POST") {
        const sent = await sendTicket(calledOf(me), body, { all: true, field: null });
        log(`${addr} ${me.name} sent ${String(body.ticket)} to ${sent.lane ?? sent.field ?? sent.band ?? "the company"}`);
      }
      const r = routeNow();
      return json(res, { route: chain(await o.redmine.open(), r.org, r.conductorOf) });
    }
    if (path === "/api/company" && method === "GET") {
      if (!me.admin) throw new Refused("Only an admin can do that.", 403);
      const holder = company(o.accounts, o.fields).navigator.holder;
      return json(res, { ...company(o.accounts, o.fields), ...(o.farm ? { farm: o.farm.view() } : {}), you: { name: calledOf(me), login: me.name, ...namesOf(me), role: holder?.id === me.id ? "Stakeholder, the CEO" : "Stakeholder" }, ...(o.fields ? { org: orgNow() } : {}), ...(o.hours ? { hours: o.hours.view() } : {}), ...(o.companyLog ? { reporting: linesNow(o.companyLog) } : {}) });
    }
    if (path === "/api/company" && method === "POST" && body.do === undefined && body.reporting !== undefined) {   // E-95: who the engineers report to
      if (!me.admin || me.kind !== "person") throw new Refused("Only an admin, signed in, can do that.", 403);
      if (!o.reporting) throw new Refused("This site keeps no reporting lines.", 503);
      const to = o.reporting.set(body.reporting);
      log(`${addr} ${me.name} has the engineers report to the ${to}`);
      return json(res, { reporting: o.companyLog ? linesNow(o.companyLog) : { engineers: to, lines: [] } });
    }
    if (path === "/api/company" && method === "POST" && body.do === undefined && body.farm !== undefined) {   // E-144: the farm's name, what is said of it, and its colours
      if (!me.admin || me.kind !== "person") throw new Refused("Only an admin, signed in, can do that.", 403);
      if (!o.farm) throw new Refused("This site keeps no farm.", 503);
      if (typeof body.farm !== "object" || body.farm === null) throw new Refused("Send {farm: {name?, about?, place?, since?, colours?}}.");
      const was = o.farm.view(), would = o.farm.would(body.farm as Record<string, unknown>);
      // E-162: before the logo or its colours change, every ShowCase made until now is noted as having had the old ones
      if (o.farmMarks && o.frm && (was.mark !== would.mark || JSON.stringify(was.colours) !== JSON.stringify(would.colours))) o.farmMarks.note(o.frm.shown(), was);
      const farm = o.farm.set(body.farm as Record<string, unknown>);
      log(`${addr} ${me.name} changed the farm: ${farm.name || "no name"}, ${Object.values(farm.colours).join(" ")}`);
      return json(res, { farm });
    }
    if (path === "/api/company" && method === "POST" && body.do === undefined && body.hours !== undefined) {   // E-88: the working hours, and FERMATA
      if (!me.admin || me.kind !== "person") throw new Refused("Only an admin, signed in, can do that.", 403);
      if (!o.hours) throw new Refused("This site keeps no working hours.", 503);
      if (typeof body.hours !== "object" || body.hours === null) throw new Refused("Send {hours: {days?, start?, end?, fermata?, usageCap?, creditCap?, wakes?}}.");
      const hours = o.hours.set(body.hours as Record<string, unknown>);
      log(`${addr} ${me.name} set the working hours: ${hours.fermata ? "FERMATA" : `${hours.start} to ${hours.end}, ${hours.days.filter(Boolean).length} days`}; caps ${hours.usageCap}% and ${hours.creditCap}% of credits; ${hours.wakes} wakes a day`);
      return json(res, { hours });
    }
    if (path === "/api/company/harness" && method === "POST" && o.fields) {   // E-150: TEST, of what is typed or of what is kept
      if (!me.admin || me.kind !== "person") throw new Refused("Only an admin, signed in, can do that.", 403);
      const had = o.fields.providers().find((p) => p.id === body.provider), url = providerUrl(body.url ?? had?.url);
      if (!url) throw new Refused("Its address begins https:// (http:// only at home), with no key in it.");
      const key = keyOf(body.key) || (had ? o.harnessKeys?.get(had.id, url) ?? "" : "");
      const kind = kindOf(body.kind ?? had?.kind), model = String(body.model ?? had?.model ?? "").trim().slice(0, 100), said = await tryHarness({ kind, url, model, key }, o.harnessFetch);
      // E-152: a TEST of it just as it is kept is what lets it be woken; a TEST of what is only typed is not
      const now = o.fields.providers().find((p) => p.id === had?.id);
      if (now && now.url === url && now.kind === kind && now.model === model && key === (o.harnessKeys?.get(now.id, url) ?? "")) o.fields.tested(now.id, said.ok ? new Date().toISOString() : "", said.price);
      return json(res, said);
    }
    if (path === "/api/company" && method === "POST" && o.fields && typeof body.do === "string") {   // THE ORG: bands, Fields and lanes
      if (!me.admin || me.kind !== "person") throw new Refused("Only an admin, signed in, can do that.", 403);
      if (body.do === "lane-restore" && o.fields.unseated().includes(String(body.lane)) && !o.accounts.list().some((a) => a.kind === "agent" && a.name === body.lane))
        throw new Refused(`The ${body.lane} channel has no daemon or key yet: THE BLOG's page in the wiki has the step.`, 409);
      // a Field's Resolution Conductor keeps its Field: its role is given away before it moves
      if (/^lane-(move|remove)$/.test(body.do) && o.companyLog && (LANES as readonly string[]).includes(String(body.lane)) && o.companyLog.role(String(body.lane)) === "resolution-conductor"
          && (body.do === "lane-remove" || !o.fields.view().find((f) => f.id === body.field)?.lanes.includes(String(body.lane))))
        throw new Refused(`${daemonNames()[String(body.lane)] ?? "The daemon in that channel"} is its Field's Resolution Conductor: give the role to another daemon first.`, 409);
      const what = `${body.do} ${String(body.field ?? body.band ?? body.lane ?? body.name ?? "")}`, org = o.fields;
      // E-148: a nickname is the daemon's, so it is not said with one that is only standing in
      const nickname = (daemon: number | null) => { if (daemon !== null && body.temp !== true && body.nickname !== undefined) org.act({ do: "nickname", daemon, name: body.nickname }); };
      if (body.do === "place") {   // E-147: who holds a Navigator's or a Conductor's place
        if (!o.companyLog) throw new Refused("This site keeps no company log.", 503);
        const daemon = avatar(body.daemon ?? null), nav = body.role === "navigator";
        // E-155: a Conductor or a Navigator works from a channel of its own: one with none has one planned for it, named here
        let planned = "";
        if (daemon !== null) {
          const rule = forPlace(orgNow(), nav ? { band: String(body.band), was: body.was ?? null } : { field: String(body.field), was: body.was ?? null });
          free(daemon, rule.blocked);
          if (rule.needs(daemon)) {
            const ch = (body.channel ?? {}) as Record<string, unknown>, field = nav ? String(ch.field ?? "") : String(body.field);
            if (typeof ch.lane !== "string" || !ch.lane.trim()) throw new Refused(`${nav ? "A Navigator" : "A Conductor"} works from a channel of its own: name the one it will work in.`);
            if (nav && !org.view().some((f) => f.id === field && f.band === body.band)) throw new Refused("Its channel goes in a Field of that band.", 409);
            org.act({ do: "lane-add", field, lane: ch.lane, about: "", daemon, temp: body.temp === true });
            planned = ch.lane.trim().toLowerCase();
          }
        }
        nickname(daemon);
        try { o.companyLog.setPlace(actorOf(me), { ...body, daemon }); }
        catch (e) { if (planned) org.act({ do: "lane-remove", lane: planned }); throw e; }   // the channel planned for it goes too
      } else if (body.do === "assign") {   // E-148: the daemon in a channel, TEMP or not
        const lane = String(body.lane), daemon = avatar(body.daemon ?? null), a = o.accounts.list().find((x) => x.kind === "agent" && x.name === lane);
        if (!org.view().some((f) => f.lanes.includes(lane) || f.planned.some((p) => p.lane === lane))) throw new Refused("No such channel.", 404);
        free(daemon, forChannel(orgNow(), lane));   // E-155
        nickname(daemon);
        if (a && (LANES as readonly string[]).includes(lane)) {
          if (a.avatar !== daemon) { o.accounts.adminAvatar(me, a.id, daemon); if (daemon !== null) await toRedmine(lane, daemon); }
          if (org.note(lane).daemon) org.act({ do: "lane-daemon", lane, daemon: null });   // its account says it now
          org.act({ do: "lane-temp", lane, temp: body.temp === true && daemon !== null ? daemon : 0 });
        } else org.act({ do: "lane-daemon", lane, daemon, temp: body.temp === true });   // E-154: no PRAXIS user yet, so its note keeps it
      } else {
        const at = body.do === "band-edit" || body.do === "band-remove" ? { band: String(body.band) } : { field: String(body.field) }, many = Number("band" in at ? body.navigators : body.conductors);
        const held = o.companyLog?.holders(at).length ?? 0;
        if (/^(band|field)-edit$/.test(body.do) && many < held) throw new Refused(`${held} of its places are filled. Empty one first.`, 409);
        const typed = /^provider-(add|edit)$/.test(body.do) ? keyOf(body.key) : "";   // E-150: a key that can't be one is said before anything changes
        if (typed && !o.harnessKeys) throw new Refused("This site keeps no keys.", 503);
        org.act(body);
        if (/^provider-/.test(body.do) && o.harnessKeys) {
          const p = org.providers().find((x) => (body.do === "provider-add" ? x.name.toLowerCase() === String(body.name).trim().toLowerCase() : x.id === body.provider));
          if (typed && p) o.harnessKeys.set(p.id, p.url, typed);
          else if (body.do === "provider-remove" || body.key === null || (p && !o.harnessKeys.has(p.id, p.url))) o.harnessKeys.set(p?.id ?? String(body.provider), p?.url ?? "", "");
        }
        if (/^(band|field)-remove$/.test(body.do)) o.companyLog?.emptyPlaces(actorOf(me), at);
      }
      const fields = org.view();
      log(`${addr} ${me.name} changed the org: ${what}`);
      return json(res, { fields, bands: o.fields.bands(), org: orgNow() });
    }
    if (path === "/api/company" && method === "POST" && o.fields) {   // E-59: a Field renamed
      if (!me.admin || me.kind !== "person") throw new Refused("Only an admin, signed in, can do that.", 403);
      const fields = o.fields.set(body);
      log(`${addr} ${me.name} renamed ${String(body.field)}`);
      return json(res, { fields });
    }
    if (path === "/api/accounts" && method === "GET") {
      if (!me.admin) throw new Refused("Only an admin can do that.", 403);
      return json(res, { accounts: o.accounts.list(), waiting: o.accounts.waiting() });
    }
    if (path === "/api/accounts" && method === "POST") {
      const level = body.kind === "person" ? body.level : undefined;   // E-78
      if (level !== undefined && !(LEVELS as readonly unknown[]).includes(level)) throw new Refused("A level is admin, contributor, observer or host.");
      const old = level === undefined;   // a level says it all; without one, the older admin and host do
      if (body.kind === "agent" && body.avatar != null && o.fields) free(avatar(body.avatar), forChannel(orgNow(), String(body.name ?? "")));   // E-155
      const r = await o.accounts.make(me, String(body.name ?? ""), String(body.kind ?? "") as Kind, (old && !!body.admin) || level === "admin",
                                       body.avatar == null ? null : avatar(body.avatar), (old && body.host === true) || level === "host", level === "observer");
      log(`${addr} ${me.name} made ${r.account.kind} ${r.account.name}`);
      if (r.account.kind === "agent" && r.account.avatar != null) await toRedmine(r.account.name, r.account.avatar);
      return json(res, r, 201);
    }
    if (path === "/api/guest" && (method === "GET" || method === "POST")) {   // E-127: GUEST ACCESS, an admin's
      if (!me.admin || me.kind !== "person") throw new Refused("Only an admin, signed in, can do that.", 403);
      if (!o.guest) throw new Refused("This site keeps no GUEST ACCESS.", 503);
      if (method === "POST") {
        const on = body.on === undefined ? o.guest.on : body.on;
        if (typeof on !== "boolean") throw new Refused("on is true or false.");
        const areas = body.areas === undefined ? undefined : Guest.areasOf(body.areas);
        if (body.password !== undefined && typeof body.password !== "string") throw new Refused("A password is words.");
        await o.accounts.setGuest(me, on, body.password);
        o.guest.set({ on, areas, ...(body.password === undefined ? {} : { ownPassword: body.password !== "guest" }) });
        log(`${addr} ${me.name} set GUEST ACCESS: ${on ? `on, to ${o.guest.areas.join(", ") || "nothing inside"}` : "off"}${body.password === undefined ? "" : ", with a new password"}`);
      }
      return json(res, o.guest.view());
    }
    if (path === "/api/people" || path === "/api/people/set" || path === "/api/people/add") {   // E-177: an admin's. No name is logged
      if (!me.admin || me.kind !== "person") throw new Refused("Only an admin, signed in, can do that.", 403);
      if (!o.people) throw new Refused("This site reaches nobody by text or email.", 404);
      if (method === "GET" && path === "/api/people") return json(res, await o.people.view());
      if (method !== "POST" || path === "/api/people") throw new Refused("There is nothing there.", 404);
      const now = path === "/api/people/set" ? await o.people.set(body) : await o.people.add(body);
      log(`${addr} ${me.name} ${path.endsWith("add") ? "added someone to the contacts" : body.out === undefined ? "changed what one person is allowed" : `set ALL MESSAGES OUT ${body.out ? "on" : "off"}`}`);
      return json(res, now);
    }
    if (path === "/api/textme" || path === "/api/textme/set") {   // E-184: which of the daemons' words are texted to the user
      if (!me.admin || me.kind !== "person") throw new Refused("Only an admin, signed in, can do that.", 403);
      if (!o.people) throw new Refused("This site reaches nobody by text or email.", 404);
      if (method !== (path === "/api/textme" ? "GET" : "POST")) throw new Refused("There is nothing there.", 404);
      const now = method === "GET" ? await o.people.texts() : await o.people.setTexts(body);
      if (method === "POST") log(`${addr} ${me.name} changed TEXTS TO ME`);
      const names = daemonNames();
      return json(res, { ...now, daemons: LANES.filter((l) => names[l]).map((l) => ({ lane: l, name: names[l] })) });
    }
    if (path === "/api/guest/names" && method === "POST") {   // E-163: a name kept out of a guest's sight, or let go of. Never logged
      if (!me.admin || me.kind !== "person") throw new Refused("Only an admin, signed in, can do that.", 403);
      const name = String(body.name ?? "").trim();
      if (typeof body.keep !== "boolean") throw new Refused("keep is true or false.");
      if (name.length > 80 || !isName(name)) throw new Refused("Type a name, two letters or more.");
      if (held.broken) throw new Refused("The names held here can't be read, so none can be changed.", 503);
      if (body.keep) held.learn([name]);
      else if (memberNames().some((n) => sameName(n, name))) throw new Refused("A member is called that now, so it stays covered.", 409);
      else if (!held.letGo(name)) throw new Refused("That name isn't held here.", 404);
      checked = null; o.daebook?.fresh();
      log(`${addr} ${me.name} ${body.keep ? "covered" : "let go of"} a name for guests`);
      return json(res, { ok: true });
    }
    const waits = /^\/api\/accounts\/waiting\/([0-9a-f-]{36})$/.exec(path);   // E-78: an admin's yes, with a level, or no
    if (waits && method === "POST") {
      if (body.do === "refuse") { log(`${addr} ${me.name} refused ${o.accounts.refuse(me, waits[1])} an account`); return json(res, { ok: true }); }
      if (body.do !== "approve") throw new Refused("Approve it or refuse it.");
      const a = o.accounts.approve(me, waits[1], body.level);
      log(`${addr} ${me.name} approved ${a.name}, ${a.level}`);
      return json(res, { account: a });
    }
    const one = /^\/api\/accounts\/([0-9a-f-]{36})$/.exec(path);
    if (one && method === "POST") {
      const id = one[1], action = String(body.action ?? "");
      let r: unknown;
      if (action === "reset") r = await o.accounts.reset(me, id);
      else if (action === "disable" || action === "enable") r = { account: o.accounts.setDisabled(me, id, action === "disable") };
      else if (action === "admin" || action === "member") r = { account: o.accounts.setAdmin(me, id, action === "admin") };
      else if (action === "level") r = { account: o.accounts.setLevel(me, id, body.level) };   // E-78
      else if (action === "host" || action === "unhost") r = { account: o.accounts.setHost(me, id, action === "host") };
      else if (action === "avatar") {
        const had = o.accounts.list().find((x) => x.id === id);   // E-155: a channel's daemon is held nowhere else
        if (had?.kind === "agent" && body.avatar != null && o.fields) free(avatar(body.avatar), forChannel(orgNow(), had.name));
        const a = o.accounts.adminAvatar(me, id, avatar(body.avatar));
        if (a.kind === "agent" && a.avatar != null) await toRedmine(a.name, a.avatar);
        if (a.kind === "agent" && o.fields?.note(a.name).temp) o.fields.act({ do: "lane-temp", lane: a.name, temp: 0 });   // chosen here, it is no stand-in
        r = { account: a };
      }
      else if (action === "unalias") {   // E-128
        const a = o.accounts.setAlias(me, id, null);
        o.social?.rename(`person:${a.name}`, a.name);
        r = { account: shown(a) };
      }
      else if (action === "remove") {   // E-127: what they wrote on SOCIAL and did at the school goes with them, as when they delete it themselves
        const a = o.accounts.remove(me, id), who = `person:${a.name}`;
        if (a.kind === "person") { o.daebook?.forgetMember(who); o.social?.forget(who as `person:${string}`); o.school?.forget({ who }); }
        log(`${addr} ${me.name} removed the account ${a.name}`);
        return json(res, { removed: a.name });
      }
      else throw new Refused("No such action.");
      log(`${addr} ${me.name}: ${action} ${o.accounts.get(id)?.name}`);
      return json(res, r);
    }

    const answer = /^\/api\/ticket\/([A-Z]-[0-9]+)\/answer$/.exec(path);
    if (answer && method === "POST") {
      if (!me.admin || me.kind !== "person") throw new Refused("Only an admin can answer a ticket.", 403);
      if (!o.answers) throw new Refused("This site has no key to answer with.", 503);
      const asked = await o.redmine?.ticket(answer[1]);   // E-47: a question between lanes is theirs to answer, not yours
      if (asked && newestAsks([...asked.notes].reverse()) === "lanes") throw new Refused(`${answer[1]} waits on a channel, not on you.`, 409);
      const r = await o.answers.answer(answer[1], { text: String(body.text ?? ""), keep: body.keep === true,
                                                     choice: body.choice == null ? null : String(body.choice),
                                                     ...(texter ? { where: "by text" } : {}) });
      if (r.kept) {   // E-52: Redmine is away; it is tried again every minute (main.ts)
        log(`${addr} ${me.name} answered ${r.ticket}: kept until Redmine takes it`);
        return json(res, r);
      }
      // E-9: PRAXIS takes the answer before the page loads the board again; E-52: or the page says the board is behind
      const behind = (await o.redmine?.forget(answer[1])) === false;
      log(`${addr} ${me.name} answered ${r.ticket}${body.keep === true ? ", which still waits on the user" : `: back to ${r.status}`}${behind ? "; the board could not be brought up to it" : ""}`);
      if (behind) return json(res, { ...r, behind });
      return json(res, r);
    }

    // T-893: a ticket's final states, Re-Open and Testing
    const stateOf = /^\/api\/ticket\/([A-Z]-[0-9]+)\/(state|testing|estimate|approval)$/.exec(path);
    if (stateOf && method === "POST") {
      const [, id, what] = stateOf;
      if (!me.admin || me.kind !== "person") throw new Refused("Only an admin can do that.", 403);
      if (!o.marks) throw new Refused("This site has no key to change a ticket with.", 503);
      if (what === "approval") {
        const flag = await o.marks.approval(id, body.approval, "the user");
        o.ready?.flagged(id, flag);
        await o.redmine?.forget(id);
        log(`${addr} ${me.name}: ${id} ${flag.length ? "is theirs alone to merge" : "no longer needs their approval"}`);
        return json(res, { ticket: id, approval: flag });
      }
      const status = what === "estimate" ? await o.marks.estimate(id, body.estimate, "the user, on the ticket's page") : what === "testing" ? await o.marks.testing(id, body.testing, "the user, on the ticket's page")
        : await o.marks.move(id, { state: body.state, why: body.why, of: body.of, cycle: cyclesFrom(utcDay(), utcDay())[0] }, "the user, on the ticket's page");
      await o.redmine?.forget(id);
      log(`${addr} ${me.name}: ${id} ${what === "state" ? status : `${what}: ${status || "none"}`}`);
      return json(res, { ticket: id, [what]: status });
    }

    // T-897: Waysteps, links and a QA ticket's set
    const tieOf = /^\/api\/ticket\/([A-Z]-[0-9]+)\/(step-of|step|link|qa)$/.exec(path);
    if (tieOf && method === "POST") {
      const [, id, what] = tieOf, by = "the user, on the ticket's page";
      if (!me.admin || me.kind !== "person") throw new Refused("Only an admin can do that.", 403);
      if (!o.marks) throw new Refused("This site has no key to change a ticket with.", 503);
      let out: Record<string, unknown> = {};
      if (what === "step-of") out = { of: await o.marks.stepOf(id, body.of, by) };
      else if (what === "link") await o.marks.link(id, body.to, body.as, body.off === true, by);
      else if (what === "qa") out = await o.marks.qa(id, { do: body.do, failed: body.failed, why: body.why, cycle: cyclesFrom(utcDay(), utcDay())[0] }, by);
      else out = { made: await openTicket({ ...body, project: body.project ?? PROJECTS.find((p) => p.prefix === id.split("-")[0])?.ident }, "the ticket's page", id) };
      await o.redmine?.forget(id);
      log(`${addr} ${me.name}: ${id} ${what}${out.made ? ` ${String(out.made)}` : ""}`);
      return json(res, { ticket: id, ...out });
    }

    // E-57: THE METRONOME's two choices, an admin's
    if (path === "/api/metronome" && o.metronome) {
      if (!me.admin) throw new Refused("Only an admin can do that.", 403);
      if (method === "GET") return json(res, o.metronome.view());
      if (method === "POST") {
        if (body.merge !== undefined && me.kind !== "person") throw new Refused("Only the user says who merges.", 403);
        const v = o.metronome.set(body);
        log(`${addr} ${me.name} chose for THE METRONOME: lanes ${v.lanes}, after a merge ${v.after}, merged by ${v.merge}, ${v.tickets.length} tickets opted in`);
        return json(res, v);
      }
    }
    // E-90: CEREMONIES -- for anyone signed in; a 1:1 an admin's alone; NEW is this account's own, never another's
    if (o.ceremonies && (path === "/api/ceremonies" || path.startsWith("/api/ceremonies/"))) {
      const refinements = () => { try { return o.refinement?.menu() ?? []; } catch { return []; } };   // its own page says what is wrong
      const cer = o.ceremonies, seen = o.seen?.of(me.id) ?? new Set<string>();
      const may = (k: (typeof CEREMONIES)[number]) => me.admin || guest || !ADMIN_ONLY.includes(k);
      const rows = (k: (typeof CEREMONIES)[number]) => cer.rows(k).flatMap((r) => { const v = guest ? guestRow(r) : r; return v ? [{ ...v, fresh: !guest && !seen.has(r.id) }] : []; });
      // that a guest isn't given all of it, never how much is missing
      const locked = (k: (typeof CEREMONIES)[number], given: number) => (guest ? { locked: given < cer.rows(k).length } : {});
      if (path === "/api/ceremonies/guests" && method === "POST") {
        const said = guestsSay({ me }, body);
        log(`${addr} ${me.name} ${body.read ? "opened" : "locked"} a ceremony for guests`);
        return json(res, { guests: said ? said : ["showcases", "feedback"].includes(ceremonyAt(body.id)!.kind) ? null : guestsOf(String(body.id), me) });
      }
      if (path === "/api/ceremonies/seen" && method === "POST") {
        if (!o.seen) throw new Refused("Nothing is kept here.", 503);
        return json(res, { marked: o.seen.mark(me.id, body.ids) });
      }
      if (method !== "GET") return notFound(res);
      if (path === "/api/ceremonies")
        return json(res, { items: CEREMONIES.filter(may).map((k) => { const l = rows(k); return { kind: k, ...ITEMS[k], count: l.length, ...locked(k, l.length), fresh: l.filter((r) => r.fresh) }; }),
                           latent: o.latent ? (({ credit, next }) => ({ credit, next }))(o.latent.view()) : null,   // E-102: the fly-out's foot
                           refinement: me.admin && me.kind === "person" ? refinements() : [], gameplan: !!o.gameplan && me.admin && me.kind === "person", will: !!o.wills });   // E-126, E-129, E-130: one a band
      const k = decodeURIComponent(path.slice("/api/ceremonies/".length));
      if (!isCeremony(k) || !may(k)) return notFound(res);
      const given = rows(k);
      return json(res, { kind: k, ...ITEMS[k], rows: given, ...locked(k, given.length), ...(k === "adhoc" ? { fields: fieldsNow().filter((f) => f.lanes.length).map((f) => f.name) } : {}) });   // who can be invited, as the org stands
    }
    // E-165: a guest's reads of the workspace, before any route a member's ask reaches (guest.ts lets only these by)
    if (guest && path.startsWith("/api/workspace/")) {
      if (!wsGuests || method !== "GET") return notFound(res);
      const ok = guestCheck(), rest = path.slice("/api/workspace".length), f = /^\/drive\/([0-9a-f-]{36})\/open$/.exec(rest);
      if (rest === "/home") {
        const docs = wsGuests.list("docs", ok);
        return json(res, { tabs: tabsForGuest({ docs: true, sheets: !!o.sheets, decks: !!o.decks, drive: !!o.drive, commons: !!o.commons, calendar: true }, !!o.ceremonies && !!o.guest?.areas.includes("ceremonies"), !!mailGuests, !!commGuests),
                           docs: docs.rows.slice(0, 8), locked: docs.locked });
      }
      if (rest === "/chat") return commGuests ? json(res, commGuests.view(ok)) : notFound(res);
      if (rest === "/mail") return mailGuests ? json(res, mailGuests.view(ok)) : notFound(res);
      if (f) {
        const got = await wsGuests.file(f[1], ok);
        if (!got) return notFound(res);
        res.writeHead(200, { ...HEADERS, "Content-Type": got.mime, "Content-Length": got.bytes.length, "Cache-Control": "no-store",
                             "Content-Disposition": `attachment; filename="${got.name.replace(/[^\w .()-]/g, "_")}"` }).end(got.bytes);
        return;
      }
      const r = guestAnswer(wsGuests, rest, ok);
      return r ? json(res, r) : notFound(res);
    }
    if (path === "/api/dmail/guests") {
      if (!me.admin) throw new Refused("D-Mail is the project lead's.", 403);
      if (!mailGuests) throw new Refused("This site keeps no D-MAIL.", 503);
      if (method === "GET") return json(res, { letters: mailGuests.states(voiceOf(me), guestCheck()) });
      if (method !== "POST" || me.kind !== "person") return notFound(res);
      const guests = mailGuests.say(voiceOf(me), body.id, body.read, guestCheck());
      log(`${addr} ${me.name} ${body.read ? "opened" : "locked"} a letter for guests`);
      return json(res, { guests });
    }
    if (path === "/api/fields/guests") {   // E-167
      if (me.kind !== "person" || me.host || me.guest) throw new Refused("Sign in first.", 401);
      if (!commGuests) throw new Refused("This site keeps no FIELDS.", 503);
      if (method === "GET") {
        const id = url.searchParams.get("id");
        return json(res, id === null ? (me.admin ? { others: commGuests.others(voiceOf(me), guestCheck()) } : {}) : { guests: commGuests.state(voiceOf(me), id, guestCheck()) });
      }
      if (method !== "POST") return notFound(res);
      const guests = commGuests.say(voiceOf(me), body.id, body.read, body.upto, guestCheck());
      log(`${addr} ${me.name} ${body.read ? "opened" : "locked"} a conversation for guests`);
      return json(res, { guests });
    }
    if (path === "/api/workspace/guests" && method === "POST") {
      if (!inside || me.host) throw new Refused("Sign in first.", 401);
      if (!wsGuests) throw new Refused("This site keeps no WORKSPACE.", 503);
      const guests = await wsGuests.say(viewerOf(me), body.id, body.read, guestCheck());
      log(`${addr} ${me.name} ${body.read ? "opened" : "locked"} ${String(body.id)} for guests`);
      return json(res, { guests });
    }
    // THE MANIFOLD WORKSPACE (d-Suite stage 2, workspace.ts): its tabs, its HOME and its one search, read from what the site
    // already keeps -- nothing here is written. Signed in, and not a HOST.
    // E-132: who a thing can be shared with, by name: the bands, the Fields, the daemons, and the people this one may name
    if (path === "/api/workspace/sharing" && method === "GET") {
      if (!inside || me.host) throw new Refused("Sign in first.", 401);
      const org = sharedWith(), names = daemonNames(), book = me.admin ? null : addressBook();
      const people = o.accounts.list().filter((a) => a.kind === "person" && !a.disabled && !a.host && (me.admin || a.id === me.id || a.admin || !!addressOf(book!, actorOf(a))));
      return json(res, { me: actorOf(me), admin: !!me.admin, bands: org.bands.map((b) => ({ id: b.id, name: b.name })), fields: org.fields.map((f) => ({ id: f.id, name: f.name })),
        daemons: org.fields.flatMap((f) => f.lanes).map((l) => ({ actor: `agent:${l}`, name: names[l] ? `${names[l]} (${l})` : l })),
        people: people.map((a) => ({ actor: actorOf(a), name: a.alias ?? a.name })) });
    }
    // DOCS (d-Suite stage 3, docs.ts): every route asks share.ts's mayOpen through docs.ts; a lane's agent by its key too
    if (path === "/api/workspace/docs" || path.startsWith("/api/workspace/docs/")) {
      if (!inside || me.host) throw new Refused("Sign in first.", 401);
      if (!o.docs) throw new Refused("This site keeps no DOCS.", 503);
      const r = docsAnswer(o.docs, viewerOf(me), method, path.slice("/api/workspace/docs".length), withShare(body), url.searchParams);
      return r ? json(res, withGuests(r, viewerOf(me))) : notFound(res);
    }
    // SHEETS (d-Suite stage 7, sheets.ts): as DOCS, through share.ts; formulas worked by formula.ts
    if (path === "/api/workspace/sheets" || path.startsWith("/api/workspace/sheets/")) {
      if (!inside || me.host) throw new Refused("Sign in first.", 401);
      if (!o.sheets) throw new Refused("This site keeps no SHEETS.", 503);
      const r = sheetsAnswer(o.sheets, viewerOf(me), method, path.slice("/api/workspace/sheets".length), withShare(body), url.searchParams);
      return r ? json(res, withGuests(r, viewerOf(me))) : notFound(res);
    }
    // DECKS (d-Suite stage 7.4, decks.ts): as DOCS, through share.ts
    if (path === "/api/workspace/decks" || path.startsWith("/api/workspace/decks/")) {
      if (!inside || me.host) throw new Refused("Sign in first.", 401);
      if (!o.decks) throw new Refused("This site keeps no DECKS.", 503);
      const r = decksAnswer(o.decks, viewerOf(me), method, path.slice("/api/workspace/decks".length), withShare(body), url.searchParams);
      return r ? json(res, withGuests(r, viewerOf(me))) : notFound(res);
    }
    // THE COMMONS (d-Suite stage 6, commons.ts): each Field's culture; anyone signed in reads and proposes, the user rules
    if (path === "/api/commons") {
      if (!inside || me.host) throw new Refused("Sign in first.", 401);
      if (!o.commons) throw new Refused("This site keeps no COMMONS.", 503);
      return json(res, commonsAnswer(o.commons, { actor: actorOf(me), admin: !!me.admin, lane: null }, method, body, o.laneMinds ?? null));
    }
    // DRIVE (d-Suite 4.2, drive.ts): the folders, a folder's files and docs, a file's bytes and versions; mayOpen on each
    if (path === "/api/workspace/drive" || path.startsWith("/api/workspace/drive/")) {
      if (!inside || me.host) throw new Refused("Sign in first.", 401);
      if (!o.drive) throw new Refused("This site keeps no DRIVE.", 503);
      const v = viewerOf(me), dr = o.drive, rest = path.slice("/api/workspace/drive".length);
      if (rest === "" && method === "GET") {
        const folder = url.searchParams.get("folder");
        if (!folder) return json(res, { folders: dr.folders(v), kept: dr.kept });
        const l = dr.list(v, folder), ok = guestCheck();
        return json(res, { ...l, files: l.files.map((f) => ({ ...f, guests: wsGuests?.state(v, f.handle, ok) ?? null })) });
      }
      const m = /^\/(FILE-\d+)(?:\/(open|versions))?$/.exec(rest);
      if (!m) return notFound(res);
      if (m[2] === "open" && method === "GET") {
        const f = await dr.open(v, m[1]);
        const safe = f.name.replace(/[^\w .()-]/g, "_");
        res.writeHead(200, { ...HEADERS, "Content-Type": f.mime, "Cache-Control": "private, no-store", "Content-Disposition": `attachment; filename="${safe}"` });
        if (f.body) Readable.fromWeb(f.body as any).pipe(res); else res.end();
        return;
      }
      if (m[2] === "versions" && method === "GET") return json(res, { versions: await dr.versions(v, m[1]) });
      if (m[2] || method !== "POST") return notFound(res);
      switch (body.do) {
        case "remove": await dr.remove(v, m[1]); break;
        case "restore": await dr.restore(v, m[1]); break;
        case "share": return json(res, { share: dr.share(v, m[1], withShare(body).share) });
        case "move": dr.move(v, m[1], body.folder); break;
        default: throw new Refused("Do one of: remove, restore, share, move.");
      }
      return json(res, { ok: true });
    }
    // CALENDAR (d-Suite 4.4, calendar.ts): a view of what the site keeps, and a person's own events
    if (path === "/api/workspace/calendar") {
      if (!inside || me.host) throw new Refused("Sign in first.", 401);
      const v = viewerOf(me);
      if (method === "POST") {
        if (!o.events) throw new Refused("This site keeps no CALENDAR.", 503);
        if (body.do === "remove") { o.events.remove(v, String(body.id ?? "")); return json(res, { ok: true }); }
        return json(res, { id: o.events.add(v, body) });
      }
      if (method !== "GET") return notFound(res);
      const today = new Date().toISOString().slice(0, 10), from = url.searchParams.get("from") ?? today, to = url.searchParams.get("to") ?? from;
      if (!DAY.test(from) || !DAY.test(to) || to < from) throw new Refused("from and to are days, as 2026-12-14, from first.");
      if (Date.parse(to) - Date.parse(from) > 62 * 86_400_000) throw new Refused("At most two months at a time.");
      const may = (k: (typeof CEREMONIES)[number]) => me.admin || !ADMIN_ONLY.includes(k);
      const timeOff = (o.hr ? o.hr.view(false).timeOff : null) ?? [];
      return json(res, { from, to, events: calendar({ from, to,
        hours: o.hours ? o.hours.view() : null,
        ceremonies: o.ceremonies ? CEREMONIES.filter(may).map((k) => ({ kind: k, one: ITEMS[k].one, rows: o.ceremonies!.rows(k) })) : [],
        away: o.companyLog ? o.companyLog.away() : [],
        sick: timeOff.filter((t) => t.kind === "sick" && t.from).map((t) => ({ lane: t.lane, day: String(t.from) })),   // never why
        latent: o.latent ? o.latent.view().calls : [],
        mine: o.events ? o.events.list(v, from, to) : [] }) });
    }
    if (path.startsWith("/api/workspace/") && method === "GET") {
      if (!inside || me.host) throw new Refused("Sign in first.", 401);
      const viewer = { admin: !!me.admin, fields: !!o.fieldsUrl };
      const seen = o.seen?.of(me.id) ?? new Set<string>();
      const may = (k: (typeof CEREMONIES)[number]) => me.admin || !ADMIN_ONLY.includes(k);
      const items = () => (o.ceremonies ? CEREMONIES.filter(may).map((k) => ({ kind: k, ...ITEMS[k], rows: o.ceremonies!.rows(k) })) : []);
      if (path === "/api/workspace/home") {
        const answers = new Set(o.accounts.list().filter((a) => !a.disabled && (a.level === "admin" || a.level === "contributor")).map(actorOf));
        const waiting = o.spaces ? o.spaces.waiting().filter((r) => changes && (r.maker === mine || (me.admin && !answers.has(r.maker)))).length : null;
        let mail: number | null = null;
        if (viewer.admin && o.fieldsUrl) {
          const r = await askFields(o.fieldsUrl, "GET", "/api/dmail", `${COOKIE}=${encodeURIComponent(cookie(req, COOKIE) ?? "")}`).catch(() => null);
          if (r && r.status === 200) { try { mail = unread(JSON.parse(String(r.data))); } catch { mail = null; } }
        }
        const fresh = items().map((i) => ({ ...i, fresh: i.rows.filter((r) => !seen.has(r.id)) }));
        return json(res, { tabs: tabsFor(viewer, { docs: !!o.docs, sheets: !!o.sheets, decks: !!o.decks, drive: !!o.drive, commons: !!o.commons, calendar: true }), home: workspaceHome({ now: new Date(), items: fresh, waiting, mail }),
                           commons: me.admin && o.commons ? o.commons.waiting() : null,
                           address: addressOf(addressBook(), actorOf(me)),
                           docs: (o.docs?.list(viewerOf(me)) ?? []).filter((d) => d.yours || d.via.length).slice(0, 8) });
      }
      if (path === "/api/workspace/search") {
        const q = (url.searchParams.get("q") ?? "").slice(0, 200);
        const more = items().flatMap((i) => i.rows.map((r) => ({ group: ITEMS[i.kind].name, title: [r.field, r.covers || r.long].filter(Boolean).join(" · ") || ITEMS[i.kind].one,
                                                               text: `${ITEMS[i.kind].one}, ${r.long}`, href: r.href.startsWith("#") ? `/dashboard${r.href}` : r.href })));
        const docs = (o.docs?.list(viewerOf(me)) ?? []).map((x) => ({ group: "DOCS", title: x.title, text: `${x.handle}${x.folder ? `, in ${x.folder}` : ""}`, href: `/workspace/#doc=${x.handle}` }));
        return json(res, { hits: search(q, o.help?.entries() ?? [], [...docs, ...more]) });
      }
      return notFound(res);
    }
    // E-93: a SyncUp, its voices, and a person's raised hand answered live by the seat's daemon (speak.ts, as /api/frm/ask)
    if (o.ceremonies && path.startsWith("/api/syncup/")) {
      const cer = o.ceremonies, agents = o.accounts.agents();
      if (path === "/api/syncup/ask" && method === "POST") {
        if (!o.speaker) throw new Refused("The daemons can't answer here.", 503);
        const s = body.adhoc != null ? cer.adhoc(body.cycle, body.adhoc) : cer.syncup(body.cycle, body.field, body.wd), seat = s?.seats.find((x) => x.lane === body.lane);   // E-101: or an ad-hoc meeting's
        if (!s || !seat) throw new Refused("No such seat in that SyncUp.", 404);
        const ask = String(body.question ?? "").trim();
        if (!ask) throw new Refused("Ask a question.", 400);
        if (ask.length > 600) throw new Refused("That is a long question: 600 letters at most.", 400);
        const id = agents.get(seat.lane), d = id == null ? null : o.avatars.daemon(id);
        if (!d) throw new Refused(`The ${seat.lane} channel has no daemon here to answer.`, 503);
        const history = (Array.isArray(body.history) ? body.history : []).slice(-6).filter((t) => typeof t?.said === "string" && typeof t?.answer === "string")
          .map((t) => ({ said: t.said.slice(0, 600), answer: t.answer.slice(0, 1000) }));
        const r = await o.speaker.answer({ daemon: { species: d.id, name: d.name }, how: syncupHow(d.name, seat.lane, s.field), about: syncupAbout(s, seat),
                                           ask, history, voice: body.voice === true, client });
        return json(res, { ...r, daemon: d.name, sprite: d.id });   // the question is never logged
      }
      // E-94: three rounds and not settled -- the presenter parks your talk for after the SyncUp, in WAITING ON YOU
      if (path === "/api/syncup/park" && method === "POST") {
        if (me.kind !== "person") throw new Refused("Only a person's own talk is parked here; a daemon's opens a CONSULT.", 403);
        if (!o.companyLog) throw new Refused("This site keeps no company log.", 503);
        const s = body.adhoc != null ? cer.adhoc(body.cycle, body.adhoc) : cer.syncup(body.cycle, body.field, body.wd), seat = s?.seats.find((x) => x.lane === body.lane);
        if (!s || !seat) throw new Refused("No such seat in that SyncUp.", 404);
        const talked = (Array.isArray(body.history) ? body.history : []).slice(-3).filter((t) => typeof t?.said === "string" && typeof t?.answer === "string");
        if (talked.length < 3) throw new Refused("A talk is parked after three rounds.", 409);
        const id = agents.get(seat.lane), name = (id == null ? null : o.avatars.daemon(id)?.name) ?? seat.lane.toUpperCase();
        const link = body.adhoc != null ? `/ceremonies#adhoc=${body.cycle}/${body.adhoc}` : `/ceremonies#syncup=${body.cycle}/${encodeURIComponent(s.field)}/${body.wd}`;
        const where = body.adhoc != null ? `the meeting ${s.long}` : `the ${s.field} SyncUp, ${s.long}, week ${s.week} day ${s.day}`;
        const words = talked.map((t, k) => `${k + 1}. You: ${t.said.slice(0, 600)}\n   ${name}: ${t.answer.slice(0, 1000)}`).join("\n");
        const parked = o.companyLog.parkTalk(seat.lane, where, words, link);
        log(`${addr} ${me.name} parked a talk with ${seat.lane} at ${link}`);
        return json(res, { parked, link });
      }
      if (method !== "GET" && method !== "HEAD") return notFound(res);
      const [cycle, field, last] = path.slice("/api/syncup/".length).split("/").map((x) => { try { return decodeURIComponent(x); } catch { return ""; } });
      if (last?.endsWith(".mp3")) {
        const p = cer.audio(cycle, field, last), wd = last.slice(0, 4), whole = guest && p ? cer.syncup(cycle, field, wd) : null;
        if (guest && !(whole && voiced(forGuests.syncup(`syncups:${cycle}-${field}-${wd}`, whole, guestCheck()), last))) return notFound(res);
        return p ? stream(res, p, "audio/mpeg", guest ? "no-store" : "private, no-cache") : notFound(res);
      }
      const id_ = `syncups:${cycle}-${field}-${last}`, all = cer.syncup(cycle, field, last), s = all && guest ? forGuests.syncup(id_, all, guestCheck()) : all;
      if (!s) return notFound(res);
      return json(res, { syncup: { ...s, ...(guest ? {} : { guests: guestsOf(id_, me) }), seats: s.seats.map((x) => { const id = agents.get(x.lane) ?? null; return { ...x, sprite: id, daemon: id == null ? x.daemon : o.avatars.daemon(id)?.name ?? x.daemon }; }) } });
    }
    // E-101: AD-HOC MEETINGS -- called by a person signed in, made by DAEMONS' tools/adhoc.py, seen by anyone signed in
    if (o.ceremonies && path.startsWith("/api/adhoc/")) {
      const cer = o.ceremonies, agents = o.accounts.agents();
      if (path === "/api/adhoc/call" && method === "POST") {
        if (me.kind !== "person") throw new Refused("A person calls a meeting.", 403);
        if (!o.adhocPy) throw new Refused("Meetings can't be called here.", 503);
        const topic = String(body.topic ?? "").replace(/\s+/g, " ").trim(), question = String(body.question ?? "").replace(/\s+/g, " ").trim();
        const invite = Array.isArray(body.invite) ? body.invite.map(String) : [], ticket = body.ticket == null || body.ticket === "" ? "" : String(body.ticket).trim().toUpperCase();
        if (!topic || topic.length > 120) throw new Refused("A topic, 120 letters at most.");
        if (!question || question.length > 600) throw new Refused("Your question, 600 letters at most: it is the first hand.");
        if (!invite.length || invite.length > 16 || !invite.every((x) => fieldsNow().some((f) => f.name.toLowerCase() === x.toLowerCase() || f.lanes.includes(x.toLowerCase())))) throw new Refused("Invite a Field or a channel.");
        if (ticket && !/^[TCEB]-\d{1,6}$/.test(ticket)) throw new Refused("A ticket is like T-812.");
        const id = `${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${topic.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 24) || "meeting"}-${Math.random().toString(36).slice(2, 6)}`;
        // every value as --name=value: nothing a person typed is ever read as a flag
        const args = [`--id=${id}`, `--topic=${topic}`, `--question=${question}`, `--invite=${invite.join(",")}`, ...(ticket ? [`--ticket=${ticket}`] : []),
                      `--by=${me.name}`, "--write", "--voice"];
        o.adhocPy(args).then((out) => log(`adhoc.py ${id}: ${out.trim().split("\n").at(-1)}`), (e) => log(`adhoc.py ${id} failed: ${(e as Error).message}`));
        log(`${addr} ${me.name} called a meeting: ${id}`);
        return json(res, { called: id }, 202);
      }
      if (method !== "GET" && method !== "HEAD") return notFound(res);
      const [cycle, last] = path.slice("/api/adhoc/".length).split("/").map((x) => { try { return decodeURIComponent(x); } catch { return ""; } });
      const asGuest = (x: string) => { const m = cer.adhoc(cycle, x); return m && forGuests.meeting(`adhoc:${cycle}-${x}`, m, guestCheck()); };
      if (last?.endsWith(".mp3")) {
        const p = cer.adhocAudio(cycle, last);
        if (guest && !cer.rows("adhoc").some((x) => { const at = ceremonyAt(x.id)!; return at.cycle === cycle && last.startsWith(`${at.at}-`) && voiced(asGuest(at.at), last); })) return notFound(res);
        return p ? stream(res, p, "audio/mpeg", guest ? "no-store" : "private, no-cache") : notFound(res);
      }
      const s = guest ? asGuest(last) : cer.adhoc(cycle, last);
      if (!s) return notFound(res);
      return json(res, { adhoc: { ...s, ...(guest ? {} : { guests: guestsOf(`adhoc:${cycle}-${last}`, me) }), seats: s.seats.map((x) => { const id = agents.get(x.lane) ?? null; return { ...x, sprite: id, daemon: id == null ? x.daemon : o.avatars.daemon(id)?.name ?? x.daemon }; }) } });
    }
    // E-96 to E-98: the 1:1s -- an admin's alone (they carry what HR keeps); live with a person, and asked for by hand
    if (o.ceremonies && path.startsWith("/api/oneone/")) {
      if (!me.admin && !guest) throw new Refused("Only an admin can do that.", 403);
      const cer = o.ceremonies, agents = o.accounts.agents();
      const daemonOf = (lane: string) => { const id = agents.get(lane); return id == null ? null : o.avatars.daemon(id); };
      if (method === "POST") {
        if (me.kind !== "person") throw new Refused("Only an admin, signed in, can do that.", 403);
        if (path === "/api/oneone/request") {
          if (!o.oneonePy) throw new Refused("1:1s can't be made here.", 503);
          const report = String(body.report ?? ""), manager = body.manager == null ? "" : String(body.manager);
          if (!/^[a-z0-9-]{1,24}$/.test(report) || (manager && !/^[a-z0-9-]{1,24}$/.test(manager))) throw new Refused("Send {report, manager?}: lanes, or navigator.");
          const args = ["--request", report, ...(manager ? ["--with", manager] : []), "--write", "--again", "--voice"];
          o.oneonePy(args).then((out) => log(`oneone.py ${args.join(" ")}: ${out.trim().split("\n").at(-1)}`), (e) => log(`oneone.py ${args.join(" ")} failed: ${(e as Error).message}`));
          log(`${addr} ${me.name} asked for a 1:1: ${manager || "its manager"} <- ${report}`);
          return json(res, { asked: true }, 202);
        }
        const one = cer.oneone(body.cycle, body.pair), key = `${String(body.cycle)}/${String(body.pair)}`;
        if (!one) throw new Refused("No such 1:1.", 404);
        if (!one.live) throw new Refused("That 1:1 was made ahead, between two daemons.", 409);
        if (!o.live) throw new Refused("Live 1:1s can't be kept here.", 503);
        if (path === "/api/oneone/say") {
          if (!o.speaker) throw new Refused("The daemons can't answer here.", 503);
          const said = String(body.said ?? "").trim();
          if (!said) throw new Refused("Say something.", 400);
          if (said.length > 600) throw new Refused("That is long: 600 letters at most.", 400);
          const d = daemonOf(one.report);
          if (!d) throw new Refused(`The ${one.report} channel has no daemon here.`, 503);
          if (o.live.of(key).ended) throw new Refused("That 1:1 has ended.", 409);
          const history = o.live.of(key).talk.slice(-6).map((t) => ({ said: t.said, answer: t.answer }));
          const r = await o.speaker.answer({ daemon: { species: d.id, name: d.name }, how: oneoneHow(d.name, one.report), about: oneoneAbout(one),
                                             ask: said, history, voice: body.voice === true, client });
          o.live.say(key, { said, answer: r.text, at: new Date().toISOString(), id: r.id, by: me.id });
          return json(res, { ...r, daemon: d.name, sprite: d.id });
        }
        if (path === "/api/oneone/end") {
          const l = o.live.end(key, body.notes, new Date().toISOString());
          const words = l.notes || `A live 1:1 with the user, ${l.talk.length} turns: ${l.talk.slice(0, 3).map((t) => t.said).join(" / ")}`.slice(0, 900);
          let noted = false;
          if (o.companyLog) try { o.companyLog.asLane(one.report, { do: "oneone", with: "user", words }); noted = true; } catch { /* kept here all the same */ }
          log(`${addr} ${me.name} ended the 1:1 with ${one.report}`);
          return json(res, { live: l, noted });
        }
        return notFound(res);
      }
      if (method !== "GET" && method !== "HEAD") return notFound(res);
      const [cycle, last] = path.slice("/api/oneone/".length).split("/").map((x) => { try { return decodeURIComponent(x); } catch { return ""; } });
      if (guest) {
        const voice = !!last?.endsWith(".mp3"), pair = voice ? last.slice(0, -4) : last, v = oneForGuest(cycle, pair), p = voice && v?.audio === last ? cer.oneoneAudio(cycle, last) : null;
        if (!v || (voice && !p)) return notFound(res);
        if (p) {
          const b = readFileSync(p);   // the very bytes that were agreed to, though it is being made again now
          if (bytesOf(b) !== v.voice) return notFound(res);
          res.writeHead(200, { "Content-Type": "audio/mpeg", "Content-Length": b.length, "Cache-Control": "no-store", ...HEADERS }).end(method === "HEAD" ? undefined : b); return;
        }
        const seat = (w: string) => { const d = isLaneName(w) ? daemonOf(w) : null; return { lane: w, name: d?.name ?? (isLaneName(w) ? w : "A member"), sprite: d?.id ?? null, picture: null }; };
        return json(res, { oneone: { ...v, voice: undefined, who: { manager: seat(v.manager), report: seat(v.report) } } });
      }
      if (last?.endsWith(".mp3")) { const p = cer.oneoneAudio(cycle, last); return p ? stream(res, p, "audio/mpeg", "private, no-cache") : notFound(res); }
      const one = cer.oneone(cycle, last);
      if (!one) return notFound(res);
      const face = (lane: string) => { const d = lane === "navigator" ? null : daemonOf(lane); return { lane, name: d?.name ?? (lane === "navigator" ? calledOf(me) : lane), sprite: d?.id ?? null, picture: lane === "navigator" && me.admin ? faceOf(me) : null }; };
      const id = `oneones:${cycle}-${last}`, guests = { id, ...oneGuests.state(id, toldOf(cycle, last)!, voiceOf(me), guestCheck()) };
      return json(res, { oneone: { ...one, guests, who: { manager: face(one.manager), report: face(one.report) }, ...(one.live && o.live ? { now: o.live.of(`${cycle}/${last}`) } : {}) } });
    }
    // E-100: PARALLAX -- seen by anyone signed in; changed, held live and asked for by an admin who is a person
    if (o.ceremonies && path.startsWith("/api/parallax/")) {
      const cer = o.ceremonies, agents = o.accounts.agents();
      const daemonOf = (lane: string) => { const id = agents.get(lane); return id == null ? null : o.avatars.daemon(id); };
      const person = () => { if (!me.admin || me.kind !== "person") throw new Refused("Only an admin, signed in, can do that.", 403); };
      const changes = () => o.planChanges?.view() ?? { dropped: [], swapped: [] };
      if (path === "/api/parallax/plan") {
        if (method === "POST") {
          person();
          if (!o.planChanges) throw new Refused("This site keeps no Parallax plan.", 503);
          if (body.do === "drop") o.planChanges.drop(body.pair);
          else if (body.do === "restore") o.planChanges.restore(body.pair);
          else if (body.do === "swap") o.planChanges.swap(body.pair, body.with);
          else throw new Refused("Send {do: drop, restore or swap, pair: [a, b], with?: [c, d]}.");
          log(`${addr} ${me.name} changed the Parallax plan: ${String(body.do)}`);
        } else if (method !== "GET" && method !== "HEAD") return notFound(res);
        const held = new Set(cer.rows("parallax").map((r) => (r as { pair?: string }).pair ?? ""));
        return json(res, { plan: yearView(cer.plan(), changes(), held, new Date().toISOString().slice(0, 10)) });
      }
      if (method === "POST") {
        person();
        if (path === "/api/parallax/request") {
          if (!o.parallaxPy) throw new Refused("Parallaxes can't be made here.", 503);
          const a = String(body.a ?? ""), b = body.b == null || body.b === "" ? "navigator" : String(body.b);
          if (!/^[a-z0-9-]{1,24}$/.test(a) || !/^[a-z0-9-]{1,24}$/.test(b) || a === b) throw new Refused("Send {a, b?}: two lanes, or a lane and you.");
          const args = ["--request", a, "--with", b, "--write", "--again", "--voice"];
          o.parallaxPy(args).then((out) => log(`parallax.py ${args.join(" ")}: ${out.trim().split("\n").at(-1)}`), (e) => log(`parallax.py ${args.join(" ")} failed: ${(e as Error).message}`));
          log(`${addr} ${me.name} asked for a Parallax: ${a} <-> ${b}`);
          return json(res, { asked: true }, 202);
        }
        const one = cer.parallax(body.cycle, body.pair), key = `parallax:${String(body.cycle)}/${String(body.pair)}`;
        if (!one) throw new Refused("No such Parallax.", 404);
        if (!one.live) throw new Refused("That Parallax was made ahead, between two daemons.", 409);
        if (!o.live) throw new Refused("Live Parallaxes can't be kept here.", 503);
        if (path === "/api/parallax/say") {
          if (!o.speaker) throw new Refused("The daemons can't answer here.", 503);
          const said = String(body.said ?? "").trim();
          if (!said) throw new Refused("Say something.", 400);
          if (said.length > 600) throw new Refused("That is long: 600 letters at most.", 400);
          const d = daemonOf(one.a);
          if (!d) throw new Refused(`The ${one.a} channel has no daemon here.`, 503);
          if (o.live.of(key).ended) throw new Refused("That Parallax has ended.", 409);
          const history = o.live.of(key).talk.slice(-6).map((t) => ({ said: t.said, answer: t.answer }));
          const r = await o.speaker.answer({ daemon: { species: d.id, name: d.name }, how: parallaxHow(d.name, one.a), about: parallaxAbout(one),
                                             ask: said, history, voice: body.voice === true, client });
          o.live.say(key, { said, answer: r.text, at: new Date().toISOString(), id: r.id });
          return json(res, { ...r, daemon: d.name, sprite: d.id });
        }
        if (path === "/api/parallax/end") {
          const l = o.live.end(key, body.notes, new Date().toISOString());
          let offered = false;
          if (body.sparked === true && l.notes && o.companyLog) try {   // the notes are what you carry home: offered for the next ThinkUp
            o.companyLog.asLane(one.a, { do: "idea", title: l.notes.slice(0, 200), words: `From a live Parallax with the user, ${one.date}.` });
            offered = true;
          } catch { /* kept here all the same */ }
          log(`${addr} ${me.name} ended the Parallax with ${one.a}`);
          return json(res, { live: l, offered });
        }
        return notFound(res);
      }
      if (method !== "GET" && method !== "HEAD") return notFound(res);
      const [cycle, last] = path.slice("/api/parallax/".length).split("/").map((x) => { try { return decodeURIComponent(x); } catch { return ""; } });
      const asGuest = (x: string) => { const p = cer.parallax(cycle, x); return p && forGuests.parallax(`parallax:${cycle}-${x}`, p, guestCheck()); };
      if (last?.endsWith(".mp3")) {
        const p = cer.parallaxAudio(cycle, last);
        if (guest && asGuest(last.slice(0, -4))?.audio !== last) return notFound(res);
        return p ? stream(res, p, "audio/mpeg", guest ? "no-store" : "private, no-cache") : notFound(res);
      }
      const one = guest ? asGuest(last) as Parallax | null : cer.parallax(cycle, last);
      if (!one) return notFound(res);
      const face = (lane: string) => { const d = lane === "navigator" ? null : daemonOf(lane); return { lane, name: d?.name ?? (lane === "navigator" ? (me.admin ? calledOf(me) : "the Navigator") : lane), sprite: d?.id ?? null, picture: lane === "navigator" && me.admin ? faceOf(me) : null }; };
      const { briefs: _, ...shown } = one;   // a brief is the daemons' own working, and may name what an observer should not see
      return json(res, { parallax: { ...(me.admin ? one : shown), ...(guest ? {} : { guests: guestsOf(`parallax:${cycle}-${last}`, me) }), who: { a: face(one.a), b: face(one.b) }, ...(one.live && o.live && me.admin ? { now: o.live.of(`parallax:${cycle}/${last}`) } : {}) } });
    }
    if (o.latent && (path === "/api/latent" || path === "/api/latent/call")) {   // E-102
      if (path === "/api/latent" && (method === "GET" || method === "HEAD")) return json(res, guest ? unsigned(o.latent.view()) : o.latent.view());
      if (path !== "/api/latent/call" || method !== "POST") return notFound(res);
      if (!me.admin || me.kind !== "person") throw new Refused("Only an admin, signed in, can do that.", 403);
      const v = o.latent.call(me.name, body.why);
      log(`${addr} ${me.name} called the next cycle LATENT`);
      return json(res, v);
    }
    if (path === "/api/sight" && o.sight) {   // E-80
      if (!me.admin || me.kind !== "person") throw new Refused("Only an admin, signed in, can do that.", 403);
      if (method === "POST") log(`${addr} ${me.name} lets ${o.sight.set(body.to) === "observers" ? "everyone signed in" : "the admins only"} see what is in mind and at the machines`);
      else if (method !== "GET") return notFound(res);
      return json(res, { to: o.sight.to });
    }
    // T-786: THE DIALS -- anyone signed in sees them, an admin (a person) turns one
    if (path === "/api/goals" && o.goals) {   // T-880: GOALS, read by anyone signed in, changed by an admin who is a person
      if (method === "POST") {
        if (!me.admin || me.kind !== "person") throw new Refused("Only the user changes the goals.", 403);
        const tickets = (await o.redmine?.every?.()) ?? (await o.redmine?.goaled?.()) ?? [];
        o.goals.act(body, (id) => tickets.filter((t) => t.goal === id || t.quest === id).length, roomFor(machinesUp()));
        log(`${addr} ${me.name} ${String(body.do)} a goal${body.id ? ` (${String(body.id)})` : ""}`);
      } else if (method !== "GET") return notFound(res);
      return json(res, await goalsNow(me.admin && me.kind === "person", Number(url.searchParams.get("year") ?? body.year) || undefined));
    }
    if (path === "/api/form" && method === "GET" && o.goals && o.fields) {   // E-131: who is building a Campaign or a Quest, read by anyone signed in
      const of = url.searchParams.get("of") ?? "", g = o.goals.list().find((x) => x.id === of), q = o.goals.quests().find((x) => x.id === of), it = g ?? q;
      if (!it) throw new Refused("No such Campaign or Quest.", 404);
      const { org, conductorOf } = routeNow(), agents = o.accounts.agents(), head = company(o.accounts, o.fields).navigator.holder, its = ((await challengesNow(false)) ?? []).filter((t) => (g ? t.goal : t.quest) === of);
      const seat = (lane: string) => { const n = agents.get(lane), d = n == null ? null : o.avatars.daemon(n); return { lane, name: d?.name ?? lane, sprite: d?.id ?? null, role: o.fields!.note(lane).role }; };
      return json(res, { id: it.id, title: it.title, why: it.why, pieces: pieces(its, org), bands: seats(org, conductorOf, seat).map((b) => ({ ...b,
                           navigators: (o.companyLog?.holders({ band: b.id }) ?? []).map((h) => { const d = h.daemon === null ? null : o.avatars.daemon(h.daemon); return { name: calls(h.daemon) ?? d?.name ?? "?", sprite: d?.id ?? null }; }) })),
                         navigator: head && { name: head.name, you: head.id === me.id, sprite: o.accounts.get(head.id)?.avatar ?? null, picture: faceOf(o.accounts.get(head.id)!) } });
    }
    const card = /^\/api\/daemon(?:\/([a-z0-9-]{1,20}))?$/.exec(path);
    if (card && o.goals && o.fields) {   // E-133: a daemon's card on THE ALMANAC, an admin's: D-Mail is in it
      if (!me.admin || me.kind !== "person") throw new Refused("Only an admin, signed in, reads a daemon's card.", 403);
      if (method !== "GET") return notFound(res);
      const { org, conductorOf } = routeNow(), agents = o.accounts.agents(), lane = card[1];
      const seat = (l: string) => { const n = agents.get(l), d = n == null ? null : o.avatars.daemon(n); return { lane: l, name: d?.name ?? l, sprite: d?.id ?? null, role: o.fields!.note(l).role }; };
      if (!lane) return json(res, { bands: seats(org, conductorOf, seat) });
      const f = org.fields.find((x) => x.lanes.includes(lane));
      if (!f) throw new Refused("No daemon holds that channel.", 404);
      const v = viewerOf(me), ask = async (what: string) => {
        const r = o.fieldsUrl ? await askFields(o.fieldsUrl, "GET", what, `${COOKIE}=${encodeURIComponent(cookie(req, COOKIE) ?? "")}`) : null;
        try { return r?.status === 200 ? JSON.parse(String(r.data)) as unknown : null; } catch { return null; }
      };
      const [tickets, talks, mail] = await Promise.all([challengesNow(true), ask("/api/comms"), ask("/api/dmail")]);
      return json(res, { ...seat(lane), field: f.name, band: org.bands.find((b) => b.id === f.band)?.name ?? null, conductor: conducts(f, lane), counted: tickets !== null,
        names: daemonNames(), serves: serves(lane, tickets ?? [], o.goals), pace: o.resonance ? pace(lane, (c) => o.resonance!.view(c)) : null,
        assets: sharedBy(lane, { doc: o.docs?.list(v) ?? [], sheet: o.sheets?.list(v) ?? [], deck: o.decks?.list(v) ?? [],
                                 file: (o.drive?.list(v, "EVERYTHING").files ?? []).map((x) => ({ ...x, title: x.name })) }),
        comms: talks && comms(lane, talks), letters: mail && letters(lane, mail) });
    }
    if (path === "/api/challenges" && o.goals) {   // E-134: the Challenges on THE ALMANAC, read by anyone signed in, marked by an admin who is a person
      const mine = me.admin && me.kind === "person";
      if (method === "GET") return json(res, { mine, ...(await challengeList(mine, url.searchParams)) });
      if (method !== "POST") return notFound(res);
      if (!mine) throw new Refused("Only the user marks a Challenge here.", 403);
      const r = await markChallenges(calledOf(me), body);
      log(`${addr} ${me.name} marked ${r.ids.join(", ")} on THE ALMANAC`);
      return json(res, r);
    }
    if (path === "/api/ready" && o.ready) {   // T-896: READY TO MERGE, an admin's
      if (!me.admin || me.kind !== "person") throw new Refused("Only an admin, signed in, sees what is ready to merge.", 403);
      if (method !== "GET") return notFound(res);
      await o.changes?.view().catch(() => null);   // GitHub, read again if it was a quarter of an hour ago
      const v = o.ready.view(), agents = o.accounts.agents(), daemon = (l: string) => { const d = agents.get(l); return d == null ? null : o.avatars.daemon(d)?.name ?? null; };
      const rows = since(v, o.changes ?? null).map((r) => ({ ...r, prs: r.prs.map((p) => ({ ...p, title: o.changes?.titleOf(p.name) ?? p.name })) }));
      return json(res, { at: v.at, rows, merge: o.metronome?.view().merge ?? null, stopped: !!o.stops?.view().all, names: Object.fromEntries([...agents.keys()].map((l) => [l, daemon(l)])) });
    }
    // E-83: UNIFIED & ALIGNED WILL -- a member watches; the CEO, an admin who is a person, holds it (will.ts keeps the rules)
    if (o.wills && o.fields && ["/api/will", "/api/will/ask", "/api/will/voice", "/api/will/hear"].includes(path)) {
      const w = o.wills, mine = me.admin && me.kind === "person", agents = o.accounts.agents();
      const fields: FieldNow[] = o.fields.view().filter((f) => f.lanes.length).map((f) => ({ id: f.id, name: f.name, lanes: f.lanes }));
      const face = (lane: string) => { const id = agents.get(lane), d = id == null ? null : o.avatars.daemon(id); return d && { species: d.id, name: d.name }; };
      let wrote: boolean | null = null;   // LATER: whether its daemon has answered yet
      /** a Field speaks by its Conductor's daemon, or its first channel that has one */
      const speaks = (f: FieldNow): (Speaks & { species: number }) | null => {
        for (const lane of [routeNow().conductorOf(f), ...f.lanes]) { const d = lane && face(lane); if (d) return { lane, by: d.name, species: d.species }; }
        return null;
      };
      const every = () => (o.redmine?.every?.() ?? Promise.resolve(null)).catch(() => null);
      const tickets = async () => { const t = await every(); if (!t) throw new Refused("The tickets can't be read just now. Try again in a minute.", 503); return t; };
      const fieldOf = (id: unknown) => { const f = fields.find((x) => x.id === id); if (!f) throw new Refused("No such Field here now.", 404); return f; };
      if (guest) {   // what its caller opened, and only that something is kept back
        if (path !== "/api/will") return notFound(res);
        const all = await every(), had = w.list(), its = w.broken ? [] : had.flatMap((m) => guestWill(m, all, guestCheck()) ?? []).map((g) => ({ ...g, promises: g.promises.map(({ lane, ...p }) => ({ ...p, sprite: lane ? face(lane)?.species ?? null : null })) }));
        return json(res, { guest: true, growing: its.find((g) => !g.harvested) ?? null, past: its.filter((g) => g.harvested), locked: its.length < had.length });
      }
      const minds = (v: { species: number; by: string }, q: { how: string; about: string; ask: string }, kind: string, history: { said: string; answer: string }[] = []) =>
        o.speaker!.answer({ daemon: { species: v.species, name: v.by }, ...q, history, voice: false, client: `${client}|will-${kind}`, ...(kind === "hand" ? { most: 80 } : {}) });
      if (path === "/api/will/voice") {
        if (method !== "POST") return notFound(res);
        if (!o.speaker) throw new Refused("The daemons have no voice here.", 503);
        const r = w.list().find((m) => m.id === body.id)?.room, h = r?.hands.find((x) => x.id === body.hand && x.state !== "up" && x.state !== "later"), s = body.hand === undefined ? r?.show?.slides[Number(body.slide)] : undefined;
        const lane = h?.lane ?? (s?.said ? r!.show!.lane : ""), words = h ? h.rounds.at(-1)?.answer ?? h.said : s?.said, d = lane && face(lane);
        if (!words || !d) throw new Refused("Nothing has been said there yet.", 404);
        return json(res, o.speaker.read({ species: d.species, text: words, client }));
      }
      if (method === "POST" && !mine) throw new Refused("Only the CEO, an admin signed in, holds this meeting.", 403);
      if (path === "/api/will/hear") {
        if (method !== "POST") return notFound(res);
        if (!o.hears) throw new Refused("Nothing here can hear you. You can type it.", 503);
        const mime = /^audio\/(webm|mp4|ogg|wav|mpeg|aac)\b/.exec(String(body.audioMime ?? ""))?.[0], audio = body.audioBase64;
        if (!mime || typeof audio !== "string" || !audio || !/^[A-Za-z0-9+/]+={0,2}$/.test(audio)) throw new Refused("That is not a recording.");
        const words = await o.hears(audio, mime).catch(() => { throw new Refused("The house can't hear just now. You can type it.", 503); });
        return json(res, { words: (words ?? "").replace(/\s+/g, " ").trim().slice(0, theRoom.TOLD_MOST) });   // neither the recording nor the words are kept or logged
      }
      if (path === "/api/will/ask" && (body.what === "slide" || body.what === "answer")) {   // THE ROOM's two that no Field is chosen for
        if (method !== "POST") return notFound(res);
        if (!o.speaker) throw new Refused("The daemons can't answer here. You can carry on by hand.", 503);
        const m = w.open(); if (!m || m.id !== body.id) throw new Refused("No such meeting is being held.", 404);
        const who = (lane: string) => { const d = face(lane); if (!d) throw new Refused("That daemon isn't here now.", 503); return { lane, by: d.name, species: d.species }; };
        if (body.what === "slide") {
          const k = Number(body.slide), show = m.room.show, s = show?.slides[k]; if (!show || !s) throw new Refused("No such slide.", 404);
          const v = who(show.lane), r = await minds(v, theRoom.toldRoom.slide(v, s), "slide");
          w.room(m.id, (room) => theRoom.present(room, show.made, k, r.text));
        } else {
          const h = theRoom.talking(m.room, body.hand), said = theRoom.words(body.said, theRoom.TOLD_MOST, "What you say"), v = who(h.lane);
          const r = await minds(v, theRoom.toldRoom.answer(v, h, m.room, said), "answer", h.rounds);
          w.room(m.id, (room) => theRoom.round(room, h.id, h.rounds.length, said, r.text));
        }
        log(`${addr} ${me.name} asked for a ${body.what} at ${m.id}`);
      } else if (path === "/api/will/ask") {
        if (method !== "POST") return notFound(res);
        if (!o.speaker) throw new Refused("The daemons can't answer here. You can carry on by hand.", 503);
        const m = w.open(); if (!m || m.id !== body.id) throw new Refused("No such meeting is being held.", 404);
        const what = body.what as keyof typeof told; if (!Object.hasOwn(told, String(what))) throw new Refused("Ask for words, a promise, a doubt or a hand.");
        if (!m.will && what !== "hand") throw new Refused("Say the will first.", 409);
        const its = fields.filter((f) => m.fields.some((x) => x.id === f.id) && speaks(f));
        // other wordings come from up to three Fields, a different first one each meeting
        const turn = its.length ? (Number(m.id.slice(2)) - 1) % its.length : 0, next = [...its.slice(turn), ...its.slice(0, turn)].slice(0, OFFERS_MOST).find((f) => !m.offers.some((x) => x.lane === speaks(f)!.lane));
        const f = what === "words" ? next : fieldOf(body.field);
        if (!f) throw new Refused("Every daemon asked has offered its words.", 409);
        if (!m.fields.some((x) => x.id === f.id)) throw new Refused("That Field was not in this meeting when it was called.", 409);
        const v = speaks(f); if (!v) throw new Refused(`${f.name} has no daemon to speak for it yet.`, 503);
        const shown = could(f, await tickets()).slice(0, SHOWN_MOST), q = told[what](v, f.name, m, shown), voice = { lane: v.lane, by: v.by };
        // each kind of question is held to its own few in ten minutes, since one meeting asks every Field twice
        const to = m.room.said.length - 1;
        if (what === "hand") {
          if (to < 0) throw new Refused("Say something first.", 409);
          if (theRoom.waving(m.room).length >= theRoom.HANDS_MOST) throw new Refused("Four hands are up already.", 409);
        }
        const r = await minds(v, q, what);
        if (what === "hand") w.room(m.id, (room, now, at) => theRoom.raise(room, `${m.id}.h${now.room.hands.length + 1}`, f.id, to, voice, heard.hand(r.text, f.name), at));
        else if (what === "words") w.offer(m.id, m.will, voice, heard.words(r.text));
        else if (what === "promise") { const p = heard.promise(r.text, shown); w.pledge(m.id, m.will, f.id, voice, p.said, p.tickets, shown, { was: stands(m, f.id) }); }
        else w.answered(m.id, m.will, f.id, voice, heard.doubt(r.text, f.name), agreedNow(m));
        log(`${addr} ${me.name} asked ${v.lane} for its ${what} at ${m.id}`);
      } else if (method === "POST") {
        const by = { id: me.id, name: calledOf(me) };
        if (body.do === "call") w.call(by, fields);
        else if (body.do === "say") w.say(by, body.id, body.will);
        else if (body.do === "none") w.none(by, body.id, body.field);
        else if (body.do === "tell") w.room(body.id, (room, _m, at) => theRoom.tell(room, body.said, at));
        else if (body.do === "hear" && putOff.has(String(body.hand))) throw new Refused("That hand is being put off just now.", 409);
        else if (body.do === "hear") { const lane = w.room(body.id, (room) => { theRoom.hear(room, body.hand); return theRoom.firstHeard(room, body.hand); }); if (lane) o.feels?.([lane], "will-heard"); }
        else if (body.do === "down") w.room(body.id, (room) => theRoom.down(room, body.hand));
        else if (body.do === "guests") w.guests(by, body.id, body.read === true, guestCheck());
        else if (body.do === "slides") {
          const d = fields.some((f) => f.lanes.includes(String(body.lane))) && face(String(body.lane)); if (!d) throw new Refused("Choose a daemon to present.");
          const its = theRoom.slidesOf(await tickets(), w.growing()?.planted ?? null, new Date());
          w.room(body.id, (room, _m, at) => { room.show = { lane: String(body.lane), by: d.name, made: at, slides: its }; });
        } else if (body.do === "later") {
          const m = w.open(); if (!m || m.id !== body.id) throw new Refused("No such meeting is being held.", 404);
          const h = theRoom.waiting(m.room, body.hand), mineToo = cookie(req, COOKIE);
          if (!o.later || !mineToo) throw new Refused("D-MAIL can't be reached from here. You can hear it now.", 503);
          if (putOff.has(h.id)) throw new Refused("That hand is being put off already.", 409);
          putOff.add(h.id);
          try {
            const as = `${COOKIE}=${encodeURIComponent(mineToo)}`, newest = h.after ?? await o.later.newest(as);
            const after = w.room(m.id, (room) => theRoom.trying(room, h.id, newest));   // kept before it goes, so a restart doesn't forget
            wrote = await o.later.write(as, h.lane, m.room.said[h.to]?.text ?? "", h.said, after);
            w.room(m.id, (room) => theRoom.later(room, h.id));
          } finally { putOff.delete(h.id); }
        }
        else if (body.do === "settle") w.settle(by, body.doubt, body.said);
        else if (body.do === "plant") {
          const its = await tickets(); if (putOff.size) throw new Refused("A letter is on its way. Plant it in a moment.", 409);   // or the hand would be left up in the record
          const m = w.plant(by, body.id, its);
          o.feels?.([...new Set(fields.filter((f) => m.fields.some((x) => x.id === f.id)).flatMap((f) => f.lanes))], "will-planted");   // a doubt or no promise costs nothing
        }
        else if (body.do === "pledge") {
          const f = fieldOf(body.field), a = accepting(w.open(), f.id, body.said, by);
          w.pledge(body.id, String(body.on ?? ""), f.id, a.voice, body.said, body.tickets, could(f, await tickets()), a.from);
        } else throw new Refused("Say what to do.");
        log(`${addr} ${me.name} ${String(body.do)} at UNIFIED & ALIGNED WILL`);
      } else if (method !== "GET") return notFound(res);
      const all = await every(), names = new Map((all ?? []).map((t) => [t.id, t])), sprite = (lane: string) => face(lane)?.species ?? null;
      // a hand's words are nobody's until it is heard
      const roomNow = ({ show, said, hands }: theRoom.Room) => ({ said, show: show && { ...show, sprite: sprite(show.lane) }, hands: hands.map(({ after: _a, ...h }) => ({ ...h, sprite: sprite(h.lane), said: h.state === "up" || h.state === "later" ? "" : h.said })) });
      const shown = ({ who, open, room, ...m }: ReturnType<Wills["list"]>[number]) => ({ ...m, room: roomNow(room), guests: { read: !!open, can: mine && !!m.planted && (!!open || (who.called === me.id && who.said === me.id)) }, growth: m.harvested ?? (all && growth(m, all)),
        offers: m.offers.map((x) => ({ ...x, sprite: sprite(x.lane) })), doubts: m.doubts.map((x) => ({ ...x, settled: x.settled && { said: x.settled.said, at: x.settled.at, by: x.settled.by }, sprite: sprite(x.lane) })),
        pledges: m.pledges.map(({ who: _w, ...p }) => ({ ...p, sprite: sprite(p.lane), tickets: p.tickets.map((id) => ({ id, title: names.get(id)?.title ?? "", status: names.get(id)?.status ?? "" })) })), promised: promised(m).length });
      const kept = w.list(), at = places(kept), list = kept.map((m) => { const notes = accord(m, at, stagesOf(m, all)), its = shown(m); return { ...its, accord: { notes, words: accordWords(notes), flowers: !!m.planted && flowers(notes, its.growth?.stage) } }; }), held = list.find((m) => !m.planted) ?? null;
      return json(res, { mine, broken: w.broken, wrote, hears: mine && !!o.hears, later: mine && !!o.later, counted: !!all, most: WILL_MOST, held, growing: list.find((m) => m.planted && !m.harvested) ?? null, past: list.filter((m) => m.harvested),
        // what each Field could promise, for the CEO to change by hand
        fields: mine && held ? fields.map((f) => ({ id: f.id, name: f.name, speaks: speaks(f)?.by ?? null, lane: speaks(f)?.lane ?? null, could: could(f, all ?? []).slice(0, 60).map(({ id, title }) => ({ id, title })) })) : [] });
    }
    if (path === "/api/gameplan" && o.gameplan) {   // T-894: GAMEPLAN, an admin's
      if (!me.admin || me.kind !== "person") throw new Refused("Only an admin, signed in, changes an estimate here.", 403);
      if (method !== "GET" && method !== "POST") return notFound(res);
      if (method === "POST") o.gameplan.pick(String(body.cycle ?? ""), body.ticket, body.estimate);
      const agents = o.accounts.agents(), names = Object.fromEntries([...agents].map(([l, d]) => [l, d == null ? null : o.avatars.daemon(d)?.name ?? null]));
      return json(res, { ...o.gameplan.view(method === "POST" ? String(body.cycle) : url.searchParams.get("cycle")), names });
    }
    if (path === "/api/refinement" && o.refinement) {   // E-129: FRM REFINEMENT, an admin's
      if (!me.admin || me.kind !== "person") throw new Refused("Only an admin, signed in, picks what goes into a cycle.", 403);
      if (method === "GET") return json(res, o.refinement.view(url.searchParams.get("cycle")));
      if (method !== "POST") return notFound(res);
      const r = o.refinement, c = String(body.cycle ?? "");
      const now = body.ticket !== undefined ? r.pick(c, body.ticket, body.place, body.lane) : body.reset !== undefined ? r.reset(c, body.reset) : r.done(c, body.done, body.band);
      if (body.done !== undefined) log(`${addr} ${me.name} ${now.done ? "finished" : "reopened"} the picks for ${c}`);
      return json(res, now);
    }
    if (path === "/api/dials" && o.dials) {
      if (method === "GET") { const dials = o.dials.view(heldBy(url)); return json(res, { dials: guest ? unsigned(dials) : dials }); }
      if (method === "POST") {
        if (!me.admin || me.kind !== "person") throw new Refused("Only an admin can do that.", 403);
        const dials = o.dials.turn(body, me.name);
        log(`${addr} ${me.name} turned the dial ${body.dial}`);
        return json(res, { dials });
      }
    }
    // E-87: THE DIALS' COMMANDS -- what they print is an admin's alone, and only an admin who is a person runs one
    if (path === "/api/commands" && o.commands) {
      if (!me.admin || me.kind !== "person") throw new Refused("Only an admin, signed in, can do that.", 403);
      if (method === "GET") return json(res, o.commands.view());
      if (method === "POST") {
        const run = o.commands.ask(body.command, body.arg ?? null, me.name);
        log(`${addr} ${me.name} ran the command ${run.command}${run.arg ? ` (${run.arg})` : ""}`);
        return json(res, { run, ...o.commands.view() });
      }
    }
    // the DUTY toggle (the user, 2026-12-13; hours.ts): anyone signed in sees whether the daemons are working now, an admin flips it
    if (path === "/api/duty" && o.hours) {
      const said = () => { const v = o.hours!.view(); return { ...o.hours!.now(), schedule: { days: v.days, start: v.start, end: v.end }, can: me.admin && me.kind === "person" }; };
      if (method === "GET") return json(res, said());
      if (method === "POST") {
        if (!me.admin || me.kind !== "person") throw new Refused("Only an admin, signed in, can do that.", 403);
        const n = o.hours.flip(body.on, me.name);
        log(`${addr} ${me.name} ${n.duty ? (n.duty.on ? "called the daemons in" : "sent the daemons home") : "gave the daemons back to their hours"}`);
        return json(res, said());
      }
    }
    // E-58: STOP, for everything or one lane -- anyone signed in sees it, an admin turns it
    if (path === "/api/stop" && o.stops) {
      if (method === "GET") return json(res, { here: o.stops.here, ...o.stops.view() });
      if (method === "POST") {
        if (!me.admin) throw new Refused("Only an admin can do that.", 403);
        if (body.on === true && typeof body.which === "string" && body.which.startsWith("tenancy:") && !o.tenancies?.hasPrefix(body.which.slice(8)))
          throw new Refused(`No tenancy here is ${body.which.slice(8)}-, so that STOP would stop nothing.`, 404);   // DRAFT
        const v = o.stops.set(body.which, body.on, me.name);
        log(`${addr} ${me.name} turned STOP ${body.on ? "on" : "off"} for ${body.which === "all" ? "everything" : String(body.which).startsWith("tenancy:") ? `tenancy ${String(body.which).slice(8)}-` : `lane ${body.which}`}`);
        return json(res, { here: true, ...v });
      }
    }
    // E-27: what of the FRM's pages is public, and a demo's feedback -- an admin's
    if (o.frm && (path === "/api/frm" || path === "/api/frm/feedback")) {
      if (!me.admin) throw new Refused("Only an admin can do that.", 403);
      if (path === "/api/frm" && method === "GET") return json(res, { public: o.frm.public() });
      if (path === "/api/frm" && method === "POST") {
        const v = o.frm.setPublic(body.kind, body.public);
        log(`${addr} ${me.name} made the FRM's ${String(body.kind)} pages ${body.public ? "public" : "for the signed in only"}`);
        return json(res, { public: v });
      }
      if (path === "/api/frm/feedback" && method === "POST") {
        const said = await o.frm.submit(body.cycle, body.items);
        log(`${addr} ${me.name} gave the ${String(body.cycle)} demo feedback: ${said.map((s) => s.ok ? s.ticket ?? `a note on ${s.feature}` : `${s.feature} failed`).join(", ")}`);
        return json(res, { said });
      }
    }

    if (path === "/api/egg") {
      if (!me.admin) throw new Refused("Only an admin can do that.", 403);
      if (method === "GET") return json(res, o.accounts.egg());
      if (method === "POST") {
        const r = await o.accounts.setEgg(me, String(body.password ?? ""));
        log(`${addr} ${me.name} set THE EASTER EGG's password`);
        return json(res, r);
      }
    }
    return notFound(res);
  }

  /** A lane's daemon chosen here goes to its Redmine user too; Redmine out of reach is said, never fatal. */
  async function toRedmine(lane: string, id: number) {
    try { if (await o.laneDaemons?.push(lane, id)) log(`${lane}'s daemon written to Redmine`); }
    catch (e) { log(`${lane}'s daemon not written to Redmine (${(e as Error).message}): Redmine's next read will put it back`); }
  }

  function avatar(v: unknown): number | null {
    if (v === null) return null;
    const n = Number(v);
    if (!Number.isInteger(n) || !o.avatars.has(n)) throw new Refused("No such daemon.");
    return n;
  }
}

function sameSite(origin: string, host: string | undefined, publics: readonly string[] = []) {
  try { return new URL(origin).host === (host ?? "").toLowerCase() && (ourHost(origin) || publicName(origin, publics)); } catch { return false; }
}

function cookie(req: IncomingMessage, name: string): string | null {
  for (const part of (req.headers.cookie ?? "").split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name && v.length) { try { return decodeURIComponent(v.join("=")); } catch { return null; } }
  }
  return null;
}

/** E-127: for a guest, a record without who did it or why they said: the admin's sign-in name is not theirs to read */
function unsigned<T>(v: T): T {
  return JSON.parse(JSON.stringify(v, (k, x) => (typeof x !== "string" ? x : k === "by" ? "an admin" : k === "why" ? "" : x)));
}
const isLaneName = (by: unknown) => (LANES as readonly unknown[]).includes(by);   // never a person's name (accounts.ts)
/** E-164: whether a voice is one of the parts a guest is given */
const voiced = (s: { seats: { audio?: string }[]; hands: { audio?: string }[] } | null, file: string) => !!s && [...s.seats, ...s.hands].some((x) => x.audio === file);

/** a request's cookies, but for one */
function without(req: IncomingMessage, name: string): string {
  return (req.headers.cookie ?? "").split(";").filter((p) => p.trim().split("=")[0] !== name).join(";");
}

function setCookie(res: ServerResponse, token: string, limited: boolean, secure = "") {
  const age = limited ? 15 * 60 : 30 * 24 * 60 * 60;
  res.setHeader("Set-Cookie", `${COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${age}${secure}`);
}

function read(req: IncomingMessage, most = BODY_MOST): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (c: Buffer) => {
      size += c.length;
      // the rest is let go by, so that the answer can be read; a flood is cut off
      if (size > most) { chunks.length = 0; reject(new Refused("Too much.", 413)); if (size > Math.max(64 * BODY_MOST, 2 * most)) req.destroy(); return; }
      chunks.push(c);
    });
    req.on("end", () => {
      if (!size) return resolve({});
      try {
        const v = JSON.parse(Buffer.concat(chunks).toString("utf8"), (k, v) => {
          if (Object.hasOwn(Object.prototype, k)) throw new Error("a name every object has");   // __proto__, constructor...: never a name here
          return v;
        });
        const a = aliasesOf.get(req)?.(), b = v && typeof v === "object" && !Array.isArray(v) ? v : {};
        resolve(a?.real.size ? inward(b, a) : b);
      } catch { reject(new Refused("That is not JSON.")); }
    });
    req.on("error", reject);
  });
}

/** E-128: whose aliases a request and its answer are read and written with */
const aliasesOf = new WeakMap<object, () => Aliases>();
function json(res: ServerResponse, v: unknown, status = 200) {
  if (res.headersSent) return;
  const a = aliasesOf.get(res)?.();
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...HEADERS })
     .end(JSON.stringify(v, a?.shown.size ? outward(a) : undefined));
}

function file(res: ServerResponse, p: string, cache: string, extra: Record<string, string> = {}) {
  if (!existsSync(p)) return notFound(res);
  const data = readFileSync(p);
  res.writeHead(200, { "Content-Type": TYPES[extname(p)] ?? "application/octet-stream", "Content-Length": data.length,
                       "Cache-Control": cache, ...HEADERS, ...extra }).end(res.req.method === "HEAD" ? undefined : data);
}

function stream(res: ServerResponse, p: string, type: string, cache: string, extra: Record<string, string> = {}) {
  res.writeHead(200, { "Content-Type": type, "Content-Length": statSync(p).size, "Cache-Control": cache, ...HEADERS, ...extra });
  if (res.req.method === "HEAD") return res.end();
  pipeline(createReadStream(p), res, () => {});   // shuts the file too when whoever asked hangs up
}

/** A file, or the part of it asked for: Safari plays no sound it cannot ask for in parts (E-27). */
function ranged(req: IncomingMessage, res: ServerResponse, p: string, type: string, cache: string) {
  const size = statSync(p).size, m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? "");
  if (!m || (!m[1] && !m[2])) return stream(res, p, type, cache, { "Accept-Ranges": "bytes" });
  const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2])), end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  if (start > end || start >= size) { res.writeHead(416, { "Content-Range": `bytes */${size}`, ...HEADERS }).end(); return; }
  res.writeHead(206, { "Content-Type": type, "Content-Length": end - start + 1, "Content-Range": `bytes ${start}-${end}/${size}`,
                       "Accept-Ranges": "bytes", "Cache-Control": cache, ...HEADERS });
  if (req.method === "HEAD") return res.end();
  pipeline(createReadStream(p, { start, end }), res, () => {});
}

function notFound(res: ServerResponse) {
  res.writeHead(404, { "Content-Type": "text/plain", ...HEADERS }).end("nothing here\n");
}

// HEAR IT: the pages of a feed, newest first, twenty at most
export function* socialPages<P extends { posts: { id: string }[]; more: boolean }>(view: (before?: string) => P): Generator<P> {
  let page = view();
  for (let i = 0; i < 20; i++) {
    yield page;
    if (!page.more || !page.posts.length) return;
    page = view(page.posts.at(-1)!.id);
  }
}
// HEAR IT: a voice, kept or made now; a fallback one is sent but not kept, and not cached by the reader either
async function sendVoice(res: ServerResponse, voices: SocialVoices, said: Said) {
  const v = await voices.voice(said);
  if (!v) return void json(res, { error: "No voice in the house can say it right now." }, 503);   // DRAFT
  res.writeHead(200, { "content-type": "audio/mpeg", "content-length": v.mp3.length, "x-content-type-options": "nosniff",
                       "cache-control": v.final ? "private, max-age=86400" : "no-store" });
  res.end(v.mp3);
}
