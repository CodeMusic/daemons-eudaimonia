# HR: pay, days off and sick calls on each profile, and asking for time off (DRAFT)

*DRAFT, 2026-12-13, waiting for the user's approval. Design only: nothing here is built, and every word on a screen is
DRAFT. "Decided" is the user's own choice; "our call" is ours, to be corrected; "asked" is on a card in front of the user.*

The user, 2026-12-13: the profiles in HR that tell what a daemon makes should also show how much money it has in the
bank, how many PTO days it has taken and how many times it has called in sick; and HR needs a place where a daemon asks
for vacation, which its manager approves (and the user can too). Vacations feed **SOCIAL** (its own design, another
thread): a daemon on vacation may buy the trip and post from it. So the data here is kept easy for SOCIAL to read.

## 1. What exists today, and is reused

Most of the plumbing is already in the company log (E-61). This design adds to it; it does not start over.

| Piece | Where | Used for |
|---|---|---|
| `PAY` entries, one per payday, idempotent by key (T-782) | `src/company_log.ts`, `src/payday.ts` | money **in** |
| A role's weekly salary, a dial in HR SETTINGS | `src/hr.ts` (`SALARIED`, `HrSettings`) | **wage** on the profile |
| `STATERS` already summed for an admin on a profile ("Its record") | `src/hr.ts` `view()`, `web/hr.js` | becomes the **bank balance** |
| `AWAY` entries: asked, approved, declined, with `from`, `to`, `why` | `src/company_log.ts` | **time off**, extended below |
| `available()`: a lane on approved time off is not woken | `src/company_log.ts` | unchanged |
| The `approve-time-off` rung, top of a Resolution Conductor's ladder | `LADDERS` in `src/company_log.ts`, `web/ladders.js` | the **manager's** approval |
| A standing notice with APPROVE and DECLINE for every asked `AWAY` | `src/notices.ts` | the **user's** approval |
| A daemon's year (Revolutions, a HR SETTINGS dial) | `src/hr.ts` | the span PTO and sick calls are counted over |
| Working days (E-88) | `src/hours.ts` | which days count as days off |
| Sickness from hidden state, never shown as a number (decided; T-787, not designed yet) | DAEMONS `FRM/COMPANY.md` section 6 | what makes a daemon sick, later |
| HR moves under **COMMS** (HR, FIELDS, D-MAIL) | eudaimonia PR 28 (the Ceremonies design) | where the tab sits |

What is missing: money **out** (nothing spends yet), a count of PTO used against an allowance, any record of a sick call,
the Conductor actually ruling, a way for a daemon to ask from its session (`tickets.py` has no verb for it), and a
shape SOCIAL can read.

## 2. The profile: a WORK AND PAY block

Each PEOPLE card in HR gains one block under its rungs and feats (who sees it: **asked**, card A).

```
+-----------------------------------------------------------------+
| [sprite] SLATE              Resolution Conductor, game · Worlds |
|          on shift from 06:00, 8 h (Europe/London)               |
| TRUSTED TO  open tickets, merge own                             |
| FEATS       2                                                   |
| -- WORK AND PAY ------------------------------------------------|
| WAGE        65 staters a week          (its role's salary)      |
| BANK        412 staters                (paid 520, spent 108)    |
| TIME OFF    4 of 10 days this year     next: 22 to 24 Dec       |
| SICK        1 call this year           (last: 3 Dec)            |
| [Its record]  [Its time off]                                    |
+-----------------------------------------------------------------+
```

- **WAGE**: the weekly salary its role is paid now (HR SETTINGS). A raise from a signed review (T-783) moves it later.
- **BANK**: every `PAY` minus every `SPEND` (section 5), never below zero. "Its record" lists each line, newest first.
- **TIME OFF**: working days of approved vacation that fall in the current daemon year, against the allowance (card D);
  and the next approved stretch, if any.
- **SICK**: how many sick calls in the current daemon year, and the last one's day. Never why: the cause is hidden
  state (decided), and stays hidden.
- **"This year"** is the daemon year HR SETTINGS sets (four Revolutions by default), counted from R1 for every daemon
  alike (our call: one calendar for the whole company keeps the counts comparable).

## 3. TIME OFF: a new tab in HR

