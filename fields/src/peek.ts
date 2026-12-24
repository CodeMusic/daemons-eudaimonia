// Fields' file as EUDAIMONIA reads it: opened to read only, so Fields stays the only one that writes it.
import { existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

export class Peek {
  private readonly file: string;
  private db: DatabaseSync | null = null;
  constructor(file: string) { this.file = file; }
  /** what `ask` reads, or null when the file can't be read; it is opened again the next time */
  protected peek<T>(ask: (db: DatabaseSync) => T): T | null {
    try {
      if (!this.db) {
        if (!existsSync(this.file)) return null;
        this.db = new DatabaseSync(this.file, { readOnly: true });
        this.db.exec("PRAGMA busy_timeout = 2000");
      }
      return ask(this.db);
    } catch {
      try { this.db?.close(); } catch { /* it was not open */ }
      this.db = null;
      return null;
    }
  }
}
