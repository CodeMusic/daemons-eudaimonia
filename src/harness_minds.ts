// THE MIND HUB AS A HARNESS (E-193): engineAi's DAEMONS_MIND=mind (its server/src/ai/mind.js). It has no key and no
// address of its own to speak to. It asks the companion's hub which mind the hub is using and whether it is well, then
// speaks through this site's own Tiiny or seer harness, with that harness's key. When the hub cannot be asked, or its mind
// is not well, it tries the Tiiny, then seer. It never reaches OpenRouter: seer's or-* models are passed over. DRAFT words.
import { type Harness, paidOnSeer, type Tested, tryHarness } from "./harnesses.ts";

type Mine = "tiiny" | "seer";
/** the hub's address and the key this site was paired with; null where the site has none */
export type HubAsk = { url: string; key: string } | null;
/** what the hub said: the mind it uses, if it is well and is one of ours; `lead` says so in words */
export type HubSaid = { mind: Mine | null; lead: string };
/** TEST of a mind hub, and, when one answered, the harness that stands in for it and that one's key */
export type Stood = Tested & { stand?: Harness; key?: string };

const origin = (url: string) => { try { return new URL(url).origin; } catch { return ""; } };
const NAMES: Record<Mine, string> = { tiiny: "the Tiiny", seer: "seer" };

/** GET /api/talk/settings, the view THE HUB card shows: the Tiiny's address and health, never a key */
export async function askHub(url: string, key: string, f: typeof fetch = fetch, wait = 6_000): Promise<HubSaid> {
  let v: any;
  try {
    const r = await f(`${url.replace(/\/+$/, "")}/api/talk/settings`, { headers: { Accept: "application/json", ...(key ? { Authorization: `Bearer ${key}` } : {}) }, redirect: "manual", signal: AbortSignal.timeout(wait) });
    if (r.status === 401 || r.status === 403) { void r.body?.cancel(); return { mind: null, lead: "The hub would not say which mind it uses: it wants the key it paired for this site." }; }
    if (!r.ok) { void r.body?.cancel(); return { mind: null, lead: `The hub answered ${r.status} when asked which mind.` }; }
    v = await r.json();
  } catch { return { mind: null, lead: "The hub could not be asked which mind." }; }
  const at = String(v?.tiiny?.url ?? ""), well = v?.health?.tiiny?.ok === true;
  if (!at) return { mind: null, lead: "The hub uses no mind of the house now." };
  if (!well) return { mind: null, lead: "The hub's mind is not well now." };
  if (at.includes(":4000")) return { mind: "seer", lead: "The hub's mind is the Tiiny through seer, and it is well." };
  if (at.includes("api.tiiny")) return { mind: "tiiny", lead: "The hub's mind is the Tiiny, and it is well." };
  return { mind: null, lead: "The hub's mind is at an address no harness here speaks to." };
}

/** the first of this house's minds that answers, as the hub would have it; the Tiiny, then seer, when the hub can't say */
export async function resolveMind(mind: Harness, o: { hub: HubAsk; harnesses: Harness[]; key: (h: Harness) => string; fetch?: typeof fetch; wait?: number }): Promise<Stood> {
  // the site's hub key goes only to the hub it was paired with
  const key = o.hub && origin(o.hub.url) === origin(mind.url) ? o.hub.key : "";
  const said = await askHub(mind.url, key, o.fetch, o.wait);
  const order: Mine[] = said.mind === "seer" ? ["seer", "tiiny"] : ["tiiny", "seer"];
  const tried: string[] = [];
  for (const kind of order) for (const h of o.harnesses.filter((x) => x.kind === kind && x.id !== mind.id)) {
    const model = mind.model || h.model;
    if (!model) { tried.push(`${h.name} has no model`); continue; }
    if (kind === "seer" && paidOnSeer(model)) { tried.push(`${h.name} has ${model}, one of OpenRouter's, which the mind hub never uses`); continue; }
    const t = await tryHarness({ kind, url: h.url, model, key: o.key(h) }, o.fetch, o.wait);
    if (!t.ok) { tried.push(`${h.name}: ${t.words}`); continue; }
    const first = kind === (said.mind ?? "tiiny") ? "" : ` So ${NAMES[kind]} answered in its place.`;
    return { ...t, words: `${said.lead}${first} ${h.name} answered, with ${model || "its own model"}.`, stand: { ...mind, kind, url: h.url, model, price: h.price }, key: o.key(h) };
  }
  if (!tried.length) return { ok: false, words: `${said.lead} This site has no Tiiny or seer harness for the mind hub to speak through: add one first.`, models: [] };
  return { ok: false, words: `${said.lead} Nothing answered: ${tried.join("; ")}`, models: [] };
}
