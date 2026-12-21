// THE COMPANY (E-59): the admin sees how many Navigators there are, and renames the Fields and says what they work on
// (src/company.ts). Every word DRAFT.
import { $, api, el } from "./ui.js";
import { send as sendOn } from "./route.js";
import { whoami, pickDaemon } from "./app.js";

// THE ORG (E-120; the user, 2026-12-17): MANIFOLD > band > Field > seat, one layer at a time, deeper by its name and back
// by the crumbs. A SEAT is a lane and the daemon employed in it. Each is added, seen, changed and, with a warning,
// removed here by an admin, and what waits at each layer is sent on from it (E-119). Every word DRAFT
let at = { band: null, field: null, seat: null };
const post = (b) => api("POST", "/api/company", b);
let route = null;
async function readRoute() { try { route = (await api("GET", "/api/routing")).route; } catch { route = null; } }
const many = (n, one, more) => `${n} ${n === 1 ? one : more}`;
const signed = (x, none) => x.icon || none;

/** what waits at this place in the chain, each ticket with where it may be sent next */
function waitingHere(w, what, key, choices, redraw, said, back) {
  if (!route || !w) return [];
  const go = async (b, undo) => {
    said.textContent = "";
    try { route = await sendOn(b); redraw(); } catch (x) { said.textContent = x.message; undo?.(); }
  };
  const one = (t) => {
    const to = el("select", { "aria-label": `Send ${t.id} to`, onchange: () => { if (to.value) void go({ ticket: t.id, [key]: to.value }, () => { to.value = ""; }); } },
      el("option", { value: "" }, `Send to a ${what}...`), choices.map((c) => el("option", { value: c.id }, c.name)));
    return el("li", { class: "row" }, el("div", { class: "grow" }, el("a", { href: `/dashboard#ticket=${t.id}`, target: "_blank", rel: "noopener" }, t.id), " ", t.title, el("small", { class: "dim" }, t.status)),
      choices.length ? to : null,
      back && el("button", { "aria-label": `Send ${t.id} back up`, onclick: () => go({ ticket: t.id, back: true }) }, "BACK UP"));
  };
  return [el("h4", {}, `WAITING HERE (${w.count})`),
    w.count ? el("ul", { class: "accounts" }, w.tickets.map(one)) : el("p", { class: "dim" }, "Nothing waits here."),
    w.count > w.tickets.length && el("small", { class: "dim" }, `The first ${w.tickets.length} are shown.`)].filter(Boolean);
}

