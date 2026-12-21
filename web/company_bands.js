// BANDS (E-120, E-119; a tab of SETTINGS since E-143): the company one level inside the next, band > Field > channel, each
// added, changed and, with a warning, removed; and what waits at each level, sent on from it. DRAFT
import { api, el, plural } from "./ui.js";
import { sure, tell } from "./ask.js";
import { send } from "./route.js";
import { pickDaemon } from "./company_pick.js";

let route = null, routeRead = 0, editing = null;
/** what waits where: read once as the window opens, then again after each change */
async function readRoute(c) { routeRead = 1; try { route = (await api("GET", "/api/routing")).route; } catch { route = null; } c.draw(); }

const find = (c) => {
  const org = c.v.org, band = org.bands.find((b) => b.id === c.at.band), field = band?.fields.find((f) => f.id === c.at.field), lane = field?.lanes.find((l) => l.lane === c.at.lane);
  return { org, band, field, lane };
};
const who = (l) => l.title || l.daemonName || l.lane;
export function path(c) {
  const { band, field, lane } = c.v.org ? find(c) : {}, tab = "bands";
  return [...(band ? [[`Band: ${band.name}`, { tab, band: band.id }]] : []), ...(field ? [[`Field: ${field.name}`, { tab, band: band.id, field: field.id }]] : []), ...(lane ? [[`Channel: ${who(lane)}`, null]] : [])];
}

/** the tickets waiting at this place, each with where it may be sent next */
function waiting(c, w, what, key, choices, back) {
  if (!route || !w) return [];
  const go = async (b) => { c.say(""); try { route = await send(b); c.draw(); } catch (x) { c.draw(); c.say(x.message, true); } };
  const one = (t) => {
    const to = el("select", { "aria-label": `Send ${t.id} to`, onchange: () => { if (to.value) void go({ ticket: t.id, [key]: to.value }); } }, el("option", { value: "" }, `Send to a ${what}\u2026`), choices.map((x) => el("option", { value: x.id }, x.name)));
    return el("div", { class: "cs-row" }, el("div", { class: "cs-grow" }, el("span", {}, el("a", { href: `/dashboard#ticket=${t.id}`, target: "_blank", rel: "noopener" }, t.id), ` ${t.title}`), el("small", {}, t.status)),
      choices.length > 0 && to, back && el("button", { "aria-label": `Send ${t.id} back up`, onclick: () => go({ ticket: t.id, back: true }) }, "BACK UP"));
  };
  return [el("h3", {}, `WAITING HERE \u00B7 ${w.count}`), w.count ? w.tickets.map(one) : el("p", { class: "cs-dim" }, "Nothing waits here."),
    w.count > w.tickets.length && el("p", { class: "cs-dim" }, `The first ${w.tickets.length} are shown.`)];
}

/** one form for a band and a Field: a symbol, a name, what it is for (and a Field's band) */
function form(c, what, x, act) {
  const { org, band } = find(c);
  const icon = el("input", { class: "cs-icon", maxlength: 16, "aria-label": "Its symbol", placeholder: "\u{1F331}", value: x?.icon ?? "" }), name = el("input", { maxlength: 40, value: x?.name ?? "" }), about = el("textarea", { rows: 2, maxlength: 400 }, x?.about ?? "");
  const home = x && what === "Field" && el("select", {}, org.bands.map((b) => el("option", { value: b.id, selected: b.id === band.id }, b.name)));
  return el("form", { class: "cs-box", onsubmit: async (ev) => {
    ev.preventDefault();
    if (await c.run(() => c.post({ ...act, icon: icon.value, name: name.value, about: about.value, ...(home ? { band: home.value } : {}) }), x ? "Saved." : `${name.value.trim()} is added.`)) { editing = null; c.draw(); }
  } }, el("b", {}, x ? `Change ${x.name}` : `Add a ${what}`),
    el("div", { class: "cs-named" }, el("label", {}, "Symbol", icon), el("label", { class: "cs-grow" }, "Its name", name)), el("label", {}, "What it is for", about), home && el("label", {}, "Its band", home),
    el("div", { class: "cs-act" }, x && el("button", { type: "button", onclick: () => { editing = null; c.draw(); } }, "NOT NOW"), el("button", { class: "main" }, x ? "SAVE" : "ADD IT")));
}
function row(c, what, x, sign, small, to, holds, remove) {
  return el("div", { class: "cs-row" }, el("span", { class: "cs-mark", "aria-hidden": "true" }, x.icon || sign),
    el("div", { class: "cs-grow" }, el("button", { class: "cs-link", onclick: () => c.go(to) }, x.name), el("small", {}, x.about || "Nothing said about it yet"), el("small", {}, small)),
    el("button", { "aria-label": `Change ${x.name}`, onclick: () => { editing = x.id; c.draw(); } }, "CHANGE"),
    el("button", { class: "bad", "aria-label": `Remove ${x.name}`, onclick: async () => {
      if (holds) return tell(`${x.name.toUpperCase()} IS AT WORK`, `It holds ${holds}. Move them first, and then it can go.`);
      if (await sure(`REMOVE ${x.name.toUpperCase()}?`, `This ${what} is empty. Any ticket waiting there goes back up one step.`, "REMOVE IT")) await c.run(async () => { await c.post(remove); await readRoute(c); }, `${x.name} is gone.`);
    } }, "REMOVE"));
}

