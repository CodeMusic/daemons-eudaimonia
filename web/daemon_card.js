// E-133: one daemon's card, opened from THE ALMANAC's DAEMONS tab (an admin's): the Campaigns it serves, its pace this cycle
// beside the last, and what it has shared. src/daemon_card.ts reads it. One daemon at a time, never beside another's. Every word DRAFT.
import { ago, el, plural } from "./ui.js";
import { known, wayName } from "./share.js";

const said = (n, unit = "") => (n == null ? "-" : `${n}${unit}`);
/** each number as [its name, this cycle, the last, what it counts] */
export function paceRows(p) {
  const row = (name, key, words, unit) => [name, said(p.now[key], unit), said(p.last?.[key], unit), words];
  return [row("PHRASE", "phrase", "finished in the cycle (throughput)"),
    row("SUSTAIN", "sustain", "median, claimed to closed (cycle time)", "h"),
    row("CHORD", "chord", `held at once (work in progress)${p.dial == null ? "" : `; the dial is ${p.dial}`}`),
    row("ECHOES", "echoes", "closed, then opened again (rework)"),
    row("RESPONSE", "response", "median wait for a review", "h"),
    row("RESTS", "rests", "waiting on someone (blocked)")];
}
/** who is at the other end of a letter, in words */
export const otherEnd = (who, names = {}) => (who === "user" ? "you" : who === "email" ? "someone by email" : who === "conductor" ? "its Conductor" : names[who] ?? who);

/** everyone a letter went to, or a number past three */
export const toWhom = (others, names) => (others.length > 3 ? `${others.length} daemons` : others.map((x) => otherEnd(x, names)).join(", "));

const ASSET = { doc: ["📄", (h) => `/workspace/#doc=${h}`], sheet: ["📊", (h) => `/workspace/#sheet=${h}`], deck: ["🎞️", (h) => `/workspace/#deck=${h}`], file: ["📎", (h) => `/api/workspace/drive/${h}/open`] };
const FEW = 8;
/** a list's first rows, and the rest behind a click */
const list = (rows, row) => [el("ul", { class: "go-tickets" }, rows.slice(0, FEW).map(row)),
  rows.length > FEW && el("details", {}, el("summary", {}, `${rows.length - FEW} MORE`), el("ul", { class: "go-tickets" }, rows.slice(FEW).map(row)))];
const dim = (words) => el("span", { class: "dim small" }, words);
const tally = (p) => [`${p.closed} done`, `${p.working} at work`, `${p.open - p.working} waiting`].join(" · ");
const fill = (pc) => { const b = el("div", { class: "go-bar", role: "progressbar", "aria-valuenow": pc, "aria-valuemin": 0, "aria-valuemax": 100 }, el("span"));
  requestAnimationFrame(() => { b.firstChild.style.width = `${pc}%`; }); return b; };

/** the card's parts; `face` draws a daemon, `open` a Campaign's screen, `rows` a list of Challenges */
export async function daemonCard(d, { face, open, rows }) {
  await known().catch(() => null);
  const s = d.serves, p = d.pace, a = d.assets;
  const share = (c) => (s.all.total ? Math.round((100 * c.total) / s.all.total) : 0);
  const served = (c, title) => el("li", { class: "dc-serves" }, title, " ", dim(`${plural(c.total, "Challenge")}, ${share(c)}% of its own · ${tally(c)}`), fill(share(c)));
  return [el("div", { class: "dc-head" }, face(d, 64), el("div", {},
      el("p", { class: "go-term" }, `${d.conductor ? "CONDUCTOR · " : ""}${[d.field, d.band].filter(Boolean).join(", ")} · the ${d.lane} channel`), el("h2", {}, d.name),
      el("p", { class: "small" }, el("a", { href: `/dashboard#lane=${d.lane}` }, "Its own page, on THE DASHBOARD")))),
    el("h3", {}, "THE CAMPAIGNS IT SERVES"),
    !d.counted ? el("p", { class: "dim" }, "The tickets can't be read just now.") : !s.all.total ? el("p", { class: "dim" }, "No Challenge has been given to it yet.")
      : el("ul", { class: "dc-list" }, s.campaigns.map((c) => served(c, el("button", { class: "link", onclick: () => open(c.id) }, c.title))), s.none.total > 0 && served(s.none, el("b", {}, "No Campaign"))),
    d.counted && s.all.total > 0 && !s.campaigns.length && el("p", { class: "dim small" }, "Put a Quest in a Campaign, and its Challenges count for that Campaign here."),
    s.all.total > 0 && el("details", {}, el("summary", {}, `ITS CHALLENGES (${s.all.total})`), rows(`lane=${d.lane}`)),
    el("h3", {}, "ITS PACE"),
    p ? el("table", { class: "dc-pace" },
        el("thead", {}, el("tr", {}, el("th", { scope: "col" }, ""), el("th", { scope: "col" }, p.cycle, dim(p.final ? "" : " so far")), el("th", { scope: "col" }, p.before ?? "before"))),
        el("tbody", {}, paceRows(p).map(([name, now, last, words]) => el("tr", {}, el("th", { scope: "row" }, name, el("small", { class: "dim" }, words)), el("td", {}, now), el("td", { class: "dim" }, last)))))
      : el("p", { class: "dim" }, "RESONANCE has no numbers for it yet."),
    p && el("p", { class: "dim small" }, `Counted ${ago(p.at)}. `, el("a", { href: "/dashboard#resonance" }, "RESONANCE")),
    el("h3", {}, `WHAT IT HAS SHARED (${a.shared.length})`),
    a.shared.length ? list(a.shared, (x) => el("li", {}, `${ASSET[x.kind][0]} `, el("a", { href: ASSET[x.kind][1](x.handle) }, x.title), " ",
        dim(`${x.handle} · with ${x.with.map((w) => wayName(w) + (w.edit ? " (edit)" : "")).join(", ")} · ${ago(x.made)}`)))
      : el("p", { class: "dim" }, "No doc, sheet, deck or file yet."),
    a.kept > 0 && el("p", { class: "dim small" }, `${a.kept} more it has shared with no one. `, el("a", { href: "/workspace/#drive" }, "DRIVE")),
    el("h3", {}, "FIELDS: YOUR CONVERSATIONS WITH IT"),
    !d.comms ? el("p", { class: "dim" }, "FIELDS isn't answering just now.") : d.comms.length ? list(d.comms, (c) => el("li", {}, el("a", { href: "/fields/" }, c.name), " ",
        dim(`${c.kind === "unified" ? "with every daemon" : c.kind === "group" ? "a group" : "just the two of you"} · begun ${ago(c.made)}`))) : el("p", { class: "dim" }, "None yet."),
    el("h3", {}, "ITS D-MAIL"),
    !d.letters ? el("p", { class: "dim" }, "D-MAIL isn't answering just now.") : d.letters.length ? list(d.letters, (l) => el("li", {}, el("a", { href: "/fields/dmail.html" }, l.subject), " ",
        dim(`${l.wrote ? "to" : "from"} ${toWhom(l.others, d.names)} · ${l.kind.replace("-", " ")} · ${ago(l.at)}`))) : el("p", { class: "dim" }, "No letter yet.")].flat().filter(Boolean);
}
