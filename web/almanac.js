// T-890: THE ALMANAC. The year as a window of four Quarterly-Harvests, each two Revolutions and their cycles, in the twelve
// month colours; GOALS & CAMPAIGNS (T-880) beside it. A Campaign not yet placed is in superposition; dragged onto the year it
// is set: a large one covers its Harvest, a medium one a Revolution, a small one a cycle. E-134: Quests and Challenges have tabs
// of their own; a Quest goes on a Revolution, a Challenge into a cycle's or a Revolution's backlog, and what is marked for
// each, here or in REFINEMENT, is counted on it. Every word DRAFT.
import { $, api, day, el, plural } from "./ui.js";
import { openForm } from "./form.js";   // E-131
import { daemonCard } from "./daemon_card.js";   // E-133
import { ELSEWHERE, ladderBox, putOn, whenSaid } from "./ladder.js";

const TERM = { short: "SHORT TERM", medium: "MEDIUM TERM", long: "LONG TERM" };
const SIZE = { large: ["LARGE", "more than a Revolution", "◆"], medium: ["MEDIUM", "about a Revolution", "●"], small: ["SMALL", "less than a Revolution", "▪"] };
const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const TABS = ["campaigns", "quests", "challenges", "daemons"];
const SHOWN = [["open=1", "Every open one"], ["status=Backlog", "Backlog"], ["status=Revolution Backlog", "Revolution Backlog"], ["status=Cycle Backlog", "Cycle Backlog"],
  ["status=Latent Backlog", "Latent Backlog"], ["status=Ready for Development", "Ready for Development"], ["status=In progress", "In progress"], ["status=Awaiting Feedback", "Awaiting Feedback"], ["status=Code Review", "Code Review"], ["status=Re-Open", "Re-Open"],
  ["status=Done", "Done"], ["status=Duplicate", "Duplicate"], ["status=Cancelled", "Cancelled"], ["status=Closed", "Closed (before Done)"]];
const LANES = ["game", "story", "audio", "art", "app", "hub", "esp32", "pi-zero", "playground", "body", "docs", "ops", "writer", "checker", "plates", "reader", "outward", "inward"];
const PREFIX = { daemons: "T", companion: "C", eudaimonia: "E", embodied: "B" };
let v = null, year = new Date().getFullYear(), tab = TABS.find((x) => `#${x}` === location.hash) ?? "campaigns";
/** the Challenges the tab lists, and how far */
let found = { total: 0, tickets: [] }, asked = 0;
/** the bands, their Fields and who sits in each: an admin's tab */
let org = [];
/** what the dialog shows, drawn again after a change */
let shown = null;

const short = (iso) => new Date(iso + "T12:00:00").toLocaleDateString(undefined, { day: "numeric", month: "short" });
const covers = (g) => !g.placed || g.placed.year !== v.year ? [] : g.size === "large" ? [g.placed.slot - (g.placed.slot % 2), g.placed.slot - (g.placed.slot % 2) + 1] : [g.placed.slot];
const paneName = (p) => `Q${Math.floor(p.slot / 2) + 1} · ${p.revolution ? `${p.revolution.name}, ${short(p.revolution.start)} to ${short(p.revolution.end)}` : `${short(p.from)} to ${short(p.to)}`}`;
const where = (g) => {
  if (!g.placed) return "In superposition: not yet placed";
  const p = g.placed.year === v.year ? v.panes[g.placed.slot] : null, q = Math.floor(g.placed.slot / 2) + 1;
  if (!p) return `Placed in ${g.placed.year}, Q${q}`;
  if (g.size === "large") return `Q${q}, the whole Quarterly-Harvest`;
  return g.size === "small" ? `${paneName(p)}, cycle ${g.placed.third + 1}` : paneName(p);
};
const face = (d, size = 24) => (d.sprite != null
  ? el("img", { class: "sprite go-sprite", src: `/sprite/${d.sprite}.png`, width: size, height: size, alt: "", title: `${d.name}, the ${d.lane} channel` })
  : el("span", { class: "go-nobody", title: `the ${d.lane} channel` }, "?"));
const pace = (p) => [`TEMPO (throughput) ${p.velocity.toFixed(1)} a week`,
  p.acceleration > 0 ? `ACCELERANDO ▲ ${p.acceleration}` : p.acceleration < 0 ? `RITARDANDO ▼ ${-p.acceleration}` : "ACCELERANDO steady"];
/** the site's CSP allows no style attribute, so a width is set through the DOM */
const fill = (bar, pc) => { requestAnimationFrame(() => { bar.firstChild.style.width = `${Math.min(100, pc)}%`; }); return bar; };

