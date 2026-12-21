// E-85 (the user, 2026-12-07): THE EASTER EGG's spot, a dim egg in the corner of every page. It opens on THE DASHBOARD (egg.js).
// Beside it a ? opens HELP (the user, 2026-12-13), on every page (E-138), and so does the ? key, anywhere but in something
// being typed into. Drawn by bar.css, not style.css, because some pages (the FRM's) do not load that. Every word DRAFT.
if (!document.body.classList.contains("front")) await import("./bar.js");   // ONE TOP BAR (E-139), everywhere the egg is but at the front door, which is the sign-in itself
void import("./suite.js");   // THE d-SUITE (2026-12-14): the launcher, everywhere the egg is

const spot = (id, href, sign, label, title) => {
  const a = document.createElement("a");
  a.id = id; a.href = href; a.textContent = sign; a.setAttribute("aria-label", label);
  if (title) a.title = title;
  return a;
};
const corner = document.createElement("div");
corner.id = "corner";
const help = spot("help-spot", "/help", "?", "HELP", "HELP (press ?)"), egg = spot("egg-spot", "/dashboard#egg", "\u{1F95A}", "An egg, left here");
// at /play it waits at the page's end, in a tab of its own: never over a control, never out of a session
if (document.body.classList.contains("play")) help.target = egg.target = "_blank";
corner.append(help, egg);
document.body.append(corner);

if (location.pathname !== "/help") addEventListener("keydown", (ev) => {
  if (ev.key !== "?" || ev.ctrlKey || ev.metaKey || ev.altKey || ev.defaultPrevented) return;
  const t = ev.target;
  if (t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
  if (document.querySelector("dialog[open]")) return;
  help.click();
});
