// The user, 2026-12-08: PRAXIS at the middle of HOME's grid, a glowing circle: green binary comes down and coloured
// notes go up (the code and the music). Drawn only while it is on screen; still, for someone who asks for less motion.
// THE d-SUITE (2026-12-14) draws the same sky, smaller, at the middle of its launcher (suite.js): sky(canvas) is that.
const still = matchMedia("(prefers-reduced-motion: reduce)");
const NOTES = ["♪", "♫", "♩", "♬"].map((n) => n + "︎"), HUES = [350, 28, 48, 190, 215, 275, 320];
const any = (n) => Math.floor(Math.random() * n), between = (a, b) => a + Math.random() * (b - a);

/** Draw the orb's sky on a canvas, for as long as it is on the page. `cell` is the size of a falling bit. */
export function sky(canvas, cell = 14) {
  const g = canvas.getContext("2d");
  let size = 0, drops = [], notes = [], last = 0;
  const note = (y) => ({ x: between(.12, .88) * size, y, v: between(22, 48), px: between(cell + 2, cell + 12), hue: HUES[any(HUES.length)], as: NOTES[any(NOTES.length)], sway: between(0, 6.3) });
  const drop = (i, y) => ({ x: i * cell + cell / 2, y, v: between(35, 85), bits: Array.from({ length: 6 + any(8) }, () => any(2)) });
  function fit() {
    const s = canvas.clientWidth, cols = Math.ceil(s / cell);
    if (!s || s === size) return;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    size = s; canvas.width = canvas.height = Math.round(s * dpr); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    drops = Array.from({ length: cols * 2 }, (_, i) => drop(i % cols, between(0, s * 1.5)));
    notes = Array.from({ length: Math.max(3, Math.round(9 * s / 260)) }, () => note(between(0, s)));
    paint(0);
  }
  function paint(dt) {
    g.clearRect(0, 0, size, size);
    g.textAlign = "center"; g.textBaseline = "middle";
    g.font = `bold ${cell - 1}px ui-monospace, Menlo, monospace`;
    g.shadowBlur = 0;
    drops.forEach((d, i) => {
      d.y += d.v * dt;
      if (d.y - d.bits.length * cell > size) drops[i] = d = drop(i % (drops.length / 2), -between(0, size / 2));
      if (Math.random() < dt * 3) d.bits[any(d.bits.length)] ^= 1;
      d.bits.forEach((b, k) => {                       // the lowest is the head, the brightest
        g.fillStyle = k ? `rgba(40, 230, 110, ${.75 * (1 - k / d.bits.length)})` : "#c8ffdc";
        g.fillText(b, d.x, d.y - k * cell);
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
    if (still.matches || !canvas.isConnected) { last = 0; return; }
    requestAnimationFrame(tick);
    if (!size || !canvas.clientWidth || t - last < 33) return;   // thirty a second is plenty; nothing while hidden
    paint(Math.min((t - (last || t)) / 1000, .1));
    last = t;
  }
  new ResizeObserver(fit).observe(canvas);              // HOME is hidden until it knows who is here
  still.addEventListener("change", () => requestAnimationFrame(tick));
  requestAnimationFrame(tick);
  return { wake: () => requestAnimationFrame(tick) };
}

const home = document.getElementById("orb-sky");
if (home) sky(home);