async function change(body) {
  $("al-said").textContent = "Saving…";
  try { v = await api("POST", "/api/goals", { year, ...body }); draw(); $("al-said").textContent = "Saved."; return true; }
  catch (e) { $("al-said").textContent = `Not saved: ${e.message}`; alert(e.message); return false; }
}

// ---- dragging: a Campaign onto a Revolution (a cycle, for a small one), or back to the list to unplace it
const drag = (node, g) => {
  if (!v.mine || g.done || g.closed) return node;
  node.draggable = true;
  const kind = `dragging-${g.size ?? (g.id.startsWith("Q-") ? "quest" : "challenge")}`;
  node.addEventListener("dragstart", (e) => { e.stopPropagation(); e.dataTransfer.setData("text/plain", g.id); e.dataTransfer.effectAllowed = "move"; document.body.classList.add(kind); });
  node.addEventListener("dragend", () => document.body.classList.remove(kind));
  return node;
};
const drop = (node, act) => {
  node.addEventListener("dragover", (e) => { e.preventDefault(); e.stopPropagation(); node.classList.add("al-over"); });
  node.addEventListener("dragleave", () => node.classList.remove("al-over"));
  node.addEventListener("drop", (e) => { e.preventDefault(); e.stopPropagation(); node.classList.remove("al-over"); const id = e.dataTransfer.getData("text/plain"); if (id) act(id); });
  return node;
};
const placeOn = (slot, third) => (id) => {
  if (id.startsWith("G-")) return change({ do: "place", id, slot, third: third ?? 0 });
  if (id.startsWith("Q-")) return change({ do: "quest-place", id, slot });
  const r = v.panes[slot].revolution, t = found.tickets.find((x) => x.id === id);
  if (!t) return;
  if (!r) return void ($("al-said").textContent = "No Revolution falls there.");
  return mark(() => putOn(t, third === null ? { revolution: r.name } : { cycle: r.cycles[third].name }, v.cycles));
};
/** a change to a Challenge, then everything read again; null is one called off */
async function mark(f) {
  $("al-said").textContent = "Saving…";
  try { const r = await f(); if (!r) { $("al-said").textContent = ""; return null; } await load(); $("al-said").textContent = "Saved."; return r; }
  catch (e) { $("al-said").textContent = `Not saved: ${e.message}`; alert(e.message); await load(); return null; }
}
/** how many Challenges a cycle or a Revolution's backlog holds; a click lists them. Those REFINEMENT has chosen and PRAXIS has not yet are dashed */
function counted(on, words) {
  const m = v.marked[on];
  if (!m) return [];
  const go = (e) => { e.stopPropagation(); shown = { kind: "on", id: on, title: words }; show(); };
  return [m.total > 0 && el("button", { class: "al-marks", onclick: go, title: `${words}: ${plural(m.total, "Challenge")}, ${m.closed} done` }, `${m.closed ? `${m.closed}/` : ""}${plural(m.total, "Challenge")}`),
    m.planned > 0 && el("button", { class: "al-marks planned", onclick: go, title: `${m.planned} chosen in REFINEMENT, not yet in PRAXIS` }, `+${m.planned} planned`)];
}
const questChip = (q) => drag(el("button", { class: "al-chip quest", title: `${q.title}: ${ELSEWHERE.quest}`, onclick: () => open("quest", q.id) }, el("span", { class: "al-sym", "aria-hidden": "true" }, "⚑"), q.title), q);

function chip(g) {
  return drag(el("button", { class: `al-chip s-${g.size} t-${g.horizon}`, title: `${g.title}: ${SIZE[g.size][0]}, ${TERM[g.horizon]}`, onclick: () => open("campaign", g.id) },
    el("span", { class: "al-sym", "aria-hidden": "true" }, SIZE[g.size][2]), g.title), g);
}

