// E-38: RUN MODES acted on (the user, 2026-11-30, by multiple choice; the design "EUDAIMONIA: types, run modes and
// agents", slice 4). A tenancy's run mode says who carries its work and who decides it:
//   all human  people carry and decide; an agent's help is a proposal, taken or not
//   hybrid     agents carry, people decide; an agent's change waits in WAITING ON YOU until it is taken
//   all AI     agents act alone on routine work inside their walls (the tenancy's own spaces)
// In every mode the acts that leave the walls come to a person: they wait in WAITING ON YOU, and one person wears the
// hat. A routine (an automation, an n8n workflow, a Playwright job) switches on only with its SPELL CARD's "done when"
// and "watched by" written. STOP, per agent, per tenancy and for the site, is a file read here, outside any model.
// Every word a person reads here is DRAFT.
import { Refused } from "./accounts.ts";

export type RunMode = "human" | "hybrid" | "ai";

/** what leaves the walls, whatever the mode */
export const OUTWARD = {
  money: "spends money",
  publish: "publishes",
  website: "writes to a real website",
  workflow: "switches an n8n workflow on",
  merge: "merges code",
} as const;
export type Outward = keyof typeof OUTWARD;
export const isOutward = (v: unknown): v is Outward => typeof v === "string" && Object.hasOwn(OUTWARD, v);

/** act: done now; propose: a proposal, done once a person takes it; ask: an outward act, asked of the person in the hat */
export type Route = "act" | "propose" | "ask";

export const isAgent = (actor: string) => actor.startsWith("agent:");

/** what happens to a change this actor makes in a space of this mode */
export function route(mode: string, actor: string, outward?: Outward | null): Route {
  if (!isAgent(actor)) return "act";
  if (outward) return "ask";
  return mode === "ai" ? "act" : "propose";
}

/** an outward act asked, as the words of the note it proposes: its kind first, so WAITING ON YOU can tell it */
export const ASKED = /^LEAVES THE WALLS \((money|publish|website|workflow|merge)\): /;
export const askedNote = (kind: Outward, what: string) => `LEAVES THE WALLS (${kind}): ${what}`;
export const askedOf = (text: string): Outward | null => (ASKED.exec(text)?.[1] as Outward | undefined) ?? null;

// ---- the SPELL CARD --------------------------------------------------------------------------------------------------

export type Card = { trigger: string; task: string; for: string; doneWhen: string; watchedBy: string };
const CARD_MOST = 400;
const FIELDS: [keyof Card, string][] = [
  ["trigger", "what starts it"], ["task", "what it does"], ["for", "what it is for"], ["doneWhen", "done when"], ["watchedBy", "watched by"],
];

/** a routine's card, read from what was sent: every field a line of words */
export function cardOf(v: unknown): Card {
  const o = v && typeof v === "object" ? v as Record<string, unknown> : {};
  const out = {} as Card;
  for (const [k, title] of FIELDS) {
    const t = typeof o[k] === "string" ? (o[k] as string).replace(/\s+/g, " ").trim() : "";
    if (t.length > CARD_MOST) throw new Refused(`A card's "${title}" is at most ${CARD_MOST} characters.`);
    out[k] = t;
  }
  return out;
}

/** the gate: what keeps this card's routine from switching on (nothing, when it may) */
export function blanks(c: Card): string[] {
  return (["doneWhen", "watchedBy"] as const).filter((k) => !c[k]).map((k) => FIELDS.find(([f]) => f === k)![1]);
}

/** a routine switched on only through here: refused while "done when" or "watched by" is blank */
export function mustCard(v: unknown): Card {
  const c = cardOf(v);
  const b = blanks(c);
  if (b.length) throw new Refused(`It can't switch on with ${b.map((x) => `"${x}"`).join(" and ")} blank.`, 409);   // DRAFT
  if (!c.task) throw new Refused("A card says what it does.");   // DRAFT
  return c;
}
