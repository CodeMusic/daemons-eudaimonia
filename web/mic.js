// THE MICROPHONE (E-83): on only while its button is held, or from one press to the next, a minute at most. What was said comes
// back as words to be read and corrected; the recording goes nowhere else and is kept nowhere. Every word DRAFT.
import { api } from "./ui.js";

const MOST_MS = 60_000, HELD_MS = 500;
const KINDS = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"];
/** why there is no microphone here, or "" */
export const noMic = () => (!globalThis.isSecureContext || !navigator.mediaDevices?.getUserMedia || !globalThis.MediaRecorder ? "The microphone works only on the site's https address." : "");

const base64 = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1] ?? ""); r.onerror = () => no(new Error("That couldn't be read.")); r.readAsDataURL(blob); });

/** one at a time. `changed` is told whenever it goes on, off, or is being heard */
export class Mic {
  constructor(changed) { this.changed = changed; this.state = "off"; this.at = 0; this.for = ""; this.rec = null; this.wanted = false; }
  /** `key`: the box it is for; `got`: the words, or an error's */
  async start(key, got) {
    if (this.state !== "off") return;
    this.state = "opening"; this.for = key; this.wanted = true; this.at = Date.now(); this.changed();
    let stream = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!this.wanted) { this.shut(stream); return; }   // let go while the browser was asking
      const kind = KINDS.find((k) => MediaRecorder.isTypeSupported(k)), rec = new MediaRecorder(stream, { ...(kind ? { mimeType: kind } : {}), audioBitsPerSecond: 32_000 }), parts = [];
      rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
      rec.onstop = async () => {
        clearTimeout(this.timer); for (const t of stream.getTracks()) t.stop();
        this.rec = null; this.state = "hearing"; this.changed();
        try {
          const blob = new Blob(parts, { type: rec.mimeType || kind || "audio/webm" });
          const r = blob.size && !this.dropped ? await api("POST", "/api/will/hear", { audioBase64: await base64(blob), audioMime: blob.type }) : { words: "" };
          if (!this.dropped) got(r.words, r.words ? "" : "Nothing was heard. Try again, or type it.");
        } catch (e) { got("", e.message); }
        this.off();
      };
      this.dropped = false; this.rec = rec; rec.start(); this.state = "on"; this.changed();
      this.timer = setTimeout(() => this.stop(), MOST_MS);
    } catch (e) { this.shut(stream); got("", e?.name === "NotAllowedError" ? "The browser didn't allow the microphone. You can type it." : "The microphone couldn't be opened. You can type it."); }
  }
  shut(stream) { for (const t of stream?.getTracks() ?? []) t.stop(); this.off(); }
  off() { this.state = "off"; this.for = ""; this.changed(); }
  stop() { this.wanted = false; if (this.rec?.state === "recording") this.rec.stop(); }
  /** the page went away: it is off, and nothing is sent */
  drop() { this.dropped = true; this.stop(); }
  /** the button let go: a hold ends; a press leaves it on until the next */
  letGo() { if ((this.state === "on" || this.state === "opening") && Date.now() - this.at > HELD_MS) this.stop(); }
}