function drawWindow() {
  const placed = v.goals.filter((g) => !g.done && g.placed?.year === v.year);
  const win = $("al-window");
  win.replaceChildren(...[0, 1, 2, 3].map((q) => {
    const months = MONTHS.slice(3 * q, 3 * q + 3);
    const large = placed.filter((g) => g.size === "large" && Math.floor(g.placed.slot / 2) === q);
    return el("section", { class: `al-q q${q + 1}`, "aria-label": `Quarterly-Harvest ${q + 1}` },
      el("div", { class: "al-months" }, months.map((m, i) => el("span", { class: `m m${3 * q + i + 1}` }, m))),
      el("h3", {}, `Q${q + 1} · HARVEST ${q + 1}`),
      large.length > 0 && el("div", { class: "al-harvest" }, large.map(chip)),
      el("div", { class: "al-revs" }, [0, 1].map((h) => {
        const p = v.panes[2 * q + h], used = p.used, over = used > v.room.fits;
        const mine = placed.filter((g) => g.size === "medium" && g.placed.slot === p.slot);
        const quests = v.quests.filter((q) => !q.done && q.placed?.year === v.year && q.placed.slot === p.slot), R = p.revolution?.name;
        const cycles = p.revolution?.cycles ?? [{ name: "C1" }, { name: "C2" }, { name: "C3" }];
        return drop(el("div", { class: `al-rev h${h}${over ? " stretched" : ""}`, "data-slot": p.slot },
          el("div", { class: "al-rev-head" }, el("b", {}, p.revolution ? p.revolution.name : "—"),
            el("span", { class: "dim small" }, p.revolution ? ` ${short(p.revolution.start)} to ${short(p.revolution.end)}` : " no Revolution")),
          R && v.marked[R] && el("div", { class: "al-mediums" }, el("span", {}, counted(R, `${R}'s Revolution Backlog`))),
          fill(el("div", { class: "go-bar al-load", role: "meter", "aria-valuenow": used, "aria-valuemin": 0, "aria-valuemax": v.room.most,
                           title: `${used} of ${v.room.fits} cycles of work (${v.room.most} at most)` }, el("span")), (100 * used) / v.room.most),
          el("div", { class: "al-cyc" }, cycles.map((c, i) => drop(el("div", { class: `al-third${/H$/.test(c.name) ? " horizon" : ""}`, title: c.long ?? "" },
            el("span", { class: "al-cname dim small" }, c.name.replace(/^R\d+/, "")),
            placed.filter((g) => g.size === "small" && g.placed.slot === p.slot && g.placed.third === i).map(chip), counted(c.name, c.long ?? c.name)), placeOn(p.slot, i)))),
          mine.length + quests.length > 0 && el("div", { class: "al-mediums" }, mine.map(chip), quests.map(questChip)),
          p.latent.length > 0 && el("p", { class: "al-latent small" }, `✦ ${p.latent.map((l) => l.long).join(", ")} `, p.latent.map((l) => counted(l.name, l.long)))), placeOn(p.slot, null));
      })));
  }));
  requestAnimationFrame(path);
}

/** the path through the year: a line from Revolution to Revolution, in order */
function path() {
  const win = $("al-window"), box = win.getBoundingClientRect(), NS = "http://www.w3.org/2000/svg";
  win.querySelector("svg.al-path")?.remove();
  const pts = [...win.querySelectorAll(".al-rev")].sort((a, b) => a.dataset.slot - b.dataset.slot)
    .map((r) => { const b = r.getBoundingClientRect(); return [b.left - box.left + b.width / 2, b.top - box.top + b.height / 2]; });
  // a curve from Revolution to Revolution, bending through the gaps rather than across them
  const d = pts.map(([x, y], i) => { if (!i) return `M${x},${y}`; const [px, py] = pts[i - 1], dy = (y - py) / 2;
    return x >= px ? `C${(px + x) / 2},${py} ${(px + x) / 2},${y} ${x},${y}` : `C${px},${py + dy} ${x},${y - dy} ${x},${y}`; }).join(" ");
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", "al-path"); svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("viewBox", `0 0 ${box.width} ${box.height}`);
  const line = document.createElementNS(NS, "path");
  line.setAttribute("d", d);
  svg.append(line);
  win.prepend(svg);
}

function card(g, i, count) {
  const p = g.progress, pc = p.total ? Math.round((100 * p.closed) / p.total) : 0;
  const tools = v.mine && !g.done && el("span", { class: "go-tools" },
    el("button", { "aria-label": `Move ${g.id} up`, disabled: i === 0, onclick: (e) => { e.stopPropagation(); change({ do: "move", id: g.id, to: i - 1 }); } }, "↑"),
    el("button", { "aria-label": `Move ${g.id} down`, disabled: i === count - 1, onclick: (e) => { e.stopPropagation(); change({ do: "move", id: g.id, to: i + 1 }); } }, "↓"));
  return drag(el("li", { class: `al-item t-${g.horizon} s-${g.size}${g.placed ? " collapsed" : " superposed"}${g.done ? " is-done" : ""}`, tabindex: 0,
                         role: "button", "aria-label": `${g.title}: more`, onclick: () => open("campaign", g.id), onkeydown: (e) => { if (e.key === "Enter" && e.target === e.currentTarget) open("campaign", g.id); } },
    el("div", { class: "go-head" }, el("span", { class: "go-term" }, `${SIZE[g.size][2]} ${SIZE[g.size][0]} · ${TERM[g.horizon]}`), tools),
    el("b", { class: "al-title" }, g.title),
    el("p", { class: "dim small al-where" }, g.done ? `Done ${day(g.done)}` : where(g)),
    fill(el("div", { class: "go-bar", role: "progressbar", "aria-valuenow": pc, "aria-valuemin": 0, "aria-valuemax": 100 }, el("span")), pc),
    g.daemons.length > 0 && el("div", { class: "go-daemons" }, g.daemons.map((d) => face(d)))), g);
}

