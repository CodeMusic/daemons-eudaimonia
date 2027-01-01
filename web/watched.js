// E-170: the faces at the foot of a ShowCase or a FEEDBACK LOOP, for whoever is signed in (src/frm.ts puts this on their pages).
import { api } from "./ui.js";
import { reacts } from "./reacts.js";

const at = /\/(R\d+(?:C\d+[FH]|L))(?:%20| )[^/]*\/(demo|retro)\.html$/.exec(location.pathname);
const me = at ? (await api("GET", "/api/me").catch(() => null))?.account : null;
if (me) (document.querySelector("main") ?? document.body).append(reacts(`${at[2] === "retro" ? "feedback" : "showcases"}:${at[1]}`, me.level === "guest"));
