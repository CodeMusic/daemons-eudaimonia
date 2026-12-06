// E-59, a STUB: how the company is set up -- its Fields (the user, 2026-12-06: named for their essence, not a repo) and
// how many Navigators there are (one, the user, for now). Read-only: nothing here is saved or changed yet, and nothing
// else reads it. The Field management page (E-59) replaces the constants below. Every word DRAFT.
import type { Accounts } from "./accounts.ts";
import { LANES } from "./redmine.ts";

type Lane = (typeof LANES)[number];
export const FIELDS: readonly { id: string; name: string; about: string; lanes: readonly Lane[] }[] = [
  { id: "field-1", name: "Worlds", about: "What people enter and play", lanes: ["game", "story", "audio", "art"] },
  { id: "field-2", name: "Companions", about: "What lives alongside people", lanes: ["app", "esp32", "pi-zero", "body"] },
  { id: "field-3", name: "Platform", about: "What everything else runs on", lanes: ["hub", "playground", "docs", "ops"] },
];

/** how many Navigators: one for the whole company now; the others may come as more is automated and Bands are added */
export const NAVIGATOR_SCOPES = [
  { id: "one", name: "One for everything", ready: true },
  { id: "field", name: "One per Field", ready: false },
  { id: "band", name: "One per Band", ready: false },
] as const;

/** the company as it stands. The Navigator is the site's first open admin (the house's own person). */
export function company(accounts: Accounts) {
  const holder = accounts.list().find((a) => a.kind === "person" && a.admin && !a.disabled) ?? null;
  return { stub: true, fields: FIELDS,
           navigator: { scope: "one", scopes: NAVIGATOR_SCOPES, holder: holder && { id: holder.id, name: holder.name } } };
}
