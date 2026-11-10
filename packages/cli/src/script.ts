import { readFileSync } from "node:fs";
import type { CharacterInput } from "@mandato/engine";

/** A scripted run: answers are option keys in the order the game asks for them. */
export interface GameScript {
  seed?: string;
  /** When present the creation prompts are skipped. */
  character?: CharacterInput;
  quick?: boolean;
  answers: string[];
}

export function parseScript(json: string): GameScript {
  const raw = JSON.parse(json) as unknown;
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new Error("Script inválido: esperava um objeto JSON.");
  }
  const s = raw as Record<string, unknown>;
  if (
    !Array.isArray(s.answers) ||
    !s.answers.every((a) => typeof a === "string" || typeof a === "number")
  ) {
    throw new Error('Script inválido: "answers" deve ser uma lista de textos.');
  }
  if (s.seed !== undefined && typeof s.seed !== "string") {
    throw new Error('Script inválido: "seed" deve ser texto.');
  }
  if (s.character !== undefined && (typeof s.character !== "object" || s.character === null)) {
    throw new Error('Script inválido: "character" deve ser um objeto.');
  }
  return {
    ...(s.seed !== undefined ? { seed: s.seed as string } : {}),
    ...(s.character !== undefined ? { character: s.character as CharacterInput } : {}),
    ...(s.quick === true ? { quick: true } : {}),
    answers: s.answers.map(String),
  };
}

export function readScript(path: string): GameScript {
  return parseScript(readFileSync(path, "utf8"));
}
