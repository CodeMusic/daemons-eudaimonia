// THE FARM (E-144; FARMERY until E-156): the farm and its colours, and you. The colours are tried on the page as they are chosen, and put back
// when the page is left without SAVE. DRAFT
import { character } from "./company_character.js";
import { logo } from "./company_mark.js";
import { api, el } from "./ui.js";

const FIRST = { accent: "#e9c46a", ok: "#81b29a", bad: "#e07a5f" }, SAID = { accent: "Accent", ok: "Good", bad: "Trouble" };
const wear = (k, v) => document.documentElement.style.setProperty(`--${k}`, v);
let saved = null;   // what this page has kept since it opened: /farm.css was read before that
/** the page is left: what was only tried on comes off */
export function left() { for (const k of Object.keys(FIRST)) if (saved) wear(k, saved[k]); else document.documentElement.style.removeProperty(`--${k}`); }

export function draw(c) {
  const { farm, you } = c.v;
  if (!farm) return [el("p", { class: "cs-dim" }, "This site keeps no farm.")];
  const text = (value, most, hint = "") => el("input", { maxlength: most, value: value ?? "", placeholder: hint });
  const name = text(farm.name, 40, "It has none yet"), about = el("textarea", { rows: 3, maxlength: 400 }, farm.about), place = text(farm.place, 60, "A town, or nothing"), since = text(farm.since, 20, "A year, or nothing");
  const colours = Object.fromEntries(Object.keys(FIRST).map((k) => [k, el("input", { type: "color", value: farm.colours[k], oninput: (e) => wear(k, e.target.value) })]));
  const first = text(you.first, 40), last = text(you.last, 40), called = text(you.name, 32);
  return [c.form(async () => {
    await c.post({ farm: { name: name.value, about: about.value, place: place.value, since: since.value, colours: Object.fromEntries(Object.entries(colours).map(([k, i]) => [k, i.value])) } });
    saved = { ...c.v.farm.colours };
    if (first.value.trim() !== you.first || last.value.trim() !== you.last) await api("POST", "/api/names", { first: first.value, last: last.value });
    const n = called.value.trim().toLowerCase();
    if (n !== you.name) await api("POST", "/api/alias", { alias: !n || n === you.login ? null : n });
    await c.read(); document.dispatchEvent(new CustomEvent("me"));   // the bar says who is here
  }, el("div", { class: "cs-two" },
    el("section", {}, el("h3", {}, "THE FARM"), el("label", {}, "Its name", name), el("label", {}, "What it is for", about),
      el("div", { class: "cs-pair" }, el("label", {}, "Where it is", place), el("label", {}, "Since", since)),
      el("h3", {}, "ITS COLOURS"),
      el("div", { class: "cs-colours" }, Object.entries(colours).map(([k, i]) => el("label", {}, SAID[k], i)),
        el("button", { type: "button", onclick: () => { for (const [k, i] of Object.entries(colours)) { i.value = FIRST[k]; wear(k, FIRST[k]); } c.changed(); } }, "AS THEY WERE")),
      el("p", { class: "cs-dim" }, "They change the whole site, for everyone. One that would be hard to read is not kept."), logo(c)),
    el("section", {}, el("h3", {}, "YOU"), el("div", { class: "cs-pair" }, el("label", {}, "First name", first), el("label", {}, "Last name", last)),
      el("p", { class: "cs-dim" }, "Only you and the admins see these two."),
      el("label", {}, "User name", called), el("p", { class: "cs-dim" }, `The one people see. You can always sign in as ${you.login} too.`),
      el("p", {}, "Your role: ", el("b", {}, you.role)), character())))];
}
