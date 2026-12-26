// E-171: THEORIA's sets, each a small drawing of a page of the site, or of the farm: (state, tools) => element.
// tools: `spot(id, props, ...kids)`, a button that is live only while a move offers it, `name(key)`, one of the cast, and `face(key)`, its picture.
// data-k marks a part by what it says, so theoria.js can tell a new one from one that was already there. Every word DRAFT.
import { el } from "./ui.js";

const eggs = (n) => el("span", { class: "th-basket", role: "img", "aria-label": `${n} ${n === 1 ? "egg" : "eggs"} in the basket` },
  Array.from({ length: n }, (_, i) => el("span", { class: "th-egg", "data-k": `egg${i}` })));
const slip = (words) => el("p", { class: "th-slip", "data-k": `slip:${words}` }, words);
const what = (id, title) => el("span", { class: "th-what" }, el("span", { class: "tid" }, id), " ", title);
const tag = (words, warn) => el("span", { class: `tag${warn ? " warn" : ""}`, "data-k": `tag:${words}` }, words);

/** the shop as its customers see it; `zero` is what it does with no eggs left */
function shop({ counter = null, zero = null, status }) {
  const none = counter === 0, left = counter === null ? null : none && zero === "sold-out" ? "SOLD OUT" : none && zero === "order" ? "ORDER NOW, READY FRIDAY" : `${counter} LEFT`;
  return el("div", { class: "th-shop" }, el("h3", {}, "THE SHOP", status && tag(status.toUpperCase())),
    !(none && zero === "hide") && el("p", { class: "th-shelf", "data-k": "eggs" }, el("b", {}, "EGGS"), left && el("span", { class: `th-left${none ? " none" : ""}`, "data-k": left }, left)),
    el("p", { class: "th-shelf" }, el("b", {}, "HONEY")));
}

function farm(s) {
  return el("div", { class: `th-farm${s.lights ? " lights" : ""}` }, shop(s),
    el("div", { class: "th-counter" }, eggs(s.eggs), s.slips.map(slip),
      s.idea && el("p", { class: "th-idea", "data-k": "idea" }, "How many are left?"),
      s.card && el("p", { class: "th-card", "data-k": "card" }, what(s.card.id, s.card.title)),
      s.hens > 0 && el("p", { class: "th-choir", "data-k": "hens", role: "img", "aria-label": `${s.hens} hens on the counter, singing` }, Array.from({ length: s.hens }, () => el("span", {}, "🐔"))),
      s.page && el("div", { class: "th-page", "data-k": "page" }, el("b", {}, "ABOUT THE HENS"), el("span", { class: "th-sitting", role: "img", "aria-label": "A drawing of a hen, sitting on an egg" }, el("span", {}, "🐔"), el("span", { class: "th-egg" })))));
}

/** A SyncUp: whose turn it is, the hands that went up, and your question while it is being talked over. */
function table(s, { spot, name, face }) {
  if (s.left) return el("div", {}, el("h3", {}, "THE SYNCUPS"), el("p", { class: "th-slip", "data-k": "left" }, `${s.day}, still going on without you`));
  const who = (k) => (k === "you" ? "YOU" : name(k)), a = s.asking;
  const hand = (h) => el("li", { "data-k": `hand:${h.by}:${!!h.parked}` }, el("b", {}, who(h.by)), ` at ${name(h.at)} `, el("span", { class: "chip-small" }, h.kind),
    h.parked && " ", h.parked && el("span", { class: "parked" }, h.consult ? `PARKED → CONSULT ${h.consult}` : "PARKED"));
  return el("div", { class: `th-table${a ? " asking" : ""}` },
    el("div", { class: "th-ring", role: "list", "aria-label": "The seats, clockwise" }, s.seats.map((k, i) => el("div", { role: "listitem", class: `th-seat${k === s.speaking ? " turn" : ""}`, "data-who": k },
      face(k), el("b", {}, name(k)), i === 0 && el("small", {}, "CONDUCTOR"),
      s.hands.some((h) => h.by === k && h.at === s.speaking) && el("span", { class: "th-hand", role: "img", "aria-label": "hand raised", "data-k": `up:${k}` }, "✋"))),
      el("div", { class: "th-mid" }, el("b", {}, s.day), s.speaking && el("small", { class: "dim" }, `${name(s.speaking)} reports`))),
    el("div", {}, el("div", { class: "th-buttons" }, spot("play", {}, s.paused ? "PLAY" : "PAUSE"), spot("hand", {}, "✋ RAISE HAND"), spot("all", { class: "link" }, "← ALL SYNCUPS")),
      a && el("div", { class: "th-inside", "data-k": "asking" }, el("h4", {}, "Your question"),
        a.said && el("div", { "data-k": `round${a.round}` }, el("p", {}, el("b", {}, "YOU: "), a.said[0]), el("p", {}, el("b", {}, `${name(s.speaking)}: `), a.said[1])),
        a.round > 0 && el("p", { class: "dim small" }, `ROUND ${a.round} OF 3`),
        a.choices.length > 0 && el("div", { class: "th-answers" }, a.choices.map(([id, words]) => spot(id, {}, words)))),
      el("h4", {}, "HANDS"), el("ol", { class: "th-hands" }, s.hands.length ? s.hands.map(hand) : el("li", { class: "dim" }, "No hands raised."))));
}

