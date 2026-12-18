// E-82: HOME. Who is here, then THE DASHBOARD's facts in the frame: what waits and who is working above, the rest below.
import { $, api, el, plural } from "./ui.js";

if (location.hash) location.replace("/dashboard" + location.hash);   // a link from before THE DASHBOARD had a page of its own: /#ticket=T-1
const r = await api("GET", "/api/me").catch(() => null);
if (!r) document.body.prepend(el("p", { class: "error", role: "alert" }, "The site didn't answer. ", el("a", { href: "/home" }, "Try again")));
if (r && (!r.account || r.limited)) location.replace(r.account ? "/dashboard" : "/");   // a password to change is changed on THE DASHBOARD
const me = r?.account;
$("home-name").textContent = me?.name ?? "";
// as THE DASHBOARD's own tabs (app.js, E-78)
const fields = !!(me && r.fields && me.level !== "host" && me.level !== "guest" && me.kind === "person");
$("home-fields").hidden = !fields;
$("home-dmail").hidden = !(fields && me.admin);
$("home-workspace").hidden = me?.level === "guest";   // E-127
$("home-dials").hidden = me?.level === "guest" && !r.guest?.includes("dials");
$("home-almanac").hidden = !(me?.admin && me.kind === "person");   // E-134: the CEO's way back to THE ALMANAC
$("frame").hidden = !me || r.limited;
$("home-signout").addEventListener("click", async () => { await api("POST", "/api/signout"); location.replace("/"); });

const facts = (id, list) => $(id).replaceChildren(...list.filter(Boolean).map((f) => el("span", {}, f)));
async function load() {
  const [b, rel, m, mine] = (await Promise.allSettled(["/api/board", "/api/releases", "/api/machines", "/api/waiting"].map((p) => api("GET", p)))).map((x) => x.value);
  const board = b?.board, machines = m?.machines ?? [], busy = machines.filter((x) => x.stale || x.busy.length);
  facts("top-facts", [board && `${(me.admin ? board.waiting.length : 0) + (mine?.waiting.length ?? 0)} waiting on you`, board && `${plural(board.lanes.filter((l) => l.working.length).length, "channel")} working`]);
  facts("foot-facts", [board && `${plural(board.projects.reduce((n, p) => n + p.open, 0), "ticket")} open`, rel?.releases?.[0] && `newest release ${rel.releases[0].name}`,
                       machines.length && (busy.length ? `look at ${busy.map((x) => x.name).join(", ")}` : "every machine well")]);
}
if (!$("frame").hidden) {
  await load();
  setInterval(() => { if (document.visibilityState === "visible") load(); }, 60_000);
}
