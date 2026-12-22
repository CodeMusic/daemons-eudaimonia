// E-64: a daemon's ladder on its own page -- what it is trusted to do without the user (DAEMONS' FRM/COMPANY.md, section 5).
// The user's switches: a rung granted, kept, suspended or taken back, with a word if they like. For a signed-in admin; the
// rules are the server's (src/company_log.ts). Every word DRAFT.
import { api, el } from "./ui.js";

const NAMES = { "open-tickets": "Open tickets of its own", "merge-own": "Merge its own pull requests, reviewed", "merge-engine": "The same, in the game's engine",
  build: "Build after a merge", release: "Release", "refine-field": "Propose its Field's refinement", reprioritise: "Reprioritise within its Field", "approve-time-off": "Approve its engineers' time off" };
const STATES = { none: "not held", requested: "asked for", granted: "held, not used yet", used: "used once: yours to rule on", kept: "held", suspended: "suspended",
  "taken-back": "taken back", declined: "declined" };
const MOVES = { granted: "GRANT", kept: "KEEP", suspended: "SUSPEND", "taken-back": "TAKE BACK", declined: "DECLINE" };

/** the ladder of a lane's daemon, drawn and kept drawn */
export function ladder(lane) {
  const box = el("div", { class: "ladders" }), words = new Map();   // what is half-written, kept when it is drawn again
  const load = async () => {
    let v;
    try { v = (await api("GET", `/api/company/ladders/${lane}`)).ladders; } catch { box.replaceChildren(); return; }
    box.replaceChildren(el("h3", {}, "TRUSTED TO"), ...v.map((l) => el("ol", { class: "pulls" }, l.map((r) => row(r)))));
  };
  const row = (r) => {
    const why = el("input", { "aria-label": "A word to its daemon", placeholder: "A word, if you like", maxlength: 4000 }), error = el("p", { class: "error", role: "alert", hidden: true });
    why.value = words.get(r.rung) ?? "";
    why.addEventListener("input", () => words.set(r.rung, why.value));
    const act = async (to, e) => {
      const b = e.currentTarget;
      b.disabled = true;
      try { await api("POST", "/api/company/log", { do: "rule-rung", lane, rung: r.rung, to, ...(why.value.trim() ? { why: why.value.trim() } : {}) }); words.delete(r.rung); await load(); document.dispatchEvent(new CustomEvent("ruled")); }
      catch (x) { error.textContent = x.message; error.hidden = false; b.disabled = false; }
    };
    return el("li", { class: `pull rung${r.held ? " held" : ""}` }, el("span", { class: "pull-body grow" },
      el("b", {}, NAMES[r.rung] ?? r.rung),
      el("small", { class: "dim" }, [STATES[r.state] ?? r.state, !r.held && r.waits].filter(Boolean).join(" · ")),
      r.notes.length ? el("details", {}, el("summary", { class: "dim small" }, "What was said"), el("ul", { class: "small" },
        r.notes.map((n) => el("li", {}, el("b", {}, n.by.startsWith("lane:") ? "It" : "You"), `: ${n.text}`)))) : null,
      r.can.length ? el("div", { class: "actions" }, why, r.can.map((to) => el("button", { class: to === "taken-back" ? "danger" : "", onclick: (e) => act(to, e) }, MOVES[to] ?? to))) : null, error));
  };
  load();
  return box;
}
