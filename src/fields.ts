// E-78 (the user, 2026-12-07): FIELDS and D-MAIL on THE DASHBOARD, at /fields/. Fields' own server (fields/ here, port
// 4743) answers the house and the tailnet only; this site serves its pages to the signed in and relays only the calls
// those pages make (server.ts decides who). It is asked with the person's own sign-in cookie, so it knows whose chats
// are whose, and with nothing else they sent: no lane's key, no address, no other cookie.

const PAGES = new Set(["", "index.html", "app.js", "ui.js", "style.css", "dmail.html", "dmail.js", "dmail.css"]);
/** Fields' path for one of its pages (/fields/app.js -> /app.js), or null */
export const fieldsPage = (path: string): string | null => (PAGES.has(path.slice("/fields/".length)) ? path.slice("/fields".length) : null);

const CALLS: [string, RegExp][] = [
  ["GET", /^\/api\/(me|roster|comms|comms\/people|dmail|dmail\/people)$/],
  ["POST", /^\/api\/(comms|dmail)$/],
  ["GET", /^\/api\/comms\/[0-9a-f-]{36}\/messages$/],
  ["POST", /^\/api\/comms\/[0-9a-f-]{36}\/(messages|close|drafts\/\d{1,12})$/],
];
/** Fields' path for a call its pages make, or null when they make no such call */
export function fieldsCall(method: string, path: string, q: URLSearchParams): string | null {
  const p = path.slice("/fields".length);
  if (!CALLS.some(([verb, re]) => verb === method && re.test(p))) return null;
  const after = q.get("after");
  return method === "GET" && after && /^\d{1,12}$/.test(after) ? `${p}?after=${after}` : p;
}

/** Ask Fields as the person whose cookie this is; null when it does not answer. */
export async function askFields(url: string, method: string, path: string, cookie: string, body?: string) {
  const at = new URL(url);
  try {
    const r = await fetch(at.origin + path, { method, body, redirect: "error", signal: AbortSignal.timeout(30_000),
      headers: { cookie, ...(method === "POST" ? { origin: at.origin, "content-type": "application/json" } : {}) } });
    return { status: r.status, type: r.headers.get("content-type") ?? "application/octet-stream", data: Buffer.from(await r.arrayBuffer()) };
  } catch { return null; }
}

// The daemon apps, COMMS (spec 6: "every message carries its sender's sprite and mood face"). Fields carries no mood, so the
// site answers GET /fields/api/faces itself, beside Fields' calls: each lane's face from the mind the social clock last read
// at the hub. Fields is work, so the work mask holds (DAEBOOK spec, the mask: strong moods leak): only a strong feeling shows.
import { MOOD_AXES, type MoodAxis } from "./mood_words.ts";
export type WorkFace = "glad" | "love" | "proud" | "wow" | "sad" | "mad" | "yikes";
const LEAKS = 5;
/** the mood furthest from the middle, once it is strong enough to show through the mask */
export function strongMood(mood: Readonly<Record<string, number>>): { axis: MoodAxis; value: number } | null {
  const top = MOOD_AXES.reduce<[MoodAxis, number] | null>((a, axis) => { const v = mood[axis] ?? 0; return !a || Math.abs(v) > Math.abs(a[1]) ? [axis, v] : a; }, null);
  return top && Math.abs(top[1]) >= LEAKS ? { axis: top[0], value: top[1] } : null;
}
/** the strong feeling that shows at work and the face it shows, or null while the mask holds */
export function workFeeling(mood: Readonly<Record<string, number>>): { axis: MoodAxis; value: number; face: WorkFace } | null {
  const top = strongMood(mood);
  if (!top) return null;
  const { axis, value } = top;
  const face: WorkFace | null = value > 0
    ? ({ glad: "glad", companionship: "love", belonging: "proud", engagement: "wow", excitement: "wow", sad: "sad", mad: "mad", afraid: "yikes" } as const)[axis]
    : axis === "glad" || axis === "companionship" || axis === "belonging" ? "sad" : null;   // a low glad is sadness; a low drive is just quiet
  return face && { axis, value, face };
}
export const workFace = (mood: Readonly<Record<string, number>>): WorkFace | null => workFeeling(mood)?.face ?? null;