const backlog = (s) => el("div", {}, el("h3", {}, `BACKLOG (${Object.keys(s.rows).length})`),
  el("ul", { class: "th-rows" }, Object.entries(s.rows).map(([id, t]) => el("li", { "data-k": id }, what(id, t.title)))));

const PLACES = [["cycle", "THIS CYCLE"], ["revolution", "REVOLUTION"], ["later", "LATER"]];
function refinement(s, { spot }) {
  return el("div", {}, el("h3", {}, "REFINEMENT"),
    el("ul", { class: "th-rows" }, Object.entries(s.rows).map(([id, t]) => el("li", { "data-place": t.place }, what(id, t.title), t.mark && tag(t.mark),
      t.place !== t.proposed && tag("YOUR PICK", true),
      el("span", { class: "th-places", role: "group", "aria-label": `Where ${id} goes` }, PLACES.map(([p, words]) =>
        spot(`${id}:${p}`, { "aria-pressed": String(t.place === p), "aria-label": `${id}: ${words}${t.proposed === p ? ", proposed" : ""}` }, words, t.proposed === p && " •")))))),
    el("p", { class: "dim small" }, "• is what was proposed."),
    s.done !== undefined && spot("done", { class: s.done ? "" : "primary" }, s.done ? "DONE ✓ (REOPEN)" : "I'M DONE"),
    (s.weeks > 0 || s.slip) && el("div", { class: "th-after" }, s.weeks > 0 && el("p", { "data-k": `weeks${s.weeks}` }, `${s.weeks} WEEKS LATER`), s.slip && slip(s.slip)));
}

function gameplan(s, { name }) {
  return el("div", {}, el("h3", {}, "GAMEPLAN"), el("p", {}, what(s.ticket.id, s.ticket.title), " ", tag(s.status.toUpperCase())),
    el("div", { class: "th-cards" }, s.votes.map(([who, n], i) => el("div", {},
      el("span", { class: `th-vote${i < s.turned ? " up" : ""}${s.card === n ? " kept" : ""}`, "data-k": i < s.turned && `vote${i}`, role: "img", "aria-label": i < s.turned ? `${name(who)}: ${n}` : `${name(who)}: face down` }, i < s.turned ? n : ""),
      el("small", { "aria-hidden": "true" }, name(who))))),
    s.card && el("p", { "data-k": "card" }, "THE ESTIMATE: ", el("b", {}, s.card), ` · room for ${s.room} this cycle`));
}

const CARDS = [1, 2, 3, 5, 8, 13, 21];
/** the most picked card; on a tie, the higher */
const voted = (votes) => { const all = votes.map(([, n]) => n), times = (c) => all.filter((n) => n === c).length; return [...all].sort((a, b) => times(b) - times(a) || b - a)[0]; };
/** GAMEPLAN for one Field, filled as src/gameplan.ts fills it: in order, each ticket that still fits. */
function plan(s, { spot, name }) {
  const its = Object.entries(s.rows).map(([id, t]) => ({ id, ...t, vote: voted(t.votes), size: t.card ?? voted(t.votes) })), free = s.room - s.held;
  let left = free;
  const ready = its.filter((t) => t.size <= left && ((left -= t.size), true)), rest = its.filter((t) => !ready.includes(t));
  const row = (t) => el("li", { "data-place": ready.includes(t) ? "cycle" : "", "data-id": t.id, "data-k": `${t.id}:${ready.includes(t)}` }, what(t.id, t.title),
    el("span", { class: "th-places", role: "group", "aria-label": `${t.id}'s estimate` }, CARDS.map((c) =>
      spot(`${t.id}:${c}`, { "aria-pressed": String(c === t.size), "aria-label": `${t.id}: ${c}${c === t.vote ? ", voted" : ""}` }, String(c), c === t.vote && " •"))),
    el("small", { class: "dim" }, t.votes.map(([who, n]) => `${name(who)} ${n}`).join(" · "), t.card && t.card !== t.vote && el("span", { class: "tag warn", "data-k": `yours:${t.id}` }, "YOUR CARD")));
  return el("div", { class: "th-plan" }, el("div", { class: "th-planhead" }, el("h3", {}, "GAMEPLAN"), spot("refinement", { class: "link" }, "REFINEMENT"), s.day && el("b", { "data-k": s.day }, s.day)),
    el("p", { class: "small" }, el("b", {}, s.field), ` · TEMPO ${s.tempo} points a week · room for ${s.room} this cycle, ${s.held} already in hand: ${free} free`),
    el("h4", {}, `READY FOR DEVELOPMENT (${ready.length})`, s.applied && tag("WENT INTO PRAXIS")), el("ul", { class: "th-rows" }, ready.map(row)),
    rest.length > 0 && el("h4", {}, `STAYS IN THE CYCLE BACKLOG (${rest.length})`), rest.length > 0 && el("ul", { class: "th-rows" }, rest.map(row)));
}