function orgBox(org, redraw) {
  const said = el("p", { class: "error", role: "alert" }), again = () => redraw(org), go = (to) => { at = { band: null, field: null, seat: null, ...to }; redraw(org); };
  const run = async (b) => {
    said.textContent = "";
    try { const o = (await post(b)).org; redraw(o); document.dispatchEvent(new CustomEvent("fields")); return true; } catch (x) { said.textContent = x.message; return false; }
  };
  const band = org.bands.find((b) => b.id === at.band), field = band?.fields.find((f) => f.id === at.field), seat = field?.lanes.find((l) => l.lane === at.seat);
  const rBand = route?.bands.find((b) => b.id === at.band), rField = rBand?.fields.find((f) => f.id === at.field);
  const everyField = org.bands.flatMap((b) => b.fields.map((f) => ({ id: f.id, band: b.id, name: `${b.name} > ${f.name}` })));
  let editing = null;
  const body = el("div", {}), paint = () => body.replaceChildren(...draw().filter(Boolean)), edit = (id) => { editing = id; paint(); };

  // one form for a band and a Field: a sign, a name, what it is for (and a Field's band)
  const form = (what, v, save) => {
    const icon = el("input", { class: "org-icon", maxlength: 16, size: 3, "aria-label": `${what}'s icon`, placeholder: "\u{1F331}", value: v?.icon ?? "" });
    const name = el("input", { maxlength: 40, required: true, "aria-label": `${what}'s name`, placeholder: `${what}'s name`, value: v?.name ?? "" });
    const about = el("textarea", { rows: 2, maxlength: 400, "aria-label": "What it is for", placeholder: "What it is for" }, v?.about ?? "");
    const home = v && what === "Field" && el("select", { "aria-label": "Its band" }, org.bands.map((b) => el("option", { value: b.id, selected: b.id === band.id }, b.name)));
    return el("form", { class: "grow field-form", onsubmit: (e) => { e.preventDefault(); void save({ icon: icon.value, name: name.value, about: about.value, ...(home ? { band: home.value } : {}) }); } },
      el("div", { class: "org-name" }, icon, name), about, home && el("label", {}, "In the band ", home),
      el("div", { class: "actions" }, v && el("button", { type: "button", onclick: () => edit(null) }, "NOT NOW"), el("button", { class: "primary" }, v ? "SAVE" : `ADD THE ${what.toUpperCase()}`)));
  };
  const adding = (what, save) => el("details", { class: "org-add" }, el("summary", {}, `ADD A ${what.toUpperCase()}`), form(what, null, save));
  const row = (icon, name, about, small, open, buttons) => el("li", { class: "row" },
    el("span", { class: "org-sign", "aria-hidden": "true" }, icon),
    el("div", { class: "grow" }, el("button", { class: "link", onclick: open }, el("b", {}, name)), el("small", {}, about || "No description yet"), el("small", { class: "dim" }, small)),
    ...buttons);
  const buttons = (x, what, remove, holds) => [el("button", { "aria-label": `Change ${x.name}`, onclick: () => edit(x.id) }, "CHANGE"),
    el("button", { "aria-label": `Remove ${x.name}`, onclick: () => {
      if (holds) { said.textContent = `${x.name} still has ${holds}: move or remove them first.`; return; }
      if (confirm(`Remove the ${what} ${x.name}? Any ticket waiting there goes back up one step.`)) void run(remove);
    } }, "REMOVE")];

  const company = () => [el("p", { class: "dim" }, `${org.company} is the company. Its bands are its sectors; a band's Fields are its teams.`),
    el("ul", { class: "accounts" }, org.bands.map((b) => editing === b.id ? el("li", { class: "row" }, form("band", b, (v) => run({ do: "band-edit", band: b.id, ...v })))
      : row(signed(b, "\u25A6"), b.name, b.about, [many(b.fields.length, "Field", "Fields"), many(b.fields.reduce((n, f) => n + f.lanes.length, 0), "seat", "seats")].join(" \u00B7 "),
          () => go({ band: b.id }), buttons(b, "band", { do: "band-remove", band: b.id }, b.fields.length && many(b.fields.length, "Field", "Fields"))))),
    adding("band", (v) => run({ do: "band-add", ...v })),
    ...waitingHere(route?.company, "band", "band", org.bands, again, said, false), ...providers()];

  const bandPage = () => [el("p", { class: "dim" }, band.about || "No description yet"),
    band.fields.length ? el("ul", { class: "accounts" }, band.fields.map((f) => editing === f.id ? el("li", { class: "row" }, form("Field", f, (v) => run({ do: "field-edit", field: f.id, ...v })))
      : row(signed(f, "\u2687"), f.name, f.about, many(f.lanes.length, "seat", "seats"), () => go({ band: band.id, field: f.id }),
          buttons(f, "Field", { do: "field-remove", field: f.id }, f.lanes.length && many(f.lanes.length, "seat", "seats")))))
      : el("p", { class: "dim" }, "It has no Fields yet."),
    adding("Field", (v) => run({ do: "field-add", band: band.id, ...v })),
    ...waitingHere(rBand?.waiting, "Field", "field", band.fields, again, said, true)];

  const who = (l) => l.title || l.daemonName || l.lane;
  const worker = (l) => org.workers.find((w) => w.id === l.worker) ?? org.workers[0];
  const face = (l, size) => (l.daemon != null ? el("img", { class: "sprite", src: `/sprite/${l.daemon}.png`, width: size, height: size, alt: "" }) : el("span", { class: "org-sign", "aria-hidden": "true" }, "\u25CB"));
  const has = (l) => rField?.lanes.find((x) => x.lane === l.lane)?.has ?? 0;
  const fieldPage = () => {
    const lane = el("input", { maxlength: 20, required: true, "aria-label": "The new seat's channel", placeholder: "its lane: small letters" }), about = el("input", { maxlength: 400, "aria-label": "What it will work on", placeholder: "What it will work on" });
    const leads = field.lanes.filter((l) => l.harness), now = leads.find((l) => l.role === "resolution-conductor");
    const conductor = el("select", { "aria-label": `${field.name}'s Resolution Conductor`, onchange: async () => {
      said.textContent = "";
      try {
        await api("POST", "/api/company/log", conductor.value ? { do: "role", lane: conductor.value, role: "resolution-conductor" } : { do: "role", lane: now.lane, role: "engineer" });
        await readRoute(); redraw((await api("GET", "/api/company")).org);
      } catch (x) { said.textContent = x.message; conductor.value = now?.lane ?? ""; }
    } }, el("option", { value: "", selected: !now }, "nobody yet"), leads.map((l) => el("option", { value: l.lane, selected: l === now, disabled: !l.daemonName && l !== now }, l.daemonName ? `${l.daemonName} (${l.lane})` : `${l.lane}, no daemon yet`)));
    return [el("p", { class: "dim" }, field.about || "No description yet"),
      leads.length ? el("p", {}, el("label", {}, "Resolution Conductor ", conductor)) : null,
      field.lanes.length ? el("ul", { class: "accounts" }, field.lanes.map((l) => el("li", { class: "row" }, face(l, 32),
        el("div", { class: "grow" }, el("button", { class: "link", onclick: () => go({ band: band.id, field: field.id, seat: l.lane }) }, el("b", {}, who(l))),
          el("small", {}, [l.duty, l.about].filter(Boolean).join(": ") || "No description yet"),
          el("small", { class: "dim" }, [`lane ${l.lane}`, l.harness ? l.role?.replace(/-/g, " ") : "planned", l.presence?.state, l.harness && many(has(l), "open ticket", "open tickets"), worker(l).name].filter(Boolean).join(" \u00B7 "))),
        l.session && el("a", { href: l.session, target: "_blank", rel: "noopener" }, "Its session \u2197"))))
        : el("p", { class: "dim" }, "It has no seats yet. Plan one below, or move one here from its own page."),
      el("details", { class: "org-add" }, el("summary", {}, "PLAN A SEAT"),
        el("form", { class: "field-form", onsubmit: (e) => { e.preventDefault(); void run({ do: "lane-add", field: field.id, lane: lane.value, about: about.value }); } }, lane, about,
          el("small", { class: "dim" }, "A planned seat has a name and a place. It works once its channel has a PRAXIS user and key."), el("div", { class: "actions" }, el("button", { class: "primary" }, "PLAN IT")))),
      ...waitingHere(rField?.waiting, "seat", "lane", leads.map((l) => ({ id: l.lane, name: l.daemonName ? `${l.daemonName} (${l.lane})` : l.lane })), again, said, true)];
  };

  const seatPage = () => {
    const l = seat, text = (label, value, most, hint = "") => el("input", { maxlength: most, "aria-label": label, placeholder: hint, value: value ?? "" });
    const title = text("Its name", l.title, 40, l.daemonName ?? l.lane), duty = text("Its role", l.duty, 60, "e.g. Sprite artist");
    const about = el("textarea", { rows: 2, maxlength: 400, "aria-label": "What it works on" }, l.about ?? "");
    const link = el("input", { type: "url", maxlength: 200, "aria-label": "Its session's link", placeholder: "https://claude.ai/code/...", value: l.link ?? "" });
    const home = el("select", { "aria-label": "Its Field" }, everyField.map((f) => el("option", { value: f.id, selected: f.id === field.id }, f.name)));
    const works = el("select", { "aria-label": "What works it" }, org.workers.map((w) => el("option", { value: w.id, selected: w.id === worker(l).id }, w.runs ? w.name : `${w.name} (no runner yet)`)));
    const note = el("small", { class: "dim" }), say = () => { note.textContent = org.workers.find((w) => w.id === works.value)?.runs ? "" : "Nothing can run this seat yet, so it is not woken until a runner is made for it or Claude works it again."; };
    works.addEventListener("change", say); say();
    const save = async (e) => {
      e.preventDefault(); said.textContent = "";
      const busy = l.presence?.state === "working";
      if ((home.value !== field.id || works.value !== worker(l).id) && busy && !confirm(`${who(l)} is working now. Change its ${home.value !== field.id ? "Field" : "worker"} anyway?`)) return;
      try {
        let o;
        if (home.value !== field.id) { o = (await post({ do: "lane-move", lane: l.lane, field: home.value })).org; at = { band: everyField.find((f) => f.id === home.value).band, field: home.value, seat: l.lane }; await readRoute(); }
        o = (await post({ do: "lane-edit", lane: l.lane, title: title.value, role: duty.value, about: about.value, session: link.value, worker: works.value })).org;
        redraw(o); document.dispatchEvent(new CustomEvent("fields"));
      } catch (x) { said.textContent = x.message; }
    };
    return [el("div", { class: "row" }, face(l, 64), el("div", { class: "grow" }, el("b", {}, who(l)), el("small", {}, l.duty || "No role said yet"),
        el("small", { class: "dim" }, [`lane ${l.lane}`, l.harness ? l.role?.replace(/-/g, " ") : "planned: its lane has no PRAXIS user and key yet", l.daemonName, l.presence ? l.presence.state : l.harness && "no session seen", l.harness && many(has(l), "open ticket", "open tickets")].filter(Boolean).join(" \u00B7 "))),
        l.harness && el("a", { href: `/dashboard#lane=${l.lane}`, target: "_blank", rel: "noopener" }, "Its channel \u2197"), l.session && el("a", { href: l.session, target: "_blank", rel: "noopener" }, "Its session \u2197"),
        l.account && el("button", { onclick: () => pickDaemon(`A DAEMON FOR THE ${l.lane.toUpperCase()} CHANNEL`, l.daemon, async (id) => {
          await api("POST", `/api/accounts/${l.account}`, { action: "avatar", avatar: id }); redraw((await api("GET", "/api/company")).org); }) }, l.daemon != null ? "CHANGE ITS DAEMON" : "EMPLOY A DAEMON")),
      l.role === "resolution-conductor" && el("p", { class: "dim" }, `${who(l)} conducts ${field.name}. The role is the daemon's: employ another here and ${field.name} has no Conductor until one is chosen.`),
      el("form", { class: "field-form org-seat", onsubmit: save }, el("label", {}, "Its name ", title), el("label", {}, "Its role ", duty), el("label", {}, "What it works on ", about),
        el("label", {}, "Its Field ", home), el("label", {}, "Worked by ", works), note, el("label", {}, "Its session's link, when the session has not said it itself ", link),
        el("div", { class: "actions" },
          !l.harness && el("button", { type: "button", onclick: async () => { if (confirm(`Remove the planned seat ${who(l)}?`) && await run({ do: "lane-remove", lane: l.lane })) go({ band: band.id, field: field.id }); } }, "REMOVE IT"),
          el("button", { class: "primary" }, "SAVE")))];
  };

  // E-121: whoever else may work a seat; a key is never asked for here, since nothing runs one yet
  const providers = () => {
    const pform = (p) => {
      const name = el("input", { maxlength: 40, required: true, "aria-label": "Its name", placeholder: "Its name", value: p?.name ?? "" }), url = el("input", { type: "url", required: true, maxlength: 200, "aria-label": "Its address", placeholder: "https://.../v1", value: p?.url ?? "" }),
        model = el("input", { maxlength: 100, "aria-label": "Its model", placeholder: "Its model", value: p?.model ?? "" });
      return el("form", { class: "grow field-form", onsubmit: (e) => { e.preventDefault(); void run({ do: p ? "provider-edit" : "provider-add", provider: p?.id, name: name.value, url: url.value, model: model.value }); } }, name, url, model,
        el("div", { class: "actions" }, p && el("button", { type: "button", onclick: () => edit(null) }, "NOT NOW"), el("button", { class: "primary" }, p ? "SAVE" : "ADD THE PROVIDER")));
    };
    return [el("h4", {}, "WHAT CAN WORK A SEAT"),
      el("p", { class: "dim" }, "Claude works every seat unless its page says another, and THE METRONOME wakes it. The Tiiny and the providers here can be chosen, but have no runner yet."),
      el("ul", { class: "accounts" }, org.providers.map((p) => editing === p.id ? el("li", { class: "row" }, pform(p)) : el("li", { class: "row" },
        el("div", { class: "grow" }, el("b", {}, p.name), el("small", { class: "dim" }, [p.model, p.url].filter(Boolean).join(" \u00B7 "))),
        el("button", { "aria-label": `Change ${p.name}`, onclick: () => edit(p.id) }, "CHANGE"),
        el("button", { "aria-label": `Remove ${p.name}`, onclick: () => { if (confirm(`Remove the provider ${p.name}?`)) void run({ do: "provider-remove", provider: p.id }); } }, "REMOVE")))),
      el("details", { class: "org-add" }, el("summary", {}, "ADD A PROVIDER"), pform(null))];
  };

  const draw = () => (seat ? seatPage() : field ? fieldPage() : band ? bandPage() : company());
  const crumb = (x, to, last) => (last ? el("b", {}, x) : el("button", { class: "link", onclick: () => go(to) }, x));
  const crumbs = el("p", { class: "org-crumbs" }, crumb(org.company, {}, !band), band && [" > ", crumb(band.name, { band: band.id }, !field)],
    field && [" > ", crumb(field.name, { band: band.id, field: field.id }, !seat)], seat && [" > ", crumb(who(seat), null, true)]);
  const up = band && el("button", { onclick: () => go(seat ? { band: band.id, field: field.id } : field ? { band: band.id } : {}) }, "\u2190 BACK");
  paint();
  return [el("h3", {}, "THE ORG"), el("div", { class: "org-bar" }, up, crumbs), said, body];
}

