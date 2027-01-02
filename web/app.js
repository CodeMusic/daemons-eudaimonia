// THE DASHBOARD's page (its front door is front.js): who is signed in, SIGN IN, the forced first password change, YOUR ACCOUNT (a daemon for an
// avatar) and the admin's ACCOUNTS -- all in modals over THE DASHBOARD's frame (C-439, C-436). No library. THE EASTER
// EGG is egg.js's, THE DASHBOARD dashboard.js's (it asks this file who is here, and borrows the daemon picker).
import { $, api, el } from "./ui.js";
import { forChannel, said } from "./company_held.js";
const LANES = ["game", "story", "audio", "art", "app", "hub", "esp32", "pi-zero", "playground", "body", "docs", "ops", "writer", "checker", "plates", "reader", "outward", "inward"];
let me = null, limited = false, groups = null, held = [], areas = null;
/** Who is signed in (dashboard.js): their account as the page sees it, or null. */
export const whoami = () => me;
/** E-127: whether a part of the site is open to whoever is here: a guest has only the areas an admin ticked */
export const opens = (area) => !!me && !limited && me.level !== "host" && (me.level !== "guest" || !!areas?.includes(area));

const sprite = (id, size = 40, picture = null) => (picture ? el("img", { src: picture, width: size, height: size, alt: "", loading: "lazy" }) : id == null ? el("span", { class: "blank", "aria-hidden": "true" })
  : el("img", { src: `/sprite/${id}.png`, width: size, height: size, alt: "", loading: "lazy" }));
const daemonName = (id) => groups?.flatMap((g) => g.daemons).find((d) => d.id === id)?.name ?? null;
const when = (iso) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "never");

function error(form, e) { form.querySelector(".error").textContent = e ? e.message || String(e) : ""; }
async function busy(form, fn) {
  const buttons = [...form.querySelectorAll("button")];
  buttons.forEach((b) => (b.disabled = true));
  error(form, null);
  try { await fn(); } catch (e) { error(form, e); } finally { buttons.forEach((b) => (b.disabled = false)); }
}

// ---- who is here ---------------------------------------------------------------------------------------------------

async function refresh() {
  const r = await api("GET", "/api/me");
  me = r.account; limited = r.limited; areas = r.guest ?? null;
  const guest = me?.level === "guest";
  const inside = me && !limited && me.level !== "host" && !guest;   // E-78
  $("tab-fields").hidden = !(inside && r.fields && me.kind === "person"); $("tab-dmail").hidden = !(inside && r.fields && me.admin);
  document.dispatchEvent(new CustomEvent("me", { detail: r }));   // the bar draws who is here (bar.js, E-139)
  if (me && limited) openChange(me.first);
}

$("signin-open").addEventListener("click", () => { $("signin-form").reset(); error($("signin-form"), null); $("signin").showModal(); });
$("signin-form").addEventListener("submit", (ev) => {
  ev.preventDefault();
  const f = ev.target;
  busy(f, async () => {
    await api("POST", "/api/signin", { name: f.name.value, password: f.password.value });
    $("signin").close();
    // C-507: signed in at THE DOWNDRIFT STUDIO's own name -- on to the studio (unless the password must change first)
    if (/^downdrift\./i.test(location.hostname) && !(await api("GET", "/api/me")).limited) { location.href = "/downdrift/"; return; }
    await refresh();
  });
});

$("signout").addEventListener("click", async () => { await api("POST", "/api/signout"); await refresh(); });
for (const b of document.querySelectorAll("[data-open]")) b.addEventListener("click", () => (b.dataset.open === "admin" ? openAdmin() : openAccount()));
for (const b of document.querySelectorAll("[data-close]")) b.addEventListener("click", () => b.closest("dialog").close());

// ---- a new password ------------------------------------------------------------------------------------------------

