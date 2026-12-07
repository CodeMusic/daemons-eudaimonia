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

async function openCompany() {
  const box = $("company-body");
  box.replaceChildren();
  $("company").showModal();
  try {
    const { navigator: nav, fields } = await api("GET", "/api/company");
    const held = nav.holder ? (nav.holder.id === whoami()?.id ? `${nav.holder.name.toUpperCase()} (you)` : nav.holder.name.toUpperCase()) : "nobody yet";
    box.replaceChildren(
      el("h3", {}, "NAVIGATOR"),
      el("p", {}, "Held by ", el("b", {}, held)),
      el("div", { class: "choices" }, nav.scopes.map((s) => el("label", { class: "play-way" },
        el("input", { type: "radio", name: "navigator-scope", value: s.id, checked: s.id === nav.scope, disabled: !s.ready }),
        el("span", {}, el("b", {}, s.name), !s.ready && el("small", { class: "dim" }, "Later"))))),
      el("h3", {}, "FIELDS"),
      el("ul", { class: "accounts" }, fields.map(field)));
  } catch (e) { box.replaceChildren(el("p", { class: "error", role: "alert" }, e.message)); }
}
$("company-open").addEventListener("click", openCompany);
