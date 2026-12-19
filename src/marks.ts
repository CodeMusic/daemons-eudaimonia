// E-134: what THE ALMANAC writes on a Challenge (ticket): the Quest it is in, and when it is worked on -- a cycle (its Cycle
// Backlog), a Revolution (its Revolution Backlog) or neither (the Backlog), as REFINEMENT marks one. Written in PRAXIS,
// through the door, with a note that says who and why. Work in hand keeps its status. Every word DRAFT.
import { Refused } from "./accounts.ts";
import { type Call, doorCall } from "./answers.ts";
import type { Cycle } from "./calendar.ts";
import { names } from "./waysteps.ts";
import { ESTIMATES, isDone, isFinal, PROJECTS, TESTING, TICKET_ID } from "./redmine.ts";

/** where a ticket waits before anyone has it in hand: only from these does a mark change its status */
export const BACKLOGS = ["Backlog", "Revolution Backlog", "Cycle Backlog", "Ready for Development", "Latent Backlog"];
export const FRM_CYCLE = /^R\d{1,3}(?:C\d{1,2}[FH]|L)$/;
export const revolutionOf = (cycle: string) => /^R\d+/.exec(cycle)![0];
/** `quest` "" takes it back to its project's; `goal` "" lets a Goal of its own go, so its Quest's Campaign stands */
export type Mark = { quest?: string; goal?: ""; when?: { cycle: Cycle; ready?: boolean } | { revolution: string } | { backlog: true } | /** E-135: a daemon's own idea */ { latent: true } };

const WHY_MOST = 1000, /** how many tickets one QA ticket tests */ SET_MOST = 30;
const ticketId = (v: unknown, none = false) => {
  const id = String(v ?? "").trim().toUpperCase();
  if (!(none && !id) && !TICKET_ID.test(id)) throw new Refused("Name a ticket, like T-540.");
  return id;
};

type Named = { id: number; name: string };
type Issue = { id: number; status: { name: string }; assigned_to?: { name: string } | null; fixed_version?: Named | null; custom_fields?: (Named & { value: string | null })[] };

export class Marks {
  private readonly call: Call;
  constructor(url: string, key: string, o: { as?: string | null; fetch?: typeof fetch } = {}) { this.call = doorCall(url, key, o); }

  private async find(id: string, open: boolean): Promise<{ project: (typeof PROJECTS)[number]; found: Issue }> {
    const project = PROJECTS.find((x) => x.prefix === id.split("-")[0]);
    if (!TICKET_ID.test(id) || !project) throw new Refused("No such ticket.", 404);
    const { issues } = await this.call<{ issues: Issue[] }>("GET", `/issues.json?project_id=${project.ident}&status_id=${open ? "open" : "*"}&cf_1=${encodeURIComponent(id)}&limit=5`);
    const found = issues.find((i) => i.custom_fields?.find((f) => f.name === "Ticket")?.value === id);
    if (!found) throw new Refused(`No ${open ? "open " : ""}ticket ${id} here.`, 404);
    return { project, found };
  }

  /** T-893: a ticket into a final state, or open again: Done; a Duplicate `of` another, related to it; Cancelled, with
   *  why; Re-Open, for one that was Done and is wrong after all, with why, into the cycle running now */
  async move(id: string, to: { state: unknown; why?: unknown; of?: unknown; cycle?: Cycle }, by: string): Promise<string> {
    const state = String(to.state), why = String(to.why ?? "").replace(/\s+/g, " ").trim(), of = String(to.of ?? "").trim().toUpperCase();
    if (!["Done", "Duplicate", "Cancelled", "Re-Open"].includes(state)) throw new Refused("Choose Done, Duplicate, Cancelled or Re-Open.");
    if (why.length > WHY_MOST) throw new Refused(`Why, in ${WHY_MOST} letters at most.`);
    if (!why && (state === "Cancelled" || state === "Re-Open")) throw new Refused(state === "Cancelled" ? "Say why it is no longer needed." : "Say what is wrong with it.");
    const { project, found } = await this.find(id, false), was = found.status.name;
    if (was === state) throw new Refused(`${id} is ${state} already.`, 409);
    if (state === "Re-Open" ? !isDone(was) : isFinal(was) && !(isDone(was) && state === "Duplicate")) throw new Refused(`${id} is ${was}.`, 409);
    if (state === "Duplicate" && of === id) throw new Refused("A ticket is not its own duplicate.");
    const other = state === "Duplicate" ? (await this.find(of, false)).found : null;
    const issue: Record<string, unknown> = { status_id: await this.status(state),
      notes: `${state === "Duplicate" ? `Duplicate of ${of}` : state}${why ? `: ${why.replace(/\.$/, "")}` : ""}. Set by ${by}.` };
    if (state === "Re-Open" && to.cycle && found.fixed_version?.name !== to.cycle.name) issue.fixed_version_id = await this.version(project.ident, to.cycle);
    const twin = other && found.custom_fields?.find((f) => f.name === "Duplicate of");   // T-897
    if (twin) issue.custom_fields = [{ id: twin.id, value: of }];
    await this.call("PUT", `/issues/${found.id}.json`, { issue });
    if (other) await this.call("POST", `/issues/${found.id}/relations.json`, { relation: { issue_to_id: other.id, relation_type: "relates" } }).catch(() => { /* related already */ });
    return state;
  }

