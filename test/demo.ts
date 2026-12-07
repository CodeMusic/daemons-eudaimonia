// Fields to look at, not to use: a made-up sign-in and made-up answers over EUDAIMONIA's real daemons. Kept in memory.
//   node test/demo.ts   ->   http://127.0.0.1:4753/  (in its console: document.cookie = "eudaimonia=demo")
import { join } from "node:path";
import { Answerer } from "../src/dmail/answerer.ts";
import { type Daemon, Letters } from "../src/dmail/letters.ts";
import { DMail } from "../src/dmail/routes.ts";
import { Engine } from "../src/engine.ts";
import { Eudaimonia } from "../src/eudaimonia.ts";
import type { Say } from "../src/hub.ts";
import { makeServer } from "../src/server.ts";
import { Store } from "../src/store.ts";

const real = process.env.EUDAIMONIA_URL || "http://127.0.0.1:4741";
const eud = new Eudaimonia(real, (async (u: string, o: RequestInit) => {
  const p = new URL(u).pathname;
  if (p === "/api/me") return Response.json({ account: { id: "demo", name: "DEMO", kind: "person", admin: true } });
  if (p === "/api/company/log") return Response.json({ daemons: org });
  if (p === "/api/company") return Response.json({ fields: [{ name: "Worlds", lanes: ["game", "story", "audio", "art"] },
    { name: "Companions", lanes: ["app", "esp32", "pi-zero", "body"] }, { name: "Platform", lanes: ["hub", "playground", "docs", "ops"] }] });
  return fetch(real + p, { signal: o.signal });   // never with a cookie: what the public may see
}) as typeof fetch);
const store = new Store(":memory:");
const say: Say = async (o) => {
  await new Promise((r) => setTimeout(r, 1500));
  if (o.patient) return `(made up) ${o.name} here. It is not among what I have.\n\nTICKET: A made-up thing to do`;
  return o.how.startsWith("Do not answer") ? "art, game" : `(made up for the demo) I am ${o.name}. ${o.about.split("\n").find((l) => l.startsWith("In hand"))?.slice(0, 160)}`;
};
const engine = new Engine(store, eud, say);
// D-Mail's letters, made up too
const org: Daemon[] = ["game", "art", "app", "ops"].map((lane) => ({ lane, role: lane === "art" ? "resolution-conductor" : "engineer", field: ["game", "art"].includes(lane) ? "field-1" : lane }));
const letters = new Letters(":memory:");
letters.send(org, "app", { kind: "request", subject: "May T-1 come sooner?", body: "(made up)\n\nTwo of my tickets wait on it.", tickets: ["T-1"] });
letters.send(org, "ops", { kind: "rung-request", subject: "I would like to run the builds", body: "(made up) Six merges built by hand, none failed." });
letters.forward(org, "art", letters.send(org, "game", { kind: "feedback", subject: "The reviews are helping", body: "(made up) Art caught two things I missed." }), "(made up) I think so too.");
letters.send(org, "game", { kind: "complaint", subject: "My tickets change while I work", body: "(made up)" });
letters.setCap(3);
letters.send(org, "app", { kind: "compliment", subject: "The harness is quick now", body: "(made up)" });
const dmail = new DMail(letters, async () => null, false, async () => "T-0"), port = Number(process.env.PORT || 4753);
makeServer({ store, eud, engine, dmail, answerer: new Answerer({ letters, eud, say }), web: join(import.meta.dirname, "../web"), signIn: 4741 }).listen(port, "127.0.0.1", () => console.log(`fields demo: http://127.0.0.1:${port}/`));
