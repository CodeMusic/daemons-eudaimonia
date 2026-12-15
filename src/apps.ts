// THE DAEMON APPS, stage 1 (DAEMONS plan 2026-12-14-daemon-apps-suite.md, 1.5): one account for every app. A person signs
// in once, in any app, with the site's own account (E-78); the app is given a token that opens that app's part of the site
// and nothing else. The apps keep it in the iOS keychain under one access group, so the others find it and ask before
// using it (daemons-kit's sign-in). Only the token's SHA-256 is kept, as sessions and keys are (accounts.ts).
//
// The site is the only door: the hub (THE TUTOR) and Fields' server are reached through the site's own routes, never by
// an app. A route an app's token may open is listed here, and server.ts refuses every other.

/** each app, its name (DRAFT) and the paths its token opens. /api/apps/ is every app's own (me, sign out, hand off, delete my account). */
export const APPS = {
  daebook: { name: "DAEBOOK", paths: [/^\/api\/daebook(\/|$)/] },
  callow: { name: "CALLOW SCHOOL", paths: [/^\/api\/school(\/|$)/] },
  // the site's relay to Fields' server (E-78, fields.ts); D-MAIL stays an admin's, as Fields decides
  comms: { name: "COMMS", paths: [/^\/fields\/api\//] },
  // card F: the PRAXIS app is built after Redmine's cut-over, and opens nothing until then
  praxis: { name: "PRAXIS", paths: [] as RegExp[] },
} as const;
export type App = keyof typeof APPS;
export const isApp = (v: unknown): v is App => typeof v === "string" && Object.hasOwn(APPS, v);
/** the prefix every app token carries, so the site tells it from an agent's key at a glance */
export const APP_TOKEN = "eua_";

/** may this app's token open this path? */
export function appMay(app: string, path: string): boolean {
  if (path === "/api/apps/me" || path === "/api/apps/signout" || path === "/api/apps/handoff" || path === "/api/apps/delete-account") return true;
  return isApp(app) && APPS[app].paths.some((r) => r.test(path));
}

/** every app, for an app's MORE DAEMONS APPS row */
export const appList = () => Object.entries(APPS).map(([id, a]) => ({ id, name: a.name }));
