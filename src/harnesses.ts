// HARNESSES (E-150; the user, 2026-12-21): what can work a channel besides Claude. Each kind says where its models and its
// chat are asked for. A KEY is kept apart from everything else: in a file of its own outside the site's data and its
// backups, readable by this account alone, and never sent back -- the site says only that one is kept. It belongs to the
// address it was given for: an address moved to another host has none. TEST asks which models there are, which writes
// nothing and costs nothing. DRAFT words.
import { chmodSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { Refused } from "./accounts.ts";

export type Kind = "openrouter" | "openai" | "ollama" | "lmstudio" | "mind" | "tiiny" | "seer";
/** `address`: where that kind usually is; `keyed`: it has no use without a key */
export const KINDS: { id: Kind; name: string; icon: string; address: string; keyed: boolean }[] = [
  { id: "openrouter", name: "OpenRouter", icon: "\u{1F500}", address: "https://openrouter.ai/api/v1", keyed: true },
  { id: "openai", name: "An OpenAI-compatible address", icon: "\u{1F50C}", address: "", keyed: false },
  { id: "ollama", name: "Ollama", icon: "\u{1F999}", address: "http://localhost:11434", keyed: false },
  { id: "lmstudio", name: "LM Studio", icon: "\u{1F9EA}", address: "http://localhost:1234/v1", keyed: false },
  // E-193: the game's own minds, as engineAi's DAEMONS_MIND names them (harness_minds.ts). The mind hub has no key of its own
  { id: "mind", name: "The mind hub", icon: "\u{1F9E0}", address: "http://daemons-hearth:4730", keyed: false },
  { id: "tiiny", name: "The Tiiny", icon: "\u{1F4E6}", address: "http://openai.api.tiiny/v1", keyed: true },
  { id: "seer", name: "seer", icon: "\u{1F52E}", address: "http://roverbyteseer:4000/v1", keyed: true }];
export const kindOf = (v: unknown): Kind => KINDS.find((k) => k.id === v)?.id ?? "openai";

/** where its models are listed, where it is spoken to, and (OpenRouter's list is open to all) where its key is checked. Ollama is
 *  spoken to in its own way: its copy of OpenAI's can't be told how much to keep in mind (harness_model.ts) */
export function endpoints(kind: Kind, url: string): { models: string; chat: string; key?: string } {
  const at = url.replace(/\/+$/, "");
  if (kind === "ollama") { const root = at.replace(/\/v1$/, ""); return { models: `${root}/api/tags`, chat: `${root}/api/chat` }; }
  // E-193: the hub is asked which mind; it is spoken to through the Tiiny's or seer's harness
  if (kind === "mind") return { models: `${at}/api/talk/settings`, chat: `${at}/api/talk/settings` };
  return { models: `${at}/models`, chat: `${at}/chat/completions`, ...(kind === "openrouter" ? { key: `${at}/key` } : {}) };
}

/** an address of this house: this machine, its network, the tailnet, a bare name, or the Tiiny's own (openai.api.tiiny) */
export function atHome(url: string): boolean {
  let host = "";
  try { host = new URL(url).hostname; } catch { return false; }
  return !host.includes(".") || /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)[\d.]+$/.test(host) || /\.(local|ts\.net|tiiny)$/.test(host);
}

