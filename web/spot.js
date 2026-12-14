// E-85 (the user, 2026-12-07): THE EASTER EGG's spot, a dim egg in the corner of every page. It opens on THE DASHBOARD (egg.js).
// Styled here, not in style.css, because some pages (the FRM's) do not load it.
import "./grid.js";
import "./suite.js";   // THE d-SUITE (2026-12-14): the launcher, everywhere the egg is

const a = document.createElement("a");
a.id = "egg-spot"; a.href = "/dashboard#egg"; a.textContent = "🥚";
a.setAttribute("aria-label", "An egg, left here");
Object.assign(a.style, { position: "fixed", right: "10px", bottom: "8px", zIndex: "10", opacity: ".3", filter: "grayscale(1)",
                         fontSize: "18px", lineHeight: "1", padding: "6px", textDecoration: "none", transition: "opacity .3s" });
for (const [on, o] of [["mouseenter", ".9"], ["mouseleave", ".3"], ["focus", ".9"], ["blur", ".3"]]) a.addEventListener(on, () => (a.style.opacity = o));
// at /play it waits at the page's end, in a tab of its own: never over a control, never out of a session
if (document.body.classList.contains("play")) { Object.assign(a.style, { position: "static", display: "block", width: "fit-content", marginLeft: "auto" }); a.target = "_blank"; }
document.body.append(a);

// HELP (the user, 2026-12-13): a ? beside the egg on every page that has no ? of its own, and the ? key, anywhere but
// in something being typed into, opens HELP.
if (location.pathname !== "/help") {
  if (!document.getElementById("help-link") && !document.body.classList.contains("play")) {
    const h = document.createElement("a");
    h.id = "help-spot"; h.href = "/help"; h.textContent = "?"; h.title = "HELP (press ?)";
    h.setAttribute("aria-label", "HELP");
    Object.assign(h.style, { position: "fixed", right: "40px", bottom: "8px", zIndex: "10", opacity: ".45", font: "700 15px/1 sans-serif",
                             padding: "6px 8px", textDecoration: "none", color: "inherit", transition: "opacity .3s" });
    for (const [on, o] of [["mouseenter", ".95"], ["mouseleave", ".45"], ["focus", ".95"], ["blur", ".45"]]) h.addEventListener(on, () => (h.style.opacity = o));
    document.body.append(h);
  }
  addEventListener("keydown", (ev) => {
    if (ev.key !== "?" || ev.ctrlKey || ev.metaKey || ev.altKey || ev.defaultPrevented) return;
    const t = ev.target;
    if (t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (document.querySelector("dialog[open]")) return;
    location.href = "/help";
  });
}
