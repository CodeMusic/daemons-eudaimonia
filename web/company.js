// THE COMPANY (E-59): the admin sees how many Navigators there are, and renames the Fields and says what they work on
// (src/company.ts). Every word DRAFT.
import { $, api, el } from "./ui.js";
import { whoami, pickDaemon } from "./app.js";

// THE ORG (the user, 2026-12-17): MANIFOLD > band > Field > lane. A band opens on its Fields, a Field on its lanes: each
// a daemon and its work harness, with what it works on, where it is now and its session's page. An admin adds, renames,
// describes and removes bands and Fields; moves, describes and links a lane; and says which daemon works it. DRAFT
let at = { band: null, field: null };
const send = (b) => api("POST", "/api/company", b);
// THE ROUTE: what waits at this place in the chain, each ticket with where it may be sent next (band > Field > lane)
let route = null;
async function readRoute() { try { route = (await api("GET", "/api/routing")).route; } catch { route = null; } }
function waitingHere(w, what, key, choices, redraw, said, back) {
  if (!route || !w) return [];
  const one = (t) => {
    const to = el("select", { "aria-label": `Send ${t.id} to` }, el("option", { value: "" }, `Send to a ${what}...`), choices.map((c) => el("option", { value: c.id }, c.name)));
    to.addEventListener("change", async () => {
      if (!to.value) return;
      said.textContent = "";
      try { route = (await api("POST", "/api/routing", { ticket: t.id, [key]: to.value })).route; redraw(); } catch (x) { said.textContent = x.message; to.value = ""; }
    });
    return el("li", { class: "row" }, el("div", { class: "grow" }, el("b", {}, t.id), " ", t.title, el("small", { class: "dim" }, `${t.status}${t.by ? ` \u00B7 sent by ${t.by.replace(/^(person|lane):/, "")}` : ""}`)),
      choices.length ? to : null,
      back && el("button", { "aria-label": `Send ${t.id} back up`, onclick: async () => { said.textContent = ""; try { route = (await api("POST", "/api/routing", { ticket: t.id, back: true })).route; redraw(); } catch (x) { said.textContent = x.message; } } }, "BACK UP"));
  };
  return [el("h4", {}, `WAITING HERE (${w.count})`),
    w.count ? el("ul", { class: "accounts" }, w.tickets.map(one)) : el("p", { class: "dim" }, "Nothing waits here."),
    w.count > w.tickets.length && el("small", { class: "dim" }, `The first ${w.tickets.length} are shown.`)].filter(Boolean);
}
function orgBox(org, redraw) {
  const said = el("p", { class: "error", role: "alert" });
  const again = () => redraw(org);
  const rBand = route?.bands.find((b) => b.id === at.band), rField = rBand?.fields.find((f) => f.id === at.field);
  const run = async (b) => { said.textContent = ""; try { redraw((await send(b)).org); document.dispatchEvent(new CustomEvent("fields")); } catch (x) { said.textContent = x.message; } };
  const form = (what, v, onSave, extra = []) => {
    const name = el("input", { maxlength: 40, "aria-label": `${what}'s name`, placeholder: `${what}'s name`, value: v?.name ?? "" });
    const about = el("textarea", { rows: 2, maxlength: 400, "aria-label": "What it works on", placeholder: "What it works on" });
    about.value = v?.about ?? "";
    const f = el("form", { class: "grow field-form" }, name, about, ...extra, el("div", { class: "actions" }, el("button", { class: "primary" }, v ? "SAVE" : `ADD ${what.toUpperCase()}`)));
    f.addEventListener("submit", (e) => { e.preventDefault(); void onSave({ name: name.value, about: about.value }); });
    return f;
  };
  const row = (icon, title, about, small, open, buttons) => el("li", { class: "row" },
    el("span", { "aria-hidden": "true" }, icon), " ",
    el("div", { class: "grow" }, open ? el("button", { class: "link", onclick: open }, el("b", {}, title)) : el("b", {}, title), el("small", {}, about || "No description yet"), small && el("small", { class: "dim" }, small)),
    ...buttons);
  const band = org.bands.find((b) => b.id === at.band), field = band?.fields.find((f) => f.id === at.field);
  const crumbs = el("p", { class: "small" },
    el("button", { class: "link", onclick: () => { at = { band: null, field: null }; redraw(org); } }, org.company),
    band && " > ", band && el("button", { class: "link", onclick: () => { at.field = null; redraw(org); } }, band.name),
    field && " > ", field && el("b", {}, field.name));
  let editing = null;
  const draw = () => {
    if (!band) return [el("p", { class: "dim" }, `${org.company} is made of bands. Choose one to see its Fields.`),
      el("ul", { class: "accounts" }, org.bands.map((b) => editing === b.id
        ? el("li", { class: "row" }, form("Band", b, (v) => run({ do: "band-edit", band: b.id, ...v })))
        : row("\u25A6", b.name, b.about, `${b.fields.length} ${b.fields.length === 1 ? "Field" : "Fields"}`, () => { at = { band: b.id, field: null }; redraw(org); },
            [el("button", { "aria-label": `Change ${b.name}`, onclick: () => { editing = b.id; paint(); } }, "CHANGE"),
             el("button", { "aria-label": `Remove ${b.name}`, onclick: () => { if (confirm(`Remove the band ${b.name}?`)) void run({ do: "band-remove", band: b.id }); } }, "REMOVE")]))),
      form("Band", null, (v) => run({ do: "band-add", ...v })),
      ...waitingHere(route?.company, "band", "band", org.bands, again, said, false)];
    if (!field) return [el("p", { class: "dim" }, `${band.about || band.name}. Choose a Field to see its lanes.`),
      el("ul", { class: "accounts" }, band.fields.map((f) => editing === f.id
        ? el("li", { class: "row" }, form("Field", f, (v) => run({ do: "field-edit", field: f.id, ...v })))
        : row("\u2687", f.name, f.about, `${f.lanes.length} ${f.lanes.length === 1 ? "lane" : "lanes"}`, () => { at.field = f.id; redraw(org); },
            [el("button", { "aria-label": `Change ${f.name}`, onclick: () => { editing = f.id; paint(); } }, "CHANGE"),
             el("button", { "aria-label": `Remove ${f.name}`, onclick: () => { if (confirm(`Remove the Field ${f.name}?`)) void run({ do: "field-remove", field: f.id }); } }, "REMOVE")]))),
      form("Field", null, (v) => run({ do: "field-add", band: band.id, ...v })),
      ...waitingHere(rBand?.waiting, "Field", "field", band.fields, again, said, true)];
    const everyField = org.bands.flatMap((b) => b.fields.map((f) => ({ id: f.id, name: `${b.name} > ${f.name}` })));
    const held = (name) => { const x = rField?.lanes.find((k) => k.lane === name); return x ? `${x.has} open ${x.has === 1 ? "ticket" : "tickets"}` : null; };
    const lane = (l) => {
      const who = l.daemonName ? `${l.daemonName} (${l.lane})` : `${l.lane}${l.harness ? "" : " (planned: no harness yet)"}`;
      const where = l.presence ? l.presence.state.toUpperCase() : null;
      if (editing === l.lane) {
        const about = el("textarea", { rows: 2, maxlength: 400, "aria-label": "What it works on", placeholder: "What it works on" }); about.value = l.about ?? "";
        const session = el("input", { type: "url", maxlength: 200, "aria-label": "Its session's link", placeholder: "https://claude.ai/code/...", value: l.session ?? "" });
        const move = el("select", { "aria-label": "Its Field" }, everyField.map((f) => el("option", { value: f.id, selected: f.id === field.id }, f.name)));
        const f = el("form", { class: "grow field-form" }, el("b", {}, who), about, session, el("label", {}, "Field ", move),
          el("div", { class: "actions" }, el("button", { type: "button", onclick: () => { editing = null; paint(); } }, "BACK"), el("button", { class: "primary" }, "SAVE")));
        f.addEventListener("submit", async (e) => {
          e.preventDefault(); said.textContent = "";
          try {
            let o = (await send({ do: "lane-edit", lane: l.lane, about: about.value, session: session.value })).org;
            if (move.value !== field.id) o = (await send({ do: "lane-move", lane: l.lane, field: move.value })).org;
            redraw(o);
          } catch (x) { said.textContent = x.message; }
        });
        return el("li", { class: "row" }, f);
      }
      return el("li", { class: "row" },
        l.daemon != null ? el("img", { class: "sprite", src: `/sprite/${l.daemon}.png`, width: 32, height: 32, alt: "" }) : el("span", { "aria-hidden": "true" }, "\u25CB"),
        el("div", { class: "grow" }, el("b", {}, who), el("small", {}, l.about || "No description yet"),
          el("small", { class: "dim" }, [l.role && l.role.replace(/-/g, " "), where, held(l.lane)].filter(Boolean).join(" \u00B7 "), l.session && " \u00B7 ",
            l.session && el("a", { href: l.session, target: "_blank", rel: "noopener" }, "its session"))),
        l.account && el("button", { "aria-label": `A daemon for ${l.lane}`, onclick: () => pickDaemon(`A DAEMON FOR THE ${l.lane.toUpperCase()} LANE`, l.daemon, async (id) => {
          await api("POST", `/api/accounts/${l.account}`, { action: "avatar", avatar: id }); redraw((await api("GET", "/api/company")).org); }) }, "DAEMON"),
        el("button", { "aria-label": `Change ${l.lane}`, onclick: () => { editing = l.lane; paint(); } }, "CHANGE"),
        !l.harness && el("button", { "aria-label": `Remove ${l.lane}`, onclick: () => { if (confirm(`Remove the planned lane ${l.lane}?`)) void run({ do: "lane-remove", lane: l.lane }); } }, "REMOVE"));
    };
    const name = el("input", { maxlength: 20, "aria-label": "A new lane's name", placeholder: "A new lane's name" }), about = el("input", { maxlength: 400, "aria-label": "What it will work on", placeholder: "What it will work on" });
    const add = el("form", { class: "actions" }, name, about, el("button", { class: "primary" }, "PLAN A LANE"));
    add.addEventListener("submit", (e) => { e.preventDefault(); void run({ do: "lane-add", field: field.id, lane: name.value, about: about.value }); });
    return [el("p", { class: "dim" }, `${field.about || field.name}. A lane is a daemon and its work harness.`),
      el("ul", { class: "accounts" }, field.lanes.map(lane)), add,
      ...waitingHere(rField?.waiting, "lane", "lane", field.lanes.filter((l) => l.harness).map((l) => ({ id: l.lane, name: l.daemonName ? `${l.daemonName} (${l.lane})` : l.lane })), again, said, true),
      ...(rField ? rField.lanes.filter((l) => l.sent.count).flatMap((l) => waitingHere(l.sent, "lane", "lane", [], again, said, true).map((n, i) => (i === 0 ? el("h4", {}, `SENT TO ${l.lane.toUpperCase()}, NOT YET TAKEN (${l.sent.count})`) : n))) : []),
      el("small", { class: "dim" }, "A planned lane has a name and a place; it works once it has a harness (a Redmine user and key)." )];
  };
  const body = el("div", {});
  const paint = () => body.replaceChildren(...draw());
  paint();
  return [el("h3", {}, "THE ORG"), crumbs, body, said];
}

