// E-54, THE TESTS: each repository's and suite's latest result, when, and the tickets it covers. Every word DRAFT.
import { $, ago, api, el } from "./ui.js";

const openTicket = (id) => document.dispatchEvent(new CustomEvent("open-ticket", { detail: id }));

function suite(s) {
  const state = s.ok == null ? "RUNNING" : s.ok ? "PASS" : "FAIL";
  return el("li", { class: "change" }, el("span", { class: `tag repo t-${state.toLowerCase()}` }, state),
    el("span", { class: "change-body" },
      s.url ? el("a", { href: s.url, target: "_blank", rel: "noopener", class: "subject" }, `${s.title}: ${s.suite}`)
        : el("span", { class: "subject" }, `${s.title}: ${s.suite}`),
      el("small", { class: "dim" }, [ago(s.at), s.tier, s.since && `failing since ${ago(s.since)}`, s.running && "a newer run is going", s.subject]
        .filter(Boolean).join(" · "), " ", s.tickets.map((id) => el("button", { class: "link tid", onclick: () => openTicket(id) }, id)))));
}

async function load() {
  const box = $("tests");
  if (!box) return;
  let tests = null, why = "";
  try { ({ tests, why = "" } = await api("GET", "/api/tests")); } catch (e) { why = e.message; }
  if (!tests) { if (!box.querySelector("li")) box.replaceChildren(el("p", { class: "dim" }, why || "No tests read.")); return; }
  box.replaceChildren(...[
    tests.suites.length ? el("ul", { class: "changes" }, tests.suites.map(suite)) : el("p", { class: "dim small" }, "No suite has run yet."),
    tests.why && el("p", { class: "dim small" }, `Not all read: ${tests.why}.`)].filter(Boolean));
}

await load();
setInterval(() => { if (document.visibilityState === "visible") load().catch(() => {}); }, 5 * 60 * 1000);
