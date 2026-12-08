// E-85 (the user, 2026-12-07): THE EASTER EGG's spot, a dim egg in the corner of every page. It opens on THE DASHBOARD (egg.js).
// Styled here, not in style.css, because some pages (the FRM's) do not load it.
import "./grid.js";

const a = document.createElement("a");
a.id = "egg-spot"; a.href = "/dashboard#egg"; a.textContent = "🥚";
a.setAttribute("aria-label", "An egg, left here");
Object.assign(a.style, { position: "fixed", right: "10px", bottom: "8px", zIndex: "10", opacity: ".3", filter: "grayscale(1)",
                         fontSize: "18px", lineHeight: "1", padding: "6px", textDecoration: "none", transition: "opacity .3s" });
for (const [on, o] of [["mouseenter", ".9"], ["mouseleave", ".3"], ["focus", ".9"], ["blur", ".3"]]) a.addEventListener(on, () => (a.style.opacity = o));
// at /play it waits at the page's end, in a tab of its own: never over a control, never out of a session
if (document.body.classList.contains("play")) { Object.assign(a.style, { position: "static", display: "block", width: "fit-content", marginLeft: "auto" }); a.target = "_blank"; }
document.body.append(a);