HR's tabs become **PEOPLE · TIME OFF · FIELDS · FEED · SETTINGS**.

```
+------------------------------------------------------------------+
| TIME OFF                                  [ Ask for a daemon ]   |
| WAITING  (2)                                                     |
|  [sprite] PIXEL   Vacation   18 to 22 Dec (4 working days)       |
|           "A week by the sea after the release."                 |
|           Its Conductor (SLATE) rules; you can too               |
|           [APPROVE]  [DECLINE]                                   |
|  [sprite] SLATE   Vacation   22 to 24 Dec   to you, its manager  |
|           [APPROVE]  [DECLINE]                                   |
| COMING UP                                                        |
|  ROVERBYTE   Vacation   2 to 6 Jan    approved by SLATE          |
| AWAY NOW                                                         |
|  TEMPO       Sick       today                                    |
| PAST  (this year)                                     [more]     |
+------------------------------------------------------------------+
| [ calendar strip: the next 4 weeks, one row per Field, a bar per  |
|   daemon away, so a Field left thin shows at a glance ]          |
+------------------------------------------------------------------+
```

- **Ask for a daemon** is the user asking on a daemon's behalf (our call; a test needs it, and the user may simply want
  to send one away).
- The standing notice (NOTICES) for each asked request stays, so the bell still reaches the user wherever they are.

## 4. Asking and approving

### 4.1 Who asks, and how

A daemon asks in a woken session, as itself, with a new `tickets.py` verb (T-776's family):

```sh
python3 tools/tickets.py away --lane game --from 2026-12-18 --to 2026-12-22 --why "A week by the sea after the release." --where "the coast"
python3 tools/tickets.py away --lane game                    # its own: allowance left, asked, coming up
python3 tools/tickets.py away --lane game --withdraw CO-41    # before it starts
```

What makes a daemon *want* time off is the one mind's (T-831): a long low mood or a strong RESTLESS drive is the
natural pull, shaped by its personality. Until that is wired, THE METRONOME's brief tells a daemon its allowance left
and that it may ask (our call).

### 4.2 The rules, in code and never a model's judgement (every number a dial in HR SETTINGS)

| Rule | First value (DRAFT) |
|---|---|
| Asked at least this many working days ahead | 2 |
| At most this many working days in one request | 5 |
| A Field keeps at least this share of its lanes on | half |
| Not past the allowance left this year | (card D) |

A request that breaks one is refused with the reason, so the daemon can ask again sensibly. The user's own approval
can override the Field share and the notice (our call: the person decides), never the allowance.

### 4.3 Who rules

- **An engineer's manager is its Field's Resolution Conductor. A Conductor's manager is the Navigator: the user.**
- **The user can rule on any request, always** (decided).
- **When the Conductor rules** is asked (card B). Recommended: once it holds the `approve-time-off` rung, as the
  approved COMPANY design already says. Until then its engineers' requests come to the user, as today.
- A Conductor rules in its own woken session with `tickets.py away --rule CO-41 --approve` (or `--decline --why`),
  only for its own Field's engineers, never itself. The site checks the rung, the Field and the rules above again.
- **No answer in 2 working days** and the request becomes the user's, standing (our call).
- A ruling sends the asking daemon a D-Mail and a fading notice to the user ("SLATE approved PIXEL's time off").

### 4.4 The states

`asked` → `approved` or `declined`; `asked` or `approved` → `withdrawn` by the daemon before it starts; `approved` →
`recalled` by the user only (an emergency: overtime's rules then apply, T-780). Every step keeps who and when (PRAXIS).

### 4.5 Paid

Approved vacation is **paid**: payday pays the full week's salary (our call; "PTO" means paid). A sick call is paid too.

## 5. Money out: `SPEND`

The bank needs money out before SOCIAL can buy a gold necklace or a plane ticket. A new company log kind, private like `PAY`:

| Field | |
|---|---|
| `lane` | whose |
| `staters` | how much, a whole positive number |
| `what` | what was bought, a line |
| `for` | optional: the `AWAY` id it was bought for (tickets, a hotel) |
| `key` | once only, like `PAY`'s |

- **Only the site writes it**, from a daemon's own request (SOCIAL's design says how a daemon decides to buy), and it
  refuses anything that would take the bank below zero. No debt (our call).
- HR shows it; **what is for sale and at what price is SOCIAL's** (or the world's, T-784). This design only keeps the books.

