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
// each field's tooltip (the user, 2026-12-09), said as hours.ts and DAEMONS' tools/metronome.py behave. DRAFT
const TIP = {
  fermata: "Keep working until all your tickets are done. Ignores working days and hours, but never the usage caps or the CPU throttle.",
  days: "Days the metronome may wake lanes. Unchecked days are rest days. Hours past midnight count as the day the work began.",
  start: "Hour (0 to 23, roverbyteseer's local time) from which lanes may be woken. The same start and end is the whole day.",
  end: "Hour (0 to 23) from which no new lane is woken. A lane already running finishes its ticket. If it is before the start, the day runs past midnight.",
  usageCap: "When your Claude plan's weekly usage reaches this percent, the metronome stops waking lanes until usage drops or resets.",
  creditCap: "The same stop, for your usage credits beyond the plan: the percent of this month's credit limit spent. Checked only while usage credits are turned on.",
};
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
    el("legend", { class: "dim", title: TIP.days }, "Working days"),
    el("div", { class: "choices" }, DAYS.map((d, i) => el("label", { class: "check", title: TIP.days }, days[i], ` ${d}`))),
    el("p", {}, el("label", { title: TIP.start }, "Start of Day ", start), "  ", el("label", { title: TIP.end }, "End of Day ", end)),
    el("small", { class: "dim" }, "Hours 0 to 23, in roverbyteseer's own time. The same start and end is the whole day; a start after the end runs past midnight, and those small hours count as the day the work began."));
  const grey = () => { rest.disabled = h.fermata; };
  grey();
  return [el("h3", {}, "WORKING HOURS"),
    el("p", { class: "dim" }, "When THE METRONOME may wake a daemon. Kept on the site, for everyone."),
    el("label", { class: "check", title: TIP.fermata }, fermata, " ", el("b", {}, "FERMATA"),
      el("small", { class: "dim" }, "  Keep working until all your tickets are done. Ignores working days and hours, never the caps.")),
    rest,
    // the caps stand outside FERMATA's fieldset: it never lifts them
    el("p", {}, el("label", { title: TIP.usageCap }, "Usage cap ", hourBox("usageCap", "Usage cap", 99, "a percent"), " %"), "  ",
      el("label", { title: TIP.creditCap }, "Credit usage cap ", hourBox("creditCap", "Credit usage cap", 99, "a percent"), " %")),
    el("small", { class: "dim" }, "No daemon is woken once the plan's week, or its usage credits, is used this far. FERMATA does not lift these."),
    said];
}

async function openCompany() {
  const box = $("company-body");
  box.replaceChildren();
  $("company").showModal();
  try {
    const { navigator: nav, fields, hours, reporting } = await api("GET", "/api/company");
    const held = nav.holder ? (nav.holder.id === whoami()?.id ? `${nav.holder.name.toUpperCase()} (you)` : nav.holder.name.toUpperCase()) : "nobody yet";
    box.replaceChildren(
      el("h3", {}, "NAVIGATOR"),
      el("p", {}, "Held by ", el("b", {}, held)),
      el("div", { class: "choices" }, nav.scopes.map((s) => el("label", { class: "play-way" },
        el("input", { type: "radio", name: "navigator-scope", value: s.id, checked: s.id === nav.scope, disabled: !s.ready }),
        el("span", {}, el("b", {}, s.name), !s.ready && el("small", { class: "dim" }, "Later"))))),
      el("h3", {}, "FIELDS"),
      el("ul", { class: "accounts" }, fields.map(field)),
      ...(reporting ? reportingLines(reporting) : []),
      ...(hours ? workingHours(hours) : []));
  } catch (e) { box.replaceChildren(el("p", { class: "error", role: "alert" }, e.message)); }
}
$("company-open").addEventListener("click", openCompany);

// E-95: who the engineers report to, for the 1:1s: their Field's Resolution Conductor, or the Navigator. DRAFT
const WHO = (m) => (m === "navigator" ? "the Navigator" : m === "ceo" ? "the CEO" : m === "cadence" ? "the Cadence Conductor" : `the ${m} lane`);
function reportingLines(r) {
  const said = el("p", { class: "error", role: "alert" }), list = el("ul", { class: "small" });
  const draw = (v) => list.replaceChildren(...v.lines.map((l) => el("li", {}, `${l.report === "cadence" ? "The Cadence Conductor" : `The ${l.report} lane`} reports to ${WHO(l.manager)}`)));
  draw(r);
  return [el("h3", {}, "REPORTING"),
    el("p", { class: "dim" }, "Who each daemon meets for its 1:1, every other week. A Field with no Resolution Conductor reports to the Navigator."),
    el("div", { class: "choices" }, [["conductor", "Engineers report to their Field's Resolution Conductor"], ["navigator", "Engineers report to the Navigator"]].map(([v, t]) =>
      el("label", { class: "play-way" }, el("input", { type: "radio", name: "reporting", value: v, checked: r.engineers === v,
        onchange: async () => { said.textContent = ""; try { draw((await api("POST", "/api/company", { reporting: v })).reporting); } catch (x) { said.textContent = x.message; } } }),
        el("span", {}, el("b", {}, t)))) ),
    list, said];
}
