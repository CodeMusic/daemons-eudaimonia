// DOCS (d-Suite stage 3, src/docs.ts): the list and the editor, inside THE MANIFOLD WORKSPACE (#docs, #doc=DOC-n). One
// editor a block: focusing a block holds it, typing renews the hold and saves, leaving it lets it go. Someone who may not
// edit SUGGESTS instead; a suggestion is ACCEPTED or DECLINED side by side with the words it would replace. Every word DRAFT.
import { $, api, ago, el } from "./ui.js";

const TYPES = ["heading", "paragraph", "list", "quote", "table", "picture", "ticket", "daemon"];
const who = (actor) => String(actor).replace(/^\w+:/, "");
let doc = null, typing = null, timer = 0, poll = 0;

function shown(on) {
  $("ws-home").hidden = on; $("ws-docs").hidden = !on;
  for (const a of $("ws-tabs").querySelectorAll("a")) a.classList.toggle("on", on ? a.dataset.tab === "docs" : a.dataset.tab === "home");
}

async function list() {
  clearInterval(poll); doc = null;
  const { docs } = await api("GET", "/api/workspace/docs");
  const title = el("input", { type: "text", placeholder: "A new doc's title", "aria-label": "Title", maxlength: "200" });
  $("ws-docs").replaceChildren(
    el("form", { class: "ws-new", onsubmit: async (ev) => {
      ev.preventDefault();
      if (!title.value.trim()) return;
      const { handle } = await api("POST", "/api/workspace/docs", { title: title.value.trim(), blocks: [{ type: "paragraph", text: "" }] });
      location.hash = `#doc=${handle}`;
    } }, title, el("button", { class: "primary" }, "NEW DOC")),
    docs.length ? el("ul", { class: "ws-list" }, ...docs.map((d) => el("li", {},
      el("a", { href: `#doc=${d.handle}` }, el("strong", {}, d.title)), " ",
      el("span", { class: "dim" }, `${d.handle}${d.folder ? " · " + d.folder : ""} · ${who(d.maker)} · ${ago(d.made)}`))))
      : el("p", { class: "dim" }, "No docs yet. Make the first one."));
}

const act = (body) => api("POST", `/api/workspace/docs/${doc.handle}`, body);

function block(b, i) {
  const mine = b.held && typing === b.id, other = b.held && !mine;
  const area = el("textarea", { class: `ws-block ws-${b.type}`, rows: String(Math.max(2, b.text.split("\n").length)), "aria-label": `${b.type} ${i + 1}`,
                                ...(doc.may.edit ? {} : { readonly: true }), ...(other ? { readonly: true } : {}) });
  area.value = b.text;
  if (doc.may.edit && !other) {
    area.addEventListener("focus", () => { typing = b.id; act({ do: "hold", block: b.id }).catch((e) => { typing = null; area.readOnly = true; alert(e.message); }); });
    area.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => act({ do: "edit", block: b.id, text: area.value }).catch((e) => alert(e.message)), 700); });
    area.addEventListener("blur", () => { clearTimeout(timer);
      act({ do: "edit", block: b.id, text: area.value }).then(() => act({ do: "release", block: b.id })).then(draw).catch(() => {}).finally(() => { typing = null; }); });
  }
  const type = el("select", { "aria-label": "Kind of block", ...(doc.may.edit ? {} : { disabled: true }), onchange: (ev) => act({ do: "edit", block: b.id, type: ev.target.value }).then(draw) },
    ...TYPES.map((t) => el("option", { value: t, ...(t === b.type ? { selected: true } : {}) }, t)));
  const tools = el("p", { class: "ws-tools" }, type,
    other ? el("span", { class: "dim" }, `${who(b.held.by)} is writing here`) : "",
    doc.may.edit ? el("button", { class: "link", onclick: () => act({ do: "add", after: b.id, type: "paragraph", text: "" }).then(load) }, "+ BLOCK BELOW") : "",
    doc.may.edit ? el("button", { class: "link", onclick: () => confirm("Remove this block?") && act({ do: "remove", block: b.id }).then(load).catch((e) => alert(e.message)) }, "REMOVE") : "",
    el("button", { class: "link", onclick: () => suggest(b) }, "SUGGEST"),
    el("button", { class: "link", onclick: () => comment(b) }, "COMMENT"));
  const sug = b.suggestions.map((s) => el("div", { class: "ws-sug" },
    el("p", { class: "dim" }, `${who(s.by)} suggests, ${ago(s.at)}:`),
    el("div", { class: "ws-side" }, el("div", {}, el("small", { class: "dim" }, "ORIGINAL"), el("p", {}, b.text || "(empty)")),
                                    el("div", {}, el("small", { class: "dim" }, "SUGGESTED"), el("p", {}, s.text))),
    doc.may.edit ? el("p", {}, el("button", { class: "primary", onclick: () => act({ do: "accept", suggestion: s.id }).then(load).catch((e) => alert(e.message)) }, "ACCEPT"), " ",
                               el("button", { onclick: () => act({ do: "decline", suggestion: s.id }).then(load) }, "DECLINE")) : ""));
  const notes = b.comments.map((c) => el("p", { class: "ws-comment" }, el("strong", {}, who(c.by)), " ", c.text, " ", el("span", { class: "dim" }, ago(c.at))));
  return el("section", { class: "ws-b", "data-id": b.id }, area, tools, ...sug, ...notes);
}

