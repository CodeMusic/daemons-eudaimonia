// E-134: what THE ALMANAC writes on a Challenge (ticket): the Quest it is in, and when it is worked on -- a cycle (its Cycle
// Backlog), a Revolution (its Revolution Backlog) or neither (the Backlog), as REFINEMENT marks one. Written in PRAXIS,
// through the door, with a note that says who and why. Work in hand keeps its status. Every word DRAFT.
import { Refused } from "./accounts.ts";
import { type Call, doorCall } from "./answers.ts";
import type { Cycle } from "./calendar.ts";
import { PROJECTS, TICKET_ID } from "./redmine.ts";

/** where a ticket waits before anyone has it in hand: only from these does a mark change its status */
export const BACKLOGS = ["Backlog", "Revolution Backlog", "Cycle Backlog", "Ready for Development", "Latent Backlog"];
export const FRM_CYCLE = /^R\d{1,3}(?:C\d{1,2}[FH]|L)$/;
export const revolutionOf = (cycle: string) => /^R\d+/.exec(cycle)![0];
/** `quest` "" takes it back to its project's; `goal` "" lets a Goal of its own go, so its Quest's Campaign stands */
export type Mark = { quest?: string; goal?: ""; when?: { cycle: Cycle; ready?: boolean } | { revolution: string } | { backlog: true } | /** E-135: a daemon's own idea */ { latent: true } };

type Named = { id: number; name: string };
type Issue = { id: number; status: { name: string }; assigned_to?: { name: string } | null; fixed_version?: Named | null; custom_fields?: (Named & { value: string | null })[] };

export class Marks {
  private readonly call: Call;
  constructor(url: string, key: string, o: { as?: string | null; fetch?: typeof fetch } = {}) { this.call = doorCall(url, key, o); }

  async put(id: string, m: Mark, note: string): Promise<void> {
    const project = PROJECTS.find((x) => x.prefix === id.split("-")[0]);
    if (!TICKET_ID.test(id) || !project) throw new Refused("No such ticket.", 404);
    const { issues } = await this.call<{ issues: Issue[] }>("GET", `/issues.json?project_id=${project.ident}&status_id=open&cf_1=${encodeURIComponent(id)}&limit=5`);
    const found = issues.find((i) => i.custom_fields?.find((f) => f.name === "Ticket")?.value === id);
    if (!found) throw new Refused(`No open ticket ${id} here.`, 404);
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
