import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CONTENT_VERSION, loadRawContent, toCatalog, toTexts } from "@mandato/content";
import { defaultConfig, parseSave, replay } from "@mandato/engine";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const pkgDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const main = join(pkgDir, "dist", "main.js");
const tsc = createRequire(import.meta.url).resolve("typescript/bin/tsc");

const character = {
  originId: "ori_sindicalista",
  party: "par_mtt",
  age: 32,
  year: 1988,
  points: { oratory: 15, articulation: 15, electoralStrategy: 10 },
};
const everything = Array.from({ length: 600 }, () => "*");

const dir = mkdtempSync(join(tmpdir(), "mandato-e2e-"));
let n = 0;
function scriptFile(answers: string[], extra: Record<string, unknown> = {}): string {
  const path = join(dir, `script-${n++}.json`);
  writeFileSync(path, JSON.stringify({ seed: "e2e", character, answers, ...extra }));
  return path;
}
function cli(args: string[], input?: string) {
  const r = spawnSync(process.execPath, [main, ...args], {
    encoding: "utf8",
    cwd: dir,
    ...(input !== undefined ? { input } : {}),
  });
  return { code: r.status, out: r.stdout, err: r.stderr };
}
const saveOf = (path: string) => JSON.parse(readFileSync(path, "utf8")) as { decisions: unknown[] };

beforeAll(() => {
  // The test drives the compiled program, so it makes sure the build is current.
  const built = spawnSync(process.execPath, [tsc, "-b"], { cwd: pkgDir, encoding: "utf8" });
  if (built.status !== 0) throw new Error(`build failed:\n${built.stdout}${built.stderr}`);
}, 120_000);

afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("CLI end to end (E5-3)", () => {
  it("plays a whole scripted game, deterministically, and leaves a replayable save", () => {
    const a = cli(["--script", scriptFile(everything), "--save", join(dir, "a.json")]);
    const b = cli(["--script", scriptFile(everything), "--save", join(dir, "b.json")]);
    expect(a.code).toBe(0);
    expect(a.err).toBe("");
    expect(a.out).toContain("VEREDITO");
    expect(a.out).toContain("Linha do tempo");
    expect(b.out).toBe(a.out);
    expect(readFileSync(join(dir, "b.json"), "utf8")).toBe(
      readFileSync(join(dir, "a.json"), "utf8"),
    );
    expect(saveOf(join(dir, "a.json")).decisions.length).toBeGreaterThan(20);

    const raw = loadRawContent();
    const config = { ...defaultConfig, texts: toTexts(raw.texts) };
    const replayed = replay(
      parseSave(readFileSync(join(dir, "a.json"), "utf8")),
      toCatalog(raw.anchors, raw.events),
      CONTENT_VERSION,
      config,
    );
    expect(replayed.state.ended).not.toBeNull();
  });

  it("pauses when the answers run out and finishes the same game after --continue", () => {
    const full = join(dir, "full.json");
    cli(["--script", scriptFile(everything), "--save", full]);

    const part = join(dir, "part.json");
    const first = cli(["--script", scriptFile(everything.slice(0, 30)), "--save", part]);
    expect(first.code).toBe(0);
    expect(first.out).toContain("Partida pausada");
    expect(first.out).not.toContain("VEREDITO");

    const rest = cli(["--continue", "--script", scriptFile(everything), "--save", part]);
    expect(rest.code).toBe(0);
    expect(rest.out).toContain("VEREDITO");
    expect(readFileSync(part, "utf8")).toBe(readFileSync(full, "utf8"));
  });

  it("refuses to overwrite a save, unless forced", () => {
    const path = join(dir, "keep.json");
    cli(["--script", scriptFile(everything.slice(0, 5)), "--save", path]);
    const before = readFileSync(path, "utf8");
    const refused = cli(["--script", scriptFile(everything.slice(0, 2)), "--save", path]);
    expect(refused.code).toBe(1);
    expect(refused.err).toContain("Já existe uma partida salva");
    expect(readFileSync(path, "utf8")).toBe(before);
    const forced = cli(["--script", scriptFile(everything.slice(0, 2)), "--save", path, "--force"]);
    expect(forced.code).toBe(0);
  });

  it("fails clearly on a bad answer, an unknown option and a missing save", () => {
    const bad = cli(["--script", scriptFile(["nao-existe"]), "--save", join(dir, "bad.json")]);
    expect(bad.code).toBe(1);
    expect(bad.err).toContain("Resposta inválida");
    expect(cli(["--wat"]).err).toContain("Opção desconhecida");
    expect(cli(["--continue", "--save", join(dir, "nada.json")]).err).toContain(
      "Nenhuma partida salva",
    );
  });

  it("creates a character from typed input on stdin", () => {
    const input = ["ori_professor", "par_pdp", "30", "10", "10", "10", "10", ...everything].join(
      "\n",
    );
    const r = cli(["--seed", "stdin", "--save", join(dir, "stdin.json")], `${input}\n`);
    expect(r.code).toBe(0);
    expect(r.out).toContain("Escolha a sua origem");
    expect(r.out).toContain("VEREDITO");
  });

  it("quick mode skips civil life", () => {
    const r = cli([
      "--script",
      scriptFile(everything, { quick: true }),
      "--save",
      join(dir, "q.json"),
    ]);
    expect(r.code).toBe(0);
    expect(r.out).not.toContain("vida civil ━━");
  });
});
