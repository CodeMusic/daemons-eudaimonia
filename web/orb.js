// The user, 2026-12-08: PRAXIS at the middle of HOME's grid, a glowing circle: green binary comes down and coloured
// notes go up (the code and the music). Drawn only while it is on screen; still, for someone who asks for less motion.
const canvas = document.getElementById("orb-sky"), g = canvas.getContext("2d");
const still = matchMedia("(prefers-reduced-motion: reduce)");
const NOTES = ["♪", "♫", "♩", "♬"].map((n) => n + "︎"), HUES = [350, 28, 48, 190, 215, 275, 320];
const any = (n) => Math.floor(Math.random() * n), between = (a, b) => a + Math.random() * (b - a);
const CELL = 14;
let size = 0, drops = [], notes = [], last = 0;

const note = (y) => ({ x: between(.12, .88) * size, y, v: between(22, 48), px: between(16, 26), hue: HUES[any(HUES.length)], as: NOTES[any(NOTES.length)], sway: between(0, 6.3) });
function drop(i, y) {
  return { x: i * CELL + CELL / 2, y, v: between(35, 85), bits: Array.from({ length: 6 + any(8) }, () => any(2)) };
}
function fit() {
  const s = canvas.clientWidth, cols = Math.ceil(s / CELL);
  if (!s || s === size) return;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  size = s; canvas.width = canvas.height = Math.round(s * dpr); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  drops = Array.from({ length: cols * 2 }, (_, i) => drop(i % cols, between(0, s * 1.5)));
  notes = Array.from({ length: 9 }, () => note(between(0, s)));
  paint(0);
}
function paint(dt) {
  g.clearRect(0, 0, size, size);
  g.textAlign = "center"; g.textBaseline = "middle";
  g.font = `bold ${CELL - 1}px ui-monospace, Menlo, monospace`;
  g.shadowBlur = 0;
  drops.forEach((d, i) => {
    d.y += d.v * dt;
    if (d.y - d.bits.length * CELL > size) drops[i] = d = drop(i % (drops.length / 2), -between(0, size / 2));
    if (Math.random() < dt * 3) d.bits[any(d.bits.length)] ^= 1;
    d.bits.forEach((b, k) => {                       // the lowest is the head, the brightest
      g.fillStyle = k ? `rgba(40, 230, 110, ${.75 * (1 - k / d.bits.length)})` : "#c8ffdc";
      g.fillText(b, d.x, d.y - k * CELL);
    });
  });
  notes.forEach((n, i) => {
    n.y -= n.v * dt; n.sway += dt * 1.6;
    if (n.y < -30) notes[i] = n = note(size + 30);
    g.font = `${n.px}px "Apple Symbols", "Segoe UI Symbol", "Noto Sans Symbols2", sans-serif`;
    g.fillStyle = g.shadowColor = `hsl(${n.hue} 95% 68%)`; g.shadowBlur = 10;
    g.fillText(n.as, n.x + Math.sin(n.sway) * 7, n.y);
  });
}
function tick(t) {
  if (still.matches) { last = 0; return; }
  requestAnimationFrame(tick);
  if (!size || t - last < 33) return;                 // thirty a second is plenty
  paint(Math.min((t - (last || t)) / 1000, .1));
  last = t;
}
new ResizeObserver(fit).observe(canvas);              // HOME is hidden until it knows who is here
still.addEventListener("change", () => requestAnimationFrame(tick));
requestAnimationFrame(tick);