// E-152: what one may do and spend. A PRICE is dollars for a million tokens, read and written.
export type Price = { in: number; out: number };
/** `code`: it may change code, not only answer; `most`: dollars a day; `tested`: when its TEST last passed, or "" */
export type Harness = { id: string; name: string; kind: Kind; url: string; model: string; code: boolean; most: number; price: Price | null; tested: string };
/** what it reads leaves the house: an address outside it, or one of Ollama's models that runs in Ollama's cloud */
export const goesOut = (h: Pick<Harness, "kind" | "url" | "model">) => !atHome(h.url) || (h.kind === "ollama" && /[:-]cloud$/.test(h.model)) || (h.kind === "seer" && paidOnSeer(h.model));
/** E-193: seer's LiteLLM names OpenRouter's models or-*: they leave the house, and cost money */
export const paidOnSeer = (model: string) => /^or-/i.test(model);
export const money = (n: number) => (Number.isFinite(n) ? `$${n > 0 && n < 0.01 ? n.toFixed(4) : n.toFixed(2)}` : "an amount that can't be read");
/** may it be woken now, and if not why. `costs`: it takes money, or may; `left`: what is left of today's */
export type Ready = { runs: boolean; why: string; costs: boolean; left: number };
export function readiness(h: Harness, spent: number): Ready {
  // Ollama and LM Studio run here; any other address may pass a question on to one that costs, even one of this house
  const known = h.price ?? (h.kind === "openai" || goesOut(h) ? null : { in: 0, out: 0 }), costs = !known || known.in > 0 || known.out > 0 || spent > 0;
  const left = Math.max(0, h.most - spent), no = (why: string): Ready => ({ runs: false, why, costs, left });
  if (!h.model && h.kind !== "mind") return no("it has no model yet");   // E-193: the mind hub may use each mind's own
  if (!h.tested) return no("its TEST has not passed yet");
  if (!known) return no(`its prices are not known: ${h.kind === "openrouter" ? "TEST reads them" : "type them on its page, 0 if it is free"}`);
  if (!costs) return { runs: true, why: "", costs, left };
  if (!h.most) return no(spent > 0 ? `it cost ${money(spent)} today, and its MOST A DAY is $0` : "it costs money, and its MOST A DAY is $0");
  return left > 0 ? { runs: true, why: "", costs, left } : no(`its ${money(h.most)} for today is spent`);
}

const origin = (url: string) => { try { return new URL(url).origin; } catch { return ""; } };
/** a key as it is typed: one word, or nothing */
export function keyOf(v: unknown): string {
  if (v === undefined || v === null || v === "") return "";
  if (typeof v !== "string" || !/^[\x21-\x7e]{1,500}$/.test(v.trim())) throw new Refused("A key is one word, without spaces.");
  return v.trim();
}

export class HarnessKeys {
  private readonly file: string | null;
  private kept: Record<string, { key: string; origin: string }> = {};
  constructor(file: string | null = null) {
    this.file = file;
    if (!file) return;
    try {
      const o = JSON.parse(readFileSync(file, "utf8")) as Record<string, { key?: unknown; origin?: unknown }>;
      for (const [id, k] of Object.entries(o)) if (typeof k?.key === "string" && typeof k.origin === "string") this.kept[id] = { key: k.key, origin: k.origin };
    } catch { /* none kept yet, or a file that can't be read: no key */ }
  }
  /** the key kept for this harness at this address, or "" */
  get(id: string, url: string): string { const k = Object.hasOwn(this.kept, id) ? this.kept[id] : undefined; return k && k.origin === origin(url) ? k.key : ""; }
  has(id: string, url: string): boolean { return this.get(id, url) !== ""; }
  /** a key for it, or "" to take it away; one whose address moved is let go of by the next change */
  set(id: string, url: string, key: string) {
    if (!key && !Object.hasOwn(this.kept, id)) return;
    const next = { ...this.kept };
    if (key) next[id] = { key, origin: origin(url) }; else delete next[id];
    if (this.file) {
      mkdirSync(dirname(this.file), { recursive: true });
      const tmp = `${this.file}.${process.pid}.tmp`;
      writeFileSync(tmp, JSON.stringify(next, null, 1) + "\n", { mode: 0o600 }); chmodSync(tmp, 0o600);
      renameSync(tmp, this.file);
    }
    this.kept = next;
  }
}

