export interface Option {
  key: string;
  label: string;
}

/** Thrown when the answers run out (script ended, EOF) or the player quits: the game pauses. */
export class ScriptEnded extends Error {
  constructor(message = "no more answers") {
    super(message);
    this.name = "ScriptEnded";
  }
}

export interface GameIO {
  /** Scripts must answer exactly; a wrong answer is an error instead of a new prompt. */
  readonly strict: boolean;
  print(line?: string): void;
  choose(prompt: string, options: Option[]): Promise<string>;
  text(prompt: string): Promise<string>;
}

/** An answer is an option key (any case), its 1-based position, or `*` for the first option. */
export function resolveOption(answer: string, options: Option[]): Option | undefined {
  const a = answer.trim().toLowerCase();
  if (a === "*") return options[0];
  const byKey = options.find((o) => o.key.toLowerCase() === a);
  if (byKey) return byKey;
  if (/^\d+$/.test(a)) return options[Number(a) - 1];
  return undefined;
}

export interface IOSetup {
  /** Next line of input; null at the end of the input. */
  next: () => Promise<string | null>;
  write: (text: string) => void;
  strict: boolean;
  /** Repeats each answer in the output, so a script run reads like a game. */
  echo?: boolean;
}

export function createIO({ next, write, strict, echo = false }: IOSetup): GameIO {
  const read = async (): Promise<string> => {
    const line = await next();
    if (line === null) throw new ScriptEnded();
    if (echo) write(`${line}\n`);
    return line.trim();
  };
  return {
    strict,
    print: (line = "") => write(`${line}\n`),
    async choose(prompt, options) {
      for (;;) {
        write(`${prompt}\n`);
        options.forEach((o, i) => write(`  ${i + 1}) ${o.label}\n`));
        write("> ");
        const answer = await read();
        const found = resolveOption(answer, options);
        if (found) return found.key;
        if (strict) throw new Error(`Resposta inválida "${answer}" para: ${prompt}`);
        write("Opção inválida.\n");
      }
    },
    async text(prompt) {
      write(prompt);
      return read();
    },
  };
}

/** Answers from a fixed list, in order. */
export function scriptSource(answers: readonly string[]): () => Promise<string | null> {
  let i = 0;
  return () => Promise.resolve(i < answers.length ? (answers[i++] as string) : null);
}