function placer(g) {
  const pick = el("select", { "aria-label": "Where it goes" }, el("option", { value: "" }, "In superposition (not placed)"),
    v.panes.map((p) => el("option", { value: p.slot, selected: g.placed?.year === v.year && g.placed.slot === p.slot }, paneName(p))));
  const third = el("select", { "aria-label": "Which cycle", hidden: g.size !== "small" }, [0, 1, 2].map((i) => el("option", { value: i, selected: g.placed?.third === i }, `cycle ${i + 1}`)));
  return el("form", { class: "go-edit", onsubmit: (e) => { e.preventDefault(); change(pick.value === "" ? { do: "unplace", id: g.id } : { do: "place", id: g.id, slot: Number(pick.value), third: Number(third.value) }); } },
    el("h3", {}, `PLACE IT IN ${v.year}`), pick, third, el("button", { class: "primary" }, "PLACE"));
}

function editor(g) {
  const title = el("input", { value: g.title, maxlength: 120, "aria-label": "The Campaign" });
  const why = el("textarea", { maxlength: 600, rows: 2, "aria-label": "Its goal" }, g.why);
  const term = el("select", { "aria-label": "Term" }, v.horizons.map((h) => el("option", { value: h, selected: h === g.horizon }, TERM[h])));
  const size = el("select", { "aria-label": "Size" }, v.sizes.map((s) => el("option", { value: s, selected: s === g.size }, `${SIZE[s][0]}: ${SIZE[s][1]}`)));
  return el("form", { class: "go-edit", onsubmit: (e) => { e.preventDefault(); change({ do: "edit", id: g.id, title: title.value, why: why.value, horizon: term.value, size: size.value }); } },
    el("h3", {}, "CHANGE IT"), title, why, term, size, el("div", { class: "al-buttons" }, el("button", { class: "primary" }, "SAVE"),
      el("button", { type: "button", onclick: () => change({ do: "done", id: g.id, done: !g.done }) }, g.done ? "OPEN AGAIN" : "DONE")));
}

/** a Quest in the list */
function questCard(q) {
  const p = q.progress, pc = p.total ? Math.round((100 * p.closed) / p.total) : 0, g = v.goals.find((x) => x.id === q.campaign);
  return drag(el("li", { class: `al-item quest${q.done ? " is-done" : ""}`, tabindex: 0, role: "button", "aria-label": `${q.title}: more`, onclick: () => open("quest", q.id), onkeydown: (e) => { if (e.key === "Enter") open("quest", q.id); } },
    el("b", { class: "al-title" }, q.title),
    el("p", { class: "dim small al-where" }, [g ? `in ${g.title}` : "in no Campaign", q.project && "a PRAXIS project", `${p.closed} of ${plural(p.total, "Challenge")} done`].filter(Boolean).join(" · ")),
    fill(el("div", { class: "go-bar", role: "progressbar", "aria-valuenow": pc, "aria-valuemin": 0, "aria-valuemax": 100 }, el("span")), pc)), q);
}
/** a Challenge in a list */
function challengeCard(t) {
  return drag(el("li", { class: `al-item challenge${t.closed ? " is-done" : ""}`, tabindex: 0, role: "button", "aria-label": `${t.id}: more`, onclick: () => open("challenge", t.id), onkeydown: (e) => { if (e.key === "Enter") open("challenge", t.id); } },
    el("b", { class: "al-title" }, `${t.id} ${t.title.length > 110 ? t.title.slice(0, 109) + "…" : t.title}`),
    el("p", { class: "dim small al-in" }, [t.stepOf && `a Waystep of ${t.stepOf}`, t.questTitle, t.status, t.lane ? `the ${t.lane} channel` : "no channel", whenSaid(t)].filter(Boolean).join(" · "))), t);
}

