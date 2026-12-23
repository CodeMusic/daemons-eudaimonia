// E-160: someone who came from THE MANIFOLD sees its notes write guest and guest on the sign-in, in green 1s and 0s, and
// fade. A picture over the page: nothing is put in the fields, and a click, a key or a filled field ends it. Every word DRAFT.
import { el } from "./ui.js";
import { COLOURS, END, GREEN, OPENING, WIDE, arrivals, cellOf, layout, middle, moment, nameWritten, passWritten, returning } from "./arrival_model.js";

const MONO = "ui-monospace, Menlo, Consolas, monospace";
const bit = (c, i, ms) => ((c.row * 7 + c.col * 13 + c.letter * 5 + i + Math.floor(ms / 420 + i * .37)) % 3 ? "1" : "0");

function note(g, n) {
  const c = COLOURS[n.note], r = 7;
  g.save();
  g.globalAlpha *= n.alpha;
  g.translate(n.x, n.y);
  let ink = c[0];
  if (c.length > 1) { ink = g.createLinearGradient(-r, 0, r, 0); ink.addColorStop(.3, c[0]); ink.addColorStop(.7, c[1]); }
  g.fillStyle = g.strokeStyle = ink;
  g.shadowColor = c[0]; g.shadowBlur = 12;
  g.beginPath(); g.ellipse(0, 0, r, r * .72, -.35, 0, 7); g.fill();
  g.lineWidth = 2.2; g.lineCap = "round";
  g.beginPath(); g.moveTo(r - 1, -1); g.lineTo(r - 1, -24); g.quadraticCurveTo(r + 1, -16, r + 9, -13); g.stroke();
  g.restore();
}
/** the code a note is made of, falling behind it */
function trail(g, n, ms, back) {
  g.font = `9px ${MONO}`; g.fillStyle = GREEN;
  for (let i = 1; i <= 3; i++) {
    const at = back(ms - i * 70).find((o) => o.note === n.note && Math.abs(o.x - n.x) < 200);
    if (!at) return;
    g.globalAlpha = .5 / i * n.alpha;
    g.fillText((n.note + i + Math.floor(ms / 200)) % 2 ? "1" : "0", at.x, at.y + 4);
  }
  g.globalAlpha = 1;
}
/** a word in 1s and 0s, each letter spreading from where its note landed, its colour turning green */
function word(g, letters, box, ms, written, colourOf) {
  const s = cellOf(box);
  g.font = `700 ${Math.max(6, s * 1.4)}px ${MONO}`; g.textAlign = "center"; g.textBaseline = "middle";
  layout(letters, box).forEach((c, i) => {
    const p = written(c.letter, ms);
    if (!p) return;
    const from = middle(c.letter, box), e = 1 - (1 - p) ** 3;
    g.fillStyle = p < .55 ? COLOURS[colourOf(c.letter)][0] : GREEN;
    const x = from.x + (c.x - from.x) * e, y = from.y + (c.y - from.y) * e, clear = g.globalAlpha;
    g.globalAlpha = clear * .2 * p;   // a faint body, so the digits hold together as a letter
    g.fillRect(x - s * WIDE / 2, y - s / 2, s * WIDE, s);
    g.globalAlpha = clear;
    g.fillText(bit(c, i, ms), x, y);
  });
}

/** one moment of it, drawn */
export function draw(g, { name, pass, width, height }, ms, flight = true) {
  g.clearRect(0, 0, width, height);
  const m = moment(ms);
  if (m.alpha <= 0) return;
  g.save();
  g.globalAlpha = m.alpha;
  word(g, "guest", name, ms, nameWritten, (l) => OPENING[l]);
  word(g, m.word, pass, ms, passWritten, (l) => Math.floor((l * 12) / 5));
  g.restore();
  if (!flight) return;
  for (const notes of [(t) => arrivals(t, name), (t) => returning(t, name, pass, width)])
    for (const n of notes(ms)) { trail(g, n, ms, notes); note(g, n); }
}

/** play it once over this sign-in form */
export function arrive(form) {
  const fields = [form.elements.name, form.elements.password];
  const filled = () => fields.some((f) => f.value || f.matches(":autofill"));
  if (filled()) return;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const canvas = el("canvas", { class: "arrival", "aria-hidden": "true" });
  const said = el("p", { class: "arrival-said", role: "status" });
  document.body.append(canvas, said);
  said.textContent = "A hint: a guest may look round. The name is guest, and so is the password.";
  const g = canvas.getContext("2d");
  let frame = 0, began = 0;   // at the first frame drawn: a tab opened in the background draws none until it is looked at
  const stop = () => {
    cancelAnimationFrame(frame); canvas.remove();
    for (const e of ["pointerdown", "keydown"]) removeEventListener(e, stop, true);
  };
  for (const e of ["pointerdown", "keydown"]) addEventListener(e, stop, true);
  const step = (now) => {
    began ||= now;
    let ms = now - began;
    if (ms >= END || filled()) return stop();
    if (still) ms = ms < 4000 ? 7000 : 8500;   // both words, then the stars, and no flight
    const width = document.documentElement.clientWidth, height = innerHeight, d = Math.min(3, devicePixelRatio || 1);
    if (canvas.width !== Math.round(width * d) || canvas.height !== Math.round(height * d)) { canvas.width = Math.round(width * d); canvas.height = Math.round(height * d); }
    g.setTransform(d, 0, 0, d, 0, 0);
    const [name, pass] = fields.map((f) => f.getBoundingClientRect());
    draw(g, { name, pass, width, height }, ms, !still);
    frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
}
