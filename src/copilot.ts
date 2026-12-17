// T-662: THE COPILOT -- a conversation with one daemon about a project or a ticket, for a side pane (the
// user, 2026-11-27). Begun for Redmine's page; PRAXIS holds the tickets now (2026-12-16), so it is EUDAIMONIA's own. The pane
// is not drawn yet: E-116 designs it first, for the user's approval.
//
// The user, 2026-11-30, by multiple choice: the HUB thinks, in seconds -- the companion's own persona for the daemon
// (POST /api/ai/say with the conversation's last turns), so a daemon here is the same daemon the app and the dashboard
// talk with; and each person's conversations are KEPT here, privately: one PRAXIS space per person (reach HOME, given only
// to the household's own replica), a conversation an item, each line a note -- "person:<login>" or "daemon:<species>".
// Who is asking is who is signed in (server.ts), from home only. Every word the daemon is told is DRAFT.
import { px, type Item, type Praxis, type Space } from "./praxis.ts";
import type { Form } from "@daemons/praxis";
import type { Tickets } from "./tickets.ts";
import { tame } from "./review_main.ts";

export const COPILOT_TALK: Form = {
  name: "copilot-talk",
  version: 1,
  kinds: {
    talk: {
      title: "Talk",
      states: [{ name: "open", phase: "doing" }, { name: "closed", phase: "done" }],
      fields: {
        species: { type: "number", title: "the daemon, by its INDEX number" },
        nickname: { type: "text", title: "what the person calls it" },
        context: { type: "text", title: "what it is about: project:<ident> or ticket:<id> or issue:<n>" },
        about: { type: "text", title: "the context's title, as it was when the talk began" },
        last: { type: "date", title: "when it was last said to (an ISO time)" },
      },
    },
  },
};

export const titleOf = (login: string) => `THE COPILOT: ${login}`;
export const TEXT_MOST = 1_000, TALK_TURNS = 6, LIST_MOST = 20, LINES_MOST = 200, REPLY_TOKENS = 400;
const CONTEXT = /^(project|ticket|issue):[A-Za-z0-9_-]{1,60}$/;

/** what a conversation is about, as the asking page knows it; its own words only for what PRAXIS does not hold */
export type Context = { kind: "project" | "ticket" | "issue"; id: string; title?: string; text?: string };
export type Line = { who: "you" | "daemon"; text: string; at: string };
export type TalkSummary = { id: string; species: number; nickname: string; context: string; about: string; last: string; lines: number };
type Said = { answer?: string; provider?: string; error?: string };
/** the hub's thinker, as the companion asks it (POST /api/ai/say) */
export type Say = (b: { species: number; nickname?: string; how: string; about: string; ask: string; tokens: number;
                        history: { said: string; answer: string }[] }) => Promise<Said>;

export class Refusal extends Error { readonly status: number; constructor(m: string, status: number) { super(m); this.status = status; } }

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n) + " [...]" : s);
const actorOf = (login: string) => `person:${login}`;

export class Copilot {
  private readonly p: Praxis;
  private readonly o: { say: Say | null; tickets: Tickets | null; changed?: () => void; now?: () => number };
  constructor(p: Praxis, o: { say: Say | null; tickets: Tickets | null; changed?: () => void; now?: () => number }) { this.p = p; this.o = o; }

  private spaceOf(login: string): Space | null {
    return this.p.spaces().find((s) => s.title === titleOf(login) && s.form?.name === COPILOT_TALK.name && !s.archived) ?? null;
  }
  /** every person's space, by id (the always-on replica is given them, as the lanes' minds are) */
  ids(): string[] { return this.p.spaces().filter((s) => s.form?.name === COPILOT_TALK.name && !s.archived).map((s) => s.id); }

  private summary(it: Item): TalkSummary {
    return { id: it.id, species: Number(it.fields.species), nickname: String(it.fields.nickname ?? ""), context: String(it.fields.context ?? ""),
             about: String(it.fields.about ?? ""), last: String(it.fields.last ?? it.made), lines: this.p.notes(it.id).length };
  }

  /** a person's conversations, the latest first; only those about `context` when it is named */
  talks(login: string, context?: string): TalkSummary[] {
    const s = this.spaceOf(login);
    if (!s) return [];
    return this.p.items(s.id, { kind: "talk", archived: false }).filter((it) => !context || it.fields.context === context)
      .map((it) => this.summary(it)).sort((a, b) => b.last.localeCompare(a.last)).slice(0, LIST_MOST);
  }

  /** one of a person's conversations, every line -- never anyone else's */
  talk(login: string, id: string): { talk: TalkSummary; lines: Line[] } | null {
    const s = this.spaceOf(login), it = s ? this.p.item(id) : null;
    if (!s || !it || it.space !== s.id || it.archived) return null;
    return { talk: this.summary(it), lines: this.lines(it.id).slice(-LINES_MOST) };
  }

  private lines(item: string): Line[] {
    return this.p.notes(item).map((n) => ({ who: n.actor.startsWith("daemon:") ? "daemon" as const : "you" as const, text: n.text,
                                            at: n.at ?? px.hlcIso(n.hlc) }));
  }