const TENT = { up: "The tent, standing", half: "The tent, half up", down: "The tent, flat on the grass" };
/** the village fair, as good as the cycle before it */
function fair(s) {
  const many = (n, one) => `${n} ${one}${n === 1 ? "" : "s"}`, row = (cls, n, one, icon, more = "") => el("p", { class: cls, "data-k": `${one}${n}${more}`, role: "img", "aria-label": many(n, one) + more }, Array.from({ length: n }, () => el("span", {}, icon)));
  return el("div", { class: `th-fair${s.lights ? " lights" : ""}${s.rain ? " rain" : ""}` }, el("p", { class: "th-day", "data-k": s.when }, s.when),
    s.rain && el("span", { class: "th-drops", role: "img", "aria-label": "It is raining" }),
    el("div", { class: "th-green" }, el("p", { class: "th-sign", "data-k": `sign:${s.sign}` }, s.sign),
      el("div", { class: `th-tent ${s.tent ?? "none"}`, "data-k": `tent:${s.tent ?? "none"}`, role: "img", "aria-label": TENT[s.tent] ?? "No tent" }),
      s.tractor && el("p", { class: "th-tractor", "data-k": "tractor", role: "img", "aria-label": "A tractor, half gold" }, "🚜")),
    s.pies > 0 && row("th-pies", s.pies, "pie", "🥧"), s.hens > 0 && row(`th-choir${s.bow ? " bow" : ""}`, s.hens, "hen", "🐔", s.bow ? ", bowing" : ""),
    s.slip && slip(s.slip));
}

const WAY = ["Backlog", "Cycle Backlog", "Ready for Development", "In progress", "Code Review", "Done"];
function board(s, { name }) {
  const held = s.status === "Awaiting Feedback", now = held ? "In progress" : s.status, at = WAY.indexOf(now);
  return el("div", {}, el("p", {}, what(s.ticket.id, s.ticket.title)),
    el("ol", { class: "th-way", "aria-label": "A ticket's way" }, WAY.map((w, i) => el("li", { class: i < at ? "past" : i === at ? "now" : "", "aria-current": i === at && "step", "data-k": i === at && `now:${w}` }, w.toUpperCase(),
      i === at && held && tag("AWAITING FEEDBACK", true)))),
    s.day && el("p", { class: "th-day", "data-k": s.day }, s.day, el("span", { class: "dim" }, " · still waiting")),
    s.at && el("p", { class: "dim small" }, now === "Code Review" ? `${name(s.at)} is looking.` : held ? `${name(s.at)} has stopped.` : `${name(s.at)} is on it.`),
    (s.counter !== null || s.twice) && el("div", { class: "th-bench" }, s.counter !== null && shop({ counter: s.counter }),
      s.twice && el("div", { class: "th-counter" }, eggs(1), el("p", { class: "th-slip", "data-k": "one" }, "1 EGG, PAID"), el("p", { class: "th-slip", "data-k": "two" }, "1 EGG, PAID"))));
}

