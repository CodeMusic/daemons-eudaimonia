// T-786: THE DIALS. Anyone signed in sees them; an admin turns one, with why if they like, and its last turns stand beneath it.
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

try {
  const me = await api("GET", "/api/me");
  if (!me.account || me.limited || me.account.host) location.replace(me.account ? "/dashboard" : "/");
  else {
    admin = me.account.admin;
    const { dials } = await api("GET", "/api/dials");
    $("dials").replaceChildren(...[...new Set(dials.map((d) => d.group))].map((g) =>
      el("section", {}, el("h2", {}, g), el("div", { class: "dial-grid" }, dials.filter((d) => d.group === g).map(row)))));
  }
} catch (e) { $("dials-error").textContent = e.message; }
