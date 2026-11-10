import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { parseSave, serializeSave, type SaveGame } from "@mandato/engine";

export const DEFAULT_SAVE_PATH = "mandato-save.json";

/** Writes through a temporary file so an interrupted write never corrupts the save. */
export function writeSave(path: string, save: SaveGame): void {
  const tmp = `${path}.tmp`;
  writeFileSync(tmp, serializeSave(save), "utf8");
  renameSync(tmp, path);
}

/** A new game must not silently replace a save that already exists. */
export function ensureCanStart(path: string, force: boolean): void {
  if (!force && existsSync(path)) {
    throw new Error(
      `Já existe uma partida salva em ${path}. Use --continue para retomar, --save <arquivo> para outro arquivo ou --force para sobrescrever.`,
    );
  }
}

export function readSave(path: string): SaveGame {
  if (!existsSync(path)) throw new Error(`Nenhuma partida salva em ${path}.`);
  return parseSave(readFileSync(path, "utf8"));
}
