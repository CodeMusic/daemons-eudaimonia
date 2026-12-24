// THE MANIFOLD WORKSPACE (d-Suite stage 2; DAEMONS docs/superpowers/specs/2026-12-14-manifold-workspace-design.md, its
// plan docs/superpowers/plans/2026-12-14-d-suite.md): one place for the company's work, signed in only. Its tabs open
// what the site already keeps (D-MAIL and the Fields, CEREMONIES, PRAXIS) and, stage by stage, what it will (DOCS, DRIVE,
// CALENDAR...). Its HOME is read from those, never kept here: the workspace never changes the record. Every word DRAFT.
import type { Entry } from "./help.ts";

export type Tab = { id: string; name: string; line: string; open?: string; built: boolean; admin?: boolean; fields?: boolean };

/** the tabs, in the spec's order; one not built yet is not shown (plan 2.1) */
export const TABS: readonly Tab[] = [
  { id: "mail", name: "MAIL", line: "D-MAIL: the letters your daemons send you", open: "/fields/dmail.html", built: true, admin: true, fields: true },
  { id: "chat", name: "CHAT", line: "The Fields: one daemon, a team, or all of them", open: "/fields/", built: true, fields: true },
  { id: "meet", name: "MEET", line: "CEREMONIES: SyncUps, ShowCases, 1:1s, PARALLAX", open: "/dashboard#ceremonies", built: true },
  { id: "calendar", name: "CALENDAR", line: "Shifts, ceremonies, time away, paydays and cycles", open: "/workspace/#calendar", built: false },
  { id: "docs", name: "DOCS", line: "Documents, written together", open: "/workspace/#docs", built: false },
  { id: "sheets", name: "SHEETS", line: "Tables that count", open: "/workspace/#sheets", built: false },
  { id: "decks", name: "DECKS", line: "Slides to show", open: "/workspace/#decks", built: false },
  { id: "drive", name: "DRIVE", line: "THE HOARD's MANIFOLD share", open: "/workspace/#drive", built: false },
  { id: "praxis", name: "PRAXIS", line: "Every ticket, in its spaces", open: "/dashboard#praxis", built: true },
  { id: "commons", name: "THE COMMONS", line: "Each Field's culture, and how it grows", open: "/workspace/#commons", built: false },
];

export type Viewer = { admin: boolean; fields: boolean };

/** the tabs this viewer has: built ones (and those this site keeps: `kept`), the admin's to an admin, the Fields' only
 *  where this site has Fields */
export function tabsFor(v: Viewer, kept: Record<string, boolean> = {}, tabs: readonly Tab[] = TABS): Tab[] {
  return tabs.filter((t) => (t.built || kept[t.id]) && (!t.admin || v.admin) && (!t.fields || v.fields));
}

/** E-165: a guest's tabs: every one this site has, those a guest can't open leading to noise */
export function tabsForGuest(kept: Record<string, boolean>, ceremonies: boolean, mail = false, chat = false, tabs: readonly Tab[] = TABS): (Pick<Tab, "id" | "name" | "line" | "open"> & { locked: boolean })[] {
  const opens = (t: Tab) => t.id === "praxis" || (t.id === "meet" ? ceremonies : t.id === "mail" ? mail : t.id === "chat" ? chat : ["docs", "sheets", "decks", "drive"].includes(t.id));
  return tabs.filter((t) => t.built || kept[t.id]).map((t) => ({ id: t.id, name: t.name, line: t.line, open: !opens(t) ? `/workspace/#locked=${t.id}` : t.id === "meet" ? "/ceremonies" : t.id === "mail" || t.id === "chat" ? `#${t.id}` : t.open, locked: !opens(t) }));
}

export type CeremonyItem = { kind: string; name: string; one: string; fresh: { id: string; cycle: string; long: string; covers: string; when: string; href: string; field?: string }[] };
export type HomeIn = { now: Date; items: CeremonyItem[]; waiting: number | null; mail: number | null };
export type HomeRow = { kind: string; what: string; title: string; when: string; href: string };
export type Home = { today: HomeRow[]; fresh: HomeRow[]; waiting: number | null; mail: number | null };

const day = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** a ceremony's own link is a hash on THE DASHBOARD (ceremonies.js reads it) */
const open = (href: string) => (href.startsWith("#") ? `/dashboard${href}` : href);

/** HOME (plan 2.3): what is on today, what is new to you, what waits on you, and your unread letters */
export function home(i: HomeIn): Home {
  const rows: HomeRow[] = i.items.flatMap((it) => it.fresh.map((r) => ({
    kind: it.kind, what: it.one, title: [r.field, r.covers || r.long].filter(Boolean).join(" · "), when: r.when, href: open(r.href),
  })));
  rows.sort((a, b) => b.when.localeCompare(a.when));
  const today = day(i.now);
  return { today: rows.filter((r) => r.when.startsWith(today)), fresh: rows.slice(0, 8), waiting: i.waiting, mail: i.mail };
}

/** how many letters wait, from what Fields answers to /api/dmail; null when it says nothing we can count */
export function unread(answer: unknown): number | null {
  const a = answer as { waiting?: unknown; letters?: { read?: boolean }[] } | null;
  if (Array.isArray(a?.waiting)) return a.waiting.length;
  if (Array.isArray(a?.letters)) return a.letters.filter((l) => !l?.read).length;
  return null;
}

export type Hit = { group: string; title: string; text: string; href: string };

/** one search (plan 2.4): HELP's entries and whatever the viewer may already open, each word of the query found */
export function search(q: string, help: Entry[], more: Hit[] = [], limit = 20): Hit[] {
  const words = q.toLowerCase().split(/\s+/).filter((w) => w.length > 1).slice(0, 8);
  if (!words.length) return [];
  const all: Hit[] = [
    ...more,
    ...help.map((e) => ({ group: e.group, title: e.title, text: e.text, href: e.open ?? `/help#${e.id}` })),
  ];
  const scored = all.map((h) => {
    const t = h.title.toLowerCase(), x = h.text.toLowerCase();
    if (!words.every((w) => t.includes(w) || x.includes(w))) return null;
    return { h, s: words.reduce((n, w) => n + (t.includes(w) ? 3 : 0) + (t.startsWith(w) ? 2 : 0) + (x.includes(w) ? 1 : 0), 0) };
  }).filter((r): r is { h: Hit; s: number } => !!r);
  scored.sort((a, b) => b.s - a.s || a.h.title.localeCompare(b.h.title));
  return scored.slice(0, limit).map(({ h }) => ({ ...h, text: h.text.replace(/\s+/g, " ").slice(0, 200) }));
}
