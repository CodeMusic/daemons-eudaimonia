// E-80 (the user, 2026-12-07): who sees the lanes' working memory and what each machine is at -- the admins only, unless an
// admin lets everyone signed in, observers too. A memory its daemon keeps private is an admin's whatever is chosen (mind.ts).
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { Refused } from "./accounts.ts";

export const SIGHTS = ["admins", "observers"] as const;
export type SightTo = (typeof SIGHTS)[number];

export class Sight {
  private readonly file: string | null;
  private now: SightTo = "admins";
  constructor(file: string | null) {
    this.file = file;
    if (file) try { if (JSON.parse(readFileSync(file, "utf8"))?.to === "observers") this.now = "observers"; } catch { /* the admins only */ }
  }
  get to() { return this.now; }
  set(to: unknown): SightTo {
    if (!(SIGHTS as readonly unknown[]).includes(to)) throw new Refused("Send {to: admins | observers}.");
    if (this.file) {
      mkdirSync(dirname(this.file), { recursive: true });
      writeFileSync(this.file + ".new", JSON.stringify({ to }), { mode: 0o600 }); renameSync(this.file + ".new", this.file);
    }
    return (this.now = to as SightTo);
  }
}
