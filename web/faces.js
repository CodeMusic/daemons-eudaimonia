// The eight moods' faces, which are the reactions (decided, 2026-12-13): drawn, counted and picked from. Every word DRAFT.
import { el } from "./ui.js";

export const FACE = { glad: ["glad", "#e9c46a"], love: ["love", "#e88aa8"], proud: ["proud of you", "#81b29a"], wow: ["wow", "#7cc0f0"],
  ha: ["ha", "#f4a261"], sad: ["sad", "#8aa1c8"], mad: ["mad", "#e07a5f"], yikes: ["yikes", "#b8a1e0"] };

const NS = "http://www.w3.org/2000/svg";
function svg(tag, attrs, ...kids) { const e = document.createElementNS(NS, tag); for (const [k, x] of Object.entries(attrs)) e.setAttribute(k, x); e.append(...kids); return e; }
/** a mood's face, drawn: the eight moods are the reactions (decided, 2026-12-13) */
export function face(k, size = 22) {
  const [label, colour] = FACE[k], dark = "#111";
  const eyes = k === "mad" ? [svg("path", { d: "M7 8l3 2M17 8l-3 2", stroke: dark, "stroke-width": 1.6 })]
    : k === "love" ? [svg("path", { d: "M8 9l1.5-1.5 1.5 1.5-1.5 1.5zM13 9l1.5-1.5 1.5 1.5-1.5 1.5z", fill: dark })]
    : [svg("circle", { cx: 9, cy: 9.5, r: 1.4, fill: dark }), svg("circle", { cx: 15, cy: 9.5, r: 1.4, fill: dark })];
  const mouth = { glad: "M7 14q5 5 10 0", love: "M7 14q5 5 10 0", proud: "M7 15q5 3 10 0", wow: "M10 15a2 2.5 0 1 0 4 0a2 2.5 0 1 0 -4 0",
    ha: "M7 13h10q-5 7-10 0", sad: "M7 17q5 -4 10 0", mad: "M7 17q5 -3 10 0", yikes: "M8 16h8" }[k];
  return svg("svg", { class: "so-face", viewBox: "0 0 24 24", width: size, height: size, role: "img", "aria-label": label },
    svg("circle", { cx: 12, cy: 12, r: 11, fill: colour }), ...eyes,
    svg("path", { d: mouth, stroke: dark, "stroke-width": 1.6, fill: k === "ha" || k === "wow" ? dark : "none" }));
}
/** how many there are, the commonest first */
export function counts(r) {
  const ks = Object.keys(r.counts).filter((k) => FACE[k]).sort((a, b) => r.counts[b] - r.counts[a]), n = ks.reduce((s, k) => s + r.counts[k], 0);
  return n ? el("span", { class: "so-counts", title: ks.map((k) => `${FACE[k][0]} ${r.counts[k]}`).join(", ") }, ks.slice(0, 3).map((k) => face(k, 18)), ` ${n}`) : el("span", { class: "dim" }, "No reactions yet");
}
/** the eight to pick from; the one that is yours, pressed again, is taken back */
export const faces = (mine, give) => el("div", { class: "so-picker", role: "group", "aria-label": "React" },
  Object.keys(FACE).map((k) => el("button", { type: "button", "aria-pressed": String(mine === k), onclick: () => give(mine === k ? null : k) }, face(k, 26), el("span", {}, FACE[k][0]))));
