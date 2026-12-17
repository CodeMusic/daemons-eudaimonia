// E-48: PRESENCE -- whether a lane's agent is at its keyboard, said only as surely as it is known (the user, 2026-12-04:
// "If the agents are not actively working it shouldn't show them at their keyboard ... like how Teams notices if you
// haven't done work for a while you are away, if we cannot know with certainty if they are working"). Until E-48 THE
// DASHBOARD drew a lane typing whenever it had a ticket In progress, which a ticket left claimed overnight keeps true
// with every machine off.
//
// Now a lane is WORKING only on a live signal: a HEARTBEAT, posted by DAEMONS' tools/presence_beat.py as a Claude Code
// session of that lane works (a hook in DAEMONS' .claude/settings.json), proving the lane with its own Redmine key as
// `tickets.py mind` does. After the beats stop it is IDLE (its daemon gets a coffee), then AWAY (it looks out of the
// window), then OFFLINE (asleep). A session that ends its turn and waits is IDLE at once: it is not working. Each state
// says when the lane was last seen. The thresholds are here and nowhere else. Every word DRAFT.
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";

/** E-48's thresholds, DRAFT: how long after a lane's last beat it is still WORKING, IDLE and AWAY; OFFLINE after */
export const PRESENCE = { workingMs: 5 * 60_000, idleMs: 30 * 60_000, awayMs: 3 * 60 * 60_000 } as const;
/** how many sessions one lane keeps track of, and how long a session long silent is remembered at all */
const SESSIONS_MOST = 12, FORGET_MS = 7 * 24 * 60 * 60_000;

export type PresenceState = "working" | "idle" | "away" | "offline";
/** what a beat says: the session is at work, has ended its turn and waits, or has ended */
export type Beat = "working" | "waiting" | "ended";
export const BEATS: readonly Beat[] = ["working", "waiting", "ended"];
type Session = { at: number; beat: Beat; url?: string };
/** a session's own page on claude.ai, when its hook can say it: the one thing of a session that is ever shown */
const LINK = /^https:\/\/claude\.ai\/code\/[A-Za-z0-9_\-/]{1,160}$/;
export type Presence = { state: PresenceState; seen: string | null; sessions: number };

/** the state a lane is in, `now`, from its sessions' last beats */
export function stateOf(sessions: Session[], now: number, t: { workingMs: number; idleMs: number; awayMs: number } = PRESENCE): Presence {
  const last = sessions.reduce((m, s) => Math.max(m, s.at), 0);
  const live = sessions.filter((s) => s.beat === "working" && now - s.at < t.workingMs);
  const state: PresenceState = !last ? "offline" : live.length ? "working"
    : now - last < t.idleMs ? "idle" : now - last < t.awayMs ? "away" : "offline";
  return { state, seen: last ? new Date(last).toISOString() : null, sessions: live.length };
}

export class Presences {
  private readonly lanes = new Map<string, Map<string, Session>>();
  private readonly o: { file?: string; now?: () => number; thresholds?: typeof PRESENCE };
  private saving: ReturnType<typeof setTimeout> | null = null;

  constructor(o: { file?: string; now?: () => number; thresholds?: typeof PRESENCE } = {}) {
    this.o = o;
    if (o.file && existsSync(o.file)) {
      try {
        const kept = JSON.parse(readFileSync(o.file, "utf8")) as Record<string, Record<string, Session>>;
        for (const [lane, ss] of Object.entries(kept))
          this.lanes.set(lane, new Map(Object.entries(ss).filter(([, s]) => typeof s?.at === "number" && BEATS.includes(s.beat))));
      } catch { /* a file that cannot be read: start knowing nothing, which is OFFLINE, which is honest */ }
    }
  }
  private now() { return (this.o.now ?? Date.now)(); }

  /** a session of a lane beats. `session` is an opaque id the hook sends (never shown); one per lane at most is kept per id */
  beat(lane: string, session: string, beat: Beat, url?: unknown): Presence {
    const sid = String(session).replace(/[^A-Za-z0-9-]/g, "").slice(0, 64) || "anon";
    const ss = this.lanes.get(lane) ?? new Map<string, Session>();
    const link = typeof url === "string" && LINK.test(url) ? url : ss.get(sid)?.url;   // said once, kept for the session
    ss.set(sid, { at: this.now(), beat, ...(link ? { url: link } : {}) });
    // forget the long silent, and keep only the most recent few
    const keep = [...ss.entries()].filter(([, s]) => this.now() - s.at < FORGET_MS).sort((a, b) => b[1].at - a[1].at).slice(0, SESSIONS_MOST);
    this.lanes.set(lane, new Map(keep));
    this.save();
    return this.of(lane);
  }

  /** the page of the lane's session last heard from that has not ended, when its hook said one (null: none said) */
  link(lane: string): string | null {
    const live = [...(this.lanes.get(lane)?.values() ?? [])].filter((x) => x.url && x.beat !== "ended").sort((a, b) => b.at - a.at);
    return live[0]?.url ?? null;
  }

  /** where a lane is now */
  of(lane: string): Presence {
    return stateOf([...(this.lanes.get(lane)?.values() ?? [])], this.now(), this.o.thresholds ?? PRESENCE);
  }

  private save() {
    const file = this.o.file;
    if (!file || this.saving) return;
    this.saving = setTimeout(() => {
      this.saving = null;
      const out: Record<string, Record<string, Session>> = {};
      for (const [lane, ss] of this.lanes) out[lane] = Object.fromEntries(ss);
      try { writeFileSync(file + ".tmp", JSON.stringify(out), { mode: 0o600 }); renameSync(file + ".tmp", file); } catch { /* next beat */ }
    }, 2000);
    this.saving.unref?.();
  }
}
