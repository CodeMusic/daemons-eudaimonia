// THE COMPANY (E-59), a stub: the admin sees how many Navigators there are and which Fields, and changes neither yet
// (src/company.ts). Every word DRAFT.
import { $, api, el } from "./ui.js";
import { whoami } from "./app.js";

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
      el("ul", { class: "accounts" }, fields.map((f) => el("li", { class: "row" },
        el("div", { class: "grow" }, el("b", {}, f.name), el("small", {}, f.about), el("small", {}, f.lanes.join(", ")))))));
  } catch (e) { box.replaceChildren(el("p", { class: "error", role: "alert" }, e.message)); }
}
$("company-open").addEventListener("click", openCompany);
