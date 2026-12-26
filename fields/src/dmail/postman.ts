// The postman (T-793): what D-Mail emails, carried. postman.py does the mail, with the mail code Rover's own email has
// (daemons-hermes), and keeps nothing; this says what goes, and takes in what came.
import { spawn } from "node:child_process";
import { join } from "node:path";
import type { Book } from "./book.ts";
import type { Incoming, Letters } from "./letters.ts";

/** one errand: JSON in, JSON out. Rejects when it could not be done or said nothing. */
export type Errand = (job: Record<string, unknown>) => Promise<any>;

export const python: Errand = (job) => new Promise((ok, no) => {
  const p = spawn("/usr/bin/python3", ["-I", join(import.meta.dirname, "postman.py")], { stdio: ["pipe", "pipe", "ignore"], timeout: 180_000 });
  let out = "";
  p.stdout.setEncoding("utf8").on("data", (c) => { out += c; });
  p.stdin.on("error", () => { /* said by close */ });
  p.on("error", no);
  p.on("close", (code) => { try { if (code !== 0) throw 0; ok(JSON.parse(out)); } catch { no(new Error("the postman stopped")); } });
  p.stdin.end(JSON.stringify(job));
});

/** Why this email may not go now, or null. THE LAST DOOR (E-178): asked of everyone on it, just before it goes. */
async function held(o: { to: string[]; how: "in" | "start" }, book: Book): Promise<string | null> {
  for (const one of o.to) { const v = await book.may(one, o.how); if (!v.may) return v.wait ? v.why : `${one}: ${v.why}`; }
  return null;
}

/** one round: everything waiting sent, one at a time, then the inboxes looked in */
export async function round(letters: Letters, go: Errand, book: Book, log: (l: string) => void = () => {}) {
  for (let o; (o = letters.nextOut());) {
    const no = await held(o, book).catch(() => "the contacts could not be asked");
    if (no) { letters.wentOut(o.letter, "failed", no); continue; }
    try {
      const r = await go({ do: "send", ...o });
      letters.wentOut(o.letter, r.status === "sent" || r.status === "failed" ? r.status : "unknown", String(r.why ?? ""));
    } catch (e) { letters.wentOut(o.letter, "unknown", (e as Error).message); log(`email ${o.letter}: ${(e as Error).message}`); }
  }
  const waits = letters.awaited();
  // looked in even when nothing is awaited only once there are marks to keep; before that there is no reason to
  if (!waits.ids.length) return;
  // only those who may write in are read. When that can't be told now, the inbox is left as it is, so nothing is missed.
  const people: string[] = [];
  for (const one of waits.people) { const v = await book.may(one, "in"); if (v.may) people.push(one); else if (v.wait) return; }
  const r = await go({ do: "look", ids: waits.ids, people, marks: letters.marks() });
  for (const m of r.letters as Incoming[]) letters.cameIn(m);
  letters.setMarks(r.marks);   // after: one taken in twice is told by its id, one lost is lost
}

export function postman(letters: Letters, book: Book, log: (l: string) => void, every = 60_000) {
  const again = async () => { try { await round(letters, python, book, log); } catch (e) { log(`email: ${(e as Error).message}`); } setTimeout(again, every).unref(); };
  void again();
}
