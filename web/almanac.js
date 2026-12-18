// T-890: THE ALMANAC. The year as a window of four Quarterly-Harvests, each two Revolutions and their cycles, in the twelve
// month colours; GOALS & CAMPAIGNS (T-880) beside it. A Campaign not yet placed is in superposition; dragged onto the year it
// is set: a large one covers its Harvest, a medium one a Revolution, a small one a cycle. Every word DRAFT.
import { $, api, day, el, plural } from "./ui.js";

const TERM = { short: "SHORT TERM", medium: "MEDIUM TERM", long: "LONG TERM" };
const SIZE = { large: ["LARGE", "more than a Revolution", "◆"], medium: ["MEDIUM", "about a Revolution", "●"], small: ["SMALL", "less than a Revolution", "▪"] };
const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
let v = null, year = new Date().getFullYear();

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
  if (!v.mine || g.done) return node;
  node.draggable = true;
  node.addEventListener("dragstart", (e) => { e.dataTransfer.setData("text/plain", g.id); e.dataTransfer.effectAllowed = "move"; document.body.classList.add(`dragging-${g.size}`); });
  node.addEventListener("dragend", () => document.body.classList.remove("dragging-large", "dragging-medium", "dragging-small"));
  return node;
};
const drop = (node, act) => {
  node.addEventListener("dragover", (e) => { e.preventDefault(); node.classList.add("al-over"); });
  node.addEventListener("dragleave", () => node.classList.remove("al-over"));
  node.addEventListener("drop", (e) => { e.preventDefault(); node.classList.remove("al-over"); const id = e.dataTransfer.getData("text/plain"); if (id) act(id); });
  return node;
};
const placeOn = (slot, third) => (id) => change({ do: "place", id, slot, third: third ?? 0 });