function openChange(first) {
  const d = $("change"), f = $("change-form");
  f.reset(); error(f, null);
  $("change-why").textContent = limited
    ? first ? "This is the first password, the one every new site starts with. Choose your own before anything else."
            : "This password was chosen for you. Choose your own before anything else."
    : "Choose a new password. Every other place you are signed in is signed out.";
  $("change-out").hidden = !limited;
  d.oncancel = (ev) => { if (limited) ev.preventDefault(); };   // a limited session can do nothing else
  if (!d.open) d.showModal();
}
$("change-out").addEventListener("click", async () => { await api("POST", "/api/signout"); $("change").close(); await refresh(); });
$("change-form").addEventListener("submit", (ev) => {
  ev.preventDefault();
  const f = ev.target;
  busy(f, async () => {
    if (f.new.value !== f.again.value) throw new Error("The two new passwords are not the same.");
    await api("POST", "/api/password", { old: f.old.value, new: f.new.value });
    $("change").close();
    await refresh();
  });
});

// ---- the daemons, grouped by type ----------------------------------------------------------------------------------

async function loadGroups() { if (!groups) ({ groups, held } = await api("GET", "/api/avatars")); return groups; }
/** E-36: for an agent or a daemon, every daemon another agent holds, and by whom; a person's face is anyone's */
async function heldFor(a, more = new Map()) {
  if (a.kind === "person") return more;
  held = (await api("GET", "/api/avatars")).held ?? [];
  const out = new Map(more);
  for (const h of held) if (h.id !== a.avatar && !out.has(h.id)) out.set(h.id, h.by ? `held by ${h.by}` : "held by another agent");
  return out;
}

/** `blocked` (E-155): each daemon held in another channel or place, and where; greyed, and said on hover */
function picker(box, chosen, onPick, blocked = new Map()) {
  box.replaceChildren();
  const search = el("input", { type: "search", placeholder: "Find a daemon by name", "aria-label": "Find a daemon by name" });
  // a pick moves the mark and nothing else: the search and the scroll stay where they are
  const pick = async (id) => {
    try { await onPick(id); } catch (e) { alert(e.message); return; }
    for (const b of box.querySelectorAll("[data-id]")) b.setAttribute("aria-pressed", String(Number(b.dataset.id) === id));
    none.setAttribute("aria-pressed", String(id == null));
  };
  const none = el("button", { class: "none", "aria-pressed": String(chosen == null), onclick: () => pick(null) }, "NO DAEMON");
  box.append(search, none);
  const sections = groups.map((g) => {
    const grid = el("div", { class: "grid" }, g.daemons.map((d) => { const held = d.id === chosen ? null : blocked.get(d.id);
      return el("button", { class: held ? "daemon held" : "daemon", title: held ? `${d.name}: ${said(held)}` : `${d.name} · ${d.types.join(" / ")} · ${d.category}`, "aria-pressed": String(d.id === chosen),
                     ...(held ? { "aria-disabled": "true" } : {}), "data-name": d.name.toLowerCase(), "data-id": d.id, onclick: () => { if (!held) pick(d.id); } },
         el("img", { src: `/sprite/${d.id}.png`, width: 64, height: 64, alt: "", loading: "lazy" }), el("span", {}, d.name)); }));
    const s = el("section", { class: "group" }, el("h4", {}, `${g.type} · ${g.daemons.length}`), grid);
    s.style.setProperty("--type", g.colour);
    return s;
  });
  box.append(...sections);
  search.addEventListener("input", () => {
    const q = search.value.trim().toLowerCase();
    for (const s of sections) {
      let any = false;
      for (const b of s.querySelectorAll(".daemon")) { const hit = !q || b.dataset.name.includes(q); b.hidden = !hit; any ||= hit; }
      s.hidden = !any;
    }
  });
}

