// The DUTY toggle (the user, 2026-12-13; src/hours.ts): beside the bell, whether the daemons are working now. An admin flips
// it to call them in outside the hours, or send them home inside them, until the schedule's own next turn. Every word DRAFT.
import { $, api, el } from "./ui.js";

const EVERY_MS = 60_000, DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
let v = null, busy = false;
const hh = (h) => `${h}:00`;
/** when an override gives way: a time today, or a day and a time */
const when = (ms) => { const d = new Date(ms), same = d.toDateString() === new Date().toDateString();
  return `${same ? "" : DAYS[d.getDay()] + " "}${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`; };
/** the schedule in words: "Monday to Friday, 9 to 17" */
function schedule(s) {
  const on = s.days.map((d, i) => (d ? i : -1)).filter((i) => i >= 0);
  const days = on.length === 7 ? "Every day" : !on.length ? "No days" : on.every((d, i) => i === 0 || d === on[i - 1] + 1) && on.length > 2
    ? `${LONG[on[0]]} to ${LONG[on.at(-1)]}` : on.map((i) => LONG[i]).join(", ");
  return `${days}, ${s.start === s.end ? "all day" : `${hh(s.start)} to ${hh(s.end)}`}`;
}

function draw() {
  const b = $("duty");
  if (!v) { b.hidden = true; return; }
  b.hidden = false;
  b.className = `duty${v.on ? " on" : ""}${v.duty ? " over" : ""}`;
  b.disabled = busy || !v.can || v.fermata;
  const note = v.fermata ? "FERMATA" : v.duty ? (v.duty.on ? `called in · till ${when(v.duty.until)}` : `sent home · back ${when(v.duty.until)}`) : "";
  b.replaceChildren(el("span", { class: "track", "aria-hidden": "true" }), v.on ? "ON DUTY" : "OFF DUTY", note && el("span", { class: "note" }, note));
  b.setAttribute("aria-checked", String(v.on));
  b.title = v.fermata ? "On duty: FERMATA holds them at work until their tickets are done. Let it go in the company's SETTINGS, under WORKING HOURS."
    : `${v.on ? "On duty" : "Off duty"}. Hours: ${schedule(v.schedule)}.` + (v.can ? (v.on ? " Flip to send them home." : " Flip to call them in.") : "");
}

async function load() {
  // its own question, so any page can carry the toggle (the workspace's header too): signed out, the answer is a refusal
  try { v = await api("GET", "/api/duty"); } catch { v = null; }
  draw();
}

$("duty").addEventListener("click", async () => {
  if (!v || !v.can || v.fermata || busy) return;
  busy = true; draw();
  try { v = await api("POST", "/api/duty", { on: !v.on }); } catch (e) { $("duty").title = e.message; }
  busy = false; draw();
});
document.addEventListener("me", load);
setInterval(load, EVERY_MS);
load();