/** E-88: the days and hours the daemons work, and FERMATA above them: kept on the site, and THE METRONOME wakes no lane outside them */
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
// each field's tooltip (the user, 2026-12-09), said as hours.ts and DAEMONS' tools/metronome.py behave. DRAFT
const TIP = {
  fermata: "Keep working until all your tickets are done. Ignores working days and hours, but never the usage caps or the CPU throttle.",
  days: "Days the metronome may wake lanes. Unchecked days are rest days. Hours past midnight count as the day the work began.",
  start: "Hour (0 to 23, roverbyteseer's local time) from which lanes may be woken. The same start and end is the whole day.",
  end: "Hour (0 to 23) from which no new lane is woken. A lane already running finishes its ticket. If it is before the start, the day runs past midnight.",
  usageCap: "When your Claude plan's weekly usage reaches this percent, the metronome stops waking lanes until usage drops or resets.",
  creditCap: "The same stop, for your usage credits beyond the plan: the percent of this month's credit limit spent. Checked only while usage credits are turned on.",
};
function workingHours(h) {
  const said = el("p", { class: "error", role: "alert" });
  const save = async (change, undo) => {
    said.textContent = "";
    try { h = (await api("POST", "/api/company", { hours: change })).hours; grey(); } catch (x) { undo?.(); said.textContent = x.message; }
  };
  const days = DAYS.map((d, i) => el("input", { type: "checkbox", checked: h.days[i], "aria-label": d,
    onchange: (e) => save({ days: days.map((b) => b.checked) }, () => { e.target.checked = !e.target.checked; }) }));
  const hourBox = (key, label, most = 23, what = "an hour") => {
    const box = el("input", { type: "text", inputmode: "numeric", maxlength: 2, size: 2, pattern: "\\d{1,2}", value: String(h[key]), "aria-label": label,
      onchange: () => {
        const v = box.value.trim();
        if (!/^\d{1,2}$/.test(v) || Number(v) > most) { said.textContent = `${label} is ${what}, 0 to ${most}.`; box.value = String(h[key]); return; }
        void save({ [key]: Number(v) }, () => { box.value = String(h[key]); });
      } });
    return box;
  };
  const start = hourBox("start", "Start of Day"), end = hourBox("end", "End of Day");
  const fermata = el("input", { type: "checkbox", checked: h.fermata, onchange: (e) => save({ fermata: e.target.checked }, () => { e.target.checked = !e.target.checked; }) });
  const rest = el("fieldset", { class: "working-hours" },
    el("legend", { class: "dim", title: TIP.days }, "Working days"),
    el("div", { class: "choices" }, DAYS.map((d, i) => el("label", { class: "check", title: TIP.days }, days[i], ` ${d}`))),
    el("p", {}, el("label", { title: TIP.start }, "Start of Day ", start), "  ", el("label", { title: TIP.end }, "End of Day ", end)),
    el("small", { class: "dim" }, "Hours 0 to 23, in roverbyteseer's own time. The same start and end is the whole day; a start after the end runs past midnight, and those small hours count as the day the work began."));
  const grey = () => { rest.disabled = h.fermata; };
  grey();
  return [el("h3", {}, "WORKING HOURS"),
    el("p", { class: "dim" }, "When THE METRONOME may wake a daemon. Kept on the site, for everyone."),
    el("label", { class: "check", title: TIP.fermata }, fermata, " ", el("b", {}, "FERMATA"),
      el("small", { class: "dim" }, "  Keep working until all your tickets are done. Ignores working days and hours, never the caps.")),
    rest,
    // the caps stand outside FERMATA's fieldset: it never lifts them
    el("p", {}, el("label", { title: TIP.usageCap }, "Usage cap ", hourBox("usageCap", "Usage cap", 99, "a percent"), " %"), "  ",
      el("label", { title: TIP.creditCap }, "Credit usage cap ", hourBox("creditCap", "Credit usage cap", 99, "a percent"), " %")),
    el("small", { class: "dim" }, "No daemon is woken once the plan's week, or its usage credits, is used this far. FERMATA does not lift these."),
    said];
}

