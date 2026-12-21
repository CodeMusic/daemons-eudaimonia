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
/** what the company's icon opens: a part of THE COMPANY each, on THE DASHBOARD */
export const COMPANY = [
  { id: "org", name: "BANDS AND FIELDS", line: "The company, its teams and who sits where" },
  { id: "hours", name: "WORKING HOURS", line: "When the daemons work, and their caps" },
  { id: "reporting", name: "REPORTING", line: "Who reports to whom" },
];
export const companyHref = (id) => `/dashboard#company=${id}`;
/** whether the bar stands: always, but over a live session of someone with no account, who came by a code to play */
export const stands = (path, me) => !live(path) || !!me?.account;
