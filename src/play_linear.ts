// E-66, T-785: what /play does with a host's Linear -- tickets onto GamePlan's table and their numbers back, and a retro's
// ticket under the host's tracking ticket. Only the account that made the room, signed in, asks for any of it; the one
// exception is an accepted number, saved for whoever the host let run it.
//
//   GET  /api/play/linear                   is it set up here, and connected for this account?
//   POST /api/play/linear/connect           Linear's permission screen's address       .../back {code, state}   .../forget
//   POST /api/play/linear/teams             the teams        .../projects {team}       .../find {q, team?}
//   POST /api/play/<CODE>/linear {do: "add", keys} | {do: "cycle", team, cycle} | {do: "save", id, estimate?}
//                                | {do: "plan", ...} (what would be sent) | {do: "send", ...}
import { randomUUID } from "node:crypto";
import { type Account, Refused } from "./accounts.ts";
import { Linear, type Ticket } from "./linear.ts";
import { type Item, md, type Room } from "./play.ts";

const text = (v: unknown, most = 80) => String(v ?? "").trim().slice(0, most);

export async function linearRoute(l: Linear | null, me: Account, what: string, body: Record<string, unknown>): Promise<unknown> {
  if (what === "") return { set: !!l, who: l?.who(me.id) ?? null, remembered: l?.remembered(me.id) ?? {} };
  if (!l) throw new Refused("Linear is not set up on this site.", 409);
  if (what === "connect") return { url: l.begin(me.id) };
  if (what === "back") { await l.finish(me.id, body.code, body.state); return { ok: true }; }
  if (what === "forget") { await l.forget(me.id); return { ok: true }; }
  if (what === "teams") return { teams: await l.teams(me.id) };
  if (what === "projects") return { projects: await l.projects(me.id, text(body.team)) };
  if (what === "find") {
    const id = text(body.team), team = id ? (await l.teams(me.id)).find((t) => t.id === id) ?? null : null;
    if (id && !team) throw new Refused("No such team.", 404);
    return { tickets: await l.find(me.id, text(body.q, 200), team) };
  }
  throw new Refused("Nothing here.", 404);
}

// ---- GamePlan -----------------------------------------------------------------------------------------------------------
/** The host puts tickets on the table. */
export async function addTickets(l: Linear, r: Room, keys: unknown): Promise<void> {
  const p = r.kept.plan;
  if (!p) throw new Refused("Only a GamePlan votes on tickets.");
  const ids = [...new Set((Array.isArray(keys) ? keys : []).map((k) => text(k)))].filter(Boolean).slice(0, 50), found: Ticket[] = [];
  for (const id of ids) { const t = await l.ticket(r.kept.owner, id); if (t) found.push(t); }
  if (!found.length) throw new Refused("No such ticket.", 404);
  const teams = { ...p.teams };
  for (const t of found) if (!teams[t.team]) { const v = await l.team(r.kept.owner, t.team); teams[t.team] = { ...v, cycle: v.next }; }
  if (r.kept.ended) throw new Refused("That session has ended.", 410);
  p.teams = { ...teams, ...p.teams };
  r.addItems(found.filter((t) => !p.items.some((i) => i.ticket?.id === t.id)).map((t) => ({ title: `${t.key} ${t.title}`, ticket: t })));
}

/** An accepted number, saved as the ticket's estimate with its cycle. What could not be is said on the item, and waits. */
export async function saveNumber(l: Linear | null, r: Room, item: Item, told: () => void, estimate?: string): Promise<void> {
  const p = r.kept.plan;
  if (!p || !item.ticket || item.number === null) return;
  const team = p.teams?.[item.ticket.team], chosen = estimate ?? (item.saved?.of === item.number ? item.saved.estimate : undefined),
        number = chosen ?? item.number, mark: NonNullable<Item["saved"]> = { state: "saving", of: item.number, estimate: chosen };   // a number chosen for this one is kept for RETRY
  const say = (state: NonNullable<Item["saved"]>["state"], why?: string) => { if (item.saved === mark) { mark.state = state; mark.why = why; told(); } };
  item.saved = mark;   // a later number takes this one's place: what comes of this one is then not said
  const was = item.saving ?? Promise.resolve();
  const done = was.then(async () => {
    if (item.saved !== mark) return;
    if (!l || !team) return say("failed", "Linear is not connected.");
    if (team.sizes && !/^\d{1,4}$/.test(number)) return say("ask", `Linear takes one of ${team.sizes.join(", ")}.`);
    if (team.sizes && !team.sizes.includes(Number(number))) return say("ask", `${team.name} takes one of ${team.sizes.join(", ")}.`);
    if (!team.sizes && !team.cycle) return say("failed", `${team.name} does not use estimates.`);
    say("saving");
    try {
      await l.update(r.kept.owner, item.ticket!.id, { ...(team.sizes ? { estimate: Number(number) } : {}), ...(team.cycle ? { cycleId: team.cycle } : {}) });
      say("saved", team.sizes ? undefined : `${team.name} does not use estimates: only the cycle was saved.`);
    } catch (e) { say("failed", e instanceof Refused ? e.message : "Linear could not be reached."); }
  });
  Object.defineProperty(item, "saving", { value: done, enumerable: false, configurable: true, writable: true });   // never in the room's file
  return done;
}

