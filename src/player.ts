// E-8: WAITING ON YOU's player -- the monkey in the hat, REASON or INSTINCT (they differ by the tail). The user, 2026-11-22:
// "wouldn't E-8 be both -- or reflect what the player selected in the game -- or for the human user account have it as a
// setting?" So: the player the user chose at the title of their game, as the household hub reads it from the save (its
// /api/profile's `choice`); where no game is known, the one the signed-in person chose in YOUR ACCOUNT; else REASON. And
// "if [we] choose REASON here we must have another something with INSTINCT to keep it balanced": the SIGN IN dialog, a
// fixed place, draws INSTINCT (web/index.html).
import { askHub, type Hub } from "./downdrift.ts";
import { isPlayer, type Player } from "./accounts.ts";

const KEEP_MS = 10 * 60 * 1000, MISS_MS = 2 * 60 * 1000;
export type From = "game" | "account" | "default";

/** which player, and why: the game's, else the account's, else REASON */
export function which(game: Player | null, account: Player | null | undefined): { player: Player; from: From } {
  if (game) return { player: game, from: "game" };
  if (account) return { player: account, from: "account" };
  return { player: "REASON", from: "default" };
}

/** the player chosen in the household's game, read from the hub a few minutes at a time (null: no hub, no save, or away) */
export class GamePlayer {
  private readonly hub: Hub | null;
  private readonly now: () => number;
  private readonly ask: (path: string) => Promise<Response>;
  private kept: { at: number; player: Player | null; ok: boolean } | null = null;

  constructor(o: { hub: Hub | null; now?: () => number; ask?: (path: string) => Promise<Response> }) {
    this.hub = o.hub;
    this.now = o.now ?? (() => Date.now());
    this.ask = o.ask ?? ((path) => askHub(this.hub!, "GET", path));
  }

  async player(): Promise<Player | null> {
    if (!this.hub && !this.ask) return null;
    const k = this.kept;
    if (k && this.now() - k.at < (k.ok ? KEEP_MS : MISS_MS)) return k.player;
    try {
      const r = await this.ask("/api/profile");
      const choice = r.ok ? ((await r.json()) as { choice?: unknown }).choice : null;
      this.kept = { at: this.now(), player: isPlayer(choice) ? choice : null, ok: r.ok };
    } catch {
      // away: keep what was known, and try again soon
      this.kept = { at: this.now(), player: k?.player ?? null, ok: false };
    }
    return this.kept.player;
  }
}
