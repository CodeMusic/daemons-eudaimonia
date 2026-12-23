// E-161: a thing a guest may not read, drawn as glowing noise. The site sends none of it (src/guest_safe.ts), so the noise
// is made here from nothing of the thing's, and there is nothing in it to make out. Every word DRAFT.
import { el } from "./ui.js";

const MARKS = "0101011001▓▒░#%§∆◊≠Ж", SIZES = [44, 72, 104];
const still = matchMedia("(prefers-reduced-motion: reduce)");

/** the same noise for the same seed, so it holds still between drawings */
export function noise(seed) {
  let n = [...seed].reduce((a, c) => (Math.imul(a, 31) + c.charCodeAt(0)) >>> 0, 7), out = "";
  const next = (most) => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0, Math.floor((n / 2 ** 32) * most));
  for (let left = SIZES[next(SIZES.length)]; left > 0; left--) out += out && !out.endsWith(" ") && next(6) === 0 ? " " : MARKS[next(MARKS.length)];
  return out.trim();
}

let ticking = null;
function flicker() {
  const all = document.querySelectorAll(".locked-noise");
  if (!all.length) { clearInterval(ticking); ticking = null; return; }
  if (still.matches || document.hidden) return;
  for (const e of all) {
    const a = [...e.textContent];
    for (let i = 0; i < 3; i++) { const k = Math.floor(Math.random() * a.length); if (a[k] !== " ") a[k] = MARKS[Math.floor(Math.random() * MARKS.length)]; }
    e.textContent = a.join("");
  }
}
const glow = (seed) => { ticking ??= setInterval(flicker, 160); return el("p", { class: "locked-noise", "aria-hidden": "true" }, noise(seed)); };

/** a whole thing: what kind it is, and why it can't be read */
export const lockedCard = (kind, seed) => el("article", { class: "locked panel" }, el("p", { class: "locked-kind" }, kind), glow(seed),
  el("p", { class: "locked-said" }, el("b", {}, "1001 - GUEST ACCESS RESTRICTED"),
    "Decrypting this data requires a Members Private Key. The Guest Public Key reads unencrypted content."));
/** one inside another thing: a comment under a post */
export const lockedLine = (seed) => el("div", { class: "locked" }, glow(seed), el("p", { class: "locked-said" }, el("b", {}, "GUEST ACCESS DENIED 1001 MEMBERS ONLY")));
