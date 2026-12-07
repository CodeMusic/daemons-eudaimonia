// E-67: the front door (front.html): SIGN IN, and E-78's REGISTER -- ask for an account, and wait for an admin.
import { $, api } from "./ui.js";

// a link from before THE DASHBOARD had a page of its own: /#ticket=T-1
if (location.hash) location.replace("/dashboard" + location.hash);
// a link from another site arrives without the session's cookie (it is SameSite=Strict), so ask again from here
else api("GET", "/api/me").then((r) => { if (r.account) location.replace("/dashboard"); }).catch(() => {});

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
  location.href = "/dashboard";
});

$("register-open").addEventListener("click", () => {
  const f = $("register-form");
  f.reset(); say(f, null); f.hidden = false; $("register-done").hidden = true; $("register").showModal();
});
onSubmit($("register-form"), async (f) => {
  if (f.password.value !== f.again.value) throw new Error("The two passwords are not the same.");
  await api("POST", "/api/register", { name: f.name.value, password: f.password.value });
  f.reset(); f.hidden = true; $("register-done").hidden = false;
});
for (const b of document.querySelectorAll("[data-close]")) b.addEventListener("click", () => b.closest("dialog").close());