async function openAccount() {
  await loadGroups();
  const line = () => {
    const name = daemonName(me.avatar);
    $("account-line").textContent = `${me.name.toUpperCase()} · ${me.kind === "agent" ? "AN AGENT" : "A PERSON"}${me.admin ? " · AN ADMIN" : me.level ? ` · ${me.level.toUpperCase()}` : ""}`
      + (me.picture ? " · your character is your face, until you choose a daemon" : name ? ` · ${name}` : " · no daemon yet");
  };
  line();
  picker($("account-picker"), me.avatar, async (id) => {
    me = (await api("POST", "/api/avatar", { avatar: id })).account;
    await refresh(); line();
  }, await heldFor(me));
  $("account-password").hidden = me.kind !== "person";
  $("account-alias-section").hidden = me.kind !== "person";
  $("account-alias").value = me.alias ?? "";
  $("account-alias-said").textContent = me.alias ? `Sign in as ${me.login} or ${me.alias}. People see ${me.alias}.` : "";
  drawPlayer();
  $("account").showModal();
}

/** E-8: YOUR PLAYER -- REASON or INSTINCT, drawn where no game of yours is known (the game's own choice comes first) */
function drawPlayer() {
  const box = $("account-player-section");
  box.hidden = me.kind !== "person";
  if (box.hidden) return;
  const pick = async (p) => {
    me = (await api("POST", "/api/player", { player: me.player === p ? null : p })).account;
    drawPlayer();
    document.dispatchEvent(new CustomEvent("player-changed"));
  };
  $("account-player").replaceChildren(...["REASON", "INSTINCT"].map((p) =>
    el("button", { class: "daemon player-pick", "aria-pressed": String(me.player === p), onclick: () => pick(p) },
      el("img", { src: `/art/player/${p.toLowerCase()}.png`, width: 64, height: 64, alt: "", class: "sprite" }), p)));
}
$("account-change").addEventListener("click", () => openChange(false));
/** E-128: YOUR ALIAS */
$("account-alias-form").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const said = $("account-alias-said"), want = $("account-alias").value.trim();
  try {
    me = (await api("POST", "/api/alias", { alias: want || null })).account;
    await refresh();
    $("account-line").textContent = $("account-line").textContent.replace(/^[^·]+/, `${me.name.toUpperCase()} `);
    said.textContent = me.alias ? `Done. Sign in as ${me.login} or ${me.alias}. People see ${me.alias}.` : `No alias now. People see ${me.name}.`;
  } catch (e) { said.textContent = e.message; }
});

// ---- the admin's ACCOUNTS ------------------------------------------------------------------------------------------

async function openAdmin() {
  await loadGroups();
  $("lanes-list").replaceChildren(...LANES.map((l) => el("option", { value: l })));
  await drawAccounts();
  await drawEgg();
  await drawSight();
  $("admin").showModal();
}

const LEVELS = [["admin", "ADMIN"], ["contributor", "CONTRIBUTOR"], ["observer", "OBSERVER"], ["host", "HOST: /play only"]];
const levels = (props, now, from = LEVELS) => el("select", props, now == null && el("option", { value: "", selected: true, disabled: true }, "Pick a level…"),
  from.map(([value, name]) => el("option", { value, selected: value === now }, name)));

/** E-78: someone who registered: approved with a level picked, or refused */
function asking(w) {
  const answer = async (b) => {
    try { await api("POST", `/api/accounts/waiting/${w.id}`, b); await refresh(); } catch (e) { alert(e.message); }
    await drawAccounts();
  };
  const yes = el("button", { class: "primary", disabled: true, onclick: () => (pick.value !== "admin" || confirm(`Make ${w.name} an admin? An admin can do everything you can.`)) && answer({ do: "approve", level: pick.value }) }, "APPROVE");
  const pick = levels({ "aria-label": `${w.name}'s level`, onchange: () => { yes.disabled = !pick.value; } }, null, LEVELS.slice(w.kind === "daemon" ? 1 : 0, 3));
  return el("li", { class: "row" }, w.kind === "daemon" && sprite(w.avatar), el("div", { class: "grow" }, el("b", {}, w.name.toUpperCase()), w.kind === "daemon" && el("span", { class: "tag warn" }, "A DAEMON"), el("small", {}, `asked ${when(w.at)}`)), pick, yes,
    el("button", { onclick: () => confirm(`Refuse ${w.name}?`) && answer({ do: "refuse" }) }, "REFUSE"));
}