const PANELS = [["channels", "THE CHANNELS"], ["waiting", "WAITING ON YOU"], ["talking", "AGENTS TALKING"], ["releases", "THE RELEASES"]];
function dashboard(s, { spot, name }) {
  const ask = () => el("div", { class: "th-ask", "data-k": "ask" }, el("p", { class: "dim small" }, `${name(s.asks)} asks, on ${s.ticket.id}`), el("p", {}, s.question),
    el("div", { class: "th-answers" }, s.answers.map(([id, words]) => spot(id, { class: s.answered === id ? "primary" : "", "aria-pressed": String(s.answered === id) }, words))));
  const rule = () => (s.rule.ended ? el("p", { "data-k": s.rule.ended }, tag(s.rule.ended.toUpperCase()), " Nothing waits on you.") : el("div", { class: "th-ask" }, el("h4", {}, "TO RULE ON"),
    el("p", {}, el("b", {}, name(s.rule.who)), " parked your talk at Tuesday's SyncUp"), el("div", { class: "th-answers" }, spot("settled", {}, "SETTLED"), spot("dropped", {}, "DROP IT"))));
  const inside = {
    waiting: s.rule ? rule : ask,
    channels: () => (s.desks ? s.desks.map(([who, on]) => el("p", {}, el("b", {}, name(who)), el("span", { class: "dim" }, ` · ${on}`))) : el("div", {}, el("p", {}, el("b", {}, name(s.asks)), el("span", { class: "dim" }, " · a cup of coffee, going cold")), el("h4", {}, "WAITING"), ask())),
    talking: () => s.talking.map(([who, words]) => el("p", {}, el("b", {}, name(who)), " ", words)),
    releases: () => el("ul", {}, s.releases.map((r) => el("li", {}, r))),
  };
  return el("div", {}, el("h3", {}, "THE DASHBOARD"),
    el("div", { class: "th-panels" }, PANELS.map(([id, words]) => spot(id, { class: s.open === id ? "open" : "", "aria-expanded": String(s.open === id) }, words))),
    s.open && el("div", { class: "th-inside", "data-k": `in:${s.open}` }, inside[s.open]()));
}

const and = (names) => names.join(" and ");
function ready(s, { spot, name }) {
  if (s.open === "fault") return el("div", { class: "th-fault" }, shop({ counter: 0 }),
    el("div", { class: "th-counter" }, el("div", { class: "th-two", role: "img", "aria-label": "Two customers at the counter, holding one egg between them" },
      el("img", { src: "/art/player/reason.png", alt: "", width: 64, height: 64, class: "sprite" }), el("span", { class: "th-egg", "data-k": "shared" }),
      el("img", { src: "/art/player/instinct.png", alt: "", width: 64, height: 64, class: "sprite" })), slip("1 EGG, PAID"), slip("THE SAME EGG, PAID")));
  if (s.open) {
    const t = s.ready[s.open], merged = !!s.merged[s.open];
    return el("div", { class: "th-github", "data-k": "github" }, el("h3", {}, "GITHUB"), el("p", {}, el("b", {}, t.title), ` #${t.pull}`), el("p", { class: "small" }, `${t.approved.length} approvals, by ${and(t.approved.map(name))}`),
      merged ? el("p", { class: "th-merged", "data-k": "merged" }, "Merged") : spot("merge", { class: "th-merge" }, "Merge pull request"));
  }
  const row = ([id, t]) => el("li", { "data-k": `row:${id}` }, what(id, t.title), spot(id, { class: "link" }, `${t.title} #${t.pull} ↗`),
    el("small", { class: "dim" }, `By ${name(t.by)}.`, t.approved.length > 0 && ` Approved by ${and(t.approved.map(name))}.`, t.signed && ` Signed by ${name(t.signed)}.`),
    t.waits && el("small", {}, `Waits on a review by ${name(t.waits)}.`));
  const part = (title, rows) => [el("h3", {}, `${title} (${rows.length})`), rows.length ? el("ul", { class: "th-rows" }, rows.map(row)) : el("p", { class: "dim small" }, "Nothing here.")];
  return el("div", {}, part("READY TO MERGE", Object.entries(s.ready).filter(([id]) => !s.merged[id])), part("ON THE WAY", Object.entries(s.way)));
}