  /** T-893: how a Done ticket's testing stands; "" is not said yet */
  async testing(id: string, value: unknown, by: string): Promise<string> {
    const v = String(value ?? "");
    if (v && !TESTING.includes(v)) throw new Refused(`Testing is one of: ${TESTING.join(", ")}.`);
    const { found } = await this.find(id, false), f = found.custom_fields?.find((x) => x.name === "Testing");
    if (!isDone(found.status.name)) throw new Refused(`${id} is ${found.status.name}: Testing is for a ticket that is Done.`, 409);
    if (!f) throw new Refused("PRAXIS's tickets have no Testing field yet: its replica needs this site's version (T-893).", 503);
    if ((f.value ?? "") !== v) await this.call("PUT", `/issues/${found.id}.json`, { issue: { custom_fields: [{ id: f.id, value: v }], notes: `Testing: ${v || "not said"}. Set by ${by}.` } });
    return v;
  }

  /** T-894: a ticket's estimate; "" takes it away */
  async estimate(id: string, value: unknown, by: string): Promise<string> {
    const v = String(value ?? "");
    if (v && !ESTIMATES.includes(v)) throw new Refused(`An estimate is one of: ${ESTIMATES.join(", ")}.`);
    const { found } = await this.find(id, true), f = found.custom_fields?.find((x) => x.name === "Estimate");
    if (!f) throw new Refused("PRAXIS's tickets have no Estimate field yet: its replica needs this site's version (T-894).", 503);
    if ((f.value ?? "") !== v) await this.call("PUT", `/issues/${found.id}.json`, { issue: { custom_fields: [{ id: f.id, value: v }], notes: `Estimate: ${v || "none"}. Set by ${by}.` } });
    return v;
  }

  /** T-896: only the user merges it, and why; "" lets it go, the channels' reasons with it. What it now says */
  async approval(id: string, value: unknown, by: string): Promise<string[]> {
    const v = String(value ?? "").replace(/\s+/g, " ").trim();
    if (v && (v.length < 3 || v.length > 200)) throw new Refused("Why, in 3 to 200 letters.");
    const { found } = await this.find(id, true), f = found.custom_fields?.find((x) => x.name === "Needs approval");
    if (!f) throw new Refused("PRAXIS's tickets have no Needs approval field yet: its replica needs this site's version (T-896).", 503);
    const was = (f.value ?? "").split("\n").filter(Boolean), now = v ? [...was, `the user: ${v}`] : [];
    if (now.length !== was.length) await this.call("PUT", `/issues/${found.id}.json`, { issue: { custom_fields: [{ id: f.id, value: now.join("\n") }],
      notes: v ? `Needs the user's approval before it is merged: ${v}. Set by ${by}.` : `It no longer needs the user's approval. Set by ${by}.` } });
    return now;
  }

