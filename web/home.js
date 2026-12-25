// E-82: HOME. Who is here, then THE DASHBOARD's facts in the frame: what waits and who is working above, the rest below.
import { $, api, el, plural } from "./ui.js";
import { grown, seed } from "./seed.js";   // E-83
import { lockedLine } from "./locked.js";
import { growing } from "./will_guest.js";
import { keys } from "./accord.js";   // E-168
import { plain, score } from "./accord_model.js";
import { theoriaNext } from "./theoria_next.js";   // E-171
import { middle } from "./bar.js";   // E-139: the bar says who is here

if (location.hash) location.replace("/dashboard" + location.hash);   // a link from before THE DASHBOARD had a page of its own: /#ticket=T-1
const r = await api("GET", "/api/me").catch(() => null);
if (!r) document.body.prepend(el("p", { class: "error", role: "alert" }, "The site didn't answer. ", el("a", { href: "/home" }, "Try again")));
if (r && (!r.account || r.limited)) location.replace(r.account ? "/dashboard" : "/");   // a password to change is changed on THE DASHBOARD
const me = r?.account;
// as THE DASHBOARD's own tabs (app.js, E-78)
const fields = !!(me && r.fields && me.level !== "host" && me.level !== "guest" && me.kind === "person");
$("home-fields").hidden = !fields;
$("home-dmail").hidden = !(fields && me.admin);
$("home-workspace").hidden = me?.level === "guest" && !r.guest?.includes("workspace");   // E-127, E-165
$("home-dials").hidden = me?.level === "guest" && !r.guest?.includes("dials");
$("frame").hidden = !me || r.limited;
const top = el("p", { class: "facts", id: "top-facts" });
middle(top);

const facts = (id, list) => $(id).replaceChildren(...list.filter(Boolean).map((f) => el("span", {}, f)));
async function load() {
  const [b, rel, m, mine] = (await Promise.allSettled(["/api/board", "/api/releases", "/api/machines", "/api/waiting"].map((p) => api("GET", p)))).map((x) => x.value);
  const board = b?.board, machines = m?.machines ?? [], busy = machines.filter((x) => x.stale || x.busy.length);
  facts("top-facts", [board && `${(me.admin ? board.waiting.length : 0) + (mine?.waiting.length ?? 0)} waiting on you`, board && `${plural(board.lanes.filter((l) => l.working.length).length, "channel")} working`]);
  facts("foot-facts", [board && `${plural(board.projects.reduce((n, p) => n + p.open, 0), "ticket")} open`, rel?.releases?.[0] && `newest release ${rel.releases[0].name}`,
                       machines.length && (busy.length ? `look at ${busy.map((x) => x.name).join(", ")}` : "every machine well")]);
}
/** E-83: the will that is planted, and how far it has grown; a guest sees one its caller opened, or that there is one */
async function will() {
  const v = await api("GET", "/api/will").catch(() => null), g = v?.growing;
  $("home-will").hidden = !g && !v?.locked;
  if (!g && v?.locked) $("home-will-is").replaceChildren(lockedLine("will"));
  if (g) $("home-will-is").replaceChildren(seed(g.growth?.stage), el("span", {}, el("p", { class: "will-words" }, `\u201C${g.will}\u201D`), el("span", { class: "dim small" }, v.guest ? growing(g) : grown(g))));
  // THE ACCORD: how it sounds, and the same in words
  const chord = () => {
    const id = document.activeElement?.id;
    $("home-accord").replaceChildren(...[keys(v.guest ? plain(g.growth?.stage) : score(g.accord.notes, g.accord.flowers), "home", chord), el("span", { class: "small dim" }, v.guest ? "The will, as a chord." : g.accord.words)].filter(Boolean));
    if (id) $(id)?.focus();
  };
  if (g) chord();
}
if (!$("frame").hidden) {
  void theoriaNext($("home-theoria"), me.level === "guest");
  if (me.level !== "guest" || r.guest?.includes("ceremonies")) will();
  await load();
  setInterval(() => { if (document.visibilityState === "visible") load(); }, 60_000);
}
