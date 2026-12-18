// T-893: how a ticket ends, on its page. An open one is Done, a Duplicate or Cancelled; a Done one says how its testing stands,
// and is opened again when QA finds it wrong. An admin changes it; anyone else reads the status above. Every word DRAFT.
import { api, el } from "./ui.js";

const ENDS = {
  Done: ["DONE", "Finished and merged.", "A last word, if there is one", false],
  Duplicate: ["DUPLICATE", "Another ticket has the same work. The two are related.", "Why, if it needs saying", false],
  Cancelled: ["CANCELLED", "The work is no longer needed.", "Why it is no longer needed", true],
  "Re-Open": ["RE-OPEN", "It was Done, and testing found it wrong. It goes back to its channel, in the cycle running now.", "What is wrong with it", true],
};

/** a ticket's ending, as a box; `moved` is called after a change */
export function stateBox(t, moved) {
  if (!t.canState || (t.final && !t.done)) return null;
  const err = el("p", { class: "error", role: "alert" }), form = el("div", {});
  const send = async (what, body, at) => {
    err.textContent = ""; at.disabled = true;
    try { await api("POST", `/api/ticket/${encodeURIComponent(t.id)}/${what}`, body); moved(); } catch (e) { err.textContent = e.message; at.disabled = false; }
  };
  const ask = (state) => {
    const [name, about, why, must] = ENDS[state];
    const of = state === "Duplicate" ? el("input", { name: "of", required: true, pattern: "[TCEBtceb]-[0-9]+", placeholder: "T-540", size: 10 }) : null;
    const words = el("textarea", { name: "why", rows: 2, maxlength: 1000, required: must });
    const go = el("button", { class: "primary" }, name);
    const f = el("form", { class: "ending" }, el("p", { class: "small" }, about), of && el("label", {}, "The ticket it repeats ", of), el("label", {}, why, words),
      el("div", { class: "actions" }, el("button", { type: "button", onclick: () => form.replaceChildren() }, "NOT NOW"), go));
    f.addEventListener("submit", (e) => { e.preventDefault(); void send("state", { state, why: words.value, of: of?.value }, go); });
    form.replaceChildren(f);
    (of ?? words).focus();
  };
  const now = t.fields.find((f) => f.name === "Testing")?.value ?? "";
  const testing = t.done && el("label", {}, "Testing ", el("select", { onchange: (e) => send("testing", { testing: e.target.value }, e.target) },
    el("option", { value: "", selected: !now }, "not said yet"), t.tests.map((x) => el("option", { value: x, selected: x === now }, x))));
  // T-896: a change only the user merges
  const mine = !t.done && (t.fields.find((f) => f.name === "Needs approval")?.value
    ? el("button", { type: "button", class: "chip", title: "It may be merged without you again", onclick: (e) => send("approval", { approval: "" }, e.target) }, "LET OTHERS MERGE IT")
    : el("button", { type: "button", class: "chip", title: "Whatever is approved, it waits for you to merge it", onclick: () => askOnly() }, "ONLY I MERGE IT"));
  const askOnly = () => {
    const why = el("input", { required: true, minlength: 3, maxlength: 200 }), go = el("button", { class: "primary" }, "ONLY I MERGE IT");
    const f = el("form", { class: "ending" }, el("label", {}, "Why it needs you ", why), el("div", { class: "actions" }, el("button", { type: "button", onclick: () => form.replaceChildren() }, "NOT NOW"), go));
    f.addEventListener("submit", (e) => { e.preventDefault(); void send("approval", { approval: why.value }, go); });
    form.replaceChildren(f);
    why.focus();
  };
  const points = t.fields.find((f) => f.name === "Estimate")?.value ?? "";   // T-894
  const size = !t.done && el("label", {}, "Estimate ", el("select", { onchange: (e) => send("estimate", { estimate: e.target.value }, e.target) },
    el("option", { value: "", selected: !points }, "none yet"), t.sizes.map((x) => el("option", { value: x, selected: x === points }, x))));
  const ends = t.done ? ["Re-Open", "Duplicate"] : ["Done", "Duplicate", "Cancelled"];
  return el("div", {}, el("div", { class: "controls" }, testing, size, mine && el("span", { class: "ends" }, mine), el("span", { class: "ends" }, t.done ? null : el("span", { class: "dim small" }, "End it: "),
    ends.map((s) => el("button", { type: "button", class: "chip", title: ENDS[s][1], onclick: () => ask(s) }, ENDS[s][0])))), form, err);
}
