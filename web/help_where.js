// HELP BY PAGE (E-140): which page's help a place on the site has, and the way back to it. Apart from the drawing and
// from the words (help_pages.js), because every page loads this for its ? (spot.js). Every word DRAFT.

/** the page a place is, by its address: a key of help_pages.js's PAGES */
export function pageAt(path, hash = "") {
  const h = hash.replace(/^#/, ""), at = (re) => re.test(h);
  if (path === "/dashboard" || path === "/dashboard/") {
    if (at(/^hr(-|=|$)/)) return "hr";
    if (at(/^social(-|=|$)/)) return "social";
    if (at(/^resonance/)) return "resonance";
    if (at(/^(praxis$|space=)/)) return "praxis";
    if (at(/^company/)) return "company";
    if (at(/^(ceremon(y=|ies$)|syncup=|oneone=|parallax=|adhoc=)/)) return "ceremonies";
    return "dashboard";
  }
  if (path.startsWith("/workspace")) return ["doc", "sheet", "deck"].find((k) => at(new RegExp(`^${k}s?(=|$)`)))?.concat("s")
    ?? (at(/^drive/) ? "drive" : at(/^calendar/) ? "calendar" : at(/^commons/) ? "commons" : "workspace");
  if (path.startsWith("/fields")) return /dmail/.test(path) ? "dmail" : "fields";
  if (path.startsWith("/frm")) return "showcases";
  if (path.startsWith("/play")) return "play";
  const own = /^\/(home|almanac|ceremonies|refinement|gameplan|will|ready|dials|privacy|help|glossary|theoria)\/?$/.exec(path)?.[1];
  return own ?? "front";
}

/** the ?'s address: this page's help. From a live session at /play it opens in a tab of its own, which its arrow closes. */
export const helpFor = (path, hash) => `/help?page=${pageAt(path, hash)}${/^\/play\/./.test(path) ? "&tab=1" : ""}`;

/** The way back is kept in this tab alone, a place for each page, never in the address, which a person may copy to someone else. */
const KEY = "help.from";
const own = (to) => typeof to === "string" && /^\/(?![/\\])/.test(to);   // a path of this site's own, never another's
const kept = (store) => { try { const v = JSON.parse(store.getItem(KEY) ?? "null"); return v && typeof v === "object" ? v : {}; } catch { return {}; } };
/** the ? was pressed: where to come back to, for the page this place is, or the one a dialog over it names */
export function leave(to, store, page) {
  const u = new URL(to, "http://here");
  try { (store ?? sessionStorage).setItem(KEY, JSON.stringify({ ...kept(store ?? sessionStorage), [page ?? pageAt(u.pathname, u.hash)]: u.pathname + u.search + u.hash })); } catch { /* no store: the page's own address does */ }
}
/** where a page's help goes back to: where the reader was on it, or else the page's own address */
export function back(page, at, store) {
  let to = null;
  try { to = kept(store ?? sessionStorage)[page]; } catch { /* no store */ }
  return own(to) ? to : at;
}
