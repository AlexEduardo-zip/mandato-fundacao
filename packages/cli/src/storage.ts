import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { parseSave, serializeSave, type SaveGame } from "@mandato/engine";

export const DEFAULT_SAVE_PATH = "mandato-save.json";

/** Writes through a temporary file so an interrupted write never corrupts the save. */
export function writeSave(path: string, save: SaveGame): void {
  const tmp = `${path}.tmp`;
  writeFileSync(tmp, serializeSave(save), "utf8");
  renameSync(tmp, path);
}

export function readSave(path: string): SaveGame {
  if (!existsSync(path)) throw new Error(`Nenhuma partida salva em ${path}.`);
  return parseSave(readFileSync(path, "utf8"));
}
