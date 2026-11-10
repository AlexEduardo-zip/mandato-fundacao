import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CONTENT_VERSION, loadRawContent, toCatalog, toTexts } from "@mandato/content";
import {
  defaultConfig,
  replay,
  serializeSave,
  type CharacterInput,
  type SaveGame,
} from "@mandato/engine";
import { describe, expect, it } from "vitest";
import { playGame, type PlayOptions, type PlayResult } from "./game.js";
import { createIO, resolveOption, scriptSource, type GameIO } from "./io.js";
import { parseScript } from "./script.js";
import { ensureCanStart, readSave, writeSave } from "./storage.js";

const raw = loadRawContent();
const catalog = toCatalog(raw.anchors, raw.events);
const config = { ...defaultConfig, texts: toTexts(raw.texts) };
const parties = [{ id: "par_pdp", acronym: "PDP", name: "Partido Democrático Popular" }];
const character: CharacterInput = {
  originId: "ori_professor",
  party: "par_pdp",
  age: 30,
  year: 1988,
  points: { oratory: 20, articulation: 20 },
};

function run(
  answers: string[],
  extra: Omit<Partial<PlayOptions>, "character"> & { character?: CharacterInput | null } = {},
): Promise<{ out: string; result: PlayResult; saves: SaveGame[] }> {
  let out = "";
  const saves: SaveGame[] = [];
  const io = createIO({
    next: scriptSource(answers),
    write: (t) => (out += t),
    strict: true,
    echo: true,
  });
  const { character: given, ...rest } = extra;
  return playGame({
    io,
    catalog,
    config,
    contentVersion: CONTENT_VERSION,
    parties,
    seed: "cli-test",
    onSave: (s) => saves.push(s),
    ...rest,
    ...(given === null ? {} : { character: given ?? character }),
  }).then((result) => ({ out, result, saves }));
}

const everything = Array.from({ length: 600 }, () => "*");

describe("playGame", () => {
  it("plays a whole career from civil life to the verdict", async () => {
    const { out, result } = await run(everything);
    expect(result.status).toBe("ended");
    expect(out).toContain("VEREDITO");
    expect(out).toContain("Arquétipo:");
    expect(out).toContain("Linha do tempo");
    if (result.status === "ended") {
      expect(result.session.state.ended).not.toBeNull();
      expect(result.verdict.archetypeDescription).toBeTruthy();
    }
  });

  it("is deterministic: same seed and answers give the same output and save", async () => {
    const a = await run(everything);
    const b = await run(everything);
    expect(b.out).toBe(a.out);
    expect(b.saves.at(-1)).toEqual(a.saves.at(-1));
  });

  it("different seeds give different games", async () => {
    const a = await run(everything);
    const b = await run(everything, { seed: "outra-seed" });
    expect(b.out).not.toBe(a.out);
  });

  it("pauses when the answers run out and resumes from the save to the same ending", async () => {
    const full = await run(everything);
    const part = await run(everything.slice(0, 25));
    expect(part.result.status).toBe("paused");
    const save = part.saves.at(-1)!;
    const loaded = replay(
      JSON.parse(serializeSave(save)) as SaveGame,
      catalog,
      CONTENT_VERSION,
      config,
    );
    const rest = await run(everything, { session: loaded, character: null });
    expect(rest.result.status).toBe("ended");
    expect(rest.saves.at(-1)).toEqual(full.saves.at(-1));
  });

  it("quit saves and pauses", async () => {
    const { result, saves } = await run(["*", "*", "quit"]);
    expect(result.status).toBe("paused");
    expect(saves.length).toBeGreaterThan(0);
  });

  it("rejects an invalid answer in a script instead of guessing", async () => {
    await expect(run(["nao-existe"])).rejects.toThrow(/Resposta inválida/);
  });

  it("quick start skips the civil phase", async () => {
    const { out } = await run(everything, { character: { ...character, quickStart: true } });
    expect(out).not.toContain("vida civil ━━");
  });

  it("quick also applies to a scripted character", async () => {
    const { out } = await run(everything, { quick: true });
    expect(out).not.toContain("vida civil ━━");
  });

  it("rejects a scripted character that breaks the creation rules", async () => {
    await expect(run(["*"], { character: { ...character, originId: "zzz" } })).rejects.toThrow(
      /Personagem inválido/,
    );
    await expect(run(["*"], { character: { ...character, age: 5 } })).rejects.toThrow(
      /Personagem inválido/,
    );
    await expect(
      run(["*"], { character: { ...character, points: { oratory: 60 } } }),
    ).rejects.toThrow(/Personagem inválido/);
  });

  it("creates the character through the prompts", async () => {
    const answers = ["ori_sindicalista", "par_pdp", "30", "10", "10", "10", "10", ...everything];
    const { out, result, saves } = await run(answers, { character: null });
    expect(out).toContain("Escolha a sua origem");
    expect(result.status).toBe("ended");
    const first = saves[0]!.decisions[0];
    expect(first).toMatchObject({ t: "create", input: { originId: "ori_sindicalista", age: 30 } });
  });
});

describe("io", () => {
  const opts = [
    { key: "a", label: "Alfa" },
    { key: "b", label: "Beta" },
  ];

  it("resolves by key, position or wildcard", () => {
    expect(resolveOption("B", opts)?.key).toBe("b");
    expect(resolveOption("1", opts)?.key).toBe("a");
    expect(resolveOption("*", opts)?.key).toBe("a");
    expect(resolveOption("3", opts)).toBeUndefined();
  });

  it("asks again after an invalid answer when interactive", async () => {
    let out = "";
    const io: GameIO = createIO({
      next: scriptSource(["x", "2"]),
      write: (t) => (out += t),
      strict: false,
    });
    expect(await io.choose("Pergunta", opts)).toBe("b");
    expect(out).toContain("Opção inválida.");
  });
});

describe("script and save file", () => {
  it("parses a script and rejects a malformed one", () => {
    expect(parseScript('{"seed":"s","answers":["a",1]}')).toEqual({
      seed: "s",
      answers: ["a", "1"],
    });
    expect(() => parseScript('{"answers":"x"}')).toThrow(/answers/);
    expect(() => parseScript("[]")).toThrow(/objeto/);
  });

  it("refuses to overwrite an existing save unless forced", () => {
    const dir = mkdtempSync(join(tmpdir(), "mandato-"));
    const path = join(dir, "save.json");
    expect(() => ensureCanStart(path, false)).not.toThrow();
    writeFileSync(path, "{}");
    expect(() => ensureCanStart(path, false)).toThrow(/Já existe/);
    expect(() => ensureCanStart(path, true)).not.toThrow();
  });

  it("writes and reads a save", async () => {
    const dir = mkdtempSync(join(tmpdir(), "mandato-"));
    const path = join(dir, "save.json");
    const { saves } = await run(everything.slice(0, 10));
    writeSave(path, saves.at(-1)!);
    expect(readSave(path)).toEqual(saves.at(-1));
    expect(readFileSync(path, "utf8")).toContain('"saveVersion"');
    expect(() => readSave(join(dir, "nao-existe.json"))).toThrow(/Nenhuma partida salva/);
  });
});