async function openCompany() {
  const box = $("company-body");
  box.replaceChildren();
  $("company").showModal();
  try {
    const { navigator: nav, org, hours, reporting } = await api("GET", "/api/company");
    const orgAt = el("div", {}), drawOrg = (o) => orgAt.replaceChildren(...orgBox(o, drawOrg));
    await readRoute();
    if (org) drawOrg(org);
    const held = nav.holder ? (nav.holder.id === whoami()?.id ? `${nav.holder.name.toUpperCase()} (you)` : nav.holder.name.toUpperCase()) : "nobody yet";
    box.replaceChildren(
      el("h3", {}, "NAVIGATOR"),
      el("p", {}, "Held by ", el("b", {}, held)),
      el("div", { class: "choices" }, nav.scopes.map((s) => el("label", { class: "play-way" },
        el("input", { type: "radio", name: "navigator-scope", value: s.id, checked: s.id === nav.scope, disabled: !s.ready }),
        el("span", {}, el("b", {}, s.name), !s.ready && el("small", { class: "dim" }, "Later"))))),
      orgAt,
      ...(reporting ? reportingLines(reporting) : []),
      ...(hours ? workingHours(hours) : []));
  } catch (e) { box.replaceChildren(el("p", { class: "error", role: "alert" }, e.message)); }
}
$("company-open").addEventListener("click", openCompany);

