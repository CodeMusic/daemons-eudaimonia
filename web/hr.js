// E-65: HR, the tab beside THE DASHBOARD (src/hr.ts): PEOPLE, FIELDS, FEED and, for an admin, SETTINGS. At /#hr. Every word DRAFT.
import { $, ago, api, day, el } from "./ui.js";
import { forCadence } from "./company_held.js";

const TABS = [["people", "PEOPLE"], ["timeoff", "TIME OFF"], ["fields", "FIELDS"], ["school", "CALLOW SCHOOL"], ["feed", "FEED"], ["settings", "SETTINGS"]];
// the daemon apps, stage 2: a second employer (MANIFOLD and CALLOW SCHOOL, DRAFT names) and its posts and ladder
const POSTS = { teacher: "Teacher", marker: "Marker" };
const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const ROLES = { engineer: "Engineer", "resolution-conductor": "Resolution Conductor", "cadence-conductor": "Cadence Conductor", navigator: "Navigator" };
let v = null, why = "", tab = "people", open = null, daemons = null, held = new Map(), solos = {};   // E-108: each lane's SOLOS; E-155: who is placed elsewhere

const face = (d, size = 48) => (d?.daemon != null ? el("img", { class: "sprite", src: `/sprite/${d.daemon}.png`, width: size, height: size, alt: "" })
  : el("span", { class: "sprite nobody", "aria-hidden": "true" }, "?"));
const name = (p) => (p?.nickname || (p?.daemonName ?? p?.lane) || "").toUpperCase();   // E-148: a nickname, to the signed in
const of = (lane) => v.people.find((p) => p.lane === lane);
/** who is here now: a channel that was removed (E-149) keeps its record, and is on no list */
const now = () => v.people.filter((p) => !p.retired);
const field = (id) => v.fields.find((f) => f.id === id);
const shift = (s) => s && `on shift from ${s.start}, ${s.hours} h (${s.zone})`;
const said = (title, list, line) => list.length ? [el("h4", {}, title), el("ul", { class: "small" }, list.map((x) => el("li", {}, el("small", { class: "dim" }, day(x.at)), ` ${line?.(x) ?? ""}${x.words}`)))] : [];

// HR's time off design (2026-12-13): WORK AND PAY, an admin's (card A); a sick day's cause is never on it
const span = (a, b) => (a === b ? day(a) : `${day(a)} to ${day(b)}`);
function work(w) {
  const row = (k, v, note) => el("p", { class: "small" }, el("span", { class: "dim" }, `${k} `), v, note ? el("small", { class: "dim" }, `  ${note}`) : null);
  return el("div", { class: "work" }, el("h4", {}, "WORK AND PAY"),
    row("WAGE", w.wage == null ? "none" : `${w.wage} staters a week`, "its role's salary"),
    row("BANK", `${w.bank.balance} staters`, `paid ${w.bank.paid}, spent ${w.bank.spent}`),
    row("TIME OFF", w.allowance == null ? `${w.taken} days this year` : `${w.taken} of ${w.allowance} days this year`, w.next ? `next: ${span(w.next.from, w.next.to)}` : ""),
    row("SICK", `${w.sick} ${w.sick === 1 ? "call" : "calls"} this year`, w.lastSick ? `last: ${day(w.lastSick)}` : ""),
    // a line per employer, one bank (the daemon apps, stage 2)
    ...(w.jobs ?? []).map((j) => row(`AT ${j.name}`, ROLES[j.post] ?? POSTS[j.post] ?? j.post, `paid ${j.paid} staters`)));
}

