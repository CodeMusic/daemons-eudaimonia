// DECKS (d-Suite stage 7.4, src/decks.ts): the list, a deck's slides to change, and PRESENT, full screen, a slide at a
// time (arrow keys, space, or a click; Escape to stop). A chart slide draws its sheet's chart as SHEETS does. Every word DRAFT.
import { $, api, ago, el } from "./ui.js";
import { forGuests, known, shareBox, shelf, tabOf } from "./share.js";
import { chart } from "./sheets.js";

const KINDS = { title: "TITLE", bullets: "BULLETS", quote: "QUOTE", speaker: "A DAEMON SPEAKING", picture: "PICTURE", chart: "CHART" };

async function list(tab = "yours") {
  const [{ decks }] = await Promise.all([api("GET", "/api/workspace/decks"), known()]);
  const title = el("input", { type: "text", placeholder: "A new deck's title", maxlength: "200", "aria-label": "Title" });
  $("ws-decks").replaceChildren(
    el("form", { class: "ws-new", onsubmit: async (ev) => { ev.preventDefault(); if (!title.value.trim()) return;
      const { handle } = await api("POST", "/api/workspace/decks", { title: title.value.trim() }); location.hash = `#deck=${handle}`; } },
      title, el("button", { type: "submit" }, "NEW DECK")),
    ...shelf("decks", tab, decks, { icon: "🎞️ ", href: (x) => `#deck=${x.handle}` }));
}

/** one slide, as it is shown */
export function face(s) {
  const lines = (t) => t.split("\n").filter((x) => x.trim());
  switch (s.kind) {
    case "title": return el("div", { class: "deck-slide deck-title" }, el("h1", {}, s.title || "Untitled"), s.text ? el("p", {}, s.text) : "");
    case "bullets": return el("div", { class: "deck-slide" }, s.title ? el("h2", {}, s.title) : "", el("ul", {}, ...lines(s.text).map((l) => el("li", {}, l))));
    case "quote": return el("div", { class: "deck-slide deck-quote" }, el("blockquote", {}, s.text), s.title ? el("p", { class: "dim" }, s.title) : "");
    case "speaker": return el("div", { class: "deck-slide deck-speaker" }, el("p", { class: "deck-who" }, s.lane ? `@${s.lane}` : "A daemon"), el("p", {}, s.text));
    case "picture": return el("div", { class: "deck-slide" }, s.title ? el("h2", {}, s.title) : "",
      s.file ? el("img", { src: `/api/workspace/drive/${s.file}/open`, alt: s.text || s.title || "" }) : el("p", { class: "dim" }, "No picture chosen"));
    case "chart": return el("div", { class: "deck-slide" }, s.title ? el("h2", {}, s.title) : "",
      s.drawn ? chart(s.drawn, s.drawn.chart) : el("p", { class: "dim" }, "No chart here: choose a sheet you may open, and its chart."));
    default: return el("div", { class: "deck-slide" });
  }
}

export function present(deck) {
  let at = 0;
  const box = el("div", { class: "deck-show", tabindex: "0", role: "dialog", "aria-label": deck.title });
  const show = () => box.replaceChildren(face(deck.slides[at]), el("p", { class: "deck-count dim" }, `${at + 1} / ${deck.slides.length}`));
  const stop = () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); box.remove(); };
  box.addEventListener("keydown", (ev) => {
    if (["ArrowRight", "PageDown", " "].includes(ev.key)) { at = Math.min(deck.slides.length - 1, at + 1); show(); ev.preventDefault(); }
    if (["ArrowLeft", "PageUp"].includes(ev.key)) { at = Math.max(0, at - 1); show(); ev.preventDefault(); }
    if (ev.key === "Escape") stop();
  });
  box.addEventListener("click", () => { if (at < deck.slides.length - 1) { at++; show(); } else stop(); });
  document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement && box.isConnected) box.remove(); }, { once: true });
  document.body.append(box);
  show();
  box.focus();
  box.requestFullscreen?.().catch(() => {});
}

