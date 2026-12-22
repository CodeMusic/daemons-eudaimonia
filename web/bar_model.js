// ONE TOP BAR (E-139): what the bar holds for whoever is here, decided apart from the drawing (bar.js), so it is tested
// with no page. Every word DRAFT.

/** a live session at /play: its code is in the address */
export const live = (path) => /^\/play\/./.test(path);
/** who is here, from /api/me */
export const seat = (me) => {
  const a = me?.account ?? null, in_ = !!a && !me.limited;
  return { account: a, inside: in_, guest: a?.level === "guest", member: in_ && a.level !== "guest" && a.level !== "host",
           ceo: in_ && !!a.admin && a.kind === "person", admin: in_ && !!a.admin };
};
/** the one symbol left of the name: HOME's grid everywhere, and on HOME itself THE ALMANAC's, for the person it is kept for */
export function slotFor(path, me) {
  const s = seat(me);
  if (path === "/home" && s.ceo) return { icon: "almanac", href: "/almanac", name: "THE ALMANAC" };
  return { icon: "grid", href: s.inside ? "/home" : "/", name: s.inside ? "Home" : "The front door", here: path === "/home" };
}
/** THE COMPANY'S SETTINGS (E-143), a tab each: what the company's icon opens, and the window's own tabs */
export const COMPANY = [
  { id: "farm", name: "THE FARM", line: "The farm, its colours, and you" },   // E-156: FARMERY was only an example of a name
  { id: "hours", name: "WORKING HOURS", line: "When the daemons work, and their caps" },
  { id: "bands", name: "BANDS", line: "The company, its teams and who sits where" },
  { id: "harnesses", name: "HARNESSES", line: "What can work a channel" },
  { id: "reporting", name: "REPORTING", line: "Who reports to whom" },
];
/** a place in the window, as it goes in an address: "bands:band-1:field-2:game", or a tab's id. THE COMPANY's old "org" is BANDS. */
export const companyAt = (at) => [at.tab, at.band, at.field, at.lane].filter(Boolean).join(":");
export function companyPlace(said) {
  const [t, band, field, lane] = String(said ?? "").split(":"), tab = t === "org" ? "bands" : t;
  if (!COMPANY.some((c) => c.id === tab)) return null;
  const id = (v, re) => (tab === "bands" && re.test(v ?? "") ? v : null), b = id(band, /^band-\d+$/), f = b && id(field, /^field-\d+$/);
  return { tab, band: b, field: f, lane: f && id(lane, /^[a-z][a-z0-9-]*$/) };
}
export const companyHref = (id) => `/dashboard#company=${id}`;
/** what an address asks the window to open at: ?company=<place> on any page, #company or #company=<place> on THE DASHBOARD */
export function companyAsked(path, search, hash) {
  const q = new URLSearchParams(search).get("company");
  if (q !== null) return companyPlace(q) ?? companyPlace("bands");
  const h = /^\/dashboard\/?$/.test(path) && /^#company(?:=(.*))?$/.exec(hash);
  return h ? companyPlace(h[1]) ?? companyPlace("bands") : null;
}
/** the address of the page underneath with the window open at a place on it, for coming back to */
export function companyOver(path, search, hash, at) {
  const q = new URLSearchParams(search); q.delete("company");
  const rest = q.toString();
  return `${path}?${rest ? `${rest}&` : ""}company=${companyAt(at)}${hash}`;
}
/** the company in words: the farm's name, so Orchard is THE ORCHARD MANIFOLD, or YOUR COMPANY while it has none */
export const companyName = (name) => (name ? `THE ${name.replace(/^the\s+/i, "").toUpperCase()} MANIFOLD` : "YOUR COMPANY");
/** whether the bar stands: always, but over a live session of someone with no account, who came by a code to play */
export const stands = (path, me) => !live(path) || !!me?.account;
