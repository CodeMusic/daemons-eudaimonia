// SHEETS (d-Suite stage 7, src/sheets.ts): the list, and a sheet as a grid. A cell is written when you leave it; a
// formula starts with "=" and is worked on the site, by code. A live range reads the record and is not written. Charts are
// drawn here from the sheet's values, as SVG, bar, line or gauge. Every word DRAFT.
import { $, api, ago, el } from "./ui.js";
import { forGuests, known, shareBox, shelf, tabOf } from "./share.js";

const SVG = "http://www.w3.org/2000/svg";
const svg = (tag, attrs = {}, ...kids) => { const e = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v)); e.append(...kids); return e; };
export const col = (n) => { let s = ""; n += 1; while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); } return s; };
const at = (ref) => { const m = /^([A-Z]{1,2})(\d+)$/.exec(ref); return m ? [[...m[1]].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1, Number(m[2]) - 1] : null; };
export const shown = (v) => (v && typeof v === "object" ? v.error : v === null || v === undefined ? "" : typeof v === "boolean" ? (v ? "TRUE" : "FALSE")
  : typeof v === "number" ? String(Math.round(v * 1e6) / 1e6) : String(v));

async function list(tab = "yours") {
  const [{ sheets }] = await Promise.all([api("GET", "/api/workspace/sheets"), known()]);
  const title = el("input", { type: "text", placeholder: "A new sheet's title", maxlength: "200", "aria-label": "Title" });
  $("ws-sheets").replaceChildren(
    el("form", { class: "ws-new", onsubmit: async (ev) => { ev.preventDefault(); if (!title.value.trim()) return;
      const { handle } = await api("POST", "/api/workspace/sheets", { title: title.value.trim() }); location.hash = `#sheet=${handle}`; } },
      title, el("button", { type: "submit" }, "NEW SHEET")),
    ...shelf("sheets", tab, sheets, { icon: "📊 ", href: (x) => `#sheet=${x.handle}` }));
}

/** the values of a range, as rows */
function rows(sheet, range) {
  const [a, b] = range.split(":").map(at);
  const out = [];
  for (let r = Math.min(a[1], b[1]); r <= Math.max(a[1], b[1]); r++) {
    const row = [];
    for (let c = Math.min(a[0], b[0]); c <= Math.max(a[0], b[0]); c++) row.push(sheet.values[`${col(c)}${r + 1}`] ?? null);
    out.push(row);
  }
  return out;
}

/** a chart: the first column names, the second the numbers (a gauge: the first number, of 100) */
export function chart(sheet, c) {
  const data = rows(sheet, c.range).map((r) => [shown(r[0]), typeof r[1] === "number" ? r[1] : typeof r[0] === "number" ? r[0] : null]).filter(([, n]) => n !== null);
  const W = 320, H = 160, box = svg("svg", { viewBox: `0 0 ${W} ${H}`, class: "ws-chart", role: "img", "aria-label": c.title || c.range });
  if (!data.length) { box.append(svg("text", { x: 10, y: 20, class: "ws-chart-dim" }, "Nothing to draw yet")); return box; }
  const most = Math.max(...data.map(([, n]) => n), 0), least = Math.min(...data.map(([, n]) => n), 0), span = most - least || 1;
  const y = (n) => 10 + (H - 40) * (1 - (n - least) / span);
  if (c.kind === "gauge") {
    const v = Math.max(0, Math.min(100, data[0][1])), ang = Math.PI * (1 - v / 100), cx = W / 2, cy = H - 20, R = 100;
    box.append(svg("path", { d: `M ${cx - R} ${cy} A ${R} ${R} 0 0 1 ${cx + R} ${cy}`, class: "ws-chart-track" }),
      svg("path", { d: `M ${cx - R} ${cy} A ${R} ${R} 0 0 1 ${cx + R * Math.cos(ang)} ${cy - R * Math.sin(ang)}`, class: "ws-chart-arc" }),
      svg("text", { x: cx, y: cy - 10, "text-anchor": "middle", class: "ws-chart-big" }, String(Math.round(v))));
    return box;
  }
  const step = (W - 20) / data.length;
  if (c.kind === "bar") data.forEach(([name, n], i) => box.append(
    svg("rect", { x: 10 + i * step + 4, y: Math.min(y(n), y(0)), width: Math.max(2, step - 8), height: Math.abs(y(n) - y(0)), class: "ws-chart-bar" }, svg("title", {}, `${name}: ${n}`)),
    svg("text", { x: 10 + i * step + step / 2, y: H - 8, "text-anchor": "middle", class: "ws-chart-dim" }, name.slice(0, 8))));
  else box.append(svg("polyline", { points: data.map(([, n], i) => `${10 + i * step + step / 2},${y(n)}`).join(" "), class: "ws-chart-line" }),
    ...data.map(([name, n], i) => svg("circle", { cx: 10 + i * step + step / 2, cy: y(n), r: 3, class: "ws-chart-dot" }, svg("title", {}, `${name}: ${n}`))),
    ...data.map(([name], i) => svg("text", { x: 10 + i * step + step / 2, y: H - 8, "text-anchor": "middle", class: "ws-chart-dim" }, name.slice(0, 8))));
  return box;
}

async function open(handle) {
  const { sheet, tables } = await api("GET", `/api/workspace/sheets/${handle}`);
  draw(sheet, tables);
}