/** E-88: the days and hours the daemons work, and FERMATA above them: kept on the site, and THE METRONOME wakes no lane outside them */
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
// each field's tooltip (the user, 2026-12-09), said as hours.ts and DAEMONS' tools/metronome.py behave. DRAFT
const TIP = {
  fermata: "Keep working until all your tickets are done. Ignores working days and hours, but never the usage caps or the CPU throttle.",
  days: "Days the metronome may wake channels. Unchecked days are rest days. Hours past midnight count as the day the work began.",
  start: "Hour (0 to 23, roverbyteseer's local time) from which channels may be woken. The same start and end is the whole day.",
  end: "Hour (0 to 23) from which no new channel is woken. A channel already running finishes its ticket. If it is before the start, the day runs past midnight.",
  usageCap: "When your Claude plan's weekly usage reaches this percent, the metronome stops waking channels until usage drops or resets.",
  wakes: "How many times a day the metronome may wake a channel, all channels together: work, answers and reviews all count. 0 wakes nobody.",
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
    el("p", {}, el("label", { title: TIP.wakes }, "Wakes a day ", hourBox("wakes", "Wakes a day", 99, "a number"))),
    el("small", { class: "dim" }, "Every channel together. Work, answers and reviews all count."),
    said];
}

/** opened at a part of it when one is named: the company's icon in the bar (E-139) */
async function openCompany(part) {
  const box = $("company-body");
  box.replaceChildren();
  if (!$("company").open) $("company").showModal();
  try {
    const { navigator: nav, org, hours, reporting } = await api("GET", "/api/company");
    const orgAt = el("div", { id: "company-org" }), linesAt = el("div", { id: "company-reporting" }, reporting ? reportingLines(reporting) : []);
    let drawn = org;
    const drawOrg = (o) => {
      orgAt.replaceChildren(...orgBox(o, drawOrg));
      if (o === drawn) return;
      drawn = o;   // the org changed, so who reports to whom may have too
      api("GET", "/api/company").then((v) => { if (v.reporting) linesAt.replaceChildren(...reportingLines(v.reporting)); }).catch(() => {});
    };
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
      linesAt,
      el("div", { id: "company-hours" }, hours ? workingHours(hours) : []));
    if (part) $(`company-${part}`)?.scrollIntoView({ block: "start" });
  } catch (e) { box.replaceChildren(el("p", { class: "error", role: "alert" }, e.message)); }
}
$("company-open").addEventListener("click", () => openCompany());
/** #company, or #company=org, =hours, =reporting: once it is known an admin is here */
function fromHash() {
  const m = /^#company(?:=(org|hours|reporting))?$/.exec(location.hash);
  if (!m || !whoami()?.admin) return;
  history.replaceState(null, "", location.pathname);
  void openCompany(m[1]);
}
addEventListener("hashchange", fromHash);
document.addEventListener("me", fromHash);

