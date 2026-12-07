// THE MACHINES (E-26): how much work each machine is doing -- its CPU, memory and disk, and (signed in) the Claude
// sessions working there by repository and our own login agents; roverbyteseer first, the main server, with what is
// too much for it; and whether the Tiiny answers. Read every half minute. Every word DRAFT.
import { $, ago, api, el } from "./ui.js";

const GB = 1024 ** 3;
const gb = (n) => `${(n / GB).toFixed(n < 10 * GB ? 1 : 0)} GB`;
let v = null, why = "";

function meter(label, used, of, text, hot) {
  const pc = of ? Math.min(100, Math.round((100 * used) / of)) : 0;
  const bar = el("span", { class: `bar${hot ? " hot" : ""}`, role: "img", "aria-label": `${label} ${pc}%` }, el("span", {}));
  bar.firstChild.style.width = `${pc}%`;
  return el("div", { class: "meter" }, el("small", { class: "dim" }, label), bar, el("small", {}, text));
}

function card(m) {
  const cpu = m.load[1] / m.cores;
  return el("article", { class: `machine${m.stale ? " stale" : ""}${m.busy.length ? " busy" : ""}` },
    el("h4", {}, m.name.toUpperCase(), el("small", { class: "dim" }, m.role ? ` ${m.role}` : "")),
    el("p", { class: "dim small" }, m.stale ? `last heard ${ago(m.at)}` : `${ago(m.at)} · ${m.cores} cores`,
      m.busy.length ? el("b", { class: "warn" }, ` · too much ${m.busy.join(" and ")}`) : null),
    meter("CPU", Math.min(cpu, 1), 1, `load ${m.load[1]} of ${m.cores}`, m.busy.includes("CPU")),
    meter("MEMORY", m.memory.used, m.memory.total, `${gb(m.memory.used)} of ${gb(m.memory.total)}`, m.busy.includes("memory")),
    meter("DISK", m.disk.total - m.disk.free, m.disk.total, `${gb(m.disk.free)} free`, m.busy.includes("disk")),
    m.reviews ? el("p", { class: "small" }, el("b", { class: "warn" }, `${m.reviews.count} pull request review${m.reviews.count > 1 ? "s" : ""} failing`),   // E-68
      el("span", { class: "dim" }, [` since ${ago(m.reviews.since)}`, m.reviews.why && `: ${m.reviews.why}`].filter(Boolean).join(""))) : null,
    v.detail ? el("p", { class: "small" }, el("span", { class: "dim" }, "SESSIONS "),
      m.sessions.length ? m.sessions.map((s) => `${s.repo}${s.count > 1 ? ` ×${s.count}` : ""}`).join(", ") : "none") : null,
    v.detail && m.agents.length ? el("p", { class: "small dim" }, `AGENTS ${m.agents.join(", ")}`) : null);
}

function draw() {
  const box = $("machines");
  if (!box) return;
  if (!v) { box.replaceChildren(el("p", { class: "dim" }, why || "Asking the machines…")); return; }
  const t = v.tiiny;
  box.replaceChildren(
    el("div", { class: "machines" }, v.machines.map(card),
      t && el("article", { class: `machine${t.up ? "" : " busy"}` }, el("h4", {}, "THE TIINY", el("small", { class: "dim" }, " the models")),
        el("p", { class: "small" }, t.up ? `answers in ${t.ms} ms${t.models != null ? ` · ${t.models} models` : ""}` : "does not answer"),
        el("p", { class: "dim small" }, `asked ${ago(t.at)}; an appliance: it reports nothing more`))),
    v.detail ? null : el("p", { class: "dim small" }, "To an admin, each machine's sessions and agents too."));
}

async function load() {
  try { v = await api("GET", "/api/machines"); } catch (e) { why = e.message; }
  draw();
}
document.addEventListener("me", load);
await load();
setInterval(() => { if (document.visibilityState === "visible") load().catch(() => {}); }, 30_000);
