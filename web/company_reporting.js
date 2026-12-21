// REPORTING (E-95; its own tab since E-151): who the channels answer to, and meet for their 1:1s. DRAFT
import { el } from "./ui.js";

const who = (m, names) => (m === "navigator" ? "the Navigator" : m === "ceo" ? "the CEO" : m === "cadence" ? "the Cadence Conductor" : names[m] ? `${names[m]} (${m})` : `the daemon in channel ${m}`);
const WAYS = [["conductor", "To their Conductor", "Each channel reports to its Field's Conductor, and the Conductors to their Navigator."],
  ["navigator", "To the Navigator", "Channels and Conductors both report to the Navigator."]];
export function draw(c) {
  const r = c.v.reporting;
  if (!r) return [el("p", { class: "cs-dim" }, "This site keeps no reporting lines.")];
  const boxes = WAYS.map(([id, name, line]) => [id, el("input", { type: "radio", name: "cs-reporting", value: id, checked: r.engineers === id }), name, line]);
  return [el("p", { class: "cs-dim" }, "Who each daemon answers to, and meets for its 1:1. A Field with no Conductor reports to the Navigator."),
    c.form(() => c.post({ reporting: boxes.find((b) => b[1].checked)[0] }), boxes.map(([, box, name, line]) => el("label", { class: "cs-choice" }, box, el("span", {}, el("b", {}, name), el("small", {}, line))))),
    el("h3", {}, "AS IT STANDS"),
    el("ul", { class: "cs-lines" }, r.lines.map((l) => el("li", {}, `${who(l.report, r.names).replace(/^the/, "The")} reports to ${who(l.manager, r.names)}`)))];
}