function person(p) {
  const x = p.private, isOpen = open === p.lane;
  return el("article", { class: "person" }, el("div", { class: "person-head" }, face(p), el("div", { class: "grow" }, el("b", {}, name(p)),
      el("small", { class: "dim" }, [`${ROLES[p.role] ?? p.role}, ${p.lane}`, p.nickname && p.daemonName, p.temp && "TEMP", field(p.field)?.name, shift(p.shift), school(p.lane)].filter(Boolean).join(" · ")))),
    el("p", { class: "small" }, el("span", { class: "dim" }, "TRUSTED TO "), p.rungs.length ? p.rungs.map((r) => r.replace(/-/g, " ")).join(", ") : "nothing alone yet"),
    el("p", { class: "small" }, el("span", { class: "dim" }, "FEATS "), p.feats.length ? p.feats.join("; ") : "none yet"),
    p.address ? el("p", { class: "small" }, el("span", { class: "dim" }, "ADDRESS "), p.address) : "",
    x && work(x.work),
    el("div", { class: "actions" }, el("button", { class: "link", onclick: () => { location.hash = `lane=${p.lane}`; } }, "Its page"),
      x && el("button", { class: "link", "aria-expanded": String(isOpen), onclick: () => { open = isOpen ? null : p.lane; draw(); } }, isOpen ? "Less" : "Its record")),
    x && isOpen && el("div", {},
      said("REVIEWS", x.reviews), said("SOLOS, FROM THE LINER NOTES", solos[p.lane] ?? []), said("SELF-REVIEWS", x.selfReviews), said("1:1S", x.oneOnOnes, (o) => `with ${o.with === "user" ? "you" : o.with}: `),
      !x.reviews.length && !x.selfReviews.length && !x.oneOnOnes.length && el("p", { class: "dim small" }, "No review or 1:1 yet.")));
}

// T-777: an admin appoints the Conductors (the site refuses anyone else). `now`: who holds it; `send`: the company log's
// rulings, in turn, that give it to the one picked ("" is nobody)
function appoint(what, now, options, send) {
  if (!v.settings) return null;
  const s = el("select", { "aria-label": what }, el("option", { value: "" }, "nobody"), options), b = el("button", { disabled: true }, "APPOINT");
  const error = el("p", { class: "error", role: "alert" });
  s.value = now;
  s.addEventListener("change", () => { b.disabled = s.value === now; });
  b.addEventListener("click", async () => {
    if (now && !confirm("Someone holds this already. They will lose it, and what it lets them do.")) return;
    b.disabled = s.disabled = true; error.textContent = "";
    try { for (const r of send(s.value)) await api("POST", "/api/company/log", r); }
    catch (e) { error.textContent = e.message; b.disabled = s.disabled = false; return; }
    await load();
  });
  return el("div", {}, el("div", { class: "actions" }, s, b), error);
}
function cadence() {
  if (!v.cadence) return [];
  const now = v.cadence.daemon == null ? "" : String(v.cadence.daemon);
  if (v.settings && !daemons) Promise.all([api("GET", "/api/avatars"), api("GET", "/api/company").catch(() => null)]).then(([r, c]) => {
    daemons = r.groups.flatMap((g) => g.daemons).sort((a, b) => a.name.localeCompare(b.name));
    held = c?.org ? forCadence(c.org) : new Map();   // E-155: one in a channel or another place can't be it
    if (tab === "fields") draw();
  }, () => {});
  return [el("article", { class: "panel" }, el("h3", {}, "EVERY FIELD"), el("p", { class: "dim" }, "Keeps them all on time, and has no channel of its own."),
    el("p", { class: "small" }, el("span", { class: "dim" }, "CADENCE CONDUCTOR "), v.cadence.daemonName ?? "nobody yet"),
    daemons && appoint("The Cadence Conductor", now, daemons.map((d) => el("option", { value: d.id, disabled: held.has(d.id), title: held.get(d.id) ?? "" }, held.has(d.id) ? `${d.name}: ${held.get(d.id)}` : d.name)), (x) => [{ do: "cadence", daemon: x ? Number(x) : null }]))];
}

