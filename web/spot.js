// E-85 (the user, 2026-12-07): THE EASTER EGG's spot, a dim egg in the corner of every page. It opens on THE DASHBOARD (egg.js).
// Beside it a ? opens HELP (the user, 2026-12-13), on every page (E-138), and so does the ? key, anywhere but in something
// being typed into. It opens the help of the page it is pressed on, and keeps the way back to it (E-140, help_where.js).
// Drawn by bar.css, not style.css, because some pages (the FRM's) do not load that. Every word DRAFT.
import { helpFor, leave } from "./help_where.js";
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
// which view of a page is open can change while it stands, so the address is made as the ? is reached for
const toHelp = () => { help.href = helpFor(location.pathname, location.hash); };
toHelp();
for (const e of ["pointerenter", "focus", "click"]) help.addEventListener(e, toHelp);
help.addEventListener("click", () => leave(location.pathname + location.search + location.hash));
// a dialog that is a place of its own (THE COMPANY, a space) has its own ?, which comes back to it open: data-help-to, or its FULL VIEW's address
document.addEventListener("click", (ev) => {
  const a = ev.target instanceof Element && ev.target.closest("a[data-help]");
  if (a) { const full = a.dataset.helpTo ? null : a.closest("dialog")?.querySelector("a.full-link:not([data-help])"); leave(a.dataset.helpTo ?? full?.getAttribute("href") ?? location.pathname, undefined, a.dataset.helpTo ? a.dataset.help : undefined); }
}, true);
corner.append(help, egg);
document.body.append(corner);

addEventListener("keydown", (ev) => {
  if (ev.key !== "?" || ev.ctrlKey || ev.metaKey || ev.altKey || ev.defaultPrevented) return;
  const t = ev.target;
  if (t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
  const open = document.querySelector("dialog[open]");
  if (open) { open.querySelector("a[data-help]")?.click(); return; }
  help.click();
});