const count = (n, one) => plural(n, one);
function company(c) {
  const { org } = find(c);
  return [el("p", { class: "cs-dim" }, "The company's sectors, each with its Fields inside. Press a name to go in."),
    org.bands.map((b) => {
      const n = b.fields.reduce((k, f) => k + f.lanes.length, 0);
      return editing === b.id ? form(c, "band", b, { do: "band-edit", band: b.id })
        : row(c, "band", b, "\u25A6", `${count(b.fields.length, "Field")} \u00B7 ${count(n, "channel")}`, { tab: "bands", band: b.id }, b.fields.length && `${count(b.fields.length, "Field")} with ${count(n, "channel")}`, { do: "band-remove", band: b.id });
    }), editing ? null : form(c, "band", null, { do: "band-add" }), waiting(c, route?.company, "band", "band", org.bands, false)];
}
function bandPage(c) {
  const { band } = find(c), r = route?.bands.find((b) => b.id === band.id);
  return [el("p", {}, band.about), el("h3", {}, "FIELDS"),
    band.fields.length ? band.fields.map((f) => (editing === f.id ? form(c, "Field", f, { do: "field-edit", field: f.id })
      : row(c, "Field", f, "\u2687", count(f.lanes.length, "channel"), { tab: "bands", band: band.id, field: f.id }, f.lanes.length && count(f.lanes.length, "channel"), { do: "field-remove", field: f.id })))
      : el("p", { class: "cs-dim" }, "No Fields yet."),
    editing ? null : form(c, "Field", null, { do: "field-add", band: band.id }), waiting(c, r?.waiting, "Field", "field", band.fields, true)];
}

const face = (l, size) => (l.daemon != null ? el("img", { class: "cs-face", src: `/sprite/${l.daemon}.png`, width: size, height: size, alt: "" }) : el("span", { class: "cs-mark", "aria-hidden": "true" }, "\u25CB"));
const worker = (c, l) => c.v.org.workers.find((w) => w.id === l.worker) ?? c.v.org.workers[0];
const has = (c, l) => route?.bands.find((b) => b.id === c.at.band)?.fields.find((f) => f.id === c.at.field)?.lanes.find((x) => x.lane === l.lane)?.has ?? 0;
function fieldPage(c) {
  const { band, field } = find(c), leads = field.lanes.filter((l) => l.harness), now = leads.find((l) => l.role === "resolution-conductor");
  const conductor = el("select", { onchange: () => c.run(async () => {
    await api("POST", "/api/company/log", conductor.value ? { do: "role", lane: conductor.value, role: "resolution-conductor" } : { do: "role", lane: now.lane, role: "engineer" });
    await c.read(); await readRoute(c);
  }, "Saved.") }, el("option", { value: "", selected: !now }, "nobody yet"), leads.map((l) => el("option", { value: l.lane, selected: l === now, disabled: !l.daemonName && l !== now }, l.daemonName ? `${l.daemonName} (${l.lane})` : `${l.lane}, no daemon yet`)));
  const name = el("input", { maxlength: 20, placeholder: "small letters" }), about = el("input", { maxlength: 400 });
  return [el("p", {}, field.about), leads.length > 0 && el("label", {}, "Resolution Conductor", conductor), el("h3", {}, "CHANNELS"),
    field.lanes.length ? field.lanes.map((l) => el("div", { class: "cs-row" }, face(l, 40), el("div", { class: "cs-grow" }, el("button", { class: "cs-link", onclick: () => c.go({ tab: "bands", band: band.id, field: field.id, lane: l.lane }) }, who(l)),
        el("small", {}, [l.duty, l.about].filter(Boolean).join(": ") || "Nothing said about it yet"),
        el("small", {}, [l.lane, l.harness ? l.role?.replace(/-/g, " ") : "planned", l.presence?.state, l.harness && count(has(c, l), "open ticket"), worker(c, l).name].filter(Boolean).join(" \u00B7 "))),
      l.harness && el("a", { class: "cs-button", href: `/dashboard#lane=${l.lane}`, target: "_blank", rel: "noopener" }, "ITS CHANNEL \u2197")))
      : el("p", { class: "cs-dim" }, "No channels yet. Plan one here, or move one in from its own page."),
    el("form", { class: "cs-box", onsubmit: (ev) => { ev.preventDefault(); void c.run(() => c.post({ do: "lane-add", field: field.id, lane: name.value, about: about.value }), "It is planned."); } },
      el("b", {}, "Plan a channel"), el("div", { class: "cs-two" }, el("label", {}, "Its name", name), el("label", {}, "What it will work on", about)),
      el("p", { class: "cs-dim" }, "A planned channel has a name and a place. It works once it has a PRAXIS user and key."), el("div", { class: "cs-act" }, el("button", { class: "main" }, "PLAN IT"))),
    waiting(c, route?.bands.find((b) => b.id === band.id)?.fields.find((f) => f.id === field.id)?.waiting, "channel", "lane", leads.map((l) => ({ id: l.lane, name: l.daemonName ? `${l.daemonName} (${l.lane})` : l.lane })), true)];
}