  // ---- T-897: Waysteps and links -------------------------------------------------------------------------------------------
  private field(i: Issue, name: string) {
    const f = i.custom_fields?.find((x) => x.name === name);
    if (!f) throw new Refused(`PRAXIS's tickets have no ${name} field yet: its replica needs this site's version (T-897).`, 503);
    return f;
  }
  /** a ticket moved inside a Challenge as its Waystep, or ("") out of it */
  async stepOf(id: string, of: unknown, by: string): Promise<string> {
    const v = ticketId(of, true), { found } = await this.find(id, false), f = this.field(found, "Waystep of");
    if (v) await this.find(v, false);
    if ((f.value ?? "") !== v) await this.call("PUT", `/issues/${found.id}.json`, { issue: { custom_fields: [{ id: f.id, value: v }], notes: v ? `Now a Waystep of ${v}. Set by ${by}.` : `No longer a Waystep of ${f.value}. Set by ${by}.` } });
    return v;
  }
  /** a link made or (`off`) taken away: related to it, blocks it, comes after it, or tests it with others */
  async link(id: string, to: unknown, as: unknown, off: boolean, by: string): Promise<void> {
    const other = ticketId(to), { found } = await this.find(id, false), b = (await this.find(other, false)).found;
    if (other === id) throw new Refused("A ticket is not linked to itself.");
    if (as === "tests") {
      const f = this.field(found, "Tests"), was = names(f.value), now = off ? was.filter((x) => x !== other) : [...new Set([...was, other])];
      if (now.length > SET_MOST) throw new Refused(`${SET_MOST} tickets are tested together at most.`, 409);
      if (now.length !== was.length) await this.call("PUT", `/issues/${found.id}.json`, { issue: { custom_fields: [{ id: f.id, value: now.join(" ") }], notes: `${off ? "No longer tests" : "Tests"} ${other}. Set by ${by}.` } });
      return;
    }
    if (off) return void await this.call("POST", `/issues/${found.id}/unrelate.json`, { relation: { issue_to_id: b.id } });
    if (!["relates", "blocks", "follows"].includes(String(as))) throw new Refused("A link is relates, blocks, follows or tests.");
    const [from, at, type] = as === "follows" ? [b, found, "precedes"] : [found, b, String(as)];
    await this.call("POST", `/issues/${from.id}/relations.json`, { relation: { issue_to_id: at.id, relation_type: type } });
  }
  /** A QA ticket's set, updated together. start: its Done ones are in testing. pass: all are Tested. fail: the named ones
   *  are opened again with why, and the rest are Tested. Each is checked before any is changed. */
  async qa(id: string, to: { do: unknown; failed?: unknown; why?: unknown; cycle?: Cycle }, by: string): Promise<{ changed: string[]; left: string[] }> {
    const { found } = await this.find(id, false), set = names(this.field(found, "Tests").value), why = String(to.why ?? "").replace(/\s+/g, " ").trim();
    const failed = Array.isArray(to.failed) ? [...new Set(to.failed.map(String))] : [];
    if (!set.length) throw new Refused(`${id} tests no tickets yet.`, 409);
    if (!["start", "pass", "fail"].includes(String(to.do))) throw new Refused("Send {do: start | pass | fail}.");
    if (to.do === "fail" && (!failed.length || failed.some((x) => !set.includes(x)))) throw new Refused(`Name the tickets of ${id}'s set that failed.`);
    if (to.do === "fail" && !why) throw new Refused("Say what is wrong.");
    if (why.length > WHY_MOST) throw new Refused(`Why, in ${WHY_MOST} letters at most.`);
    const all = (await Promise.all(set.map(async (t) => ({ t, i: (await this.find(t, false)).found })))).filter((x) => !isFinal(x.i.status.name) || isDone(x.i.status.name));
    const open = all.filter((x) => !isDone(x.i.status.name)).map((x) => x.t), says = (i: Issue) => this.field(i, "Testing").value ?? "";
    if (open.length && to.do !== "start") throw new Refused(`Not finished yet, so not tested: ${open.join(", ")}.`, 409);
    const changed: string[] = [], mark = async (x: { t: string; i: Issue }, value: string, note: string) => {
      if (says(x.i) === value || says(x.i) === TESTING[0]) return;   // one that needs no testing stays so
      await this.call("PUT", `/issues/${x.i.id}.json`, { issue: { custom_fields: [{ id: this.field(x.i, "Testing").id, value }], notes: note } });
      changed.push(x.t);
    };
    for (const x of all) {
      if (open.includes(x.t)) continue;
      if (to.do === "start") { if (says(x.i) !== TESTING[2]) await mark(x, TESTING[1], `Testing: in progress, with others in ${id}. Set by ${by}.`); }
      else if (failed.includes(x.t)) { await this.move(x.t, { state: "Re-Open", why: `failed its testing in ${id}: ${why}`, cycle: to.cycle }, by); changed.push(x.t); }
      else await mark(x, TESTING[2], `Testing: Tested, with others in ${id}. Set by ${by}.`);
    }
    const words = to.do === "start" ? `Testing began: ${set.filter((t) => !open.includes(t)).join(", ") || "none is Done yet"}${open.length ? `. Not finished yet: ${open.join(", ")}` : ""}`
      : to.do === "pass" ? `All passed: ${all.map((x) => x.t).join(", ")}` : `Failed: ${failed.join(", ")}: ${why.replace(/\.$/, "")}. The rest passed`;
    await this.call("PUT", `/issues/${found.id}.json`, { issue: { notes: `${words}. Set by ${by}.` } });
    return { changed, left: open };
  }

