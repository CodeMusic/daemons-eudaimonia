// THE COMMONS (d-Suite stage 6, src/commons.ts): each culture's CHARTER, THE TABLE, what waits on the user, and THE
// LINEAGE. Anyone signed in proposes a line; the user rules (NO, NOT NOW, YES); THE CALL and THE LOOK BACK are the
// ceremony's, so only the user's hand has them here. Every word DRAFT.
import { $, api, el } from "./ui.js";

const KINDS = { norm: "NORM", ritual: "RITUAL", word: "WORD", tool: "TOOL", dial: "DIAL" };   // NORM first: a DIAL asks for more
const STATES = { proposed: "ON THE TABLE", parked: "PARKED", decided: "WAITING ON YOU", trial: "ON TRIAL", kept: "KEPT", dropped: "DROPPED",
                 changed: "CHANGED", vetoed: "NO", "not-now": "NOT NOW", refused: "REFUSED BY THE KEEL" };
let at = null;   // the culture shown

const say = (l) => [el("span", { class: `cm-kind cm-${l.kind}` }, KINDS[l.kind] ?? l.kind), " ", l.line,
  l.dial ? el("span", { class: "dim" }, ` (${l.dial} = ${l.value})`) : "", " ", el("span", { class: "dim" }, `${l.from}${l.trial ? `, trial from ${l.trial}` : ""}`)];

// 6.5 THE TALK: each member's hand on a line on THE TABLE, from its nature and mood now (commons.ts hand); an OBJECTION
// would stand at THE CALL unless answered, so it is what AN OBJECTION STANDS starts from
const HANDS = { consent: "consents", concern: "raises a hand", object: "objects" };
const objecting = (l) => (l.hands ?? []).filter((h) => h.say === "object").map((h) => `${h.lane}: ${h.why}`).join("; ");
const talk = (l) => (l.hands?.length ? el("p", { class: "dim cm-talk" }, "THE TALK: ",
  ...l.hands.flatMap((h, i) => [i ? " · " : "", el("span", { class: `cm-hand cm-${h.say}` }, `${h.lane} ${HANDS[h.say]}`), ` (${h.why})`])) : "");

function lineRow(l, admin, act) {
  const b = (label, body, ask) => el("button", { type: "button", onclick: async () => {
    const extra = ask ? prompt(ask, body.do === "call" ? objecting(l) : "") : null;
    if (ask && !extra) return;
    await act({ id: l.id, ...body, ...(ask ? { [body.do === "call" ? "objections" : "changed"]: extra } : {}) });
  } }, label);
  const tools = !admin ? [] : l.state === "decided" ? [b("NO", { do: "rule", to: "no" }), b("NOT NOW", { do: "rule", to: "not-now" }), b("YES", { do: "rule", to: "yes" })]
    : l.state === "proposed" || l.state === "parked" ? [b("PASSES", { do: "call", passed: true }), b("AN OBJECTION STANDS", { do: "call", passed: false }, "The objection that stood:")]
    : l.state === "trial" ? [b("KEPT", { do: "look-back", to: "kept" }), b("DROPPED", { do: "look-back", to: "dropped" }), b("CHANGED", { do: "look-back", to: "changed" }, "What it becomes:")] : [];
  return el("li", {}, ...say(l), l.objections ? el("p", { class: "dim cm-obj" }, `Objections: ${l.objections}`) : "",
    l.why ? el("p", { class: "dim cm-why" }, l.why) : "", talk(l), tools.length ? el("span", { class: "cm-acts" }, ...tools) : "");
}

// THE LINEAGE (d-Suite 6.9): this culture's lines as a tree -- a CHANGED line grows from the one it changed; a line SPREAD
// here from another culture says where it came from. Public at /api/commons/lineage: never who said it, never the talk.
async function lineage(box) {
  const { cultures, lines } = await api("GET", "/api/commons/lineage");
  const byId = new Map(lines.map((l) => [l.id, l])), mine = lines.filter((l) => l.culture === at);
  const kids = (id) => mine.filter((l) => l.parent === id);
  const node = (l) => {
    const from = l.parent && byId.get(l.parent)?.culture !== at ? cultures.find((c) => c.id === byId.get(l.parent)?.culture)?.name : null;
    const under = kids(l.id);
    return el("li", {}, el("span", { class: "dim" }, l.at), " ", el("strong", {}, STATES[l.state] ?? l.state), " ", KINDS[l.kind] ?? l.kind, ": ", l.line,
      from ? el("span", { class: "dim" }, ` (kept by ${from}, spread here)`) : "", under.length ? el("ul", {}, ...under.map(node)) : "");
  };
  const roots = mine.filter((l) => !l.parent || byId.get(l.parent)?.culture !== at);
  box.replaceChildren(el("h3", {}, "THE LINEAGE"),
    roots.length ? el("ul", { class: "cm-lineage" }, ...roots.map(node))
      : el("p", { class: "dim" }, "Nothing yet: every line proposed is kept here, with what became of it."));
}

export async function route() {
  const v = await api("GET", "/api/commons");
  at = at && v.cultures.some((c) => c.id === at) ? at : (location.hash.split("=")[1] || v.cultures[0].id);
  const c = v.cultures.find((x) => x.id === at) ?? v.cultures[0];
  const act = async (body) => { try { await api("POST", "/api/commons", body); } catch (e) { alert(e.message); } await route(); };
  const kind = el("select", { "aria-label": "Kind" }, ...Object.entries(KINDS).map(([k, n]) => el("option", { value: k }, n)));
  const line = el("input", { type: "text", maxlength: "600", placeholder: "A line for the charter", "aria-label": "Line" });
  const dial = el("input", { type: "text", maxlength: "40", placeholder: "dial", "aria-label": "Dial", hidden: true });
  const value = el("input", { type: "text", maxlength: "40", placeholder: "value", "aria-label": "Value", hidden: true });
  const why = el("input", { type: "text", maxlength: "2000", placeholder: "Why", "aria-label": "Why" });
  kind.addEventListener("change", () => { dial.hidden = value.hidden = kind.value !== "dial"; });
  const lin = el("div", { class: "cm-lin" });
  const list = (title, rows, empty) => [el("h3", {}, title), rows.length ? el("ul", { class: "ws-list cm-lines" }, ...rows.map((l) => lineRow(l, v.admin, act))) : el("p", { class: "dim" }, empty)];
  $("ws-commons").replaceChildren(
    el("nav", { class: "cm-cultures" }, ...v.cultures.map((x) => el("button", { type: "button", class: `chip${x.id === c.id ? " on" : ""}`,
      onclick: () => { at = x.id; route(); } }, x.name, x.waiting.length && v.admin ? ` (${x.waiting.length})` : ""))),
    el("h2", {}, `${c.name}: ITS CHARTER`),
    ...list("THE CHARTER", c.charter, "No lines yet: a culture's charter grows from what passes THE CALL and holds through a trial."),
    ...(v.admin ? list("WAITING ON YOU", c.waiting, "Nothing waits on you: a decision stands after three days unless you say NO or NOT NOW.") : []),
    ...list("THE TABLE", c.table, "Nothing on the table."),
    el("form", { class: "ws-new cm-new", onsubmit: async (ev) => { ev.preventDefault(); if (!line.value.trim()) return;
      await act({ do: "propose", culture: c.id, kind: kind.value, line: line.value.trim(), dial: dial.value, value: value.value, why: why.value }); } },
      kind, line, dial, value, why, el("button", { type: "submit" }, "PROPOSE")),
    lin);
  await lineage(lin);
}