const MODELS_MOST = 500, BYTES_MOST = 8 << 20;
/** its answer read as JSON, no more of it than a list of models could be */
async function jsonOf(r: Response): Promise<any> {
  const parts: Uint8Array[] = [];
  let n = 0;
  if (r.body) for await (const p of r.body as unknown as AsyncIterable<Uint8Array>) { n += p.length; if (n > BYTES_MOST) throw new Error("too long"); parts.push(p); }
  return JSON.parse(Buffer.concat(parts).toString("utf8"));
}
/** `price`: said only where the kind says one (OpenRouter), for the model that was asked about */
export type Tested = { ok: boolean; words: string; models: string[]; price?: Price };
/** OpenRouter's own prices, for one token, as words; one that changes with what answers (-1) is no price */
function priceOf(row: any): Price | undefined {
  const of = (v: unknown) => (typeof v === "string" || typeof v === "number" ? Math.round(Number(v) * 1e12) / 1e6 : NaN), p = { in: of(row?.pricing?.prompt), out: of(row?.pricing?.completion) };
  return p.in >= 0 && p.out >= 0 ? p : undefined;
}
/** does it answer, does it take the key, and has it that model? Never says what it answered beyond the models' names. */
export async function tryHarness(h: { kind: Kind; url: string; model: string; key: string }, f: typeof fetch = fetch, wait = 8_000): Promise<Tested> {
  const at = endpoints(h.kind, h.url), no = (words: string): Tested => ({ ok: false, words, models: [] });
  // a key goes to the address it was given for and no further: a redirect is not followed
  const ask = (url: string) => f(url, { headers: { Accept: "application/json", ...(h.key ? { Authorization: `Bearer ${h.key}` } : {}) }, redirect: "manual", signal: AbortSignal.timeout(wait) });
  try {
    if (at.key) {
      if (!h.key) return no("It needs a key.");
      const k = await ask(at.key);
      void k.body?.cancel();
      if (k.status === 401 || k.status === 403) return no("It answers, and refuses the key.");
      if (!k.ok) return no(`It answers ${k.status} where its key is checked.`);
    }
    const r = await ask(at.models);
    if (!r.ok) {
      void r.body?.cancel();
      return no(r.status === 401 || r.status === 403 ? (h.key ? "It answers, and refuses the key." : "It answers, and wants a key.")
        : r.status === 0 || (r.status >= 300 && r.status < 400) ? "It sends you on to another address. Give that one." : `It answers ${r.status}. Is that the whole address?`);
    }
    let said: any;
    try { said = await jsonOf(r); } catch { return no("Something answers there, but not with a list of models."); }
    const rows: unknown[] | null = Array.isArray(said?.data) ? said.data : Array.isArray(said?.models) ? said.models : null;
    if (!rows) return no("Something answers there, but not with a list of models.");
    const models = [...new Set(rows.map((m: any) => (typeof m?.id === "string" ? m.id : typeof m?.name === "string" ? m.name : "")).filter((x) => x && x.length <= 200))].sort((a, b) => a.localeCompare(b));
    const has = !h.model || models.includes(h.model) || (h.kind === "ollama" && models.includes(`${h.model}:latest`)), n = `${models.length} model${models.length === 1 ? "" : "s"}`;
    const row: any = h.kind === "openrouter" && h.model ? rows.find((m: any) => m?.id === h.model) : null, price = priceOf(row);
    if (Array.isArray(row?.supported_parameters) && !row.supported_parameters.includes("tools")) return { ok: false, words: `It answers, and ${h.model} can't use tools, which working a channel needs.`, models: models.slice(0, MODELS_MOST) };
    return { ...(price ? { price } : {}), ok: has, words: has ? `It answers, with ${h.model ? h.model : n}.` : `It answers, with ${n}, and none is called ${h.model}.`, models: models.slice(0, MODELS_MOST) };
  } catch (e) { return no((e as Error).name === "TimeoutError" ? "Nothing answered there in time." : "Nothing answers there."); }
}