function lanePage(c) {
  const { org, band, field, lane: l } = find(c), text = (value, most, hint = "") => el("input", { maxlength: most, placeholder: hint, value: value ?? "" });
  const title = text(l.title, 40, l.daemonName ?? l.lane), duty = text(l.duty, 60, "e.g. Sprite artist"), about = el("textarea", { rows: 2, maxlength: 400 }, l.about ?? "");
  const link = el("input", { type: "url", maxlength: 200, placeholder: "https://claude.ai/code/...", value: l.link ?? "" });
  const home = el("select", {}, org.bands.flatMap((b) => b.fields.map((f) => el("option", { value: f.id, selected: f.id === field.id }, `${b.name} > ${f.name}`))));
  const works = el("select", { onchange: () => say() }, org.workers.map((w) => el("option", { value: w.id, selected: w.id === worker(c, l).id }, w.runs ? w.name : `${w.name} (not woken yet)`)));
  const note = el("p", { class: "cs-dim" }), say = () => { note.textContent = org.workers.find((w) => w.id === works.value)?.runs ? "" : "Nothing wakes this channel while that works it."; };
  say();
  const keep = async () => {
    const moves = home.value !== field.id, other = works.value !== worker(c, l).id;
    if ((moves || other) && l.presence?.state === "working" && !(await sure(`${who(l).toUpperCase()} IS WORKING NOW`, `Change its ${moves ? "Field" : "harness"} anyway?`, "CHANGE IT"))) throw new Error("Nothing was changed.");
    if (moves) { await c.post({ do: "lane-move", lane: l.lane, field: home.value }); c.at.field = home.value; c.at.band = org.bands.find((b) => b.fields.some((f) => f.id === home.value)).id; void readRoute(c); }
    await c.post({ do: "lane-edit", lane: l.lane, title: title.value, role: duty.value, about: about.value, session: link.value, worker: works.value });
  };
  return [el("div", { class: "cs-row" }, face(l, 64), el("div", { class: "cs-grow" }, el("b", {}, who(l)), el("small", {}, l.duty || "No role said yet"),
      el("small", {}, [l.lane, l.harness ? l.role?.replace(/-/g, " ") : "planned: it has no PRAXIS user and key yet", l.presence ? l.presence.state : l.harness && "no session seen", l.harness && count(has(c, l), "open ticket")].filter(Boolean).join(" \u00B7 "))),
      l.harness && el("a", { class: "cs-button", href: `/dashboard#lane=${l.lane}`, target: "_blank", rel: "noopener" }, "ITS CHANNEL \u2197"), l.session && el("a", { class: "cs-button", href: l.session, target: "_blank", rel: "noopener" }, "ITS SESSION \u2197"),
      l.account && el("button", { onclick: async () => {
        const p = await pickDaemon({ title: `A DAEMON FOR THE ${l.lane.toUpperCase()} CHANNEL`, chosen: l.daemon, none: "NO DAEMON" });
        if (p && p.daemon !== l.daemon) await c.run(async () => { await api("POST", `/api/accounts/${l.account}`, { action: "avatar", avatar: p.daemon }); await c.read(); }, "Saved.");
      } }, l.daemon != null ? "CHANGE THE DAEMON" : "CHOOSE A DAEMON")),
    l.role === "resolution-conductor" && el("p", { class: "cs-dim" }, `${who(l)} conducts ${field.name}. The role is the daemon's: put another here and ${field.name} has no Conductor until one is chosen.`),
    c.form(keep, el("div", { class: "cs-two" }, el("div", {}, el("label", {}, "Its name", title), el("label", {}, "Its role", duty), el("label", {}, "Where it likes to focus", about), el("label", {}, "Its Field", home)),
      el("div", {}, el("label", {}, "Worked by", works), note, el("label", {}, "A Claude session it should use", link)))),
    !l.harness && el("button", { class: "bad", onclick: async () => {
      if (await sure(`REMOVE ${who(l).toUpperCase()}?`, "It is only planned, so nothing else is lost.", "REMOVE IT") && await c.run(() => c.post({ do: "lane-remove", lane: l.lane }))) void c.go({ tab: "bands", band: band.id, field: field.id });
    } }, "REMOVE THIS CHANNEL")];
}

export function draw(c) {
  if (!c.v.org) return [el("p", { class: "cs-dim" }, "This site keeps no company.")];
  if (!routeRead) void readRoute(c);
  const { band, field, lane } = find(c);
  if (!band) c.at.band = c.at.field = c.at.lane = null; else if (!field) c.at.field = c.at.lane = null; else if (!lane) c.at.lane = null;   // an old address, or one that has gone
  return lane ? lanePage(c) : field ? fieldPage(c) : band ? bandPage(c) : company(c);
}
/** the window opens again: what waits may have moved */
export function fresh() { routeRead = 0; editing = null; }
