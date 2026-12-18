// T-896: READY TO MERGE. What waits for the user's merge, then what is on its way there and who it waits on. Every word DRAFT.
import { $, ago, api, el, plural } from "./ui.js";

let v = null;
const CHECKS = { passed: "checks passed", running: "checks running", failed: "CHECKS FAILED", none: "no checks" };
const name = (l) => (l === "user" ? "you" : v.names[l] ? `${v.names[l]} (${l})` : l);
const names = (ls) => ls.map(name).join(" and ");

function pull(p) {
  const clash = p.mergeable === "CONFLICTING";
  return el("li", {}, el("a", { href: p.url, target: "_blank", rel: "noopener" }, `${p.title} #${p.number} ↗`), " ",
    el("span", { class: `tag${p.checks === "failed" ? " warn" : ""}` }, CHECKS[p.checks]), clash && el("span", { class: "tag warn" }, "CONFLICTS"));
}

function way(r) {
  if (r.prs.some((p) => p.mergeable === "CONFLICTING")) return `Waits on ${name(r.lane)}, to bring it up to date with what was merged since.`;
  if (r.state === "changes") return `Back with ${name(r.lane)}: changes are needed.`;
  if (r.state === "signing") return r.waits.length ? `Approved. Waits on ${names(r.waits)} to sign it.` : "Approved. Its Conductor is asked to sign it at the next run.";
  return r.waits[0]?.startsWith("a review") ? "It changed since its review, so it is reviewed again." : `Waits on a review by ${names(r.waits)}.`;
}

function row(r) {
  const yes = r.reviews.filter((x) => x.verdict === "Approve").map((x) => x.lane), err = el("p", { class: "error", role: "alert" }), form = el("div", {});
  const send = async (approval, b) => {
    b.disabled = true; err.textContent = "";
    try { await api("POST", `/api/ticket/${r.ticket}/approval`, { approval }); await load(); } catch (e) { err.textContent = e.message; b.disabled = false; }
  };
  const ask = () => {
    const why = el("input", { required: true, minlength: 3, maxlength: 200 }), go = el("button", { class: "primary" }, "ONLY I MERGE IT");
    const f = el("form", { class: "ending" }, el("label", {}, "Why it needs you ", why), el("div", { class: "actions" }, el("button", { type: "button", onclick: () => form.replaceChildren() }, "NOT NOW"), go));
    f.addEventListener("submit", (e) => { e.preventDefault(); void send(why.value, go); });
    form.replaceChildren(f); why.focus();
  };
  const left = v.merge === "auto" && r.state === "ready" && (r.flag.length || r.rules.length ? "" : r.auto.length ? `AUTO MERGE leaves it to you: ${r.auto.join("; ")}.` : "AUTO MERGE takes it at its next run.");
  return el("div", { class: "re-row rd-row" }, el("div", { class: "re-what" },
    el("a", { href: `/dashboard#ticket=${r.ticket}` }, r.ticket), " ", r.title,
    el("ul", { class: "rd-prs" }, r.prs.map(pull)),
    el("div", { class: "dim small" }, `By ${name(r.lane)}.`, !!yes.length && ` Approved by ${names(yes)}.`, r.sign?.verdict === "Ready to merge" && ` Signed by ${name(r.sign.lane)}.`),
    r.state !== "ready" && el("div", { class: "small" }, way(r)),
    [...r.flag, ...r.rules].map((f) => el("div", { class: "small" }, el("span", { class: "tag warn" }, "NEEDS YOU"), " ", f)),
    left && el("div", { class: "dim small" }, left),
    r.flag.length ? el("button", { class: "link small", onclick: (e) => send("", e.target) }, "Let others merge it")
      : !r.rules.length && el("button", { class: "link small", onclick: ask }, "Only I merge it"), form, err));
}

function draw() {
  const ready = v.rows.filter((r) => r.state === "ready"), rest = v.rows.filter((r) => r.state !== "ready");
  $("rd-lede").textContent = v.at ? `${ready.length ? `${plural(ready.length, "ticket is", "tickets are")} ready to merge.` : "Nothing is ready to merge."} Looked at ${ago(v.at)}, and again every half hour.`
    : "Nobody has looked yet. THE METRONOME does, every half hour.";
  $("rd-auto").checked = v.merge === "auto"; $("rd-auto").disabled = v.merge === null;
  $("rd-auto-said").textContent = v.merge !== "auto" ? "Off: you merge each of these, on GitHub." : v.stopped ? "On, and held: STOP is on." : "On: the script merges what is whole, every half hour.";
  $("rd-rows").replaceChildren(
    el("section", { class: "re-section" }, el("h2", {}, `READY TO MERGE (${ready.length})`), ready.length ? ready.map(row) : el("p", { class: "dim small" }, "What two channels approve and a Conductor signs comes here.")),
    el("section", { class: "re-section" }, el("h2", {}, `ON THE WAY (${rest.length})`), rest.length ? rest.map(row) : el("p", { class: "dim small" }, "No pull request is in Code Review.")));
}

async function load() {
  try { v = await api("GET", "/api/ready"); $("rd-error").textContent = ""; $("rd-page").hidden = false; draw(); }
  catch (e) { $("rd-page").hidden = true; $("rd-error").textContent = e.status === 401 ? "Sign in as an admin first, on THE DASHBOARD." : e.message; }
}
$("rd-auto").addEventListener("change", async (e) => {
  const on = e.target.checked;
  e.target.disabled = true;
  try { await api("POST", "/api/metronome", { merge: on ? "auto" : "me" }); await load(); } catch (x) { e.target.checked = !on; $("rd-error").textContent = x.message; }
  e.target.disabled = false;
});
await load();