function draw(sheet, tables) {
  const live = new Set(sheet.live.flatMap((l) => l.cells));
  const bar = el("input", { type: "text", class: "ws-fx", "aria-label": "The cell's formula or value", disabled: !sheet.may.edit });
  const where = el("strong", { class: "ws-at" }, "A1");
  let current = "A1";
  const save = async (ref, raw) => {
    if ((sheet.cells[ref] ?? "") === raw) return;
    try { const r = await api("POST", `/api/workspace/sheets/${sheet.handle}`, { do: "set", ref, raw }); draw(r.sheet, tables); }
    catch (e) { alert(e.message); }
  };
  const pick = (ref) => { current = ref; where.textContent = ref; bar.value = sheet.cells[ref] ?? ""; bar.disabled = !sheet.may.edit || live.has(ref); };
  bar.addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); save(current, bar.value); } });
  bar.addEventListener("change", () => save(current, bar.value));
  const head = el("tr", {}, el("th", {}), ...Array.from({ length: sheet.size.cols }, (_, c) => el("th", {}, col(c))));
  const body = Array.from({ length: sheet.size.rows }, (_, r) => el("tr", {}, el("th", {}, String(r + 1)),
    ...Array.from({ length: sheet.size.cols }, (_, c) => {
      const ref = `${col(c)}${r + 1}`, v = sheet.values[ref], held = sheet.held[ref];
      const td = el("td", { class: `${live.has(ref) ? "live " : ""}${v && typeof v === "object" ? "err " : ""}${typeof v === "number" ? "num" : ""}`, tabindex: "0",
        title: held ? `${held.replace(/^\w+:/, "")} is writing here` : live.has(ref) ? "A live range: read from the record" : sheet.cells[ref] ?? "" }, shown(v));
      td.addEventListener("click", () => pick(ref));
      td.addEventListener("focus", () => pick(ref));
      if (sheet.may.edit && !live.has(ref)) td.addEventListener("dblclick", () => { pick(ref); bar.focus(); });
      return td;
    })));
  const placeTable = el("select", { "aria-label": "A table from the record" }, el("option", { value: "" }, "TABLE FROM THE RECORD…"), ...tables.map((t) => el("option", { value: t.id }, t.name)));
  placeTable.addEventListener("change", async () => {
    if (!placeTable.value) return;
    try { const r = await api("POST", `/api/workspace/sheets/${sheet.handle}`, { do: "place", at: current, table: placeTable.value }); draw(r.sheet, tables); } catch (e) { alert(e.message); }
  });
  const kind = el("select", { "aria-label": "Chart" }, ...["bar", "line", "gauge"].map((k) => el("option", { value: k }, k.toUpperCase())));
  const range = el("input", { type: "text", placeholder: "A1:B6", size: "8", "aria-label": "Range" });
  const addChart = async () => {
    try { const r = await api("POST", `/api/workspace/sheets/${sheet.handle}`, { do: "chart", charts: [...sheet.charts, { kind: kind.value, range: range.value.trim(), title: "" }] }); draw(r.sheet, tables); }
    catch (e) { alert(e.message); }
  };
  $("ws-sheets").replaceChildren(
    el("p", {}, el("a", { href: "#sheets" }, "← SHEETS")),
    el("h2", { class: "ws-title" }, sheet.title), el("p", { class: "dim" }, `${sheet.handle} · ${sheet.maker.replace(/^\w+:/, "")} · ${ago(sheet.made)} `,
      sheet.may.share ? el("button", { class: "link", onclick: () => shareBox({ title: sheet.title, maker: sheet.maker, share: sheet.share, save: async (next) => {
        const r = await api("POST", `/api/workspace/sheets/${sheet.handle}`, { do: "share", share: next }); draw(r.sheet, tables); } }).catch((e) => alert(e.message)) }, "SHARE") : ""),
    forGuests(sheet, () => open(sheet.handle)),
    el("p", { class: "ws-tools" }, where, bar),
    sheet.may.edit ? el("p", { class: "ws-tools" }, placeTable, kind, range, el("button", { onclick: addChart }, "ADD CHART"),
      ...sheet.live.map((l) => el("span", { class: "chip" }, `${l.name} at ${l.at} `,
        el("button", { class: "link", "aria-label": "Take it off", onclick: async () => { const r = await api("POST", `/api/workspace/sheets/${sheet.handle}`, { do: "place", at: l.at, table: "" }); draw(r.sheet, tables); } }, "×")))) : "",
    sheet.charts.length ? el("div", { class: "ws-charts" }, ...sheet.charts.map((c, i) => el("figure", {}, chart(sheet, c),
      el("figcaption", { class: "dim" }, `${c.kind.toUpperCase()} · ${c.range} `, sheet.may.edit ? el("button", { class: "link", onclick: async () => {
        const r = await api("POST", `/api/workspace/sheets/${sheet.handle}`, { do: "chart", charts: sheet.charts.filter((_, j) => j !== i) }); draw(r.sheet, tables); } }, "×") : "")))) : "",
    el("div", { class: "ws-sheet-wrap" }, el("table", { class: "ws-sheet" }, el("thead", {}, head), el("tbody", {}, ...body))));
  pick(current);
}

export async function route() {
  const tab = tabOf("sheets"), on = tab || location.hash.startsWith("#sheet=");
  if (!on) return;
  if (tab) return list(tab);
  const h = /^#sheet=(SHEET-\d+)$/.exec(location.hash)?.[1];
  return h ? open(h) : list();
}
