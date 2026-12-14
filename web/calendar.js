// CALENDAR (d-Suite stage 4.4, src/calendar.ts): four weeks at a time, from the Monday of this one: the working hours,
// ceremonies, who is AWAY or SICK, paydays, cycles, LATENT, and your own events. Every word DRAFT.
import { $, api, el } from "./ui.js";

const iso = (d) => d.toISOString().slice(0, 10);
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
let start = null;

function monday(d) { const x = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7)); return x; }
const plus = (d, n) => { const x = new Date(d); x.setUTCDate(x.getUTCDate() + n); return x; };

async function draw() {
  const from = iso(start), to = iso(plus(start, 27)), today = iso(new Date());
  const { events } = await api("GET", `/api/workspace/calendar?from=${from}&to=${to}`);
  const by = new Map();
  for (const e of events) by.set(e.day, [...(by.get(e.day) ?? []), e]);
  const cells = Array.from({ length: 28 }, (_, i) => {
    const d = iso(plus(start, i)), list = (by.get(d) ?? []).filter((e) => e.kind !== "work"), work = (by.get(d) ?? []).some((e) => e.kind === "work");
    return el("div", { class: `ws-day${d === today ? " today" : ""}${work ? "" : " off"}` },
      el("small", { class: "dim" }, `${DAYS[plus(start, i).getUTCDay()]} ${d.slice(8)}`),
      ...list.map((e) => el(e.href ? "a" : "p", { class: `ws-ev ws-${e.kind}`, ...(e.href ? { href: e.href } : {}), title: e.title },
        e.time ? `${e.time} ` : "", e.title,
        e.kind === "mine" ? el("button", { class: "link", "aria-label": "Remove", onclick: (ev) => { ev.preventDefault(); api("POST", "/api/workspace/calendar", { do: "remove", id: e.id }).then(draw); } }, " ×") : "")));
  });
  const title = el("input", { type: "text", placeholder: "Your event", maxlength: "120", "aria-label": "Event" });
  const day = el("input", { type: "date", value: today, "aria-label": "Day" }), time = el("input", { type: "time", "aria-label": "Time" });
  $("ws-cal").replaceChildren(
    el("p", { class: "ws-tools" },
      el("button", { onclick: () => { start = plus(start, -28); draw(); } }, "←"), el("strong", {}, `${from} to ${to}`),
      el("button", { onclick: () => { start = plus(start, 28); draw(); } }, "→"), el("button", { class: "link", onclick: () => { start = monday(new Date()); draw(); } }, "TODAY")),
    el("div", { class: "ws-grid" }, ...cells),
    el("form", { class: "ws-new", onsubmit: async (ev) => {
      ev.preventDefault();
      if (!title.value.trim()) return;
      await api("POST", "/api/workspace/calendar", { title: title.value.trim(), day: day.value, time: time.value }).catch((e) => alert(e.message));
      title.value = ""; draw();
    } }, title, day, time, el("button", { class: "primary" }, "ADD")));
}

export async function route() {
  if (location.hash !== "#calendar") return;
  start ??= monday(new Date());
  await draw();
}
