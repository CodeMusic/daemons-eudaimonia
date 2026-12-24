// E-84: every kind of ceremony, by when it is held, for /ceremonies. Pure: no page, no fetch, so the tests run it as it is
// (test/ceremony_kinds.test.ts). `list` is the item of src/ceremonies.ts whose rows it opens. Every word DRAFT.
/** @typedef {{ id: string, symbol: string, name: string, line: string, list?: string, play?: string, page?: string, soon?: boolean }} Kind */
/** @type {{ name: string, kinds: Kind[] }[]} */
export const GROUPS = [
  { name: "ONCE A QUARTERLY-HARVEST", kinds: [
    { id: "will", symbol: "🌱", name: "UNIFIED & ALIGNED WILL", line: "The whole company: one shared will, a promise from each Field, and the doubts heard.", page: "will" }] },
  { name: "BEFORE A CYCLE", kinds: [
    { id: "refinement", symbol: "🔍", name: "REFINEMENT", line: "Pick what goes into the next cycle.", page: "refinement" },
    { id: "gameplan", symbol: "⛳️", name: "GamePlan", line: "Plan the cycle: how big is each ticket? Vote with cards.", play: "PLAY IT", page: "gameplan" },
    { id: "offerings", symbol: "💡", name: "ThinkUp", line: "Before a LATENT cycle: the daemons' own ideas, for you to rule on.", list: "offerings" }] },
  { name: "WHILE IT RUNS", kinds: [
    { id: "syncups", symbol: "☀️", name: "SyncUp", line: "Each Field, every working day: working on, finished, blocked.", list: "syncups" },
    { id: "powerup", symbol: "🔋", name: "PowerUp++", line: "Another set of eyes on a ticket before it is worked.", soon: true }] },
  { name: "WHEN IT ENDS", kinds: [
    { id: "showcases", symbol: "🎬", name: "ShowCase", line: "What the cycle finished, shown by the daemons who made it.", list: "showcases" },
    { id: "levelup", symbol: "🕹️", name: "LevelUp++", line: "After a Forward cycle: start, keep, stop.", play: "HOLD ONE", list: "feedback" },
    { id: "finetuning", symbol: "🪉", name: "Fine-Tuning", line: "After a Horizon cycle: the same, and the dials to turn.", play: "HOLD ONE", list: "feedback" },
    { id: "both", symbol: "🕹️🪉", name: "Both", line: "LevelUp++ and Fine-Tuning at once.", play: "HOLD ONE", list: "feedback" }] },
  { name: "ANY TIME", kinds: [
    { id: "oneones", symbol: "🤝", name: "1:1", line: "A daemon and the one it reports to, every other week.", list: "oneones" },
    { id: "parallax", symbol: "👀", name: "PARALLAX", line: "Two parts of the company, meeting across.", list: "parallax" },
    { id: "adhoc", symbol: "📣", name: "Ad-Hoc meeting", line: "Called by someone, about one thing.", list: "adhoc" },
    { id: "extralife", symbol: "🍄", name: "ExtraLife++", line: "When something breaks: what happened, and what helps next time.", soon: true }] },
];

const LISTS = { offerings: "THE THINKUPS", syncups: "THE SYNCUPS", showcases: "THE SHOWCASES", feedback: "THE FEEDBACK LOOPS", oneones: "THE 1:1s", parallax: "THE PARALLAXES", adhoc: "THE MEETINGS" };

/**
 * The groups as one viewer sees them. `v` is /api/ceremonies' answer, or null when its lists are shut to them; `canPlay`
 * is whether this site has PLAY. A kind with nothing here they may open is left out; one not built yet is kept, with `soon`.
 */
export function groupsFor(v, canPlay) {
  const items = new Map((v?.items ?? []).map((i) => [i.kind, i]));
  return GROUPS.map((g) => ({ name: g.name, kinds: g.kinds.map((k) => {
    const item = k.list && items.get(k.list), links = [];
    if (k.play && canPlay) links.push({ name: k.play, href: "/play" });
    if (item) links.push({ name: `${LISTS[k.list]} (${item.count})`, href: `/dashboard#ceremony=${k.list}`, fresh: item.fresh.length });
    if (k.page === "will" && v?.will) links.push({ name: "THE WILL", href: "/will" });   // E-83
    if (k.page === "gameplan" && v?.gameplan) links.push({ name: "THE ESTIMATES", href: "/gameplan" });
    if (k.page === "refinement") for (const r of v?.refinement ?? []) links.push({ name: r.name, href: r.href });
    return { id: k.id, symbol: k.symbol, name: k.name, line: k.line, soon: !!k.soon, links };
  }).filter((k) => k.soon || k.links.length) })).filter((g) => g.kinds.length);
}

/** a link to one moment (a parked talk's, E-94: /ceremonies#syncup=...) opens where the player is, on THE DASHBOARD */
export const momentAt = (hash) => (/^#(syncup|adhoc|oneone|parallax|ceremony)=./.test(hash) ? `/dashboard${hash}` : null);