// ---- a retro ------------------------------------------------------------------------------------------------------------
const MARKS = { levelup: ["🕹️", "Forward"], finetuning: ["🪉", "Horizon"], both: ["🕹️🪉", "Forward/Horizon"] } as const;
const whole = (v: unknown, name: string) => { const n = Number(v); if (!Number.isInteger(n) || n < 1 || n > 999) throw new Refused(`Type the ${name}'s number.`); return n; };

/** What sending it would make, from what the host chose: shown first, and the same when sent. */
export function retroTicket(r: Room, body: Record<string, unknown>) {
  const k = r.kept, t = k.retro;
  if (!t || k.kind === "gameplan") throw new Refused("Only a retro is sent.");
  if (k.ended === null) throw new Refused("End it first: the download comes before Linear.", 409);
  const revolution = whole(body.revolution, "Revolution"), cycle = whole(body.cycle, "cycle"), [mark, word] = MARKS[k.kind];
  const day = new Date(k.made).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  return { title: `${mark} R${revolution}C${cycle} ${word} -- ${day}`, summary: r.summary(), actions: t.actions.map((a) => ({ id: a.id, text: a.text, owner: a.owner })), revolution, cycle };
}

export async function sendRetro(l: Linear, r: Room, body: Record<string, unknown>) {
  const k = r.kept, plan = retroTicket(r, body), team = text(body.team), project = text(body.project), tracking = text(body.tracking).toUpperCase();
  if (!team) throw new Refused("Choose a team.");
  if (!tracking) throw new Refused("Type the tracking ticket's number.");
  const parent = await l.ticket(k.owner, tracking);
  if (!parent) throw new Refused(`There is no ticket ${tracking}.`, 404);
  // kept on the room: SEND AGAIN makes only what is missing
  const s = (k.sent ??= { id: randomUUID(), ticket: null, file: false, actions: {}, sending: false });
  if (s.sending) throw new Refused("It is being sent.", 409);
  s.sending = true;
  l.remember(k.owner, { team, project, tracking, revolution: plan.revolution, cycle: plan.cycle });
  const failed: string[] = [], project1 = project ? { projectId: project } : {};
  try {
    s.ticket ??= await l.create(k.owner, { id: s.id, teamId: team, title: plan.title, description: plan.summary, parentId: parent.id, ...project1 });
    for (const a of plan.actions) {
      const one = (s.actions[a.id] ??= { id: randomUUID(), ticket: null });
      if (one.ticket) continue;
      try {
        one.ticket = await l.create(k.owner, { id: one.id, teamId: team, title: a.text.slice(0, 250), parentId: s.ticket.id,
                                               description: [a.text.length > 250 ? md(a.text) : "", a.owner ? `Who: ${md(a.owner)}` : ""].filter(Boolean).join("\n\n"), ...project1 });
      } catch (e) { failed.push(`${a.text}: ${e instanceof Refused ? e.message : "it could not be made."}`); }
    }
    if (!s.file) {
      try { await l.attach(k.owner, s.ticket.id, `${k.kind}-${new Date(k.made).toISOString().slice(0, 10)}.md`, r.file(k.host, k.ended!)); s.file = true; }
      catch (e) { failed.push(`The file: ${e instanceof Refused ? e.message : "it could not be attached."}`); }
    }
  } finally { s.sending = false; }
  return { ticket: s.ticket, actions: Object.values(s.actions).flatMap((x) => x.ticket ?? []), file: s.file, failed };
}