// TIME OFF: waiting, away now, coming up and past; the user approves or declines any, recalls one approved, or sends a daemon off
async function send(b, error) {
  error.textContent = "";
  try { await api("POST", "/api/company/log", b); } catch (e) { error.textContent = e.message; return; }
  await load();
}
function timeOff() {
  if (!v.timeOff) return [el("p", { class: "dim" }, "Sign in to see time off.")];
  const error = el("p", { class: "error", role: "alert" }), today = new Date().toISOString().slice(0, 10);
  const line = (t, ...extra) => el("li", { class: "pull" }, face(of(t.lane), 32), el("span", { class: "pull-body" },
    el("span", {}, el("b", {}, `${name(of(t.lane))} `), t.kind === "sick" ? "Sick " : "Vacation ", span(t.from, t.to), t.where ? ` · ${t.where}` : ""),
    t.why && t.kind !== "sick" ? el("small", { class: "dim" }, `"${t.why}"`) : null, ...extra));
  const live = v.timeOff.filter((t) => t.state === "asked" || t.state === "approved" || t.state === "called").reverse();   // soonest first
  const waiting = live.filter((t) => t.state === "asked"), now = live.filter((t) => t.state !== "asked" && t.from <= today && today <= t.to);
  const ahead = live.filter((t) => t.state === "approved" && t.from > today), past = v.timeOff.filter((t) => !waiting.includes(t) && !now.includes(t) && !ahead.includes(t)).slice(0, 20);
  const rule = (t) => el("div", { class: "actions" }, el("small", { class: "dim" }, t.ruler ? `Its Conductor (${name(of(t.ruler))}) rules; you can too ` : "Yours to rule "),
    el("button", { onclick: () => send({ do: "rule-time-off", id: t.id, to: "approved" }, error) }, "APPROVE"),
    el("button", { class: "link", onclick: () => send({ do: "rule-time-off", id: t.id, to: "declined" }, error) }, "DECLINE"));
  const recall = (t) => t.kind === "vacation" && el("button", { class: "link", onclick: () => { if (confirm("Call this daemon back from its time off?")) send({ do: "recall-time-off", id: t.id }, error); } }, "Call back");
  const by = (t) => t.by && el("small", { class: "dim" }, `${t.state} by ${t.by.startsWith("lane:") ? name(of(t.by.slice(5))) : "you"}`);
  const group = (title, list, more) => [el("h4", {}, `${title} (${list.length})`), list.length ? el("ul", { class: "pulls" }, list.map((t) => line(t, ...more(t)))) : el("p", { class: "dim small" }, "None.")];
  // a strip of the next four weeks, a row per Field: how many of its lanes are away each day
  const days = Array.from({ length: 28 }, (_, i) => new Date(Date.now() + i * 86_400_000).toISOString().slice(0, 10));
  const strip = el("table", { class: "strip small" }, el("tr", {}, el("th", {}, ""), days.map((d) => el("th", {}, String(Number(d.slice(8)))))),
    v.fields.map((f) => el("tr", {}, el("th", {}, f.name), days.map((d) => {
      const n = live.filter((t) => t.state !== "asked" && f.lanes.includes(t.lane) && t.from <= d && d <= t.to).length;
      return el("td", { title: `${n} of ${f.lanes.length} away`, class: n ? `away${Math.min(n, 3)}` : "" }, n ? String(n) : "");
    }))));
  return [askFor(error), error, ...group("WAITING", waiting, (t) => [rule(t)]), ...group("AWAY NOW", now, (t) => [by(t), recall(t)]),
    ...group("COMING UP", ahead, (t) => [by(t), recall(t)]), el("h4", {}, "THE NEXT FOUR WEEKS"), strip, ...group("PAST", past, (t) => [el("small", { class: "dim" }, t.state)])];
}
let asking = false;
function askFor(error) {
  if (!asking) return el("div", { class: "actions" }, el("button", { onclick: () => { asking = true; draw(); } }, "Send a daemon on time off"));
  const lane = el("select", { "aria-label": "Which daemon" }, now().map((p) => el("option", { value: p.lane }, `${name(p)} (${p.lane})`)));
  const from = el("input", { type: "date", "aria-label": "First day" }), to = el("input", { type: "date", "aria-label": "Last day" });
  const why = el("input", { type: "text", placeholder: "Why", maxlength: 400 }), where = el("input", { type: "text", placeholder: "Where (optional)", maxlength: 120 });
  return el("div", { class: "panel" }, el("div", { class: "actions" }, lane, from, to), el("div", { class: "actions" }, why, where),
    el("div", { class: "actions" }, el("button", { onclick: async () => { await send({ do: "time-off", lane: lane.value, from: from.value, to: to.value || from.value, why: why.value, where: where.value }, error); if (!error.textContent) asking = false; draw(); } }, "ASK"),
      el("button", { class: "link", onclick: () => { asking = false; draw(); } }, "Cancel")));
}

