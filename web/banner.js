// E-134: the banner of a page that is not THE DASHBOARD: who is signed in, their menu, and how many NOTICES wait. The
// DUTY toggle (duty.js) and the way to HOME (grid.js) bring themselves. Every word DRAFT.
import { $, api } from "./ui.js";

const me = (await api("GET", "/api/me").catch(() => null))?.account;
$("me").hidden = !me;
if (me) {
  $("me-avatar").hidden = me.avatar == null;
  if (me.avatar != null) $("me-avatar").src = `/sprite/${me.avatar}.png`;
  $("me-name").textContent = me.name.toUpperCase();
  if (me.admin && me.kind === "person") {
    const v = await api("GET", "/api/notices").catch(() => null), n = v ? v.standing.length + v.fading.length : 0;
    $("bell-link").hidden = !v;
    $("bell-link").classList.toggle("standing", !!v?.standing.length);
    $("bell-count").textContent = n || "";
    if (n) $("bell-link").setAttribute("aria-label", `NOTICES, ${n}`);
  }
}
$("me-open").addEventListener("click", (ev) => { ev.stopPropagation(); $("menu").hidden = !$("menu").hidden; });
document.addEventListener("click", () => ($("menu").hidden = true));
$("to-dashboard").addEventListener("click", () => { location.href = "/dashboard"; });
$("signout").addEventListener("click", async () => { await api("POST", "/api/signout"); location.replace("/"); });