  /** what the daemon is told about the context: the ticket or project as PRAXIS holds it, else the page's own words */
  async facts(c: Context): Promise<{ key: string; about: string; title: string }> {
    const key = `${c?.kind}:${c?.id}`;
    if (!CONTEXT.test(key)) throw new Refusal("That is not a project or a ticket this can talk about.", 400);
    if (c.kind === "ticket") {
      const t = await this.o.tickets?.ticket(c.id);
      if (t) return { key, title: `${t.id} ${t.title}`, about: [
        `THE TICKET ${t.id} (${t.status}${t.lane ? `, lane ${t.lane}` : ""}): ${t.title}`,
        t.description ? `Its words:\n${clip(t.description, 4000)}` : "It has no words yet.",
        ...t.notes.slice(0, 4).map((n) => `A note by ${n.by}: ${clip(n.text, 600)}`),
      ].join("\n") };
    }
    if (c.kind === "project") {
      const all = this.o.tickets?.corpus ? await this.o.tickets.corpus(c.id) : null;
      if (all) {
        const open = all.filter((t) => !t.closed);
        return { key, title: c.title || c.id, about: [
          `THE PROJECT ${c.title || c.id}: ${open.length} open tickets, ${all.length - open.length} closed.`,
          "Its open tickets, the latest first:", ...open.slice(0, 25).map((t) => `${t.id} [${t.status}] ${t.title}`),
        ].join("\n") };
      }
    }
    // a project PRAXIS does not mirror, or a ticket without an id of ours: the page's own words
    const title = String(c.title ?? "").slice(0, 300);
    if (!title) throw new Refusal(`${key} is not one this site holds, and the page sent no words for it.`, 404);
    return { key, title, about: `THE ${c.kind === "project" ? "PROJECT" : "TICKET"}: ${title}\n${clip(String(c.text ?? ""), 4000)}` };
  }

  /** say something to a daemon about a context: a new conversation, or one of the person's own carried on */
  async say(login: string, b: { species?: number; nickname?: string; context: Context; talk?: string; text: string }):
    Promise<{ talk: string; reply: string; by: string | null }> {
    if (!this.o.say) throw new Refusal("This site has no hub to think with (DAEMONS_HUB_URL and DAEMONS_HUB_KEY).", 503);
    const text = String(b.text ?? "").trim().slice(0, TEXT_MOST);
    if (!text) throw new Refusal("Say something.", 400);
    let it: Item | null = null;
    if (b.talk) {
      if (!this.talk(login, b.talk)) throw new Refusal("No such conversation of yours.", 404);
      it = this.p.item(b.talk);
    }
    const species = it ? Number(it.fields.species) : Number(b.species);
    if (!Number.isInteger(species) || species < 1 || species > 9999) throw new Refusal("Choose a daemon by its number.", 400);
    const nick = it ? String(it.fields.nickname ?? "") : String(b.nickname ?? "").trim().slice(0, 30);
    const kept = it ? String(it.fields.context) : "";
    const f = await this.facts(it ? { kind: kept.split(":")[0] as Context["kind"], id: kept.split(":").slice(1).join(":"),
                                      title: String(it.fields.about ?? ""), text: b.context?.text } : b.context);
    const lines = it ? this.lines(it.id) : [];
    const history: { said: string; answer: string }[] = [];
    for (let i = 0; i + 1 < lines.length; i++)
      if (lines[i].who === "you" && lines[i + 1].who === "daemon") history.push({ said: lines[i].text, answer: lines[i + 1].text });
    const how = [
      `You are ${nick || "a daemon"}, a copilot to ${login}, who is working in their project tracker.`,
      "Talk with them about what they ask, in your own way. Keep to what you are told about the work below; where it does not say, ask rather than invent.",
      "Name tickets by their ids (like T-12). Short and plain: a few sentences unless they ask for more.",
    ].join(" ");
    const r: Said = await this.o.say({ species, nickname: nick || undefined, how, about: f.about, ask: text, tokens: REPLY_TOKENS,
                                       history: history.slice(-TALK_TURNS) }).catch((e: Error) => ({ error: e.message }));
    const reply = typeof r.answer === "string" ? tame(r.answer).trim() : "";
    if (!reply) throw new Refusal(`The daemon did not answer (${r.error ?? "no thinker answered"}). Try again in a moment.`, 502);
    const at = new Date((this.o.now ?? Date.now)()).toISOString(), actor = actorOf(login);
    if (!it) {
      let s = this.spaceOf(login);
      if (!s) s = this.p.space(this.p.makeSpace({ title: titleOf(login), prefix: "TALK", form: COPILOT_TALK, reach: "home", actor }))!;
      it = this.p.item(this.p.make(s.id, "talk", { title: `${nick || `#${species}`} on ${f.title}`.slice(0, 200), species, nickname: nick,
                                                    context: f.key, about: f.title, last: at }, { actor }))!;
    } else this.p.set(it.id, "last", at, { actor });
    this.p.note(it.id, text, { at, actor });
    this.p.note(it.id, reply, { at, actor: `daemon:${species}` });
    this.o.changed?.();
    return { talk: it.id, reply, by: r.provider ?? null };
  }
}

/** the hub's /api/ai/say, with this site's key (null: no hub) */
export function hubSay(hub: { url: string; key: string } | null, f: typeof fetch = fetch): Say | null {
  if (!hub) return null;
  return async (b) => {
    const r = await f(`${hub.url}/api/ai/say`, { method: "POST", body: JSON.stringify(b), signal: AbortSignal.timeout(90_000),
                                                 headers: { authorization: `Bearer ${hub.key}`, "content-type": "application/json" } });
    const j = (await r.json().catch(() => ({}))) as Said;
    return r.ok ? j : { error: j.error ?? `the hub said ${r.status}` };
  };
}