// CALLOW SCHOOL: who teaches there (its own staff, and lanes on a second job), their days and their ladder; an admin hires,
// sets school days, rules on the ladder and lets go (the daemon apps, stage 2, card E)
const staffOf = (lane) => (v.school ?? []).find((x) => x.lane === lane);
const days = (s) => s && `at school ${s.days.join(", ")} from ${s.start}, ${s.hours} h`;
function school(lane) { const x = staffOf(lane); return x && `also ${POSTS[x.post] ?? x.post} at CALLOW SCHOOL`; }
function schoolTab() {
  const error = el("p", { class: "error", role: "alert" }), admin = !!v.settings;
  const who = (x) => (x.lane ? `${name(of(x.lane))} (${x.lane}, a second job)` : `DAEMON ${x.daemon} (the school's own)`);
  const one = (x) => {
    const top = x.rungs.filter((r) => r.held).at(-1);
    const next = x.rungs.find((r) => !r.held);
    return el("li", { class: "pull" }, x.lane ? face(of(x.lane), 32) : el("img", { class: "sprite", src: `/sprite/${x.daemon}.png`, width: 32, height: 32, alt: "" }),
      el("span", { class: "pull-body" }, el("span", {}, el("b", {}, `${who(x)} `), POSTS[x.post] ?? x.post),
        el("small", { class: "dim" }, [days(x.shift) ?? "no school days yet", top ? top.rung.replace(/-/g, " ") : "not on the ladder yet",
          x.paid != null ? `paid ${x.paid} staters here` : null].filter(Boolean).join(" · ")),
        admin && el("div", { class: "actions" },
          next && el("button", { class: "link", onclick: () => send({ do: "rule-teaching-rung", whose: x.whose, rung: next.rung, to: "granted" }, error) }, `Grant ${next.rung.replace(/-/g, " ")}`),
          el("button", { class: "link", onclick: () => { if (confirm("Let this daemon go from CALLOW SCHOOL? Its pay stays paid.")) send({ do: "let-go", whose: x.whose }, error); } }, "Let go"),
          daysForm(x, error))));
  };
  return [el("p", { class: "dim" }, "CALLOW SCHOOL is the second employer. A daemon there is never at MANIFOLD in the same hour."),
    admin && hireForm(error), error, v.school?.length ? el("ul", { class: "pulls" }, v.school.map(one)) : el("p", { class: "dim" }, "Nobody teaches there yet.")];
}
function hireForm(error) {
  const whose = el("select", { "aria-label": "Who" }, now().map((p) => el("option", { value: p.lane }, `${name(p)} (${p.lane}), a second job`)),
    el("option", { value: "daemon" }, "a daemon of the school's own…"));
  const id = el("input", { type: "number", min: 1, placeholder: "its daemon number", "aria-label": "Its daemon number", hidden: true });
  whose.addEventListener("change", () => { id.hidden = whose.value !== "daemon"; });
  const post = el("select", { "aria-label": "Post" }, Object.entries(POSTS).map(([k, t]) => el("option", { value: k }, t)));
  // the CALLOW SCHOOL design (2026-12-20): who you are hiring, before HIRE
  const card = el("div", { class: "hire-card", "aria-live": "polite" });
  const who = () => (whose.value === "daemon" ? (id.value ? `daemon:${id.value}` : "") : whose.value);
  const show = async () => {
    card.replaceChildren();
    if (!who()) return;
    try { card.replaceChildren(...hireCard((await api("GET", `/api/hr/teacher?whose=${encodeURIComponent(who())}`)).card)); }
    catch (e) { card.replaceChildren(el("p", { class: "dim" }, e.message)); }
  };
  whose.addEventListener("change", show); id.addEventListener("change", show); show();
  return el("div", {}, el("div", { class: "actions" }, whose, id, post,
    el("button", { onclick: () => send({ do: "hire", whose: who(), post: post.value }, error) }, "HIRE")), card);
}
// a candidate teacher: its face, its NATURE in words (a pip is two points), how it teaches, its MOOD (shown, never scored),
// and its FACULTY. Every word DRAFT.
const MOOD_WORD = { glad: "glad", love: "warm", proud: "proud", wow: "excited", sad: "low", mad: "cross", yikes: "uneasy" };
const pips = (n, most) => "●".repeat(n) + "○".repeat(Math.max(0, most - n));
function hireCard(c) {
  const mood = !c.mood?.known ? "not known yet" : [c.mood.face ? MOOD_WORD[c.mood.face] ?? c.mood.face : null, c.mood.blend].filter(Boolean).join(", ") || "settled";
  return [el("div", { class: "pull" }, el("img", { class: "sprite", src: `/sprite/${c.id}.png`, width: 48, height: 48, alt: "" }),
    el("span", { class: "pull-body" }, el("b", {}, `${c.name} `), el("span", { class: "dim" }, c.types.join(" / ")),
      el("small", {}, el("b", {}, "NATURE "), !c.natureKnown ? "not known" : c.nature.length ? c.nature.map((x) => `${x.word} ${pips(x.pips, 5)}`).join(" · ") : "even, without a strong lean"),
      el("small", { class: "dim" }, c.teaches),
      el("small", {}, el("b", {}, "MOOD "), mood),
      el("small", {}, el("b", {}, "FACULTY "), c.faculty.length ? c.faculty.map((f) => `${f.discipline} ${pips(f.strength, 3)}`).join(" · ") : "none yet")))];
}
function daysForm(x, error) {
  const boxes = DAYS.map((d) => el("label", { class: "small" }, el("input", { type: "checkbox", value: d, ...(x.shift?.days.includes(d) ? { checked: true } : {}) }), ` ${d}`));
  const start = el("input", { type: "time", value: x.shift?.start ?? "18:00", "aria-label": "Starts" });
  const hours = el("input", { type: "number", min: 1, max: 24, value: x.shift?.hours ?? 4, "aria-label": "Hours" });
  return el("span", {}, ...boxes, start, hours, el("button", { class: "link", onclick: () => send({ do: "school-shift", whose: x.whose,
    days: boxes.map((b) => b.querySelector("input")).filter((i) => i.checked).map((i) => i.value), start: start.value, hours: hours.valueAsNumber }, error) }, "Set school days"));
}

