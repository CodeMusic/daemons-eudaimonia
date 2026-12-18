// E-129: FRM REFINEMENT. Every waiting ticket, lane by lane, with the place proposed for it; an admin's pick is saved as it is made.
// E-130: one REFINEMENT a band, where the proposal says its bands: a tab each, with its own counts and its own I'M DONE.
import { $, api, day, el, plural } from "./ui.js";
import { backlogs } from "./backlogs.js";   // E-135

const PLACES = [["cycle", "THIS CYCLE"], ["revolution", "REVOLUTION"], ["later", "LATER"]];
const MARKS = { priority: "PRIORITY", decided: "DECIDED", built: "BUILT, TO CHECK", bug: "BUG", user: "WAITS ON YOU", broad: "BROAD", hermes: "HERMES'S" };
let v = null, view = "proposed", lanes = [], band = null, queue = Promise.resolve();
const rows = new Map();   // a ticket's id -> { t, row, paint }

const now = (t) => ({ place: v.picks[t.id]?.place ?? t.place, lane: v.picks[t.id]?.lane ?? t.lane });
const changed = (t) => { const n = now(t); return n.place !== t.place || n.lane !== t.lane; };
/** the band a lane's tickets are refined in; a lane no band has is in the first. None where the proposal has no bands. */
const bandOf = (lane) => v.proposal.bands?.find((b) => b.lanes.includes(lane)) ?? v.proposal.bands?.[0] ?? null;
const ours = (lane) => !band || bandOf(lane)?.id === band.id;
const tickets = () => v.proposal.tickets.filter((t) => ours(t.lane));
const done = (b = band) => (b ? !!v.bands?.includes(b.id) : v.done);
const say = (words, bad) => { $("re-said").textContent = words; $("re-said").classList.toggle("error", !!bad); };

/** one change at a time, in the order they were made; one that fails puts the page back as the site has it */
function save(body) {
  say("Saving…");
  queue = queue.then(async () => {
    try {
      const k = await api("POST", "/api/refinement", { cycle: v.proposal.cycle, ...body });
      v.done = k.done; v.bands = k.bands; v.applied = k.applied;
      say("Saved.");
    } catch (e) {
      const fresh = await api("GET", `/api/refinement?cycle=${v.proposal.cycle}`).catch(() => null);
      if (fresh) { v = { ...v, picks: fresh.picks, done: fresh.done, bands: fresh.bands, applied: fresh.applied }; paint(); }
      say(`Not saved: ${e.message}`, true);
    }
    tabs(); bar(); void lists.count();
  });
  return queue;
}

function choose(t, part) {
  const n = { ...now(t), ...part };
  if (n.place === t.place && n.lane === t.lane) delete v.picks[t.id]; else v.picks[t.id] = n;
  rows.get(t.id).paint(); bar();
  save({ ticket: t.id, place: n.place, lane: n.lane });
}

function ticket(t) {
  const radios = PLACES.map(([place, name]) => el("input", { type: "radio", name: `place-${t.id}`, value: place, onchange: () => choose(t, { place }) }));
  const lane = el("select", { "aria-label": `${t.id}'s channel`, onchange: (ev) => choose(t, { lane: ev.target.value }) },
    !t.lane && el("option", { value: "" }, "no channel"), lanes.map((l) => el("option", { value: l }, l)));
  const yours = el("span", { class: "tag warn" }, "YOUR PICK");
  const row = el("div", { class: "re-row" },
    el("div", { class: "re-place", role: "radiogroup", "aria-label": `Where ${t.id} goes` },
      PLACES.map(([place, name], i) => el("label", { title: place === t.place && "Proposed" }, radios[i], el("span", {}, name, place === t.place && " •")))),
    el("div", { class: "re-what" }, el("a", { href: `/dashboard#ticket=${t.id}` }, t.id), " ", t.title,
      el("div", { class: "dim small" }, `asked ${day(t.from + "T12:00:00")}`, (t.marks ?? []).map((m) => el("span", { class: "tag" }, MARKS[m] ?? m.toUpperCase())), t.blocked && el("span", { class: "tag off" }, "BLOCKED"), yours)),
    el("div", { class: "re-lane" }, lane, t.suggested && el("small", { class: "dim" }, "suggested")));
  const paint = () => {
    const n = now(t);
    radios.forEach((r) => { r.checked = r.value === n.place; r.disabled = !!v.applied; });
    lane.value = n.lane ?? ""; lane.disabled = !!v.applied;
    row.dataset.place = n.place; yours.hidden = !changed(t);
  };
  rows.set(t.id, { t, row, paint });
  paint();
  return row;
}