async function drawAccounts() {
  const { accounts, waiting } = await api("GET", "/api/accounts");
  const row = (a) => {
    const act = (action, extra) => async () => {
      try {
        const r = await api("POST", `/api/accounts/${a.id}`, { action, ...extra });
        if (r.secret) showSecret(a, r.secret);
        await drawAccounts();
        if (a.id === me.id) await refresh();
      } catch (e) { alert(e.message); }
    };
    const tags = [a.admin && el("span", { class: "tag" }, "ADMIN"), a.level === "observer" && el("span", { class: "tag" }, "OBSERVER"), a.level === "contributor" && el("span", { class: "tag" }, "CONTRIBUTOR"), a.mustChange && el("span", { class: "tag warn" }, "PASSWORD TO CHANGE"),
                  a.host && el("span", { class: "tag" }, "HOST"), a.level === "guest" && el("span", { class: "tag" }, "GUEST"), a.disabled && el("span", { class: "tag off" }, "CLOSED"), a.id === me.id && el("span", { class: "tag" }, "YOU")];
    const line = [daemonName(a.avatar) ?? "no daemon", a.kind !== "person" && a.key ? `key ${a.key}…` : null, `seen ${when(a.seen)}`]
      .filter(Boolean).join(" · ");
    if (a.level === "guest") return el("li", { class: "row" }, sprite(null), el("div", { class: "grow" }, el("b", {}, a.name.toUpperCase()), ...tags, el("small", {}, `looks round, changes nothing · seen ${when(a.seen)}`)),
      el("button", { onclick: () => { $("admin").close(); document.dispatchEvent(new CustomEvent("open-settings", { detail: "guest" })); } }, "GUEST ACCESS"));
    return el("li", { class: "row" }, sprite(a.avatar, 40, a.picture),
      el("div", { class: "grow" }, el("b", {}, a.name.toUpperCase()), ...tags, el("small", {}, a.alias ? `shown as ${a.alias} · ${line}` : line)),
      el("button", { onclick: () => openPick(a) }, "DAEMON"),
      el("button", { onclick: act("reset") }, a.kind !== "person" ? "NEW KEY" : "NEW PASSWORD"),
      (a.kind === "person" || a.kind === "daemon") && a.id !== me.id && levels({ "aria-label": `${a.name}'s level`, onchange: async (ev) => {
        const level = ev.target.value;
        if (level !== "admin" || confirm(`Make ${a.name} an admin? An admin can do everything you can.`)) await act("level", { level })();
        await drawAccounts();   // as it now stands, whether or not it changed
      } }, a.level, a.kind === "daemon" ? LEVELS.slice(1, 3) : LEVELS),
      a.alias && a.id !== me.id && el("button", { onclick: () => confirm(`Take back the alias ${a.alias}? People see ${a.name} again.`) && act("unalias")() }, "NO ALIAS"),
      a.id !== me.id && el("button", { onclick: act(a.disabled ? "enable" : "disable") }, a.disabled ? "OPEN" : "CLOSE"),
      a.disabled && a.kind !== "agent" && a.id !== me.id && el("button", { onclick: () => confirm(`Remove ${a.name} for good? Their sign-in goes, and what they wrote on SOCIAL and did at the school. This can't be undone.`) && act("remove")() }, "REMOVE"));
  };
  $("asking-section").hidden = !waiting?.length;
  $("asking").replaceChildren(...(waiting ?? []).map(asking), ...((waiting?.length ?? 0) > 2 ? [el("li", {}, el("button", { onclick: async () => {
    if (!confirm(`Refuse all ${waiting.length}?`)) return;
    for (const w of waiting) await api("POST", `/api/accounts/waiting/${w.id}`, { do: "refuse" }).catch(() => {});
    await refresh(); await drawAccounts();
  } }, "REFUSE ALL"))] : []));
  $("people").replaceChildren(...accounts.filter((a) => a.kind === "person").map(row));
  const agents = accounts.filter((a) => a.kind !== "person");
  $("agents").replaceChildren(...(agents.length ? agents.map(row) : [el("li", { class: "dim" }, "None yet.")]));
}