const DRAW = {
  school: schoolTab,
  timeoff: timeOff,
  people: () => [el("div", { class: "people" }, now().map(person))],
  fields: () => [...cadence(), ...v.fields.map((f) => el("article", { class: "panel" }, el("h3", {}, f.name.toUpperCase()), el("p", { class: "dim" }, f.about),
    el("p", { class: "small" }, el("span", { class: "dim" }, "RESOLUTION CONDUCTOR "), f.conductors.length ? f.conductors.map((h) => name(h) + (h.temp ? ", TEMP" : "")).join(" and ") : "nobody yet"),
    // E-147: a Field with several places has them filled in the company's SETTINGS
    f.places === 1 && appoint(`${f.name}'s Resolution Conductor`, f.conductor ?? "", f.lanes.map((l) => el("option", { value: l, disabled: !of(l)?.daemonName && l !== f.conductor }, of(l)?.daemonName ? `${name(of(l))} (${l})` : `${l}, no daemon yet`)),
      (x) => [x ? { do: "role", lane: x, role: "resolution-conductor" } : { do: "role", lane: f.conductor, role: "engineer" }]),
    el("div", { class: "field-lanes" }, f.lanes.map((l) => el("button", { class: "lane-chip", onclick: () => { location.hash = `lane=${l}`; } }, face(of(l), 32), el("span", {}, name(of(l)), el("small", { class: "dim" }, ` ${l}`)))))))],
  feed: () => [v.feed.length ? el("ul", { class: "pulls" }, v.feed.map((f) => el("li", { class: "pull" }, f.lane ? face(of(f.lane), 32) : null,
    el("span", { class: "pull-body" }, el("span", {}, f.lane && el("b", {}, `${name(of(f.lane))} `), f.what), el("small", { class: "dim" }, ago(f.at.replace(" ", "T")))))))
    : el("p", { class: "dim" }, "Nothing yet.")],
  settings: () => {
    const error = el("p", { class: "error", role: "alert" });
    const dial = (label, note, now, [min, max], send) => {
      const i = el("input", { type: "number", min, max, step: 1, value: now });
      i.addEventListener("change", async () => {
        error.textContent = "";
        try { v.settings = (await api("POST", "/api/hr", { ...send, to: i.valueAsNumber })).settings; } catch (e) { error.textContent = e.message; i.value = now; return; }
        now = i.valueAsNumber;
      });
      return el("label", { class: "dial" }, el("span", {}, label, el("small", { class: "dim" }, ` ${note}`)), i);
    };
    const s = v.settings, d = v.dials;
    return [el("p", { class: "dim" }, "Payday reads the salaries, and time off its four dials; the reviews and the letters will read the rest. The Fields, who reports to whom and the working hours are in the company's SETTINGS, under the farmhouse."),
      dial("A daemon's year", "in Revolutions", s.year, d.year, { dial: "year" }), dial("Letters to you", "a week, at most", s.letters, d.letters, { dial: "letters" }),
      dial("A raise", "per cent", s.raise, d.raise, { dial: "raise" }),
      dial("Vacation days", "a daemon year", s.pto, d.pto, { dial: "pto" }), dial("Notice", "working days ahead, at least", s.notice, d.notice, { dial: "notice" }),
      dial("Longest time off", "working days at once", s.most, d.most, { dial: "most" }), dial("A Field kept on", "per cent of its channels, at least", s.share, d.share, { dial: "share" }),
      ...Object.entries(s.salaries).map(([r, n]) => dial(ROLES[r] ?? r, "staters a week", n, d.salary, { dial: "salary", role: r })), error];
  },
};