// E-95: who the engineers report to, for the 1:1s: their Field's Resolution Conductor, or the Navigator. DRAFT
const WHO = (m) => (m === "navigator" ? "the Navigator" : m === "ceo" ? "the CEO" : m === "cadence" ? "the Cadence Conductor" : `the ${m} lane`);
function reportingLines(r) {
  const said = el("p", { class: "error", role: "alert" }), list = el("ul", { class: "small" });
  const draw = (v) => list.replaceChildren(...v.lines.map((l) => el("li", {}, `${l.report === "cadence" ? "The Cadence Conductor" : `The ${l.report} lane`} reports to ${WHO(l.manager)}`)));
  draw(r);
  return [el("h3", {}, "REPORTING"),
    el("p", { class: "dim" }, "Who each daemon meets for its 1:1, every other week. A Field with no Resolution Conductor reports to the Navigator."),
    el("div", { class: "choices" }, [["conductor", "Engineers report to their Field's Resolution Conductor"], ["navigator", "Engineers report to the Navigator"]].map(([v, t]) =>
      el("label", { class: "play-way" }, el("input", { type: "radio", name: "reporting", value: v, checked: r.engineers === v,
        onchange: async () => { said.textContent = ""; try { draw((await api("POST", "/api/company", { reporting: v })).reporting); } catch (x) { said.textContent = x.message; } } }),
        el("span", {}, el("b", {}, t)))) ),
    list, said];
}
