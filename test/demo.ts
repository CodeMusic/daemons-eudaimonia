// Fields to look at, not to use: a made-up sign-in and made-up answers over EUDAIMONIA's real daemons. Kept in memory.
//   node test/demo.ts   ->   http://127.0.0.1:4753/  (in its console: document.cookie = "eudaimonia=demo")
import { join } from "node:path";
import { Engine } from "../src/engine.ts";
import { Eudaimonia } from "../src/eudaimonia.ts";
import { makeServer } from "../src/server.ts";
import { Store } from "../src/store.ts";

const real = process.env.EUDAIMONIA_URL || "http://127.0.0.1:4741";
const eud = new Eudaimonia(real, (async (u: string, o: RequestInit) => {
  const p = new URL(u).pathname;
  if (p === "/api/me") return Response.json({ account: { id: "demo", name: "DEMO", kind: "person" } });
  if (p === "/api/company") return Response.json({ fields: [{ name: "Worlds", lanes: ["game", "story", "audio", "art"] },
    { name: "Companions", lanes: ["app", "esp32", "pi-zero", "body"] }, { name: "Platform", lanes: ["hub", "playground", "docs", "ops"] }] });
  return fetch(real + p, { signal: o.signal });   // never with a cookie: what the public may see
}) as typeof fetch);
const store = new Store(":memory:");
const engine = new Engine(store, eud, async (o) => {
  await new Promise((r) => setTimeout(r, 1500));
  return o.how.startsWith("Do not answer") ? "art, game" : `(made up for the demo) I am ${o.name}. ${o.about.split("\n").find((l) => l.startsWith("In hand"))?.slice(0, 160)}`;
});
makeServer({ store, eud, engine, web: join(import.meta.dirname, "../web"), signIn: 4741 }).listen(4753, "127.0.0.1", () => console.log("fields demo: http://127.0.0.1:4753/"));