function draw() {
  const tabs = TABS.filter(([t]) => t !== "settings" || v?.settings);
  if (!tabs.some(([t]) => t === tab)) tab = "people";
  $("hr-tabs").replaceChildren(...tabs.map(([t, label]) => el("button", { class: "chip", "aria-pressed": String(t === tab), onclick: () => { tab = t; draw(); } }, label)));
  $("hr-body").replaceChildren(...(v ? DRAW[tab]() : [el("p", { class: "dim" }, why || "Reading the company…")]));
}
async function load() {
  try { v = (await api("GET", "/api/hr")).hr; why = v ? "" : "This site keeps no company."; } catch (e) { why = e.message; }
  try { solos = (await api("GET", "/api/resonance/solos")).solos ?? {}; } catch { solos = {}; }   // E-108: evidence for a review
  daemons = null;   // E-155: who is placed where may have moved, so the Cadence Conductor's list is read again
  draw();
}

const here = () => !$("hr").hidden;
function turn(to) {
  $("hr").hidden = !to; $("dashboard").hidden = to; if (to) { $("social").hidden = true; $("tab-social").setAttribute("aria-pressed", "false"); }   // SOCIAL
  $("tab-hr").setAttribute("aria-pressed", String(to)); $("tab-dashboard").setAttribute("aria-pressed", String(!to));
  if (to) load();
}
$("tab-hr").addEventListener("click", () => { turn(true); history.replaceState(null, "", "#hr"); });
$("tab-dashboard").addEventListener("click", () => { turn(false); history.replaceState(null, "", location.pathname); });
addEventListener("hashchange", () => { if (location.hash === "#hr") turn(true); });
document.addEventListener("me", () => { if (here()) load(); });
document.addEventListener("fields", () => { if (here()) load(); });   // E-59
if (location.hash === "#hr") turn(true);
