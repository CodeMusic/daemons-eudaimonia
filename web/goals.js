// T-880: GOALS. The user's goals, each with the tickets that serve it, its progress, its velocity and acceleration, and the
// daemons of the channels at work on it. The user writes, orders and finishes them here; anyone signed in reads them.
import { $, api, day, el, plural } from "./ui.js";

const TERM = { short: "SHORT TERM", medium: "MEDIUM TERM", long: "LONG TERM" };
let v = null;

const face = (d, size = 32) => (d.sprite != null
  ? el("img", { class: "sprite go-sprite", src: `/sprite/${d.sprite}.png`, width: size, height: size, alt: "", title: `${d.name}, the ${d.lane} channel` })
  : el("span", { class: "go-nobody", title: `the ${d.lane} channel` }, "?"));
const pace = (p) => [`${p.velocity.toFixed(1)} a week`,
  p.acceleration > 0 ? `▲ ${p.acceleration} on last week` : p.acceleration < 0 ? `▼ ${-p.acceleration} on last week` : "steady"];

async function change(body) {
  $("go-said").textContent = "Saving…";
  try { v = await api("POST", "/api/goals", body); draw(); $("go-said").textContent = "Saved."; }
  catch (e) { $("go-said").textContent = `Not saved: ${e.message}`; alert(e.message); }
}

function editor(g) {
  const title = el("input", { value: g.title, maxlength: 120, "aria-label": "The goal" });
  const why = el("textarea", { maxlength: 600, rows: 2, "aria-label": "Why it matters" }, g.why);
  const term = el("select", { "aria-label": "Term" }, v.horizons.map((h) => el("option", { value: h, selected: h === g.horizon }, TERM[h])));
  return el("form", { class: "go-edit", onsubmit: (e) => { e.preventDefault(); change({ do: "edit", id: g.id, title: title.value, why: why.value, horizon: term.value }); } },
    title, why, term, el("button", { class: "primary" }, "SAVE"));
}

/** the site's CSP allows no style attribute, so the width is set through the DOM */
const fill = (bar, pc) => { requestAnimationFrame(() => { bar.firstChild.style.width = `${pc}%`; }); return bar; };

function card(g, i, open) {
  const p = g.progress, pc = p.total ? Math.round((100 * p.closed) / p.total) : 0;
  const tools = v.mine && el("div", { class: "go-tools" },
    !g.done && el("button", { title: "Higher", "aria-label": `Move ${g.id} up`, disabled: i === 0, onclick: (e) => { e.stopPropagation(); change({ do: "move", id: g.id, to: i - 1 }); } }, "↑"),
    !g.done && el("button", { title: "Lower", "aria-label": `Move ${g.id} down`, disabled: i === open - 1, onclick: (e) => { e.stopPropagation(); change({ do: "move", id: g.id, to: i + 1 }); } }, "↓"),
    el("button", { onclick: (e) => { e.stopPropagation(); change({ do: "done", id: g.id, done: !g.done }); } }, g.done ? "OPEN AGAIN" : "DONE"));
  return el("li", { class: `go-card t-${g.horizon}${g.done ? " is-done" : ""}`, tabindex: 0, role: "button", "aria-label": `${g.title}: more`,
                    onclick: () => show(g), onkeydown: (e) => { if (e.key === "Enter") show(g); } },
    el("div", { class: "go-head" }, el("span", { class: "go-term" }, TERM[g.horizon]), el("span", { class: "dim small" }, g.id), tools),
    el("h2", {}, g.title),
    g.why && el("p", { class: "dim" }, g.why),
    fill(el("div", { class: "go-bar", role: "progressbar", "aria-valuenow": pc, "aria-valuemin": 0, "aria-valuemax": 100 }, el("span")), pc),
    el("p", { class: "go-facts small" }, v.counted ? [`${p.closed} of ${plural(p.total, "ticket")} done`, `${p.working} at work`, ...pace(p)].join(" · ") : "The tickets can't be read just now."),
    g.daemons.length ? el("div", { class: "go-daemons", "aria-label": "Working on it" }, g.daemons.map((d) => face(d)))
      : el("p", { class: "dim small" }, p.total ? "No channel holds an open ticket of it." : "No ticket names it yet."));
}

function show(g) {
  $("go-goal").dataset.id = g.id;
  const by = (what) => g.tickets.filter(what);
  const list = (title, ts) => ts.length > 0 && el("section", {}, el("h3", {}, `${title} (${ts.length})`),
    el("ul", { class: "go-tickets" }, ts.map((t) => el("li", {}, el("a", { href: `/dashboard#ticket=${t.id}` }, t.id), ` ${t.title}`,
      el("span", { class: "dim small" }, ` · ${t.lane ? `the ${t.lane} channel` : "no channel"} · ${t.closed ? `closed ${day(t.closed)}` : t.status}`)))));
  $("go-goal-body").replaceChildren(...[
    el("p", { class: "go-term" }, `${TERM[g.horizon]} · ${g.id}${g.done ? ` · done ${day(g.done)}` : ""}`), el("h2", {}, g.title), g.why && el("p", {}, g.why),
    el("p", { class: "go-facts" }, pace(g.progress).join(" · ")),
    g.daemons.length && el("div", { class: "go-daemons big" }, g.daemons.map((d) => el("figure", {}, face(d, 64), el("figcaption", { class: "small" }, d.name)))),
    list("AT WORK AND WAITING", by((t) => !t.closed)), list("DONE", by((t) => t.closed)),
    !g.tickets.length && el("p", { class: "dim" }, `No ticket names ${g.id} yet. A channel gives one with tools/tickets.py goal T-n ${g.id}.`),
    v.mine && editor(g)].filter(Boolean));
  if (!$("go-goal").open) $("go-goal").showModal();
}

function draw() {
  const open = v.goals.filter((g) => !g.done), done = v.goals.filter((g) => g.done);
  $("go-lede").textContent = open.length ? `What the MANIFOLD is building for you, in your order. ${open.length} of ${v.most} open.`
    : v.mine ? "No goals yet. Write the first below." : "No goals yet.";
  $("go-list").replaceChildren(...open.map((g, i) => card(g, i, open.length)));
  $("go-done").hidden = !done.length;
  $("go-done").querySelector("summary").textContent = `DONE (${done.length})`;
  $("go-done-goals").replaceChildren(...done.map((g, i) => card(g, i, 0)));
  $("go-add").hidden = !v.mine || open.length >= v.most;
  $("go-refine").hidden = !v.mine;
  if ($("go-goal").open) { const g = v.goals.find((x) => x.id === $("go-goal").dataset.id); if (g) show(g); }
}

$("go-add").addEventListener("submit", (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  change({ do: "add", title: f.get("title"), why: f.get("why"), horizon: f.get("horizon") }).then(() => e.target.reset());
});
$("go-goal").addEventListener("close", () => delete $("go-goal").dataset.id);
window.addEventListener("click", (e) => { if (e.target === $("go-goal")) $("go-goal").close(); });

(async () => {
  try { v = await api("GET", "/api/goals"); $("go-page").hidden = false; draw(); }
  catch (e) { if (e.status === 401) location.href = "/"; else $("go-error").textContent = e.message; }
})();