/** a list of Challenges that reads itself, sixty at a time */
function challengeRows(query) {
  const ul = el("ul", { class: "go-tickets" }), more = el("button", { hidden: true, onclick: () => read() }, "MORE"), head = el("p", { class: "dim small" }, "Reading…");
  let n = 0;
  async function read() {
    more.disabled = true;
    try {
      const r = await api("GET", `/api/challenges?${query}&from=${n}`);
      n += r.tickets.length;
      ul.append(...r.tickets.map((t) => el("li", {}, el("button", { class: "link", onclick: () => open("challenge", t.id) }, t.id), ` ${t.title}`,
        el("span", { class: "dim small" }, ` · ${t.stepOf ? `a Waystep of ${t.stepOf} · ` : ""}${t.lane ? `the ${t.lane} channel` : "no channel"} · ${t.closed ? `closed ${day(t.closed)}` : t.status}${t.planned && !t.cycle && !t.revolution ? ` · planned for ${t.planned}` : ""}`))));
      head.textContent = r.total ? plural(r.total, "Challenge") : "No Challenge here yet.";
      more.hidden = n >= r.total;
    } catch (e) { head.textContent = e.message; }
    more.disabled = false;
  }
  read();
  return el("div", {}, head, ul, more);
}

/** existing Quests given to a Campaign */
function addQuest(g) {
  const free = v.quests.filter((q) => !q.done && q.campaign !== g.id);
  const pick = el("select", { "aria-label": "The Quest" }, free.map((q) => { const c = v.goals.find((x) => x.id === q.campaign); return el("option", { value: q.id }, `${q.title}${c ? ` (now in ${c.title})` : ""}`); }));
  const title = el("input", { maxlength: 120, placeholder: "A new Quest's title", "aria-label": "A new Quest's title", required: true });
  return el("div", { class: "al-add-box" },
    free.length > 0 && el("form", { class: "al-buttons", onsubmit: (e) => { e.preventDefault(); change({ do: "quest-campaign", id: pick.value, campaign: g.id }); } }, pick, el("button", { class: "primary" }, "ADD")),
    el("form", { class: "al-buttons", onsubmit: (e) => { e.preventDefault(); change({ do: "quest-add", title: title.value, campaign: g.id }); } }, title, el("button", {}, "MAKE")));
}
/** existing Challenges, found and ticked, or a new one, put into a Quest */
function addChallenges(q) {
  const list = el("ul", { class: "al-picks" }), words = el("input", { type: "search", placeholder: "Find open Challenges: T-540, garden…", "aria-label": "Find open Challenges" });
  const add = el("button", { class: "primary", disabled: true }, "ADD THEM"), picked = new Set();
  let turn = 0;
  const find = async () => {
    const mine = ++turn, r = await api("GET", `/api/challenges?open=1&q=${encodeURIComponent(words.value)}`).catch(() => null);
    if (!r || mine !== turn) return;
    const could = r.tickets.filter((t) => t.quest !== q.id);
    list.replaceChildren(...could.map((t) => el("li", {}, el("label", {}, el("input", { type: "checkbox", checked: picked.has(t.id), onchange: (e) => { e.target.checked ? picked.add(t.id) : picked.delete(t.id); add.disabled = !picked.size; add.textContent = picked.size ? `ADD ${picked.size}` : "ADD THEM"; } }),
      el("span", {}, `${t.id} ${t.title} `, el("span", { class: "dim small" }, `in ${t.questTitle}`))))), could.length ? "" : el("li", { class: "dim small" }, "None found."));
  };
  words.addEventListener("input", () => { clearTimeout(words.wait); words.wait = setTimeout(find, 250); });
  add.addEventListener("click", async () => { add.disabled = true; await mark(() => api("POST", "/api/challenges", { tickets: [...picked], quest: q.id })); });
  const project = v.quests.filter((x) => x.project && (!q.project || x.project === q.project));
  const form = el("form", { class: "al-add-box", onsubmit: async (e) => {
    e.preventDefault();
    const f = new FormData(form), b = form.querySelector("button");
    b.disabled = true;
    const r = await mark(() => api("POST", "/api/challenges", { new: { title: f.get("title"), body: f.get("body"), lane: f.get("lane"), project: f.get("project") }, quest: q.id }));
    b.disabled = false;
    if (r) form.reset();
  } },
    el("input", { name: "title", maxlength: 200, required: true, placeholder: "What is to be done", "aria-label": "The Challenge" }),
    el("input", { name: "body", maxlength: 3000, placeholder: "More about it (optional)", "aria-label": "More about it" }),
    el("div", { class: "al-buttons" },
      el("select", { name: "project", "aria-label": "Its project" }, project.map((x) => el("option", { value: x.project }, `${x.title} (${PREFIX[x.project]}-)`))),
      el("select", { name: "lane", "aria-label": "Its channel", required: true }, el("option", { value: "" }, "Its channel"), LANES.map((l) => el("option", { value: l }, l))), el("button", { class: "primary" }, "OPEN IT")));
  // a PRAXIS project's tickets are its own already: one comes back to it from its own screen
  return el("div", {}, !q.project && el("details", { ontoggle: (e) => { if (e.target.open && !list.children.length) find(); } }, el("summary", {}, "ADD EXISTING CHALLENGES"), el("div", { class: "al-add-box" }, words, list, add)),
    el("details", {}, el("summary", {}, "A NEW CHALLENGE"), form));
}