function chip(g) {
  return drag(el("button", { class: `al-chip s-${g.size} t-${g.horizon}`, title: `${g.title}: ${SIZE[g.size][0]}, ${TERM[g.horizon]}`, onclick: () => show(g) },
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
        const cycles = p.revolution?.cycles ?? [{ name: "C1" }, { name: "C2" }, { name: "C3" }];
        return drop(el("div", { class: `al-rev h${h}${over ? " stretched" : ""}`, "data-slot": p.slot },
          el("div", { class: "al-rev-head" }, el("b", {}, p.revolution ? p.revolution.name : "—"),
            el("span", { class: "dim small" }, p.revolution ? ` ${short(p.revolution.start)} to ${short(p.revolution.end)}` : " no Revolution")),
          fill(el("div", { class: "go-bar al-load", role: "meter", "aria-valuenow": used, "aria-valuemin": 0, "aria-valuemax": v.room.most,
                           title: `${used} of ${v.room.fits} cycles of work (${v.room.most} at most)` }, el("span")), (100 * used) / v.room.most),
          el("div", { class: "al-cyc" }, cycles.map((c, i) => drop(el("div", { class: `al-third${/H$/.test(c.name) ? " horizon" : ""}`, title: c.long ?? "" },
            el("span", { class: "al-cname dim small" }, c.name.replace(/^R\d+/, "")),
            placed.filter((g) => g.size === "small" && g.placed.slot === p.slot && g.placed.third === i).map(chip)), placeOn(p.slot, i)))),
          mine.length > 0 && el("div", { class: "al-mediums" }, mine.map(chip)),
          p.latent.length > 0 && el("p", { class: "al-latent small" }, `✦ ${p.latent.map((l) => l.long).join(", ")}`)), placeOn(p.slot, null));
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

function card(g, i, open) {
  const p = g.progress, pc = p.total ? Math.round((100 * p.closed) / p.total) : 0;
  const tools = v.mine && !g.done && el("span", { class: "go-tools" },
    el("button", { "aria-label": `Move ${g.id} up`, disabled: i === 0, onclick: (e) => { e.stopPropagation(); change({ do: "move", id: g.id, to: i - 1 }); } }, "↑"),
    el("button", { "aria-label": `Move ${g.id} down`, disabled: i === open - 1, onclick: (e) => { e.stopPropagation(); change({ do: "move", id: g.id, to: i + 1 }); } }, "↓"));
  return drag(el("li", { class: `al-item t-${g.horizon} s-${g.size}${g.placed ? " collapsed" : " superposed"}${g.done ? " is-done" : ""}`, tabindex: 0,
                         role: "button", "aria-label": `${g.title}: more`, onclick: () => show(g), onkeydown: (e) => { if (e.key === "Enter") show(g); } },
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

function show(g) {
  $("al-goal").dataset.id = g.id;
  const by = (what) => g.tickets.filter(what);
  const list = (title, ts) => ts.length > 0 && el("section", {}, el("h3", {}, `${title} (${ts.length})`),
    el("ul", { class: "go-tickets" }, ts.map((t) => el("li", {}, el("a", { href: `/dashboard#ticket=${t.id}` }, t.id), ` ${t.title}`,
      el("span", { class: "dim small" }, ` · ${t.lane ? `the ${t.lane} channel` : "no channel"} · ${t.closed ? `closed ${day(t.closed)}` : t.status}`)))));
  $("al-goal-body").replaceChildren(...[
    el("p", { class: "go-term" }, `${SIZE[g.size][2]} ${SIZE[g.size][0]} (${SIZE[g.size][1]}) · ${TERM[g.horizon]} · ${g.id}${g.done ? ` · done ${day(g.done)}` : ""}`),
    el("h2", {}, g.title), g.why && el("p", {}, g.why), el("p", { class: "dim" }, where(g)),
    el("p", { class: "go-facts" }, [`${g.progress.closed} of ${plural(g.progress.total, "Challenge")} done`, `${g.progress.working} at work`, ...pace(g.progress)].join(" · ")),
    g.daemons.length > 0 && el("div", { class: "go-daemons big" }, g.daemons.map((d) => el("figure", {}, face(d, 64), el("figcaption", { class: "small" }, d.name)))),
    list("AT WORK AND WAITING", by((t) => !t.closed)), list("DONE", by((t) => t.closed)),
    g.tickets.length === 0 && el("p", { class: "dim" }, `No Challenge serves ${g.id} yet. A channel gives one with tools/tickets.py goal T-n ${g.id}.`),
    v.mine && !g.done && placer(g), v.mine && editor(g)].filter(Boolean));
  if (!$("al-goal").open) $("al-goal").showModal();
}

function draw() {
  $("al-y").textContent = v.year;
  $("al-room").textContent = `${plural(v.machines, "machine")} connected · ${plural(v.channels, "channel")} · a Revolution holds ${v.room.fits} cycles of work, ${v.room.most} at most. A large Campaign takes 3 in each Revolution of its Harvest, a medium one 3, a small one 1.`;
  const open = v.goals.filter((g) => !g.done), done = v.goals.filter((g) => g.done);
  $("al-hint").textContent = !open.length ? (v.mine ? "No Campaigns yet. Add the first with +." : "No Campaigns yet.")
    : `${open.length} of ${v.most} open, in your order.${v.mine ? " Drag one onto the year to set it." : ""}`;
  $("al-list").replaceChildren(...open.map((g, i) => card(g, i, open.length)));
  $("al-done").hidden = !done.length;
  $("al-done").querySelector("summary").textContent = `DONE (${done.length})`;
  $("al-done-list").replaceChildren(...done.map((g, i) => card(g, i, 0)));
  $("al-add").hidden = !v.mine || open.length >= v.most;
  $("al-refine").hidden = !v.mine;
  drawWindow();
  if ($("al-goal").open) { const g = v.goals.find((x) => x.id === $("al-goal").dataset.id); if (g) show(g); }
}

async function load() {
  try { v = await api("GET", `/api/goals?year=${year}`); $("al-page").hidden = false; draw(); }
  catch (e) { if (e.status === 401) location.href = "/"; else $("al-error").textContent = e.message; }
}

drop($("al-side"), (id) => { const g = v.goals.find((x) => x.id === id); if (g?.placed) change({ do: "unplace", id }); });
$("al-add").addEventListener("click", () => $("al-new").showModal());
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
