// Tiny JSON store for the demo (one laptop). Server-only.
import fs from "node:fs";
import path from "node:path";
import { AppState } from "@/contracts";

const FILE = process.env.STATE_FILE ?? path.join(process.cwd(), "data", "state.json");

export function emptyState(): AppState {
  return { trees: [], needs: [], variants: [], buyer_types: [], twins: [], sales: [], exposures: [], reports: [], mode: mode() };
}

export function mode(): "mock" | "live" {
  return process.env.DATA_SOURCE === "live" ? "live" : "mock";
}

export function load(): AppState {
  if (!fs.existsSync(FILE)) return emptyState();
  return AppState.parse(JSON.parse(fs.readFileSync(FILE, "utf8")));
}

export function save(s: AppState): void {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  const tmp = FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(AppState.parse(s), null, 2));
  fs.renameSync(tmp, FILE);
}

/** Read-modify-write in one step. */
export function update(fn: (s: AppState) => void): AppState {
  const s = load();
  fn(s);
  save(s);
  return s;
}
