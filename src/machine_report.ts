// E-26: this machine tells EUDAIMONIA how much work it is doing (machines.ts), once a minute when kept running as a login
// agent (./bindEudaimonia.sh machine always). The site and the machines' key are in ~/.eudaimonia-machines.env (0600):
//   EUDAIMONIA_MACHINES_KEY=<a random secret, the same on every machine>   EUDAIMONIA_SITE=http://roverbyteseer:4741
//   EUDAIMONIA_MACHINE_NAME=M2cBook   (else this machine's host name)
// The machine the site runs on needs none of this: the site samples itself.
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { sample } from "./machines.ts";

export function machinesEnv(text: string): { key: string; site: string; name: string | null } | null {
  const v: Record<string, string> = {};
  for (const line of text.split("\n")) {
    const m = /^\s*(?:export\s+)?([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && !line.trimStart().startsWith("#")) v[m[1]] = m[2].replace(/^(["'])(.*)\1$/, "$2");
  }
  return v.EUDAIMONIA_MACHINES_KEY ? { key: v.EUDAIMONIA_MACHINES_KEY, site: (v.EUDAIMONIA_SITE || "http://roverbyteseer:4741").replace(/\/+$/, ""),
                                       name: v.EUDAIMONIA_MACHINE_NAME || null } : null;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const file = process.env.EUDAIMONIA_MACHINES_ENV || join(homedir(), ".eudaimonia-machines.env");
  const env = existsSync(file) ? machinesEnv(readFileSync(file, "utf8")) : null;
  if (!env) { console.error(`machine: no EUDAIMONIA_MACHINES_KEY in ${file}`); process.exit(78); }
  const s = await sample({ name: env.name ?? undefined });
  try {
    const r = await fetch(`${env.site}/api/machines`, { method: "POST", signal: AbortSignal.timeout(15_000),
      headers: { "content-type": "application/json", "x-machines-key": env.key }, body: JSON.stringify(s) });
    console.log(`machine: ${s.name} told ${env.site}: ${r.status}`);
    if (!r.ok) process.exitCode = 1;
  } catch (e) { console.log(`machine: ${env.site} can't be reached (${(e as Error).message})`); process.exitCode = 1; }
}
