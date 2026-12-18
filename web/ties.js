// T-897: what a ticket is tied to, on its page: the Challenge it is a Waystep of, its own Waysteps, its links, and (for a QA
// ticket) the ones it tests together. An admin changes them; anyone reads them. Every word DRAFT.
import { api, el, plural } from "./ui.js";
import { ELSEWHERE } from "./ladder.js";

const KINDS = { relates: ["Related to", "Related to"], blocks: ["Blocks", "Blocked by"], follows: ["Comes after", "Comes before"], "made-from": ["Made from", "Made into"] };

/** `links`: PRAXIS's, from the ticket's page; `open` shows another ticket; `moved` is called after a change */
export function tiesBox(t, links, open, moved) {
  const x = t?.ties, can = !!t?.canState;
  if (!x) return null;
  const err = el("p", { class: "error", role: "alert" }), form = el("div", {});
  const send = async (what, body, at) => {
    err.textContent = ""; at.disabled = true;
    try { await api("POST", `/api/ticket/${encodeURIComponent(t.id)}/${what}`, body); moved(); } catch (e) { err.textContent = e.message; at.disabled = false; }
  };
  const ask = (go, ...inside) => (submit) => {
    const b = el("button", { class: "primary" }, go), f = el("form", { class: "ending" }, inside.flat(), el("div", { class: "actions" }, el("button", { type: "button", onclick: () => form.replaceChildren() }, "NOT NOW"), b));
    f.addEventListener("submit", (e) => { e.preventDefault(); void submit(b); });
    form.replaceChildren(f);
    f.querySelector("input:not([type=checkbox]), select, textarea")?.focus();
  };
  const idBox = () => el("input", { required: true, pattern: "\\s*[TCEBtceb]-[0-9]+\\s*", placeholder: "T-540", size: 10 });
  const chip = (words, title, onclick) => can && el("button", { type: "button", class: "chip", title, onclick }, words);
  const off = (title, onclick) => can && el("button", { type: "button", class: "link tie-off", title, "aria-label": title, onclick }, "✕");
  const row = (r, extra, out) => el("li", { class: r.final ? "is-done" : "" }, el("button", { class: "link tid", onclick: () => open(r.id) }, r.id), ` ${r.title}`,
    el("span", { class: "dim small" }, ` · ${[r.status, r.lane ? `the ${r.lane} channel` : "no channel", ...extra].filter(Boolean).join(" · ")}`), out);

  const addStep = () => {
    const title = el("input", { required: true, maxlength: 200 }), lane = el("select", {}, el("option", { value: "" }, t.lane ? `the same (${t.lane})` : "no channel"), t.lanes.filter((l) => l !== t.lane).map((l) => el("option", { value: l }, l)));
    ask("ADD IT", el("p", { class: "small" }, "A ticket of its own inside this one. It starts with this Challenge's Quest, goal and cycle."), el("label", {}, "What is this part? ", title), el("label", {}, "Channel ", lane))
      ((b) => send("step", { title: title.value, lane: lane.value || undefined }, b));
  };
  const putIn = (into) => {
    const id = idBox();
    ask(into ? "PUT IT INSIDE" : "MOVE IT", el("label", {}, into ? "The ticket that is part of this one " : "The Challenge this is part of ", id))(async (b) => {
      if (!into) return send("step-of", { of: id.value }, b);
      err.textContent = ""; b.disabled = true;
      try { await api("POST", `/api/ticket/${encodeURIComponent(id.value.trim().toUpperCase())}/step-of`, { of: t.id }); moved(); } catch (e) { err.textContent = e.message; b.disabled = false; }
    });
  };
  const addLink = () => {
    const as = el("select", {}, [["relates", "is related to"], ["blocks", "blocks"], ["follows", "comes after"], ["tests", "tests, together with others"]].map(([v, w]) => el("option", { value: v }, w))), id = idBox();
    ask("LINK IT", el("label", {}, "This ticket ", as), el("label", {}, "The other ticket ", id))((b) => send("link", { to: id.value, as: as.value }, b));
  };
  const failed = () => {
    const picks = x.tests.filter((r) => r.done).map((r) => [r.id, el("input", { type: "checkbox" }), r]), why = el("textarea", { rows: 2, maxlength: 1000, required: true });
    ask("THESE FAILED", el("p", { class: "small" }, "The ones you tick are opened again, with why. The rest are marked Tested."), picks.map(([, box, r]) => el("label", { class: "tie-pick" }, box, ` ${r.id} ${r.title}`)), el("label", {}, "What is wrong", why))
      ((b) => send("qa", { do: "fail", failed: picks.filter(([, box]) => box.checked).map(([id]) => id), why: why.value }, b));
  };

  const ended = x.steps.filter((r) => r.final).length, all = !!x.steps.length && ended === x.steps.length;
  const counts = !x.split && !x.of ? null : x.of ? (x.counts ? `It counts as ${x.size ?? "a usual one"} in TEMPO.` : `Its work is counted in ${x.of.id}.`)
    : x.counts ? "This Challenge's own estimate counts in TEMPO; none of its Waysteps has one." : "Its Waysteps' estimates count in TEMPO, and this one's does not.";
  const steps = !x.of && (!!x.steps.length || (can && !t.final)) && el("section", { class: "ties" },
    el("h3", { title: ELSEWHERE.waystep }, `WAYSTEPS${x.steps.length ? ` (${ended} of ${x.steps.length} finished)` : ""}`),
    x.steps.length ? el("ul", {}, x.steps.map((r) => row(r, [r.estimate && `estimate ${r.estimate}`], off(`Take ${r.id} out of ${t.id}`, async (e) => {
      err.textContent = ""; e.target.disabled = true;
      try { await api("POST", `/api/ticket/${encodeURIComponent(r.id)}/step-of`, { of: "" }); moved(); } catch (bad) { err.textContent = bad.message; e.target.disabled = false; }
    })))) : null,
    all && !t.final && el("p", { class: "tag warn" }, "ALL FINISHED: CHECK THAT THEY WORK TOGETHER"),
    !!x.steps.length && !all && !t.final && el("p", { class: "dim small" }, "It can be finished once these are."),
    !t.final && el("div", { class: "ends" }, chip("ADD A WAYSTEP", "A new ticket inside this one", addStep), chip("PUT ONE INSIDE", "A ticket there is already becomes part of this one", () => putIn(true)),
      !x.steps.length && chip("MOVE IT INSIDE ANOTHER", "This ticket becomes a Waystep", () => putIn(false))));
  const tests = !!x.tests.length && el("section", { class: "ties" }, el("h3", {}, `TESTED TOGETHER (${plural(x.tests.length, "ticket")})`),
    el("ul", {}, x.tests.map((r) => row(r, [r.done && (r.testing || "testing not said yet")], off(`Take ${r.id} out of the set`, (e) => send("link", { to: r.id, as: "tests", off: true }, e.target))))),
    el("div", { class: "ends" }, chip("START TESTING", "Its finished tickets are Testing in progress", (e) => send("qa", { do: "start" }, e.target)),
      chip("ALL PASSED", "Every one is marked Tested", (e) => send("qa", { do: "pass" }, e.target)), chip("SOME FAILED", "Those are opened again, the rest are Tested", failed)));
  const said = [
    ...(x.duplicateOf ? [["A duplicate of", x.duplicateOf.id]] : []), ...x.duplicates.map((r) => ["Repeated by", r.id]), ...x.testedBy.map((r) => ["Tested in", r.id]),
    ...links.filter((l) => !(l.type === "relates" && (l.to === x.duplicateOf?.id || x.duplicates.some((r) => r.id === l.to)))).map((l) => [(KINDS[l.type] ?? [l.type, l.type])[l.toward ? 0 : 1], l.to, l.type in KINDS && l.type !== "made-from"])];
  const linked = (!!said.length || can) && el("section", { class: "ties" }, el("h3", {}, "LINKED"),
    said.length ? el("ul", {}, said.map(([w, id, mine]) => el("li", {}, el("span", { class: "dim" }, `${w} `), el("button", { class: "link tid", onclick: () => open(id) }, id), mine && off(`Unlink ${id}`, (e) => send("link", { to: id, off: true }, e.target))))) : null,
    el("div", { class: "ends" }, chip("LINK IT", "To another ticket", addLink)));
  return el("div", { class: "ties-all" },
    x.of && el("p", { class: "tie-of", title: ELSEWHERE.waystep }, "A WAYSTEP OF ", el("button", { class: "link", onclick: () => open(x.of.id) }, `${x.of.id} ${x.of.title}`), el("span", { class: "dim small" }, ` · ${x.of.status}`),
      off(`Take it out of ${x.of.id}`, (e) => send("step-of", { of: "" }, e.target))),
    steps, counts && el("p", { class: "dim small" }, counts), tests, linked, form, err);
}