async function openPick(a) {
  $("pick-title").textContent = `A DAEMON FOR ${a.name.toUpperCase()}`;
  // E-155: an agent is a channel, so a daemon held in another channel or place is greyed; a person's own face is anyone's
  let blocked = new Map();
  if (a.kind === "agent") try { blocked = forChannel((await api("GET", "/api/company")).org, a.name); } catch { /* no company here */ }
  picker($("pick-picker"), a.avatar, async (id) => {
    await api("POST", `/api/accounts/${a.id}`, { action: "avatar", avatar: id });
    $("pick").close();
    await drawAccounts();
    if (a.id === me.id) await refresh();
  }, await heldFor(a, blocked));
  $("pick").showModal();
}

const makeForm = $("make-form");
makeForm.level.replaceWith(levels({ name: "level", required: true }, null));
const kindOf = () => { $("make-level").hidden = makeForm.level.disabled = makeForm.kind.value !== "person"; };
makeForm.addEventListener("change", kindOf);
makeForm.addEventListener("submit", (ev) => {
  ev.preventDefault();
  busy(makeForm, async () => {
    const kind = makeForm.kind.value;
    const r = await api("POST", "/api/accounts", { name: makeForm.name.value, kind, ...(kind === "person" ? { level: makeForm.level.value } : {}) });
    makeForm.reset(); kindOf();
    showSecret(r.account, r.secret);
    await drawAccounts();
  });
});

// E-42: HIRE AN AGENT from a role. The house model drafts it; code chose the daemon (free, of a type that fits) and the
// walls (only tenancies that exist). The admin changes what they like, and only HIRE IT makes the account.
const hireForm = $("hire-form");
hireForm.addEventListener("submit", (ev) => {
  ev.preventDefault();
  busy(hireForm, async () => {
    const { job } = await api("POST", "/api/drafts/agent", { role: hireForm.role.value });
    let j; do { await new Promise((r) => setTimeout(r, 1500)); j = await api("GET", `/api/drafts/job/${job}`); } while (j.state === "thinking");
    if (j.state === "failed") throw new Error(j.error);
    let tenancies = []; try { tenancies = (await api("GET", "/api/tenancies")).tenancies; } catch { /* none here */ }
    drawHire(j.result.agent, tenancies);
  });
});
function drawHire(d, tenancies) {
  const box = $("hire-draft"), err = el("p", { class: "error", role: "alert" });
  const input = (label, key, attrs = {}) => el("label", {}, label, el("input", { value: d[key], oninput: (e) => (d[key] = e.target.value), ...attrs }));
  const walls = new Set(d.walls.tenancies);
  const daemonRow = el("div", { class: "row" }, sprite(d.daemon.id, 64), el("div", { class: "grow" }, el("b", {}, d.daemon.name), el("small", {}, ` ${d.daemon.types.join(" / ")}`),
    d.why && el("p", { class: "dim small" }, d.why)),
    el("button", { type: "button", onclick: async () => {
      let blocked = new Map(); try { blocked = forChannel((await api("GET", "/api/company")).org, d.name); } catch { /* no company here */ }
      $("pick-title").textContent = `A DAEMON FOR ${d.name.toUpperCase()}`;
      picker($("pick-picker"), d.daemon.id, (id) => { const n = daemonName(id); d.daemon = { id, name: n ?? `#${id}`, types: [] }; d.why = ""; d.voice = `${d.daemon.name}'s own, as the hub speaks for its kind`; $("pick").close(); drawHire(d, tenancies); },
             await heldFor({ kind: "agent", avatar: null }, blocked));
      $("pick").showModal();
    } }, "ANOTHER DAEMON"));
  box.hidden = false;
  box.replaceChildren(el("h3", {}, "THE DRAFT"),
    d.guesses.length ? el("ul", { class: "dim small" }, d.guesses.map((g) => el("li", {}, g))) : null,
    input("Name", "name", { autocapitalize: "none", spellcheck: "false" }), input("Its seat", "role"), input("What it carries", "does"),
    daemonRow,
    el("p", { class: "small" }, el("b", {}, "Voice: "), d.voice),
    el("fieldset", {}, el("legend", {}, "Its walls: the tenancies it may act in"),
      tenancies.length ? tenancies.map((t) => el("label", { class: "check" },
        el("input", { type: "checkbox", checked: walls.has(t.prefix), onchange: (e) => (e.target.checked ? walls.add(t.prefix) : walls.delete(t.prefix)) }), `${t.title} (${t.prefix}-)`))
        : el("p", { class: "dim small" }, "No tenancies yet."),
      el("p", { class: "dim small" }, `Always asked of a person: ${d.walls.always.join(", ")}.`)),
    el("p", { class: "small" }, el("b", {}, "Mind: "), d.mind),
    err,
    el("div", { class: "actions" },
      el("button", { type: "button", onclick: () => { box.hidden = true; box.replaceChildren(); } }, "NOT NOW"),
      el("button", { type: "button", class: "primary", onclick: async (ev) => {
        ev.target.disabled = true; err.textContent = "";
        try {
          const r = await api("POST", "/api/drafts/agent/take", { draft: { ...d, walls: { tenancies: [...walls] } } });
          box.hidden = true; box.replaceChildren(); hireForm.reset();
          showSecret(r.account, r.secret);
          await drawAccounts();
        } catch (e) { err.textContent = e.message; ev.target.disabled = false; }
      } }, "HIRE IT")));
}

