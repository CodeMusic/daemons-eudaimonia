// E-171: THEORIA's sets, each a small drawing of a page of the site, or of the farm: (state, tools) => element.
// tools: `spot(id, props, ...kids)`, a button that is live only while a move offers it, and `name(key)`, one of the cast.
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
      s.card && el("p", { class: "th-card", "data-k": "card" }, what(s.card.id, s.card.title))));
}

const backlog = (s) => el("div", {}, el("h3", {}, `BACKLOG (${Object.keys(s.rows).length})`),
  el("ul", { class: "th-rows" }, Object.entries(s.rows).map(([id, t]) => el("li", { "data-k": id }, what(id, t.title)))));

const PLACES = [["cycle", "THIS CYCLE"], ["revolution", "REVOLUTION"], ["later", "LATER"]];
function refinement(s, { spot }) {
  return el("div", {}, el("h3", {}, "REFINEMENT"),
    el("ul", { class: "th-rows" }, Object.entries(s.rows).map(([id, t]) => el("li", { "data-place": t.place }, what(id, t.title),
      t.place !== t.proposed && tag("YOUR PICK", true),
      el("span", { class: "th-places", role: "group", "aria-label": `Where ${id} goes` }, PLACES.map(([p, words]) =>
        spot(`${id}:${p}`, { "aria-pressed": String(t.place === p), "aria-label": `${id}: ${words}${t.proposed === p ? ", proposed" : ""}` }, words, t.proposed === p && " •")))))),
    el("p", { class: "dim small" }, "• is what was proposed."),
    (s.weeks > 0 || s.slip) && el("div", { class: "th-after" }, s.weeks > 0 && el("p", { "data-k": `weeks${s.weeks}` }, `${s.weeks} WEEKS LATER`), s.slip && slip(s.slip)));
}

function gameplan(s, { name }) {
  return el("div", {}, el("h3", {}, "GAMEPLAN"), el("p", {}, what(s.ticket.id, s.ticket.title), " ", tag(s.status.toUpperCase())),
    el("div", { class: "th-cards" }, s.votes.map(([who, n], i) => el("div", {},
      el("span", { class: `th-vote${i < s.turned ? " up" : ""}${s.card === n ? " kept" : ""}`, "data-k": i < s.turned && `vote${i}`, role: "img", "aria-label": i < s.turned ? `${name(who)}: ${n}` : `${name(who)}: face down` }, i < s.turned ? n : ""),
      el("small", { "aria-hidden": "true" }, name(who))))),
    s.card && el("p", { "data-k": "card" }, "THE ESTIMATE: ", el("b", {}, s.card), ` · room for ${s.room} this cycle`));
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
  const inside = {
    waiting: ask,
    channels: () => el("div", {}, el("p", {}, el("b", {}, name(s.asks)), el("span", { class: "dim" }, " · a cup of coffee, going cold")), el("h4", {}, "WAITING"), ask()),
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

export const SETS = { farm, backlog, refinement, gameplan, board, dashboard, ready };
