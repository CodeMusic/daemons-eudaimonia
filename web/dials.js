// T-786: THE DIALS. Anyone signed in sees them; an admin turns one, with why if they like, and its last turns stand beneath it.
// E-87: and COMMANDS, a tab an admin who is a person sees: each command a button, its last run and what it printed beneath it.
import { $, ago, api, el } from "./ui.js";

const WHEN = { cycle: "from the next cycle", revolution: "from the next Revolution", year: "from its next spare cycle" };
const words = (d, v) => (d.kind === "choice" ? d.choices.find(([k]) => k === v)?.[1] ?? v : `${v}${d.unit ?? ""}`);
let admin = false;

function control(d) {
  const id = `dial-${d.id}`;
  if (d.kind === "choice") return el("select", { id }, d.choices.map(([k, t]) => el("option", { value: k, selected: k === d.value }, t)));
  if (d.kind === "number") return el("input", { id, type: "number", min: String(d.min), max: String(d.max), value: String(d.value), required: true });
  return el("span", {}, el("input", { id, value: d.value, list: `${id}-list`, spellcheck: "false", required: true }),
    el("datalist", { id: `${id}-list` }, (d.examples ?? []).map((x) => el("option", { value: x }))));
}

function row(d) {
  const err = el("p", { class: "error", role: "alert" }), input = control(d), why = el("input", { placeholder: "Why? (if you like)", maxlength: "300", "aria-label": `Why turn: ${d.name}` });
  const field = input.matches("select, input") ? input : input.querySelector("input");
  const act = el("div", { class: "dial-why", hidden: true }, why, el("button", { class: "primary" }, "TURN"));
  field.addEventListener("input", () => { act.hidden = String(field.value) === String(d.value); });
  const form = el("form", { class: "panel dial", onsubmit: async (ev) => {
    ev.preventDefault();
    const b = act.querySelector("button");
    b.disabled = true; err.textContent = "";
    try {
      const { dials } = await api("POST", "/api/dials", { dial: d.id, to: d.kind === "number" ? Number(field.value) : field.value, why: why.value });
      const fresh = row(dials.find((x) => x.id === d.id));
      form.replaceWith(fresh);   // this one alone: the rest may be half turned
      fresh.querySelector("select, input")?.focus();
    } catch (e) { err.textContent = e.message; b.disabled = false; }
  } },
    el("label", { for: `dial-${d.id}` }, d.name), d.line && el("p", { class: "dim small" }, d.line),
    admin ? input : el("p", {}, el("b", {}, words(d, d.value))), act, err,
    el("p", { class: "dim small" }, `Starts at: ${words(d, d.start)}. ${d.wired ? `A turn takes hold ${WHEN[d.when]}.` : "Kept, but nothing reads it yet."}`),
    d.turns.length > 0 && el("details", {}, el("summary", { class: "small" }, `Turned ${ago(d.turns[0].at)}`),
      el("ul", { class: "small" }, d.turns.map((t) => el("li", {}, `${words(d, t.from)} to ${words(d, t.to)}, ${t.by}, ${ago(t.at)}${t.why ? `: ${t.why}` : ""}`)))));
  return form;
}