const facts = (p) => el("p", { class: "go-facts" }, [`${p.closed} of ${plural(p.total, "Challenge")} done`, `${p.working} at work`, ...pace(p)].join(" · "));
const faces = (x) => x.daemons.length > 0 && el("div", { class: "go-daemons big" }, x.daemons.map((d) => el("figure", {}, face(d, 64), el("figcaption", { class: "small" }, d.name))));
const link = (kind, id, words) => el("button", { class: "link", onclick: () => open(kind, id) }, words);

/** E-131: the chart in place of this screen, which comes back when it is put away */
const building = (kind, id) => {
  const b = el("button", { class: "mf-open", onclick: () => { $("al-goal").close(); openForm(id, { ticket: (t) => open("challenge", t), closed: () => open(kind, id) }); } });
  b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6v5H9zM3 16h5v5H3zM16 16h5v5h-5zM12 8v4M5.500 16v-4h13v4"/></svg>';
  b.append("WHO IS BUILDING IT");
  return b;
};

function campaignPage(g) {
  const its = v.quests.filter((q) => q.campaign === g.id);
  return [el("p", { class: "go-term", title: ELSEWHERE.campaign }, `CAMPAIGN INITIATIVE · ${SIZE[g.size][2]} ${SIZE[g.size][0]} (${SIZE[g.size][1]}) · ${TERM[g.horizon]} · ${g.id}${g.done ? ` · done ${day(g.done)}` : ""}`),
    el("h2", {}, g.title), g.why && el("p", {}, g.why), el("p", { class: "dim" }, where(g)), facts(g.progress), building("campaign", g.id), faces(g),
    el("h3", { title: ELSEWHERE.quest }, `ITS QUESTS (${its.length})`),
    its.length > 0 ? el("ul", { class: "go-tickets" }, its.map((q) => el("li", {}, link("quest", q.id, q.title), el("span", { class: "dim small" }, ` · ${q.progress.closed} of ${q.progress.total} done `),
      v.mine && el("button", { class: "link small", onclick: () => change({ do: "quest-campaign", id: q.id, campaign: null }) }, "take out")))) : el("p", { class: "dim" }, "No Quest yet."),
    v.mine && !g.done && addQuest(g),
    el("details", {}, el("summary", {}, `ITS CHALLENGES (${g.progress.total})`), challengeRows(`campaign=${g.id}`)),
    v.mine && !g.done && placer(g), v.mine && editor(g)];
}
function questPage(q) {
  const g = v.goals.find((x) => x.id === q.campaign), title = el("input", { value: q.title, maxlength: 120, disabled: !!q.project, "aria-label": "The Quest" });
  const why = el("textarea", { maxlength: 600, rows: 2, placeholder: "What is true when it is done (optional)", "aria-label": "Its outcome" }, q.why);
  const campaign = el("select", { "aria-label": "Its Campaign", onchange: () => change({ do: "quest-campaign", id: q.id, campaign: campaign.value || null }) },
    el("option", { value: "" }, "No Campaign"), v.goals.filter((x) => !x.done || x.id === q.campaign).map((x) => el("option", { value: x.id, selected: x.id === q.campaign }, x.title)));
  const place = el("select", { "aria-label": "Its Revolution", onchange: () => change(place.value === "" ? { do: "quest-unplace", id: q.id } : { do: "quest-place", id: q.id, slot: Number(place.value) }) },
    el("option", { value: "" }, q.placed && q.placed.year !== v.year ? `Placed in ${q.placed.year}` : "Not on the year"), v.panes.map((p) => el("option", { value: p.slot, selected: q.placed?.year === v.year && q.placed.slot === p.slot }, paneName(p))));
  return [el("p", { class: "go-term", title: ELSEWHERE.quest }, `QUEST${q.project ? " · a PRAXIS project" : ""} · ${q.id}${q.done ? ` · done ${day(q.done)}` : ""}`),
    el("h2", {}, q.title), q.why && el("p", {}, q.why), g && el("p", { class: "al-ladder" }, "In ", link("campaign", g.id, g.title)), facts(q.progress), building("quest", q.id), faces(q),
    v.mine && !q.done && el("div", { class: "controls" }, el("label", { title: ELSEWHERE.campaign }, "Campaign ", campaign), el("label", {}, "Revolution ", place)),
    el("h3", { title: ELSEWHERE.challenge }, "ITS CHALLENGES"), v.mine && !q.done && addChallenges(q), challengeRows(`quest=${q.id}`),
    v.mine && el("form", { class: "go-edit", onsubmit: (e) => { e.preventDefault(); change({ do: "quest-edit", id: q.id, title: title.value, why: why.value }); } }, el("h3", {}, "CHANGE IT"), title, why,
      el("div", { class: "al-buttons" }, el("button", { class: "primary" }, "SAVE"), !q.project && el("button", { type: "button", onclick: () => change({ do: "quest-done", id: q.id, done: !q.done }) }, q.done ? "OPEN AGAIN" : "DONE")))];
}
function challengePage(id) {
  const head = el("div", {}, el("p", { class: "dim" }, "Reading it…"));
  api("GET", `/api/challenges?id=${encodeURIComponent(id)}`).then(({ tickets: [t] }) => head.replaceChildren(...(t ? [
    el("p", { class: "go-term", title: ELSEWHERE.challenge }, `CHALLENGE · ${t.id} · ${t.status.toUpperCase()} · ${t.lane ? `the ${t.lane} channel` : "no channel"}`), el("h2", {}, t.title),
    el("p", {}, el("a", { href: `/dashboard#ticket=${t.id}` }, "Its whole ticket, on THE DASHBOARD"))] : [el("p", {}, `No Challenge ${id} here.`)]))).catch((e) => head.replaceChildren(el("p", { class: "error" }, e.message)));
  return [head, ladderBox(id, load)];
}

