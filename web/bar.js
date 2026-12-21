// ONE TOP BAR (E-139; the user, 2026-12-21): the same on every page. Left to right: one symbol (HOME's grid, and on HOME
// THE ALMANAC's), EUDAIMONIA with DUTY and the company's icon under it, what the page itself puts in the middle, then
// NOTICES, THE DIALS, SETTINGS, who is here, and THE d-SUITE (suite.js). spot.js brings it, so it is everywhere the egg is.
// A page says where it goes with <header class="top" id="topbar">; one with none (the FRM's) gets it at the top. Its own
// stylesheet, bar.css, because some pages load no style.css. Every word DRAFT.
import { api, el } from "./ui.js";
import { COMPANY, companyAsked, companyHref, companyPlace, live, seat, slotFor, stands } from "./bar_model.js";

const path = location.pathname, dash = path === "/dashboard", EVERY_MS = 60_000;
if (!document.querySelector('link[href="/bar.css"]')) document.head.append(el("link", { rel: "stylesheet", href: "/bar.css" }));

const svg = (box, inner) => { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"); s.setAttribute("viewBox", box); s.setAttribute("aria-hidden", "true"); s.innerHTML = inner; return s; };
const ICONS = {
  grid: () => svg("0 0 16 16", '<g fill="currentColor"><rect width="7" height="7" rx="1.5"/><rect x="9" width="7" height="7" rx="1.5"/><rect y="9" width="7" height="7" rx="1.5"/><rect x="9" y="9" width="7" height="7" rx="1.5"/></g>'),
  almanac: () => svg("0 0 18 18", '<g fill="none" stroke="currentColor" stroke-width="1.6"><rect x="1.5" y="3" width="15" height="13.5" rx="2"/><path d="M1.5 7.2h15M9 7.2v9.3M1.5 11.8h15M5.5 1v3.4M12.5 1v3.4"/></g>'),
  // a farmhouse whose loft window is a cog: the company, and its settings
  farm: () => svg("0 0 24 24", '<g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"><path d="M2 12 5.2 5.8 12 2l6.8 3.8L22 12M4 9v12.5h16V9"/><circle cx="12" cy="14" r="2.1"/><path d="M12 9.6v2.1M12 16.3v2.1M7.6 14h2.1M14.3 14h2.1M8.9 10.9l1.5 1.5M13.6 15.6l1.5 1.5M15.1 10.9l-1.5 1.5M10.4 15.6l-1.5 1.5"/></g>'),
  bell: () => svg("0 0 24 24", '<path fill="currentColor" d="M12 3a6 6 0 0 0-6 6v5l-2 3h16l-2-3V9a6 6 0 0 0-6-6Zm-2.2 16a2.3 2.3 0 0 0 4.4 0Z"/>'),
  dials: () => svg("0 0 24 24", '<path fill="currentColor" d="M12 4a10 10 0 0 0-10 10c0 1.7.4 3.3 1.2 4.7l.3.3h17l.3-.3A10 10 0 0 0 12 4Zm0 2a8 8 0 0 1 7.9 9.3H4.1A8 8 0 0 1 12 6Zm4.6 2.7-5.2 4.6a1.6 1.6 0 1 0 1.6 1.8Z"/>'),
};

// ---- the bar itself, whole before any other script of the page looks for a part of it --------------------------------
const bar = document.getElementById("topbar") ?? el("header", { class: "top", id: "topbar" });
if (!bar.isConnected) document.body.prepend(bar);
const slot = el("a", { id: "bar-slot", class: "bar-slot", href: "/" }, ICONS.grid());
const name = el("a", { id: "bar-name", class: "bar-name", href: "/home", "aria-label": "EUDAIMONIA: home" },
  [..."EUDAIMONIA"].map((l, i) => el("span", { "aria-hidden": "true", class: i > 1 && i < 8 ? "in" : "out" }, l)));
const duty = el("button", { id: "duty", class: "duty", role: "switch", "aria-checked": "false", hidden: true });
const farm = el("button", { id: "company-icon", class: "bar-farm", type: "button", "aria-label": "THE COMPANY'S SETTINGS", title: "THE COMPANY'S SETTINGS", "aria-haspopup": "menu", "aria-expanded": "false", "aria-controls": "company-menu" }, ICONS.farm());
const farmMenu = el("div", { id: "company-menu", class: "bar-menu", role: "menu", "aria-label": "THE COMPANY", hidden: true },
  COMPANY.map((c) => el("a", { role: "menuitem", href: companyHref(c.id), "data-company": c.id }, c.name, el("small", {}, c.line))));
const farmBox = el("div", { class: "bar-fly", hidden: true }, farm, farmMenu);
const line = el("p", { class: "bar-line", hidden: true }, "PRAXIS and ARETE, held together");   // to a visitor, who has no DUTY to read
const mid = el("div", { id: "bar-mid", class: "bar-mid" }, bar.dataset.here ? el("p", { class: "bar-here" }, bar.dataset.here) : null);
const item = (id, words, to, props = {}) => el("button", { role: "menuitem", id, ...props, onclick: dash || !to ? undefined : () => { location.href = to; } }, words);
const menu = el("div", { id: "menu", class: "bar-menu", role: "menu", hidden: true },
  item("account-item", "YOUR ACCOUNT", "/dashboard#account", { "data-open": "account" }),
  item("admin-item", "ACCOUNTS", "/dashboard#accounts", { "data-open": "admin", hidden: true }),
  el("a", { role: "menuitem", id: "company-open", href: companyHref("farm"), "data-company": "farm", hidden: true }, "THE COMPANY'S SETTINGS"),
  el("a", { role: "menuitem", class: "narrow", href: "/dials" }, "THE DIALS"), el("a", { role: "menuitem", class: "narrow", href: "/dashboard#settings" }, "SETTINGS"),
  item("signout", "SIGN OUT"));
const face = el("img", { id: "me-avatar", alt: "", hidden: true }), who = el("span", { id: "me-name" });
const meOpen = el("button", { id: "me-open", class: "me", "aria-haspopup": "menu", "aria-expanded": "false" }, face, who);
const meBox = el("div", { id: "me", class: "bar-fly", hidden: true }, meOpen, menu);
const bellCount = el("span", { id: "bell-count" });
const bell = el("a", { id: "bell", class: "bar-icon bell", href: "/dashboard#notices", "aria-label": "NOTICES", title: "NOTICES", hidden: true }, ICONS.bell(), bellCount);
const signin = dash ? el("button", { id: "signin-open", class: "bar-signin", hidden: true }, "SIGN IN") : el("a", { id: "signin-open", class: "bar-signin", href: "/", hidden: true }, "SIGN IN");
const heading = document.querySelector("main h1, nav h1") ? "div" : "h1";   // a page has one h1: its own, or this
bar.replaceChildren(slot,
  el("div", { class: "bar-brand" }, el(heading, { class: "bar-title" }, name), el("div", { class: "bar-under" }, duty, farmBox, line)),
  mid,
  el("div", { id: "who", class: "bar-who" }, dash && el("button", { id: "merges-open", class: "chip", hidden: true }), bell,
    el("a", { class: "bar-icon wide", href: "/dials", "aria-label": "THE DIALS and COMMANDS", title: "THE DIALS and COMMANDS" }, ICONS.dials()),
    el("a", { id: "settings-open", class: "bar-icon wide", href: "/dashboard#settings", "aria-label": "SETTINGS", title: "SETTINGS" }, "⚙"),
    signin, meBox));
/** what a page puts in the bar's middle (HOME's facts) */
export const middle = (...nodes) => { mid.replaceChildren(...nodes); mid.classList.add("facts-here"); };

// ---- who is here -----------------------------------------------------------------------------------------------------
let me = null;
function draw() {
  const s = seat(me), at = slotFor(path, me);
  bar.hidden = !stands(location.pathname, me);
  slot.replaceChildren(ICONS[at.icon]()); slot.href = at.href; slot.title = at.name; slot.setAttribute("aria-label", at.name);
  if (at.here) slot.setAttribute("aria-current", "page"); else slot.removeAttribute("aria-current");
  name.href = s.inside ? "/home" : "/";
  line.hidden = s.inside; farmBox.hidden = !s.ceo;
  meBox.hidden = !s.account; signin.hidden = !!s.account;
  const mine = s.account?.picture ?? (s.account?.avatar != null ? `/sprite/${s.account.avatar}.png` : null);   // E-145: their character, else their daemon
  face.hidden = !mine;
  if (mine) face.src = mine;
  who.textContent = s.account?.name.toUpperCase() ?? "";
  meOpen.setAttribute("aria-label", `${s.account?.name ?? ""}: your menu`);
  document.getElementById("account-item").hidden = s.guest;
  const accounts = document.getElementById("admin-item");
  accounts.hidden = !s.admin; accounts.textContent = me?.waiting ? `ACCOUNTS (${me.waiting} WAITING)` : "ACCOUNTS";
  meOpen.classList.toggle("asked", !!me?.waiting);
  document.getElementById("company-open").hidden = !s.ceo;
  document.body.classList.toggle("guest", s.guest);
  askedFor();
}
async function read() { me = await api("GET", "/api/me").catch(() => null); draw(); }
/** NOTICES' count on a page that does not draw them itself (notices.js does, on THE DASHBOARD) */
async function count() {
  const v = seat(me).ceo ? await api("GET", "/api/notices").catch(() => null) : null, n = v ? v.standing.length + v.fading.length : 0;
  bell.hidden = !v; bell.classList.toggle("standing", !!v?.standing.length); bellCount.textContent = n || "";
  bell.setAttribute("aria-label", n ? `NOTICES, ${n}` : "NOTICES");
}
// ---- THE COMPANY'S SETTINGS (E-143): it opens over the page you are on, at the tab pressed, or where the address says ----
const openCompany = async (at) => { try { (await import("./company.js")).openCompany(at); } catch { location.href = companyHref(at.tab); } };
bar.addEventListener("click", (ev) => {
  const a = ev.target.closest?.("[data-company]");
  if (!a || live(location.pathname) || ev.metaKey || ev.ctrlKey || ev.shiftKey) return;   // over a live session it is THE DASHBOARD's, in a tab of its own
  ev.preventDefault(); void openCompany(companyPlace(a.dataset.company));
});
function askedFor() {
  const at = companyAsked(location.pathname, location.search, location.hash);
  if (!at || !seat(me).ceo) return;
  const q = new URLSearchParams(location.search); q.delete("company");
  history.replaceState(null, "", location.pathname + (q.size ? `?${q}` : "") + (/^#company/.test(location.hash) ? "" : location.hash));
  void openCompany(at);
}
addEventListener("hashchange", askedFor);

// THE DASHBOARD reads who is here itself (app.js) and says so; a page that signs someone in or out says "me" too
document.addEventListener("me", (ev) => { if (ev.detail) { me = ev.detail; draw(); } else void read().then(() => dash || count()); });
if (!dash) {
  void read().then(count);
  setInterval(() => { if (document.visibilityState === "visible") void count(); }, EVERY_MS);
  document.getElementById("signout").addEventListener("click", async () => { await api("POST", "/api/signout").catch(() => {}); location.replace("/"); });
}

// ---- the menus: one open at a time, shut by a click elsewhere or Escape ----------------------------------------------
const flies = [[farm, farmMenu], [meOpen, menu]];
const shut = (but) => { for (const [b, m] of flies) if (m !== but) { m.hidden = true; b.setAttribute("aria-expanded", "false"); } };
for (const [b, m] of flies) {
  b.addEventListener("click", (ev) => { ev.stopPropagation(); shut(m); m.hidden = !m.hidden; b.setAttribute("aria-expanded", String(!m.hidden)); if (!m.hidden && ev.detail === 0) m.querySelector("a:not([hidden]),button:not([hidden])")?.focus(); });
  m.addEventListener("keydown", (ev) => {
    const all = [...m.querySelectorAll("[role=menuitem]")].filter((x) => x.offsetParent), i = all.indexOf(document.activeElement);
    if (ev.key === "ArrowDown" || ev.key === "ArrowUp") { ev.preventDefault(); all.at((i + (ev.key === "ArrowDown" ? 1 : -1)) % all.length)?.focus(); }
  });
}
document.addEventListener("click", () => shut());
document.addEventListener("keydown", (ev) => { if (ev.key !== "Escape") return; const open = flies.find(([, m]) => !m.hidden); if (open) { shut(); open[0].focus(); } });

// out of a live session a link opens a tab of its own, so a stray tap never leaves one
bar.addEventListener("click", (ev) => { const a = ev.target.closest?.("a"); if (a) a.target = live(location.pathname) ? "_blank" : ""; }, true);

// ---- the name. Pointed at, the word inside it lights a letter at a time (bar.css). Pressed, it falls to the bits and
// notes of PRAXIS's sky and comes back together, left to right, on the way home. ----------------------------------------
const still = matchMedia("(prefers-reduced-motion: reduce)"), letters = [...name.children], WORD = [..."EUDAIMONIA"], SKY = ["0", "1", "♪", "0", "1", "♫"], STEP = 28;
let playing = 0;
function whole() { clearInterval(playing); playing = 0; name.classList.remove("struck"); letters.forEach((s, i) => { s.textContent = WORD[i]; s.style.width = ""; s.classList.remove("bit"); }); }
function strike() {
  whole();
  const wide = letters.map((s) => s.getBoundingClientRect().width);
  letters.forEach((s, i) => { s.style.width = `${wide[i]}px`; });
  name.classList.add("struck");
  let t = 0;
  const step = () => {
    letters.forEach((s, i) => { const falling = t < 4 + i; s.classList.toggle("bit", falling); s.textContent = falling ? SKY[Math.floor(Math.random() * SKY.length)] : WORD[i]; });
    if (t++ > 4 + letters.length) whole();
  };
  step(); playing = setInterval(step, STEP);
}
name.addEventListener("click", (ev) => {
  const plain = !ev.defaultPrevented && ev.button === 0 && !ev.metaKey && !ev.ctrlKey && !ev.shiftKey && !ev.altKey && name.target !== "_blank";
  const here = path === "/home" && name.pathname === "/home";
  if (plain && here) { ev.preventDefault(); scrollTo({ top: 0, behavior: still.matches ? "auto" : "smooth" }); }
  if (still.matches) return;
  strike();
  if (plain && !here) { ev.preventDefault(); setTimeout(() => { location.href = name.href; }, 260); }   // long enough to be seen, too short to wait for
});
addEventListener("pageshow", whole);   // come back to by the Back button, it is whole
bar.hidden = live(path);   // until it is known who is here
void import("./duty.js");   // it looks for the toggle, so it comes after it
