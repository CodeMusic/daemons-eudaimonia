// THE COMPANY (E-59): the admin sees how many Navigators there are, and renames the Fields and says what they work on
// (src/company.ts). Every word DRAFT.
import { $, api, el } from "./ui.js";
import { whoami } from "./app.js";

function field(f) {
  const li = el("li", { class: "row" });
  const show = () => li.replaceChildren(el("div", { class: "grow" }, el("b", {}, f.name), el("small", {}, f.about), el("small", {}, f.lanes.join(", "))),
    el("button", { "aria-label": `Change ${f.name}`, onclick: edit }, "CHANGE"));
  const edit = () => {
    const name = el("input", { maxlength: 40, "aria-label": "Its name" }), about = el("textarea", { rows: 2, maxlength: 400, "aria-label": "What it works on", placeholder: "What it works on" });
    const error = el("p", { class: "error", role: "alert", hidden: true });
    name.value = f.name; about.value = f.about;
    const form = el("form", { class: "grow field-form" }, name, about, error, el("div", { class: "actions" }, el("button", { type: "button", onclick: show }, "BACK"), el("button", { class: "primary" }, "SAVE")));
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        f = (await api("POST", "/api/company", { field: f.id, name: name.value, about: about.value })).fields.find((x) => x.id === f.id);
        show();
        document.dispatchEvent(new CustomEvent("fields"));   // HR draws them too
      } catch (x) { error.textContent = x.message; error.hidden = false; }
    });
    li.replaceChildren(form);
    name.focus();
  };
  show();
  return li;
}

/** E-88: the days and hours the daemons work, and FERMATA above them: kept on the site, and THE METRONOME wakes no lane outside them */
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
function workingHours(h) {
  const said = el("p", { class: "error", role: "alert" });
  const save = async (change, undo) => {
    said.textContent = "";
    try { h = (await api("POST", "/api/company", { hours: change })).hours; grey(); } catch (x) { undo?.(); said.textContent = x.message; }
  };
  const days = DAYS.map((d, i) => el("input", { type: "checkbox", checked: h.days[i], "aria-label": d,
    onchange: (e) => save({ days: days.map((b) => b.checked) }, () => { e.target.checked = !e.target.checked; }) }));
  const hourBox = (key, label, most = 23, what = "an hour") => {
    const box = el("input", { type: "text", inputmode: "numeric", maxlength: 2, size: 2, pattern: "\\d{1,2}", value: String(h[key]), "aria-label": label,
      onchange: () => {
        const v = box.value.trim();
        if (!/^\d{1,2}$/.test(v) || Number(v) > most) { said.textContent = `${label} is ${what}, 0 to ${most}.`; box.value = String(h[key]); return; }
        void save({ [key]: Number(v) }, () => { box.value = String(h[key]); });
      } });
    return box;
  };
  const start = hourBox("start", "Start of Day"), end = hourBox("end", "End of Day");
  const fermata = el("input", { type: "checkbox", checked: h.fermata, onchange: (e) => save({ fermata: e.target.checked }, () => { e.target.checked = !e.target.checked; }) });
  const rest = el("fieldset", { class: "working-hours" },
    el("legend", { class: "dim" }, "Working days"),
    el("div", { class: "choices" }, DAYS.map((d, i) => el("label", { class: "check" }, days[i], ` ${d}`))),
    el("p", {}, el("label", {}, "Start of Day ", start), "  ", el("label", {}, "End of Day ", end)),
    el("small", { class: "dim" }, "Hours 0 to 23, in roverbyteseer's own time. The same start and end is the whole day; a start after the end runs past midnight, and those small hours count as the day the work began."));
  const grey = () => { rest.disabled = h.fermata; };
  grey();
  return [el("h3", {}, "WORKING HOURS"),
    el("p", { class: "dim" }, "When THE METRONOME may wake a daemon. Kept on the site, for everyone."),
    el("label", { class: "check", title: "Keep working until all your tickets are done: ignores working days and hours." }, fermata, " ", el("b", {}, "FERMATA"),
      el("small", { class: "dim" }, "  Keep working until all your tickets are done: ignores working days and hours.")),
    rest,
    // the caps stand outside FERMATA's fieldset: it never lifts them
    el("p", {}, el("label", {}, "Usage cap ", hourBox("usageCap", "Usage cap", 99, "a percent"), " %"), "  ",
      el("label", {}, "Credit usage cap ", hourBox("creditCap", "Credit usage cap", 99, "a percent"), " %")),
    el("small", { class: "dim" }, "No daemon is woken once the plan's week, or its usage credits, is used this far. FERMATA does not lift these."),
    said];
}

async function openCompany() {
  const box = $("company-body");
  box.replaceChildren();
  $("company").showModal();
  try {
    const { navigator: nav, fields, hours } = await api("GET", "/api/company");
    const held = nav.holder ? (nav.holder.id === whoami()?.id ? `${nav.holder.name.toUpperCase()} (you)` : nav.holder.name.toUpperCase()) : "nobody yet";
    box.replaceChildren(
      el("h3", {}, "NAVIGATOR"),
      el("p", {}, "Held by ", el("b", {}, held)),
      el("div", { class: "choices" }, nav.scopes.map((s) => el("label", { class: "play-way" },
        el("input", { type: "radio", name: "navigator-scope", value: s.id, checked: s.id === nav.scope, disabled: !s.ready }),
        el("span", {}, el("b", {}, s.name), !s.ready && el("small", { class: "dim" }, "Later"))))),
      el("h3", {}, "FIELDS"),
      el("ul", { class: "accounts" }, fields.map(field)),
      ...(hours ? workingHours(hours) : []));
  } catch (e) { box.replaceChildren(el("p", { class: "error", role: "alert" }, e.message)); }
}
$("company-open").addEventListener("click", openCompany);
