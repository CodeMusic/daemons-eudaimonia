// HARNESSES (E-121; its own tab since E-143): what can work a channel. Only Claude is woken today; the others can be kept
// and chosen, and say so. DRAFT
import { el } from "./ui.js";
import { sure } from "./ask.js";

let editing = null;
export function draw(c) {
  const org = c.v.org;
  if (!org) return [el("p", { class: "cs-dim" }, "This site keeps no company.")];
  const edit = (id) => { editing = id; c.draw(); };
  const form = (p) => {
    const name = el("input", { maxlength: 40, value: p?.name ?? "" }), url = el("input", { type: "url", maxlength: 200, placeholder: "https://.../v1", value: p?.url ?? "" }), model = el("input", { maxlength: 100, value: p?.model ?? "" });
    return el("form", { class: "cs-box", onsubmit: async (ev) => { ev.preventDefault(); if (await c.run(() => c.post({ do: p ? "provider-edit" : "provider-add", provider: p?.id, name: name.value, url: url.value, model: model.value }))) editing = null, c.draw(); } },
      el("b", {}, p ? `Change ${p.name}` : "Add a harness"), el("div", { class: "cs-two" }, el("label", {}, "Its name", name), el("label", {}, "Its address", url), el("label", {}, "Its model", model)),
      el("div", { class: "cs-act" }, p && el("button", { type: "button", onclick: () => edit(null) }, "NOT NOW"), el("button", { class: "main" }, p ? "SAVE" : "ADD IT")));
  };
  const built = org.workers.filter((w) => !org.providers.some((p) => p.id === w.id));
  return [el("p", { class: "cs-dim" }, "What works a channel. THE METRONOME wakes only Claude's channels; the others can be chosen, but nothing wakes them yet."),
    built.map((w) => el("div", { class: "cs-row" }, el("div", { class: "cs-grow" }, el("b", {}, w.name), el("small", {}, w.runs ? "Works every channel that names no other" : "Not woken yet")))),
    org.providers.map((p) => (editing === p.id ? form(p) : el("div", { class: "cs-row" }, el("div", { class: "cs-grow" }, el("b", {}, p.name), el("small", {}, [p.model, p.url].filter(Boolean).join(" \u00B7 ")), el("small", {}, "Not woken yet")),
      el("button", { "aria-label": `Change ${p.name}`, onclick: () => edit(p.id) }, "CHANGE"),
      el("button", { class: "bad", "aria-label": `Remove ${p.name}`, onclick: async () => { if (await sure(`REMOVE ${p.name.toUpperCase()}?`, "Its name and address go. No channel uses it, or it would say so.", "REMOVE IT")) await c.run(() => c.post({ do: "provider-remove", provider: p.id }), `${p.name} is gone.`); } }, "REMOVE")))),
    editing ? null : form(null)];
}