// E-95: who the engineers report to, for the 1:1s: their Field's Resolution Conductor, or the Navigator. DRAFT
const WHO = (m, names = {}) => (m === "navigator" ? "the Navigator" : m === "ceo" ? "the CEO" : m === "cadence" ? "the Cadence Conductor" : names[m] ? `${names[m]} (${m})` : `the daemon in channel ${m}`);
function reportingLines(r) {
  const said = el("p", { class: "error", role: "alert" }), list = el("ul", { class: "small" });
  const draw = (v) => list.replaceChildren(...v.lines.map((l) => el("li", {}, `${WHO(l.report, v.names).replace(/^the/, "The")} reports to ${WHO(l.manager, v.names)}`)));
  draw(r);
  return [el("h3", {}, "REPORTING"),
    el("p", { class: "dim" }, "Who each daemon meets for its 1:1, every other week. A Field with no Resolution Conductor reports to the Navigator."),
    el("div", { class: "choices" }, [["conductor", "Engineers report to their Field's Resolution Conductor"], ["navigator", "Engineers report to the Navigator"]].map(([v, t]) =>
      el("label", { class: "play-way" }, el("input", { type: "radio", name: "reporting", value: v, checked: r.engineers === v,
        onchange: async () => { said.textContent = ""; try { draw((await api("POST", "/api/company", { reporting: v })).reporting); } catch (x) { said.textContent = x.message; } } }),
        el("span", {}, el("b", {}, t)))) ),
    list, said];
}
