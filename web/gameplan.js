// T-894: GAMEPLAN. Field by Field: what its TEMPO has room for, and each ticket with its votes and its card. Every word DRAFT.
import { $, api, day, el, plural } from "./ui.js";

let v = null, queue = Promise.resolve();
const say = (words, bad) => { $("gp-said").textContent = words; $("gp-said").classList.toggle("error", !!bad); };

function save(ticket, estimate) {
  say("Saving…");
  queue = queue.then(async () => {
    try { v = await api("POST", "/api/gameplan", { cycle: v.plan.cycle, ticket, estimate }); say("Saved."); }
    catch (e) { say(`Not saved: ${e.message}`, true); }
    draw();
    document.querySelector(`[name="card-${ticket}"]:checked`)?.focus();
  });
}

function ticket(t, ready) {
  const p = v.plan, votes = Object.entries(t.votes);
  const cards = el("div", { class: "re-place", role: "radiogroup", "aria-label": `${t.id}'s estimate` }, v.cards.map((c) =>
    el("label", { title: c === t.offered && "Voted" }, el("input", { type: "radio", name: `card-${t.id}`, value: c, checked: c === t.estimate, disabled: !!p.applied || !!t.in, onchange: () => save(t.id, c) }),
      el("span", {}, c, c === (t.own ?? t.offered) && " •"))));
  return el("div", { class: "re-row gp-row", "data-place": ready ? "cycle" : "" },
    cards,
    el("div", { class: "re-what" }, el("a", { href: `/dashboard#ticket=${t.id}` }, t.id), " ", t.title,
      el("div", { class: "dim small" }, t.in ? (t.in === "steps" ? "counted in its Waysteps" : `a Waystep, counted in ${t.in}`) : votes.length ? votes.map(([l, c]) => `${v.names?.[l] ?? l} ${c}`).join(" · ") : t.own ? `estimated ${t.own} before` : "no votes yet",
        t.pick && el("span", { class: "tag warn" }, "YOUR CARD"), t.pick && !p.applied && el("button", { class: "link", onclick: () => save(t.id, null) }, "Back to the vote"))),
    el("div", { class: "re-lane small" }, t.lane ?? "no channel"));
}

function field(f) {
  const its = v.plan.tickets.filter((t) => t.field === f.name), on = new Set(f.ready), waits = its.filter((t) => !t.held), held = its.filter((t) => t.held);
  const left = Math.max(0, Math.round((f.room - f.held) * 10) / 10);
  const said = `TEMPO ${f.tempo} ${f.by} a week · room for ${f.room} this cycle, ${f.held} already in hand: ${left ? `${left} free` : "full"}`;
  const ready = waits.filter((t) => on.has(t.id)), rest = waits.filter((t) => !on.has(t.id));
  return el("section", { class: "re-section" },
    el("div", { class: "re-head" }, el("h2", {}, f.name.toUpperCase()), el("span", { class: "dim small" }, said)),
    el("h3", {}, `READY FOR DEVELOPMENT (${ready.length})`),
    ready.length ? ready.map((t) => ticket(t, true)) : el("p", { class: "dim small" }, "Nothing new: it finishes what it has first."),
    !!rest.length && el("h3", {}, `STAYS IN THE CYCLE BACKLOG (${rest.length})`), rest.map((t) => ticket(t, false)),
    !!held.length && el("details", {}, el("summary", {}, `ALREADY IN HAND (${held.length})`), held.map((t) => ticket(t, false))));
}

function draw() {
  const p = v.plan;
  $("gp-cycle").replaceChildren(...v.cycles.map((c) => el("option", { value: c.cycle, selected: c.cycle === p.cycle }, `${c.long} · ${c.dates}`)));
  const bare = p.tickets.filter((t) => !t.estimate && !t.in).length, when = new Date(p.deadline).toLocaleString(undefined, { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" });
  $("gp-lede").textContent = p.applied ? `These estimates went into PRAXIS ${day(p.applied)}. Change one on its ticket's page now.`
    : `The daemons' votes. Change any card before ${when}; what you leave alone stands.${bare ? ` ${plural(bare, "ticket")} still to be voted on.` : ""}`;
  const open = new Set([...document.querySelectorAll("#gp-fields details[open]")].map((d) => d.dataset.field));
  $("gp-fields").replaceChildren(...p.fields.map((f) => { const s = field(f), d = s.querySelector("details"); if (d) { d.dataset.field = f.name; d.open = open.has(f.name); } return s; }));
}

async function load(cycle) {
  try {
    await queue;
    v = await api("GET", `/api/gameplan${cycle ? `?cycle=${encodeURIComponent(cycle)}` : ""}`);
    $("gp-error").textContent = v.plan ? "" : "No GAMEPLAN has been held yet. The first is for R2C2F, the cycle from 4 January 2027: the daemons vote from the Thursday before it.";
    $("gp-page").hidden = !v.plan;
    if (v.plan) draw();
  } catch (e) {
    $("gp-page").hidden = true;
    $("gp-error").textContent = e.status === 401 ? "Sign in as an admin first, on THE DASHBOARD." : e.message;
  }
}
$("gp-cycle").addEventListener("change", (ev) => load(ev.target.value));
await load();