async function suggest(b) {
  const text = prompt("Your words for this block. They count once someone who edits it accepts them.", b.text);
  if (text != null && text !== b.text) { await act({ do: "suggest", block: b.id, text }).catch((e) => alert(e.message)); load(); }
}
async function comment(b) {
  const text = prompt("Your comment on this block:");
  if (text?.trim()) { await act({ do: "comment", block: b.id, text }).catch((e) => alert(e.message)); load(); }
}

function shareDialog() {
  const s = doc.share, box = (name, on, words) => el("label", { class: "check" }, el("input", { type: "checkbox", name, ...(on ? { checked: true } : {}) }), words);
  const line = (name, v, words) => el("label", {}, words, el("input", { type: "text", name, value: v.join(", ") }));
  const f = el("form", { method: "dialog" },
    el("h2", {}, "SHARE"),
    box("everyone", s.everyone, "Everyone signed in"), box("public", s.public, "Anyone with the link"),
    line("actors", s.actors, "People and daemons (person:name, agent:lane)"), line("fields", s.fields, "Fields (WORLDS, VOICES...)"),
    line("editors", s.editors, "Of those, who may edit"),
    el("p", {}, el("button", { class: "primary", value: "save" }, "SAVE"), " ", el("button", { value: "" }, "CANCEL")));
  const d = el("dialog", { class: "ws-dialog" }, f);
  d.addEventListener("close", async () => {
    if (d.returnValue === "save") {
      const v = new FormData(f), names = (k) => String(v.get(k) ?? "").split(",").map((x) => x.trim()).filter(Boolean);
      await act({ do: "share", share: { everyone: v.get("everyone") === "on", public: v.get("public") === "on", actors: names("actors"), fields: names("fields"), editors: names("editors") } })
        .catch((e) => alert(e.message));
      load();
    }
    d.remove();
  });
  document.body.append(d); d.showModal();
}

async function history() {
  const { history: h } = await api("GET", `/api/workspace/docs/${doc.handle}/history`);
  const d = el("dialog", { class: "ws-dialog" }, el("h2", {}, "HISTORY"),
    el("ul", { class: "ws-list" }, ...h.map((x) => el("li", {}, el("strong", {}, who(x.by)), ` ${x.what} `, el("span", { class: "dim" }, ago(x.at))))),
    el("form", { method: "dialog" }, el("button", {}, "CLOSE")));
  d.addEventListener("close", () => d.remove());
  document.body.append(d); d.showModal();
}

function draw() {
  if (!doc) return;
  const keep = typing && document.activeElement?.closest(".ws-b")?.dataset.id === typing ? document.activeElement : null;
  if (keep) return;   // never redraw under someone typing
  $("ws-docs").replaceChildren(
    el("p", {}, el("a", { href: "#docs" }, "← DOCS")),
    el("h2", { class: "ws-title" }, doc.title, " ", el("span", { class: "dim" }, doc.handle)),
    el("p", { class: "ws-tools" },
      el("span", { class: "dim" }, `by ${who(doc.maker)}${doc.folder ? ", in " + doc.folder : ""}${doc.may.edit ? "" : ". You may suggest and comment."}`),
      doc.may.share ? el("button", { class: "link", onclick: shareDialog }, "SHARE") : "",
      el("button", { class: "link", onclick: history }, "HISTORY")),
    ...doc.blocks.map(block),
    doc.may.edit ? el("p", {}, el("button", { onclick: () => act({ do: "add", type: "paragraph", text: "" }).then(load) }, "+ BLOCK")) : "");
}

async function load() {
  const h = /^#doc=(DOC-\d+)$/.exec(location.hash)?.[1];
  if (!h) return;
  try { ({ doc } = await api("GET", `/api/workspace/docs/${h}`)); draw(); }
  catch (e) { $("ws-docs").replaceChildren(el("p", { class: "error" }, e.message), el("p", {}, el("a", { href: "#docs" }, "← DOCS"))); }
}

export async function route() {
  const on = location.hash === "#docs" || location.hash.startsWith("#doc=");
  shown(on);
  if (!on) { clearInterval(poll); return; }
  if (location.hash === "#docs") return list();
  await load();
  clearInterval(poll);
  poll = setInterval(() => { if (document.visibilityState === "visible" && !typing) load(); }, 5000);
}