// E-80: who sees what the daemons have in mind, and the machines at work
async function drawSight() {
  $("sight-error").textContent = "";
  $("sight").disabled = true;
  try { $("sight").checked = (await api("GET", "/api/sight")).to === "observers"; $("sight").disabled = false; }
  catch (e) { $("sight-error").textContent = e.message; }
}
$("sight").addEventListener("change", async (ev) => {
  const box = ev.target;
  $("sight-error").textContent = "";
  try { await api("POST", "/api/sight", { to: box.checked ? "observers" : "admins" }); }
  catch (e) { box.checked = !box.checked; $("sight-error").textContent = e.message; }
});
async function drawEgg() {
  const e = await api("GET", "/api/egg");
  $("egg-line").textContent = !e.set ? "No password is set, so the easter egg stays shut. Set one here."
    : e.seeded ? `Its first password, from ${e.seeded}, is still set (${when(e.changed)}). Set your own here.`
    : `Its password was last set ${when(e.changed)}. Set a new one here: every browser that opened it with the old one is asked again.`;
}
$("egg-form").addEventListener("submit", (ev) => {
  ev.preventDefault();
  const f = ev.target;
  busy(f, async () => { await api("POST", "/api/egg", { password: f.password.value }); f.reset(); await drawEgg(); });
});

export function showSecret(a, secret) {
  $("secret-line").textContent = a.kind === "agent"
    ? `${a.name.toUpperCase()}'s key. The agent sends it as: Authorization: Bearer <key>`
    : `${a.name.toUpperCase()}'s one-time password. They choose their own the first time they sign in.`;
  $("secret-value").textContent = secret;
  $("secret-copy").textContent = "COPY";
  $("secret").showModal();
}
$("secret-copy").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText($("secret-value").textContent); $("secret-copy").textContent = "COPIED"; }
  catch { getSelection().selectAllChildren($("secret-value")); $("secret-copy").textContent = "SELECTED: COPY IT"; }
});

/** #account and #accounts: the bar's menu on another page (E-139) */
function fromHash() {
  const to = { "#account": openAccount, "#accounts": openAdmin }[location.hash];
  if (!to || !me || limited || me.level === "guest" || (to === openAdmin && !me.admin)) return;
  history.replaceState(null, "", location.pathname);
  void to();
}
addEventListener("hashchange", fromHash);
document.addEventListener("me", fromHash);

// once every page script is listening: they load after this one, and a quick answer would say "me" to nobody
addEventListener("DOMContentLoaded", () => refresh().catch((e) => console.error(e)), { once: true });