/** E-133: the daemons by Field, each opening its card */
function roster() {
  return org.flatMap((b) => b.fields).map((f) => el("li", { class: "dc-field" }, el("h3", {}, `${f.icon ? `${f.icon} ` : ""}${f.name}`),
    el("div", { class: "dc-seats" }, f.seats.map((s) => el("button", { class: "dc-seat", onclick: () => open("daemon", s.lane) }, face(s, 32),
      el("span", {}, s.name, el("span", { class: "dim small" }, [s.name !== s.lane && s.lane, f.conductor === s.lane && "Conductor"].filter(Boolean).map((x) => ` ${x}`).join(" ·"))))), !f.seats.length && el("p", { class: "dim small" }, "No daemon here yet."))));
}
function daemonPage(lane) {
  const box = el("div", {}, el("p", { class: "dim" }, "Reading it\u2026"));
  api("GET", `/api/daemon/${encodeURIComponent(lane)}`).then((d) => daemonCard(d, { face, open: (id) => open("campaign", id), rows: challengeRows }))
    .then((parts) => box.replaceChildren(...parts)).catch((e) => box.replaceChildren(el("p", { class: "error" }, e.message)));
  return [box];
}
async function readRoster() {
  try { ({ bands: org } = await api("GET", "/api/daemon")); if (tab === "daemons") drawSide(); } catch (e) { $("al-hint").textContent = e.message; }
}

/** open a Campaign's, a Quest's, a Challenge's or a daemon's own screen */
function open(kind, id) { shown = { kind, id }; show(); }
function show() {
  if (!shown) return;
  const { kind, id } = shown, g = kind === "campaign" && v.goals.find((x) => x.id === id), q = kind === "quest" && v.quests.find((x) => x.id === id);
  const page = g ? campaignPage(g) : q ? questPage(q) : kind === "challenge" ? challengePage(id) : kind === "daemon" ? daemonPage(id) : kind === "on" ? [el("h2", {}, shown.title), challengeRows(`on=${id}`)] : null;
  if (!page) return $("al-goal").close();
  $("al-goal-body").replaceChildren(...page.filter(Boolean));
  if (!$("al-goal").open) $("al-goal").showModal();
}

async function findChallenges(more = false) {
  const mine = ++asked;
  try {
    const r = await api("GET", `/api/challenges?${new URLSearchParams([SHOWN[$("al-status").value][0].split("="), ["q", $("al-search").value], ["from", more ? found.tickets.length : 0]])}`);
    if (mine !== asked) return;
    found = { total: r.total, tickets: more ? [...found.tickets, ...r.tickets] : r.tickets };
    if (tab === "challenges") drawSide();
  } catch (e) { if (mine === asked) $("al-hint").textContent = e.message; }
}

