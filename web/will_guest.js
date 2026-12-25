// UNIFIED & ALIGNED WILL for a guest (E-83, part 2): what its caller opened, and noise for the rest. The site sends nothing of what
// is kept back but that there is some (src/will.ts, guestWill). Every word DRAFT.
import { keys } from "./accord.js";
import { plain } from "./accord_model.js";
import { lockedCard } from "./locked.js";
import { grown, seed, STAGES } from "./seed.js";
import { day, el as make } from "./ui.js";

const el = (tag, props = {}, ...kids) => make(tag, props, ...kids.flat(Infinity));
/** guests are never told of doubts, so the drawing's words are given none; nor how many tickets, when some are kept back */
export const growing = (g) => (g.more && g.growth ? `Its seed: ${STAGES[g.growth.stage]}` : grown({ growth: g.growth, doubts: [] }));
const face = (x) => (x.sprite != null ? el("img", { class: "sprite small", src: `/sprite/${x.sprite}.png`, alt: "" }) : null);
const one = (g, redraw) => [el("div", { class: "will-seed" }, seed(g.growth?.stage), el("div", {}, el("p", { class: "will-words" }, `\u201C${g.will}\u201D`), el("p", { class: "dim" }, growing(g)), el("p", { class: "dim small" }, `Planted ${day(g.planted)}`))),
  el("div", { class: "accord will-head" }, el("span", { class: "small" }, "The will, as a chord. It grows as the promised work is finished."), keys(plain(g.growth?.stage), g.planted, redraw)),   // it says nothing of the Fields
  g.promises.map((p) => el("div", { class: "will-row" }, el("div", { class: "will-head" }, face(p), el("b", {}, p.field), el("span", { class: "dim small" }, p.by)), el("p", {}, p.said),
    !!p.tickets.length && el("ul", { class: "small" }, p.tickets.map((x) => el("li", {}, `${x.id} ${x.title}`, x.status && el("span", { class: "dim" }, ` \u00B7 ${x.status}`)))))),
  g.more && lockedCard("PART OF THE WILL", `will ${g.planted}`)];
export const guestPage = (v, redraw) => [v.growing && el("section", {}, el("h2", {}, "OUR WILL"), one(v.growing, redraw)), ...v.past.map((g) => el("section", { class: "will-year" }, el("h2", {}, "KEPT"), one(g, redraw))),
  v.locked && lockedCard("A SHARED WILL", "will"), !v.growing && !v.past.length && !v.locked && el("p", { class: "dim" }, "Nothing is planted yet.")].filter(Boolean);