  async put(id: string, m: Mark, note: string): Promise<void> {
    const { project, found } = await this.find(id, true);
    const fields: { id: number; value: string }[] = [], issue: Record<string, unknown> = {};
    const set = (name: string, value: string) => {
      const f = found.custom_fields?.find((x) => x.name === name);
      if (!f) throw new Refused(`PRAXIS's tickets have no ${name} field yet: its replica needs this site's version (E-134).`, 503);
      if ((f.value ?? "") !== value) fields.push({ id: f.id, value });
    };
    if (m.quest !== undefined) set("Quest", m.quest);
    if (m.goal !== undefined) set("Goal", m.goal);
    if (m.when) {
      const waiting = BACKLOGS.includes(found.status.name), was = found.fixed_version?.name ?? "";
      let status: string | null = null;
      if ("cycle" in m.when) {
        const { cycle, ready } = m.when;
        if (ready && !found.assigned_to) throw new Refused(`${id} has no channel: give it one first, then make it Ready.`, 409);
        if (was !== cycle.name) issue.fixed_version_id = await this.version(project.ident, cycle);
        if (waiting) status = ready || (was === cycle.name && found.status.name === "Ready for Development") ? "Ready for Development" : "Cycle Backlog";
        set("Revolution", "");
      } else {
        if (!waiting) throw new Refused(`${id} is ${found.status.name}: work in hand stays in its cycle.`, 409);
        if (FRM_CYCLE.test(was)) issue.fixed_version_id = "";   // a version that is no cycle (a dated goal list) stays
        status = "revolution" in m.when ? "Revolution Backlog" : "latent" in m.when ? "Latent Backlog" : "Backlog";
        set("Revolution", "revolution" in m.when ? m.when.revolution : "");
      }
      if (status && status !== found.status.name) issue.status_id = await this.status(status);
    }
    if (fields.length) issue.custom_fields = fields;
    if (!Object.keys(issue).length) return;   // it says so already
    await this.call("PUT", `/issues/${found.id}.json`, { issue: { ...issue, notes: note } });
  }

  private async status(name: string): Promise<number> {
    const { issue_statuses } = await this.call<{ issue_statuses: Named[] }>("GET", "/issue_statuses.json");
    const s = issue_statuses.find((x) => x.name === name);
    if (!s) throw new Refused(`PRAXIS has no status ${name}.`, 503);
    return s.id;
  }
  /** the project's version of a cycle, made as DAEMONS' tickets.py cycle --make does where there is none yet */
  private async version(ident: string, c: Cycle): Promise<number> {
    const { versions } = await this.call<{ versions: Named[] }>("GET", `/projects/${ident}/versions.json`);
    const v = versions.find((x) => x.name === c.name);
    if (v) return v.id;
    const said = (d: string, year: boolean) => new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "long", ...(year ? { year: "numeric" } : {}), timeZone: "UTC" });
    const made = await this.call<{ version: Named }>("POST", `/projects/${ident}/versions.json`, { version: { name: c.name, status: "open", sharing: "none", due_date: c.end,
      description: `${c.long}, ${said(c.start, c.start.slice(0, 4) !== c.end.slice(0, 4))} - ${said(c.end, true)} (FRM)` } });
    return made.version.id;
  }
}