function filter() {
  const words = $("re-search").value.trim().toLowerCase(), only = $("re-lane").value;
  for (const s of document.querySelectorAll(".re-section")) {
    let any = false;
    for (const t of tickets()) {
      if ((t.lane ?? "") !== s.dataset.lane) continue;
      const on = (view === "all" || (view === "mine" ? changed(t) : t.place !== "later" || now(t).place !== "later" || changed(t)))
        && (!words || `${t.id} ${t.title} ${(t.marks ?? []).map((m) => MARKS[m] ?? m).join(" ")}`.toLowerCase().includes(words));
      rows.get(t.id).row.hidden = !on; any ||= on;
    }
    s.hidden = (only && only !== s.dataset.lane) || (!any && (view !== "proposed" || !!words));
    s.querySelector(".re-none").hidden = any;
  }
}

function bar() {
  const at = { cycle: 0, revolution: 0, later: 0 }; let mine = 0;
  for (const t of tickets()) { at[now(t).place]++; if (changed(t)) mine++; }
  const carried = v.proposal.lanes.filter((l) => ours(l.lane)).reduce((n, l) => n + (l.carry?.length ?? 0), 0);
  $("re-counts").replaceChildren(...[["cycle", at.cycle, "this cycle"], ["", carried, "carried over"], ["revolution", at.revolution, "for the Revolution"], ["", mine, "changed by you"]]
    .map(([place, n, words]) => el("span", { "data-place": place }, el("b", {}, n), ` ${words}`)));
  $("re-done").textContent = v.applied ? "APPLIED" : done() ? "DONE ✓ (REOPEN)" : "I'M DONE";
  $("re-done").disabled = !!v.applied;
  $("re-done").classList.toggle("primary", !done() && !v.applied);
}
/** a tab a band: how many tickets it has, and a tick once it is done */
function tabs() {
  const all = v.proposal.bands ?? [];
  $("re-bands").hidden = !all.length;
  $("re-bands").replaceChildren(...all.map((b) => el("button", { class: `tab${b.id === band?.id ? " on" : ""}`, role: "tab", "data-band": b.id, "aria-selected": String(b.id === band?.id) },
    `${b.name.toUpperCase()} ${v.proposal.tickets.filter((t) => bandOf(t.lane)?.id === b.id).length}${done(b) ? " ✓" : ""}`)));
  $("re-title").textContent = document.title = `${band ? band.name.toUpperCase() : "FRM"} REFINEMENT`;
}
const paint = () => { for (const r of rows.values()) r.paint(); bar(); filter(); };

function section(name, info) {
  const mine = v.proposal.tickets.filter((t) => (t.lane ?? "") === name);
  return el("section", { class: "re-section", "data-lane": name },
    el("div", { class: "re-head" }, el("h2", {}, (name || "no channel").toUpperCase()),
      info && el("span", { class: "dim small" }, `${info.pace ? `closes about ${info.pace} a week` : "nothing closed yet"} · proposed ${info.cycle} this cycle, ${info.revolution} for the Revolution · ${info.backlog} waiting`),
      !v.applied && el("button", { class: "link", onclick: () => {
        const n = mine.filter(changed).length;
        if (!n || !confirm(`Put ${plural(n, "pick")} in ${name || "no channel"} back to the proposal?`)) return;
        for (const t of mine) delete v.picks[t.id];
        paint(); save({ reset: name || null });
      } }, "Back to the proposal")),
    !!info?.carry?.length && el("details", { class: "dim small" }, el("summary", {}, `Carries ${info.carry.length} from ${v.proposal.previous} if unfinished`),
      el("ul", {}, info.carry.map((c) => el("li", {}, el("a", { href: `/dashboard#ticket=${c.id}` }, c.id), ` ${c.title} (${c.status})`)))),
    mine.map(ticket),
    el("p", { class: "dim small re-none", hidden: true }, "Nothing proposed here. Choose ALL to see this channel's whole backlog."));
}

