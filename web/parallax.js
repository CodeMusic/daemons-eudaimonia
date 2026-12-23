// E-100 (CEREMONIES, docs/superpowers/specs/2026-12-13-ceremonies-design.md section 8): PARALLAX, two parts of the
// company meeting across. The list is grouped by the two parts a Parallax joins (WORLDS <-> PLATFORM, CONDUCTORS <->
// CONDUCTORS), REQUESTED first and THE YEAR'S PLAN last, one group open at a time. The plan is DAEMONS' tools/parallax.py's:
// nothing waits on you to say yes, but you may DROP a pair, or SWAP two (they trade days). A Parallax plays in the 1:1s'
// call view (oneone.js). Every word DRAFT.
import { api, el } from "./ui.js";
import { dayColours, dayTile } from "./syncup.js";

const PLAN = "THE YEAR'S PLAN", FREQ = { month: "once a month", revolution: "once a Revolution", harvest: "once a quarterly harvest" };
const up = (l) => (l === "navigator" ? "YOU" : l.toUpperCase());
let openGroup = null, swapping = null;

/** the list, drawn into `box`; `open(row)` opens one */
export async function list(box, v, open) {
  const [cs, plan] = await Promise.all([dayColours(), api("GET", "/api/parallax/plan").then((r) => r.plan).catch(() => null)]);
  const groups = ["REQUESTED", ...[...new Set(v.rows.map((r) => r.group).filter((g) => g !== "REQUESTED"))].sort(), PLAN];
  const by = (g) => v.rows.filter((r) => r.group === g);
  if (!openGroup || !groups.includes(openGroup)) openGroup = groups.find((g) => g !== PLAN && by(g).length) ?? PLAN;
  const redraw = () => list(box, v, open);
  const req = el("form", { class: "ask-hand" },
    el("label", {}, "REQUEST a Parallax between ", el("input", { name: "a", placeholder: "a channel, e.g. art", size: "10", required: true })),
    el("label", {}, " and ", el("input", { name: "b", placeholder: "another channel (blank: you)", size: "16" })),
    el("button", { class: "chip" }, "REQUEST"), el("small", { class: "dim", role: "status" }));
  req.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const f = new FormData(req), note = req.querySelector("small"), b = String(f.get("b")).trim();
    try {
      await api("POST", "/api/parallax/request", { a: String(f.get("a")).trim(), ...(b ? { b } : {}) });
      note.textContent = "Asked for: it is being made, and appears under REQUESTED in a few minutes.";
    } catch (e) { note.textContent = e.message; }
  });
  const change = async (body, note) => {
    try { await api("POST", "/api/parallax/plan", body); swapping = null; redraw(); } catch (e) { note.textContent = e.message; }
  };
  const planBody = () => {
    if (!plan) return el("p", { class: "dim small" }, "No plan yet: THE METRONOME makes it at the first wake of a working day.");
    const note = el("small", { class: "dim", role: "status" });
    const pairOf = (s) => [s.a, s.b];
    const head = el("p", { class: "small" }, `${FREQ[plan.frequency] ?? plan.frequency}, ${plan.from} to ${plan.until}: ${plan.pairs} pairs, up to ${plan.dose} a daemon each time. `,
      plan.uncovered.length ? el("b", {}, `${plan.uncovered.length} will not meet this year.`) : "Every pair meets within the year.",
      swapping ? el("span", {}, ` Swapping ${up(swapping[0])} ⇄ ${up(swapping[1])}: pick the pair to trade days with, or `,
        el("button", { class: "link", onclick: () => { swapping = null; redraw(); } }, "cancel"), ".") : "");
    const rows = plan.coming.map((s) => el("tr", {},
      el("td", {}, el("b", {}, up(s.a)), " ⇄ ", el("b", {}, up(s.b))),
      el("td", {}, s.period), el("td", {}, s.date),
      el("td", {}, swapping
        ? (swapping.join() === pairOf(s).join() ? el("small", { class: "dim" }, "this one") : el("button", { class: "chip plan-do", onclick: () => change({ do: "swap", pair: swapping, with: pairOf(s) }, note) }, "SWAP WITH THIS"))
        : [el("button", { class: "chip plan-do", title: "Trade days with another pair", onclick: () => { swapping = pairOf(s); redraw(); } }, "SWAP"), " ",
           el("button", { class: "chip plan-do", title: "It does not meet this year", onclick: () => change({ do: "drop", pair: pairOf(s) }, note) }, "DROP")])));
    return el("div", {}, head, note, rows.length ? el("table", { class: "ceremony-list" },
      el("thead", {}, el("tr", {}, el("th", {}, "WHO"), el("th", {}, "WHEN"), el("th", {}, "DAY"), el("th", { "aria-label": "Change" }, ""))), el("tbody", {}, rows))
      : el("p", { class: "dim small" }, "Every pair this year has met."),
      plan.dropped.length ? el("p", { class: "small" }, el("b", {}, "DROPPED "), ...plan.dropped.flatMap((d) =>
        [`${up(d[0])} ⇄ ${up(d[1])} `, el("button", { class: "link plan-do", onclick: () => change({ do: "restore", pair: d }, note) }, "restore"), "  "])) : "");
  };
  box.replaceChildren(req, ...groups.map((g) => {
    const rows = g === PLAN ? plan?.coming ?? [] : by(g), shown = g === openGroup;
    if (g === "REQUESTED" && !rows.length) return "";
    return el("section", { class: "fold" },
      el("button", { class: "fold-head", "aria-expanded": String(shown), onclick: () => { openGroup = shown ? null : g; redraw(); } },
        `${shown ? "▾" : "▸"} ${g} (${rows.length})`),
      shown && (g === PLAN ? planBody() : el("table", { class: "ceremony-list" },
        el("thead", {}, el("tr", {}, el("th", { "aria-label": "New" }, ""), el("th", {}, "WHO"), el("th", {}, "ABOUT"), el("th", {}, "CYCLE"), el("th", {}, "WEEK"), el("th", {}, "DAY"))),
        el("tbody", {}, rows.map((r) => el("tr", {},
          el("td", {}, r.fresh ? el("span", { class: "new-bubble" }, "NEW") : ""),
          el("td", {}, el("a", { href: r.href, onclick: (ev) => { ev.preventDefault(); open(r); } }, el("b", {}, up(r.a)), " ⇄ ", el("b", {}, up(r.b))),
            r.sparked ? el("span", { class: "new-bubble", title: "It sparked an idea" }, "SPARKED") : ""),
          el("td", {}, el("small", {}, r.covers || "")),
          el("td", {}, r.long, el("small", { class: "dim" }, r.heading)), el("td", {}, `WEEK ${r.week}`), el("td", {}, dayTile(r.day, cs))))))));
  }));
}