// E-87: COMMANDS
let commandsAt = null, polling = null;
const STATE = { running: "running…", done: "done", failed: "failed" };
function command(c, runs) {
  const last = runs.find((r) => r.command === c.id), err = el("p", { class: "error", role: "alert" });
  const pick = c.choice && el("select", { "aria-label": `${c.said}: ${c.choice.said}` }, c.choice.choices.map(([v, t]) => el("option", { value: v }, t)));
  const go = el("button", { class: c.danger ? "danger" : "primary", disabled: last?.state === "running" }, "RUN");
  go.addEventListener("click", async () => {
    const what = pick ? `${c.said}: ${pick.selectedOptions[0].textContent}` : c.said;
    if (c.danger && !confirm(`${what}?`)) return;
    go.disabled = true; err.textContent = "";
    try { draw(await api("POST", "/api/commands", { command: c.id, arg: pick?.value })); }
    catch (e) { err.textContent = e.message; go.disabled = false; }
  });
  return el("div", { class: "panel command" }, el("p", {}, c.said), el("div", { class: "row" }, pick, go), err,
    last && el("p", { class: "small dim" }, el("span", { class: `run-state ${last.state}` }, STATE[last.state]),
      ` · ${last.by}, ${ago(last.asked)}${last.arg ? ` · ${c.choice?.choices.find(([v]) => v === last.arg)?.[1] ?? last.arg}` : ""}${last.exit != null && last.exit !== 0 ? ` · exit ${last.exit}` : ""}`),
    last && (last.output.trim() || last.state !== "running") && el("pre", {}, last.output.trim() || "(it printed nothing)"));
}
function draw({ commands, runs }) {
  commandsAt = { commands, runs };
  $("commands").replaceChildren(...[...new Set(commands.map((c) => c.group))].map((g) =>
    el("section", {}, el("h2", {}, g), el("div", { class: "dial-grid" }, commands.filter((c) => c.group === g).map((c) => command(c, runs))))));
  clearTimeout(polling);
  if (runs.some((r) => r.state === "running")) polling = setTimeout(async () => { try { draw(await api("GET", "/api/commands")); } catch {} }, 2000);
}
function show(tab) {
  for (const b of document.querySelectorAll("#dials-tabs .tab")) { const on = b.dataset.tab === tab; b.classList.toggle("on", on); b.setAttribute("aria-selected", String(on)); }
  $("tab-dials").hidden = tab !== "dials"; $("tab-commands").hidden = tab !== "commands";
  if (tab === "commands" && !commandsAt) api("GET", "/api/commands").then(draw, (e) => { $("dials-error").textContent = e.message; });
}

try {
  const me = await api("GET", "/api/me");
  if (!me.account || me.limited || me.account.host) location.replace(me.account ? "/dashboard" : "/");
  else {
    admin = me.account.admin;
    if (admin && me.account.kind === "person") {
      $("dials-tabs").hidden = false;
      for (const b of document.querySelectorAll("#dials-tabs .tab")) b.addEventListener("click", () => { history.replaceState(null, "", b.dataset.tab === "commands" ? "#commands" : location.pathname); show(b.dataset.tab); });
      if (location.hash === "#commands") show("commands");
    }
    const { dials } = await api("GET", "/api/dials");
    $("dials").replaceChildren(...[...new Set(dials.map((d) => d.group))].map((g) =>
      el("section", {}, el("h2", {}, g), el("div", { class: "dial-grid" }, dials.filter((d) => d.group === g).map(row)))));
    api("GET", "/api/latent").then(latent, () => {});
  }
} catch (e) { $("dials-error").textContent = e.message; }

/** E-102: LATENT cycles in credit, and CALL THE NEXT CYCLE LATENT (an admin), spending one */
function latent(v) {
  const why = el("input", { type: "text", maxlength: "300", placeholder: "why (for the channels, optional)", "aria-label": "Why" });
  const said = el("small", { class: "dim", role: "status" });
  const box = el("section", { id: "latent" }, el("h2", {}, "LATENT"),
    el("p", {}, `${v.credit} in credit. `, v.called ? el("b", {}, `The next cycle is LATENT: called by ${v.called.by}.`) : `The next is planned for ${v.next}, then ${v.planned[1] ?? "the year after"}.`),
    el("p", { class: "dim small" }, "A LATENT cycle is the daemons' own: they bring their ideas, as OFFERINGS, to 💡ThinkUp, and you rule on each. Calling one spends a credit and takes the next planned one off. Where the Revolutions move to make room is THE DIALS' rule."),
    admin && !v.called && v.credit > 0 ? el("div", { class: "ask-hand" }, why, el("button", { class: "chip", onclick: async () => {
      try { box.replaceWith(latent(await api("POST", "/api/latent/call", { why: why.value }))); } catch (e) { said.textContent = e.message; }
    } }, "CALL THE NEXT CYCLE LATENT"), said) : "");
  if (!document.getElementById("latent")) $("dials").append(box);
  return box;
}