function drawSide() {
  for (const b of $("al-tabs").children) { const on = b.dataset.tab === tab; b.classList.toggle("on", on); b.setAttribute("aria-selected", String(on)); }
  $("al-find").hidden = tab !== "challenges";
  const open = v.goals.filter((g) => !g.done), done = tab === "campaigns" ? v.goals.filter((g) => g.done) : tab === "quests" ? v.quests.filter((q) => q.done) : [];
  const hint = { campaigns: !open.length ? (v.mine ? "No Campaigns yet. Add the first with +, then give it the Quests you have." : "No Campaigns yet.")
      : `${open.length} of ${v.most} open, in your order.${v.mine ? " Drag one onto the year to set it." : ""}`,
    quests: `The PRAXIS projects, and smaller Quests.${v.mine ? " Drag one onto a Revolution." : ""}`,
    challenges: `${plural(found.total, "Challenge")}.${v.mine ? " Drag one onto a cycle, or onto a Revolution's name for its backlog." : ""}`,
    daemons: "One at a time: the Campaigns it serves, its pace, and what it has shared. Only an admin sees this." };
  $("al-hint").textContent = hint[tab];
  $("al-list").replaceChildren(...(tab === "campaigns" ? open.map((g, i) => card(g, i, open.length)) : tab === "quests" ? v.quests.filter((q) => !q.done).map(questCard) : tab === "daemons" ? roster() : found.tickets.map(challengeCard)));
  $("al-more").hidden = tab !== "challenges" || found.tickets.length >= found.total;
  $("al-done").hidden = !done.length;
  $("al-done").querySelector("summary").textContent = `DONE (${done.length})`;
  $("al-done-list").replaceChildren(...done.map((g, i) => (tab === "quests" ? questCard(g) : card(g, i, 0))));
  const add = $("al-add");
  add.hidden = !v.mine || tab === "challenges" || tab === "daemons" || (tab === "campaigns" && open.length >= v.most);
  add.title = tab === "quests" ? "A new Quest" : "A new Campaign Initiative"; add.setAttribute("aria-label", add.title);
}

function draw() {
  $("al-y").textContent = v.year;
  $("al-room").textContent = `${plural(v.machines, "machine")} connected · ${plural(v.channels, "channel")} · a Revolution holds ${v.room.fits} cycles of work, ${v.room.most} at most. A large Campaign takes 3 in each Revolution of its Harvest, a medium one 3, a small one 1.`;
  $("al-refine").hidden = $("al-daemons").hidden = !v.mine;
  if (tab === "daemons" && !v.mine) tab = "campaigns";
  drawSide();
  drawWindow();
  if ($("al-goal").open) show();
}

async function load() {
  try { v = await api("GET", `/api/goals?year=${year}`); $("al-page").hidden = false; draw(); if (tab === "challenges") await findChallenges(); if (tab === "daemons") await readRoster(); }
  catch (e) { if (e.status === 401) location.href = "/"; else $("al-error").textContent = e.message; }
}

drop($("al-side"), (id) => {
  const x = [...v.goals, ...v.quests].find((y) => y.id === id), t = found.tickets.find((y) => y.id === id);
  if (x?.placed) change({ do: id.startsWith("Q-") ? "quest-unplace" : "unplace", id });
  else if (t && (t.cycle || t.revolution) && confirm(`Take ${t.id} off ${whenSaid(t)}, back to the Backlog?`)) mark(() => putOn(t, { backlog: true }, v.cycles));
});
$("al-status").replaceChildren(...SHOWN.map(([, words], i) => el("option", { value: i }, words)));
$("al-status").addEventListener("change", () => findChallenges());
$("al-search").addEventListener("input", () => { clearTimeout($("al-search").wait); $("al-search").wait = setTimeout(() => findChallenges(), 250); });
$("al-more").addEventListener("click", () => findChallenges(true));
$("al-tabs").addEventListener("click", (e) => {
  const b = e.target.closest("[data-tab]"); if (!b) return;
  tab = b.dataset.tab; history.replaceState(null, "", `#${tab}`); drawSide();
  if (tab === "challenges") findChallenges();
  if (tab === "daemons") readRoster();
});
$("al-add").addEventListener("click", () => {
  if (tab === "campaigns") return $("al-new").showModal();
  const title = prompt("A new Quest: what is it called?")?.trim();
  if (title) change({ do: "quest-add", title });
});
$("al-goal").addEventListener("close", () => { shown = null; });
$("al-new-cancel").addEventListener("click", () => $("al-new").close());
$("al-new-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  if (await change({ do: "add", title: f.get("title"), why: f.get("why"), horizon: f.get("horizon"), size: f.get("size") })) { e.target.reset(); $("al-new").close(); }
});
$("al-prev").addEventListener("click", () => { year--; load(); });
$("al-next").addEventListener("click", () => { year++; load(); });
window.addEventListener("click", (e) => { if (e.target === $("al-goal")) $("al-goal").close(); });
window.addEventListener("resize", () => v && path());
load();
