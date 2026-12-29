// E-67: the front door (front.html): SIGN IN, and E-78's REGISTER -- ask for an account, and wait for an admin.
import { $, api, el } from "./ui.js";

// a link from before THE DASHBOARD had a page of its own: /#ticket=T-1
if (location.hash) location.replace("/dashboard" + location.hash);
// a link from another site arrives without the session's cookie (it is SameSite=Strict), so ask again from here
else api("GET", "/api/me").then(async (r) => {
  if (r.account) return location.replace("/home");
  // E-160: from THE MANIFOLD on the main site, the notes show a guest the way in, while it is open
  if (r.guestDoor && new URLSearchParams(location.search).get("from") === "manifold") (await import("./arrival.js")).arrive($("signin-form"));
}).catch(() => {});

const say = (form, e) => { form.querySelector(".error").textContent = e ? e.message || String(e) : ""; };
const onSubmit = (form, fn) => form.addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const buttons = [...form.querySelectorAll("button")];
  buttons.forEach((b) => (b.disabled = true));
  say(form, null);
  try { await fn(form); } catch (e) { say(form, e); } finally { buttons.forEach((b) => (b.disabled = false)); }
});

onSubmit($("signin-form"), async (f) => {
  await api("POST", "/api/signin", { name: f.name.value, password: f.password.value });
  location.href = "/home";
});

$("register-open").addEventListener("click", () => {
  const f = $("register-form");
  f.reset(); say(f, null); registerKind(); f.hidden = false; $("register-done").hidden = true; $("register").showModal();
});
// E-80, experimental: the account may be a daemon's, which has a key
async function registerKind() {
  const f = $("register-form"), daemon = f.kind.value === "daemon", pick = f.avatar;
  $("register-person").hidden = f.password.disabled = f.again.disabled = daemon;
  $("register-daemon").hidden = pick.disabled = !daemon;
  if (!daemon || pick.options.length > 1) return;
  try {
    const { groups, held = [] } = await api("GET", "/api/avatars");
    if (pick.options.length > 1) return;
    const all = new Map(groups.flatMap((g) => g.daemons).map((d) => [d.id, d.name])), taken = new Set(held.map((h) => h.id));   // E-36: one each
    pick.append(...[...all].sort((a, b) => a[1].localeCompare(b[1]))
      .map(([id, name]) => el("option", { value: id, ...(taken.has(id) ? { disabled: "" } : {}) }, taken.has(id) ? `${name} (held)` : name)));
  } catch { /* no daemon yet, then */ }
}
$("register-form").kind.addEventListener("change", registerKind);
$("register").addEventListener("close", () => { $("register-key-is").textContent = ""; });
onSubmit($("register-form"), async (f) => {
  const daemon = f.kind.value === "daemon";
  if (!daemon && f.password.value !== f.again.value) throw new Error("The two passwords are not the same.");
  const r = await api("POST", "/api/register", daemon ? { kind: "daemon", name: f.name.value, avatar: f.avatar.value ? Number(f.avatar.value) : null }
    : { name: f.name.value, password: f.password.value });
  $("register-key").hidden = !daemon; $("register-where").hidden = daemon;
  $("register-key-is").textContent = r.key ?? "";
  f.reset(); f.hidden = true; $("register-done").hidden = false;
});
for (const b of document.querySelectorAll("[data-close]")) b.addEventListener("click", () => b.closest("dialog").close());
