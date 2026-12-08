// C-767 (the user, 2026-12-07): the project lead, by text. RoverByte (Hermes, on this machine) carries what the lead texted
// and then said yes to. One random key, in a file only this account can read, says it is RoverByte; it works from this
// machine alone, with no proxy between, and stands for the one admin the file names -- for the short list below and nothing
// else. Deleting the file shuts it at once. With no file there is no such door.
//   {"key": "<at least 32 characters>", "account": "<an admin's name>"}   mode 0600
import { createHash, timingSafeEqual } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { type Account, type Accounts, Refused } from "./accounts.ts";
import { proxied } from "./reach.ts";

const digest = (v: string) => createHash("sha256").update(v).digest();
const LOCAL = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);

/** whom the key stands for. Read each time: a key taken away, or an account no longer an admin's, counts at once. */
export function byText(file: string | null | undefined, key: string, address: string | undefined, headers: Record<string, string | string[] | undefined>, accounts: Accounts): Account {
  const no = new Refused("That key opens nothing here.", 401);
  if (!file || !LOCAL.has(address ?? "") || proxied(headers)) throw no;
  let has: { key?: unknown; account?: unknown };
  try {
    if (statSync(file).mode & 0o077) throw no;   // someone else could read it
    has = JSON.parse(readFileSync(file, "utf8"));
  } catch { throw no; }
  if (typeof has.key !== "string" || has.key.length < 32 || typeof has.account !== "string" || !timingSafeEqual(digest(key), digest(has.key))) throw no;
  const a = accounts.byName(has.account);
  if (!a || !a.admin || a.kind !== "person" || a.disabled || a.mustChange || a.firstPassword) throw no;
  return a;
}

/** what may be done by text as the lead. What a lane holds in mind is not read by text, nor is anything else. */
export function mayByText(method: string, path: string, body: Record<string, unknown>): boolean {
  if (method === "GET") return ["/api/me", "/api/company", "/api/company/log", "/api/notices"].includes(path);
  if (method !== "POST") return false;
  if (/^\/api\/ticket\/[A-Z]-[0-9]+\/answer$/.test(path)) return true;
  if (path === "/api/stop") return body.which !== "all";   // one lane, paused or not
  return path === "/api/company/log" && (body.do === "rule-time-off" || body.do === "rule-feat");
}