async function open(handle) { const { deck } = await api("GET", `/api/workspace/decks/${handle}`); draw(deck); }

function draw(deck) {
  const post = async (b) => { try { const r = await api("POST", `/api/workspace/decks/${deck.handle}`, b); draw(r.deck); } catch (e) { alert(e.message); } };
  const editor = (s, i) => {
    const title = el("input", { type: "text", value: s.title, placeholder: "Title", maxlength: "200", "aria-label": "Title" });
    const words = el("textarea", { rows: "3", placeholder: s.kind === "bullets" ? "One line a bullet" : "Words", "aria-label": "Words" }, s.text);
    const extra = s.kind === "speaker" ? el("input", { type: "text", value: s.lane ?? "", placeholder: "channel, e.g. game", "aria-label": "Channel" })
      : s.kind === "picture" ? el("input", { type: "text", value: s.file ?? "", placeholder: "FILE-n from DRIVE", "aria-label": "File" })
      : s.kind === "chart" ? el("input", { type: "text", value: s.sheet ? `${s.sheet}${s.chart ? `#${s.chart}` : ""}` : "", placeholder: "SHEET-n, or SHEET-n#1 for its second chart", "aria-label": "Sheet" }) : null;
    const save = () => {
      const b = { do: "edit", slide: s.id, title: title.value, text: words.value };
      if (s.kind === "speaker") b.lane = extra.value.trim();
      if (s.kind === "picture") b.file = extra.value.trim();
      if (s.kind === "chart") { const [sh, n] = extra.value.trim().split("#"); b.sheet = sh ?? ""; b.chart = n ?? 0; }
      post(b);
    };
    return el("article", { class: "panel deck-edit" },
      el("p", { class: "ws-tools" }, el("strong", {}, `${i + 1}. ${KINDS[s.kind]}`),
        deck.may.edit && i > 0 ? el("button", { class: "link", onclick: () => post({ do: "move", slide: s.id, after: i > 1 ? deck.slides[i - 2].id : null }) }, "↑") : "",
        deck.may.edit && i < deck.slides.length - 1 ? el("button", { class: "link", onclick: () => post({ do: "move", slide: s.id, after: deck.slides[i + 1].id }) }, "↓") : "",
        deck.may.edit ? el("button", { class: "link", onclick: () => post({ do: "remove", slide: s.id }) }, "REMOVE") : ""),
      el("div", { class: "deck-pair" }, deck.may.edit ? el("div", {}, title, words, extra ?? "", el("button", { onclick: save }, "SAVE")) : "", el("div", { class: "deck-mini" }, face(s))));
  };
  const kind = el("select", { "aria-label": "A new slide's kind" }, ...Object.entries(KINDS).map(([k, n]) => el("option", { value: k }, n)));
  $("ws-decks").replaceChildren(
    el("p", {}, el("a", { href: "#decks" }, "← DECKS")),
    el("h2", { class: "ws-title" }, deck.title), el("p", { class: "dim" }, `${deck.handle} · ${deck.maker.replace(/^\w+:/, "")} · ${ago(deck.made)} `,
      deck.may.share ? el("button", { class: "link", onclick: () => shareBox({ title: deck.title, maker: deck.maker, share: deck.share, save: async (next) => {
        const r = await api("POST", `/api/workspace/decks/${deck.handle}`, { do: "share", share: next }); draw(r.deck); } }).catch((e) => alert(e.message)) }, "SHARE") : ""),
    el("p", { class: "ws-tools" }, el("button", { onclick: () => present(deck) }, "PRESENT"),
      deck.may.edit ? el("span", {}, kind, " ", el("button", { onclick: () => post({ do: "add", kind: kind.value }) }, "ADD SLIDE")) : ""),
    forGuests(deck, () => open(deck.handle)),
    ...deck.slides.map(editor));
}

export async function route() {
  const tab = tabOf("decks"), on = tab || location.hash.startsWith("#deck=");
  if (!on) return;
  if (tab) return list(tab);
  const h = /^#deck=(DECK-\d+)$/.exec(location.hash)?.[1];
  return h ? open(h) : list();
}
