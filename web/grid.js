// E-82 (the user, 2026-12-07): the way back to HOME's grid, an icon at the top left of every page for someone signed in. On
// THE DASHBOARD it leads the tabs. spot.js brings it, so it is everywhere the egg is; styled here for the same reason.
const a = document.createElement("a");
a.id = "to-grid"; a.href = "/home"; a.title = "Home";
a.setAttribute("aria-label", "Home");
a.innerHTML = '<svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><rect width="7" height="7" rx="1.5"/><rect x="9" width="7" height="7" rx="1.5"/><rect y="9" width="7" height="7" rx="1.5"/><rect x="9" y="9" width="7" height="7" rx="1.5"/></svg>';
Object.assign(a.style, { display: "inline-flex", alignItems: "center", padding: "5px 12px", borderRadius: "999px", color: "inherit",
                         background: "var(--raised, var(--card))", border: "1px solid var(--line)" });
// out of a live session it opens a tab of its own, so a stray tap never leaves one
a.addEventListener("click", () => { a.target = /^\/play\/./.test(location.pathname) ? "_blank" : ""; });

const row = document.createElement("div"), tabs = document.querySelector(".site-tabs"), spot = document.getElementById("grid-spot");   // E-134: THE ALMANAC's banner holds it
row.style.padding = "12px 16px 0";
async function draw() {
  const r = await fetch("/api/me").then((x) => x.json()).catch(() => null);
  if (!r?.account || r.limited) { a.remove(); row.remove(); }
  else if (spot) spot.replaceChildren(a);
  else if (tabs) tabs.prepend(a);
  else { row.append(a); document.body.prepend(row); }
}
if (location.pathname !== "/home") { draw(); document.addEventListener("me", draw); }   // app.js says "me" at a sign-in or out
