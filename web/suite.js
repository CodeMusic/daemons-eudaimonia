// THE d-SUITE (the user, 2026-12-14): the launcher, on every page of the site. A hexagon button opens THE HIVE, every app of
// the house as a hexagon cell (the user, 2026-12-14), read from /apps.json (suite_model.js decides what this viewer may open), with PRAXIS's orb at its
// middle, as on HOME. spot.js brings it, so it is everywhere the egg is. Every word DRAFT.
import { more, tiles } from "./suite_model.js";
import { sky } from "./orb.js";

const css = document.createElement("link");
css.rel = "stylesheet"; css.href = "/suite.css";
document.head.append(css);

const button = document.createElement("button");
button.id = "suite-open"; button.type = "button"; button.className = "suite-open";
button.setAttribute("aria-label", "THE d-SUITE: every app"); button.setAttribute("aria-expanded", "false");
button.setAttribute("aria-controls", "suite-panel"); button.title = "THE d-SUITE";
button.append(document.createElement("i"), document.createElement("b"));

const panel = document.createElement("div");
panel.id = "suite-panel"; panel.className = "suite-panel"; panel.hidden = true;
panel.setAttribute("role", "dialog"); panel.setAttribute("aria-label", "THE d-SUITE");

const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

function tile(t) {
  const e = make(t.href ? "a" : "div", "suite-tile" + (t.orb ? " orb-tile" : "") + (t.locked ? " locked" : "") + (t.soon ? " soon" : ""));
  if (t.href) e.href = t.href;
  if (t.orb) {
    const ring = make("span", "suite-orb"), c = document.createElement("canvas");
    c.setAttribute("aria-hidden", "true");
    ring.append(c);
    e.append(ring);
    sky(c, 9);
  } else {
    const img = document.createElement("img");
    img.src = t.face; img.alt = ""; img.loading = "lazy";
    e.append(img);
  }
  e.append(make("b", null, t.name), make("span", null, t.line));
  if (t.locked) e.setAttribute("aria-label", `${t.name}: sign in to open`);
  return e;
}

let drawn = false;
async function draw() {
  const [data, me] = await Promise.all([fetch("/apps.json").then((r) => r.json()), fetch("/api/me").then((r) => r.json()).catch(() => null)]);
  const head = make("div", "suite-head");
  head.append(make("strong", null, "THE d-SUITE"));
  if (!me?.account) { const s = make("a", "suite-signin", "SIGN IN"); s.href = "/"; head.append(s); }
  else head.append(make("span", "suite-who", me.account.name));
  const grid = make("div", "suite-grid");
  grid.append(...tiles(data, me, "eudaimonia").map(tile));
  const foot = make("div", "suite-foot");
  foot.setAttribute("role", "navigation"); foot.setAttribute("aria-label", "More");   // no <nav>: FIELDS styles every one
  for (const m of more(data, "eudaimonia")) { const a = make("a", null, m.name); a.href = m.href; foot.append(a); }
  panel.replaceChildren(head, grid, foot, make("p", "suite-note", "Every word here is a draft."));
  drawn = true;
}

function open(on) {
  panel.hidden = !on;
  button.setAttribute("aria-expanded", String(on));
  if (on) {
    const r = button.getBoundingClientRect();
    panel.style.top = `${Math.round(r.bottom + 8)}px`;                 // the CSP keeps style attributes out: set through the CSSOM
    panel.style.right = `${Math.max(8, Math.round(innerWidth - r.right))}px`;
    (panel.querySelector("a") ?? panel).focus?.();
  }
}
button.addEventListener("click", async () => {
  if (!panel.hidden) return open(false);
  if (!drawn) await draw().catch(() => panel.replaceChildren(make("p", "suite-note", "The apps didn't load. Try again.")));
  open(true);
});
addEventListener("keydown", (ev) => { if (ev.key === "Escape" && !panel.hidden) { open(false); button.focus(); } });
addEventListener("click", (ev) => { if (!panel.hidden && !panel.contains(ev.target) && !button.contains(ev.target)) open(false); });

// in the page's own header where it has one, at its end; else in the corner
const header = document.getElementById("topbar");
if (header) header.append(button);
else { button.classList.add("corner"); document.body.append(button); }
document.body.append(panel);