function draw() {
  const p = v.proposal, when = new Date(p.deadline).toLocaleString(undefined, { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" });
  rows.clear();
  band = p.bands?.find((b) => `#${b.id}` === location.hash) ?? p.bands?.[0] ?? null;
  tabs();
  $("re-cycle").replaceChildren(...v.cycles.map((c) => el("option", { value: c.cycle, selected: c.cycle === p.cycle }, `${c.long} · ${c.dates}`)));
  $("re-lede").textContent = v.applied ? `These picks went into PRAXIS ${day(v.applied)}. Move a ticket on its own page now.`
    : new Date(p.deadline) < new Date() && p.cycle !== v.cycles[0].cycle ? "An older cycle's proposal, to read."
    : `Pick where each ticket goes. A row you don't touch keeps the proposal, marked with a dot, and the picks go in on ${when}.`;
  $("re-pace").textContent = `Each channel's pace is what it closed a week since ${day(p.paceFrom + "T12:00:00")}. Half of it, over the cycle's ${plural(p.cycleWeeks ?? 1, "week")}, comes in as new tickets: at least 1, at most ${p.cycleMost}. The other half is left for what it has in hand. As many again are proposed for the Revolution.`;
  const of = new Map(p.lanes.map((l) => [l.lane, l]));
  lanes = [...new Set([...p.lanes.map((l) => l.lane), ...v.lanes])].filter(Boolean);
  const names = [...p.lanes.map((l) => l.lane).filter(ours), ...(tickets().some((t) => !t.lane) ? [""] : [])];
  $("re-lane").replaceChildren(el("option", { value: "" }, "Every channel"), ...names.filter(Boolean).map((l) => el("option", { value: l }, l)));
  $("re-lanes").replaceChildren(...names.map((n) => section(n, of.get(n))));
  $("re-foot").textContent = `Proposed ${new Date(p.made).toLocaleString()} by the ops channel from PRAXIS: ${plural(p.tickets.length, "ticket")}, ${p.unlaned} with a suggested channel.`;
  const n = tickets().filter(changed).length;
  say(n ? `${plural(n, "pick")} saved.` : "Nothing changed yet: the proposal stands.");
  bar(); filter();
}

async function load(cycle) {
  try {
    await queue;
    v = await api("GET", `/api/refinement${cycle ? `?cycle=${encodeURIComponent(cycle)}` : ""}`);
    $("re-error").textContent = v.proposal ? "" : "Nothing is proposed yet.";
    $("re-page").hidden = !v.proposal;
    if (v.proposal) draw();
    $("re-backlogs").hidden = false;
    void lists.count();
  } catch (e) {
    $("re-page").hidden = true;
    $("re-error").textContent = e.status === 401 ? "Sign in as an admin first, on THE DASHBOARD." : e.message;
  }
}
$("re-cycle").addEventListener("change", (ev) => load(ev.target.value));
$("re-lane").addEventListener("change", filter);
$("re-search").addEventListener("input", filter);
$("re-views").addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-view]"); if (!b) return;
  view = b.dataset.view;
  for (const x of $("re-views").children) x.setAttribute("aria-pressed", String(x === b));
  filter();
});
$("re-done").addEventListener("click", () => save({ done: !done(), ...(band ? { band: band.id } : {}) }));
$("re-bands").addEventListener("click", (ev) => { const b = ev.target.closest("[data-band]"); if (b) location.hash = b.dataset.band; });
addEventListener("hashchange", () => { if (v?.proposal) draw(); });
const lists = backlogs({ cycle: () => v?.proposal?.cycle, saved: () => queue, moved: async () => {
  if (!v?.proposal) return;
  const fresh = await api("GET", `/api/refinement?cycle=${v.proposal.cycle}`);
  v = { ...v, picks: fresh.picks }; paint();
} });
await load();
