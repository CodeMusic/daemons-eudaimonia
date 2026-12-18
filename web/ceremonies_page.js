// E-84: /ceremonies, the one door to every kind of ceremony (ceremony_kinds.js); HOME's CEREMONIES panel opens it.
import { $, api, el } from "./ui.js";
import { groupsFor, momentAt } from "./ceremony_kinds.js";

const moment = momentAt(location.hash);
if (moment) location.replace(moment);
else {
  const r = await api("GET", "/api/me").catch(() => null);
  if (!r) $("cer-error").append("The site didn't answer. ", el("a", { href: "/ceremonies" }, "Try again"));
  else if (!r.account || r.limited) location.replace(r.account ? "/dashboard" : "/");
  else {
    let failed = false;
    const shut = (e) => { failed ||= ![401, 403, 404].includes(e.status); return null; };   // not theirs to open, or not kept here
    const [v, play] = await Promise.all([api("GET", "/api/ceremonies").catch(shut), api("GET", "/api/play").catch(shut)]);
    if (failed) $("cer-error").append("Some of the ceremonies could not be read. ", el("a", { href: "/ceremonies" }, "Try again"));
    $("cer-groups").replaceChildren(...groupsFor(v, !!play).map((g) => el("section", {}, el("h2", {}, g.name),
      el("div", { class: "cer-grid" }, g.kinds.map((k) => el("article", { class: `panel${k.soon ? " soon" : ""}` },
        el("h3", {}, `${k.symbol} ${k.name}`), el("p", { class: "dim" }, k.line),
        el("p", { class: "chips" }, k.soon ? el("span", { class: "chip soon" }, "COMING SOON")
          : k.links.map((l) => el("a", { class: "chip", href: l.href, "aria-label": `${k.name}: ${l.name}${l.fresh ? `, ${l.fresh} new` : ""}` },
              l.name, l.fresh ? el("span", { class: "new-bubble" }, `${l.fresh} NEW`) : "")))))))));
  }
}
addEventListener("hashchange", () => { const to = momentAt(location.hash); if (to) location.replace(to); });