const LOOKS = { kind: "◕‿◕", cross: "◣_◢", sorry: "◔︵◔" };
/** the lettuce patch and its gate; the crows are wherever the kind scarecrow is. `ways` shows the three ways to talk, where the menus keep them. */
function patch(s, { spot }) {
  const many = (n, one, icon, cls) => n > 0 && el("p", { class: cls, "data-k": `${one}${n}`, role: "img", "aria-label": `${n} ${one}${n === 1 ? "" : "s"}` }, Array.from({ length: n }, () => el("span", {}, icon)));
  const crow = (look, at, crows) => el("div", { class: `th-crow ${look}`, "data-k": `crow:${look}:${at}`, role: "img", "aria-label": `A scarecrow with a ${look} face, ${at}${crows ? `, ${crows} crows on it` : ""}` },
    el("span", { class: "th-perch", "data-k": crows > 0 && `crows${crows}` }, Array.from({ length: crows }, () => el("span", {}, "🐦"))), el("span", { class: "th-head" }, LOOKS[look]), el("span", { class: "th-arms" }));
  const gate = s.kind === "gate";
  return el("div", { class: `th-patch${s.lights ? " lights" : ""}` }, el("p", { class: "th-day", "data-k": s.day }, s.day),
    el("div", { class: "th-green" }, gate && el("div", { class: "th-gate" }, crow(s.face, "at the gate", s.crows), el("p", { class: "th-sign" }, "HALF ACRE")),
      el("div", { class: "th-bed" }, gate ? s.cross && crow("cross", "in the lettuces", 0) : crow(s.face, "in the lettuces", s.crows), s.tune && el("p", { class: "th-tune", "data-k": s.tune }, `♪ ${s.tune}`), many(s.lettuces, "lettuce", "🥬", "th-pies"))),
    many(s.hens, "hen", "🐔", "th-choir"), s.slip && slip(s.slip),
    s.ways && el("div", { class: "th-ways" }, el("div", {}, el("small", {}, "COMMS"), spot("fields", {}, "FIELDS"), spot("dmail", {}, "D-MAIL")), el("div", {}, el("small", {}, "CEREMONIES"), spot("oneone", {}, "1:1s"))));
}

const whose = (k, name) => (k === "you" ? "YOU" : name(k));
/** FIELDS: a comm of several daemons, and the ways to send what is typed */
function comm(s, { spot, name, face }) {
  return el("div", {}, el("div", { class: "th-tabs" }, el("h3", {}, "FIELDS"), spot("dmail", { class: "link" }, "D-MAIL")),
    el("p", { class: "th-members" }, el("b", {}, s.comm), " ", s.members.map(face)),
    el("ol", { class: "th-log" }, s.log.map(([who, words], i) => el("li", { class: who === "you" ? "mine" : "", "data-k": `said${i}:${who}` }, el("small", {}, whose(who, name)), " ", el("span", {}, words)))),
    s.text && el("div", { class: "th-typing" }, el("p", {}, s.text), el("div", { class: "th-answers" }, spot("named", {}, "@UPTIME"), spot("all", {}, "@all"), spot("send", {}, "SEND, NAMING NOBODY"))));
}

/** D-MAIL: letters, and how many more the week's cap is holding */
function letters(s, { name }) {
  return el("div", {}, el("div", { class: "th-tabs" }, el("h3", {}, "D-MAIL"), el("b", { "data-k": s.day }, s.day)),
    s.waiting > 0 && el("p", { class: "dim small", "data-k": "more" }, `${s.waiting} more waiting: ${s.cap} may reach you in a week.`),
    s.letters.map((l) => el("article", { class: "th-letter", "data-k": `${l.from}:${l.subject}` }, el("h4", {}, l.subject), el("small", {}, `${whose(l.from, name)} to ${whose(l.to, name)}`, l.status === "held" && " · waiting for an answer"), el("p", {}, l.body))));
}

const MOODS = { glad: "😊", worried: "😟", thinking: "🤔" };
/** a 1:1, as its call is drawn: the daemon large, you small in the corner, and what was agreed */
function call(s, { spot, name, face }) {
  const who = name(s.who);
  return el("div", {}, el("h3", {}, "1:1"), el("div", { class: "th-call" },
    el("div", { class: "th-caller", "data-k": s.face, "data-who": s.who, role: "img", "aria-label": `${who}, looking ${s.face}` }, face(s.who), el("span", { class: "th-mood" }, MOODS[s.face]), el("b", {}, who)), el("span", { class: "th-corner" }, "YOU")),
    s.said && el("p", { "data-k": s.said }, el("b", {}, "YOU: "), s.said),
    s.answers.length > 0 && el("div", { class: "th-answers" }, s.answers.map(([id, words]) => spot(id, {}, words))),
    s.notes && !s.ended && el("div", { class: "th-inside", "data-k": "notes" }, el("small", { class: "dim" }, "NOTES"), el("p", {}, s.notes), el("span", { class: "tag" }, "END CALL")),
    s.ended && el("div", { class: "th-inside", "data-k": "ended" }, el("p", {}, "Ended. Its notes are in the company log."), s.notes && el("p", {}, el("b", {}, "COMMITMENTS "), s.notes)));
}

export const SETS = { farm, backlog, refinement, gameplan, board, dashboard, ready, table, plan, fair, patch, comm, letters, call };
