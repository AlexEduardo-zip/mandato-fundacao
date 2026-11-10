#!/usr/bin/env node
import { createInterface } from "node:readline";
import {
  CONTENT_VERSION,
  loadRawContent,
  toCatalog,
  toTexts,
  type ContentParty,
} from "@mandato/content";
import { defaultConfig, replay } from "@mandato/engine";
import { playGame } from "./game.js";
import { createIO, scriptSource } from "./io.js";
import { readScript } from "./script.js";
import { DEFAULT_SAVE_PATH, ensureCanStart, readSave, writeSave } from "./storage.js";
import { strings } from "./strings.js";

const HELP = `Uso: mandato [opções]

  --continue        retoma a partida do arquivo de save
  --save <arquivo>  arquivo de save (padrão: ${DEFAULT_SAVE_PATH})
  --seed <texto>    seed da partida (vale mais que a do script; padrão: gerada na hora)
  --quick           modo rápido: pula a vida civil
  --force           começa uma partida nova mesmo que o save já exista
  --script <json>   modo não interativo: lê as respostas de um arquivo
  --help            mostra esta ajuda
`;

interface Args {
  continue: boolean;
  save: string;
  seed?: string;
  quick: boolean;
  force: boolean;
  script?: string;
  help: boolean;
}

function parseArgs(argv: string[]): Args {
  const args: Args = {
    continue: false,
    save: DEFAULT_SAVE_PATH,
    quick: false,
    force: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const value = () => {
      const v = argv[++i];
      if (v === undefined) throw new Error(`A opção ${a} precisa de um valor.`);
      return v;
    };
    if (a === "--continue") args.continue = true;
    else if (a === "--quick") args.quick = true;
    else if (a === "--force") args.force = true;
    else if (a === "--help" || a === "-h") args.help = true;
    else if (a === "--save") args.save = value();
    else if (a === "--seed") args.seed = value();
    else if (a === "--script") args.script = value();
    else throw new Error(`Opção desconhecida: ${a}`);
  }
  return args;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    process.stdout.write(HELP);
    return;
  }

  if (!args.continue) ensureCanStart(args.save, args.force);

  const raw = loadRawContent();
  const catalog = toCatalog(raw.anchors, raw.events);
  const config = { ...defaultConfig, texts: toTexts(raw.texts) };
  const parties = (raw.parties as { parties: ContentParty[] }).parties.map((p) => ({
    id: p.id,
    acronym: p.acronym,
    name: p.name,
  }));

  const script = args.script ? readScript(args.script) : undefined;
  const write = (text: string) => void process.stdout.write(text);
  let rl: ReturnType<typeof createInterface> | undefined;
  const io = script
    ? createIO({ next: scriptSource(script.answers), write, strict: true, echo: true })
    : (() => {
        rl = createInterface({ input: process.stdin });
        const lines = rl[Symbol.asyncIterator]();
        return createIO({
          next: async () => {
            const r = await lines.next();
            return r.done ? null : r.value;
          },
          write,
          strict: false,
        });
      })();

  const session = args.continue
    ? replay(readSave(args.save), catalog, CONTENT_VERSION, config)
    : undefined;
  const seed = session?.save.seed ?? args.seed ?? script?.seed ?? Date.now().toString(36);

  const result = await playGame({
    io,
    catalog,
    config,
    contentVersion: CONTENT_VERSION,
    parties,
    seed,
    ...(session ? { session } : {}),
    ...(script?.character ? { character: script.character } : {}),
    quick: args.quick || script?.quick === true,
    onSave: (save) => writeSave(args.save, save),
    savePath: args.save,
  });
  rl?.close();
  if (result.status === "paused") io.print(`\n${strings.paused}`);
}

main().catch((e: unknown) => {
  process.stderr.write(`${e instanceof Error ? e.message : String(e)}\n`);
  process.exitCode = 1;
});