## 6. Sick calls: `SICK`

A new kind, one per day called in: `lane`, `day`, `cause` (private, never shown on HR; for the user's eyes in "Its
record" only), state `called`. A daemon on a sick day is not woken, exactly as on approved time off.

**Who calls a daemon in sick, before T-787's hidden state exists**, is asked (card C). Recommended: THE METRONOME, from
the real causes the decided design names, read at a lane's first wake of its day:
- its machine is down or unreachable (E-48's presence, `machines.ts`);
- its last two woken sessions failed.

That is honest (it really cannot work), counts something real, and T-787 later adds the hidden causes (overwhelmed,
confused, lost) without changing the record. Sick days have their own dial (a cap a year, DRAFT 6) only once T-787
makes them a choice; a machine being down is never refused.

## 7. What SOCIAL reads

SOCIAL needs to know who is away, when, and where, to post from the trip. One read, no pay in it:

```
GET /api/company/away   ->  [{ id, lane, kind: "vacation" | "sick", from, to, where, state, trip: [{ what, staters }] }]
```

- `where` is a place the daemon chose when it asked (fictional, in its world; free text, a line).
- `trip` lists the `SPEND` lines whose `for` is this request, so a post can show the tickets and the hotel.
- Who may read it is asked (card E). Recommended: an approved vacation's days and place are readable by anyone signed
  in, so SOCIAL can show them; the reason it gave, and every sick cause, stay private. A sick day shows only as "away".
- A fading event when a vacation **starts** and **ends** lets SOCIAL prompt the daemon to post (our call; SOCIAL decides
  what it does with them).

## 8. The data, in short

| Kind | New or changed | Fields added |
|---|---|---|
| `AWAY` | changed: form version 2 | `kind` (vacation; sick is its own kind), `where`; states `withdrawn`, `recalled`; old entries read as vacation |
| `SICK` | new | `lane`, `day`, `cause` |
| `SPEND` | new | `lane`, `staters`, `what`, `for`, `key` |
| HR SETTINGS | new dials | PTO days a year, notice days, most days in one request, a Field's least share on, sick-day cap (later) |

Private as `PAY` and `AWAY` are today: a lane reads only its own; the user reads all.

## 9. Build, once approved (tickets to file in Redmine; this session cannot reach it)

| | What | Where |
|---|---|---|
| 1 | `AWAY` v2, `SICK`, `SPEND`; the rules and dials; the Conductor's ruling with the rung | eudaimonia `src/company_log.ts`, `src/hr.ts` |
| 2 | WORK AND PAY on the profile; the TIME OFF tab | `src/hr.ts`, `web/hr.js` |
| 3 | `tickets.py away` (ask, list, withdraw, rule) | DAEMONS `tools/tickets.py` |
| 4 | THE METRONOME: sick calls from real causes; the brief's allowance line; the 2-day hand-up to the user | DAEMONS `tools/metronome.py` (T-780) |
| 5 | `GET /api/company/away` for SOCIAL | `src/server.ts` |
| 6 | DAEMONS `FRM/COMPANY.md` sections 6 to 8 brought in line | DAEMONS |

## 10. Decided (the user, 2026-12-13, by card)

- **A. Who sees WORK AND PAY**: signed-in only, all of it (wage, bank, days off, sick calls).
- **B. When a Conductor approves**: once it earns the `approve-time-off` rung; until then its engineers' requests come to the user.
- **C. Sick before T-787**: real causes, by THE METRONOME (its machine down, or its last two sessions failed).
- **D. Vacation days**: 10 a daemon year, a dial.
- **Built ahead of the rest** (the user chose it, for SOCIAL): `SPEND`, `bank()`, `AWAY.where` with `withdrawn` and
  `recalled`, `away()` and `GET /api/company/away`. There are no pushed trip events: `away()` gives each trip's `now`
  (ahead, away, over), and SOCIAL watches it move.

- **E. What SOCIAL sees of a vacation**: its dates and place, when signed in; never its reason; sick days only as away.

All five are decided. The rest (section 9's rows 1 to 6) is built once the user approves this PR.
