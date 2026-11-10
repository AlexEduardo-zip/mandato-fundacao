import {
  ATTR_IDS,
  act,
  availableChoices,
  availableDoors,
  availableOrigins,
  candidacyOptions,
  checkDoor,
  createCharacter as buildCreation,
  createSession,
  evaluate,
  getEvent,
  startTurn,
  type Catalog,
  type CharacterInput,
  type Decision,
  type EngineConfig,
  type SaveGame,
  type Session,
  type Verdict,
} from "@mandato/engine";
import { ScriptEnded, type GameIO, type Option } from "./io.js";
import { headerLine, officeLabel, statusLines, verdictLines } from "./render.js";
import { attrLabels, strings } from "./strings.js";

export interface PartyInfo {
  id: string;
  acronym: string;
  name: string;
}

export interface PlayOptions {
  io: GameIO;
  catalog: Catalog;
  config: EngineConfig;
  contentVersion: string;
  parties: PartyInfo[];
  seed: string;
  /** Skips the creation prompts (scripts, tests). */
  character?: CharacterInput;
  /** Resume from this session (replayed save). */
  session?: Session;
  /** Skip the civil phase when the character is created through the prompts. */
  quick?: boolean;
  /** Called after every recorded decision, so a closed terminal never loses progress. */
  onSave?: (save: SaveGame) => void;
  /** Shown when the player saves by hand. */
  savePath?: string;
}

export type PlayResult =
  | { status: "ended"; session: Session; verdict: Verdict }
  | { status: "paused"; session: Session | null };

async function askNumber(
  io: GameIO,
  prompt: string,
  min: number,
  max: number,
  fallbackEmpty?: number,
): Promise<number> {
  for (;;) {
    const raw = (await io.text(prompt)).trim();
    if (raw === "" && fallbackEmpty !== undefined) return fallbackEmpty;
    const n = Number(raw);
    if (Number.isInteger(n) && n >= min && n <= max) return n;
    if (io.strict) throw new Error(`Valor inválido "${raw}" para: ${prompt}`);
    io.print(strings.invalidNumber);
  }
}

async function createCharacter(opts: PlayOptions): Promise<CharacterInput> {
  const { io, config, parties } = opts;
  const year = config.startYear;
  const origins = availableOrigins(year, config);
  const originId = await io.choose(
    strings.createOrigin,
    origins.map((id) => {
      const o = config.origins[id]!;
      return { key: id, label: strings.originOption(o.label, o.ageRange[0], o.ageRange[1]) };
    }),
  );
  const party = await io.choose(
    strings.createParty,
    parties.map((p) => ({ key: p.id, label: `${p.name} (${p.acronym})` })),
  );
  const [minAge, maxAge] = config.origins[originId]!.ageRange;
  const age = await askNumber(io, strings.askAge(minAge, maxAge), minAge, maxAge);

  const { freePoints, maxAttribute } = config.civil.creation;
  const room = maxAttribute - config.defaultAttribute;
  const points: CharacterInput["points"] = {};
  let left = freePoints;
  for (const attr of ATTR_IDS) {
    if (left === 0) break;
    const max = Math.min(left, room);
    const spent = await askNumber(
      io,
      strings.askPoints(attrLabels[attr] ?? attr, left, max),
      0,
      max,
      0,
    );
    points[attr] = spent;
    left -= spent;
  }
  return { originId, party, age, year, points, ...(opts.quick ? { quickStart: true } : {}) };
}

/** A scripted character goes through the same creation rules as the menus (doc 09). */
function scriptCharacter(opts: PlayOptions): CharacterInput {
  const character = opts.character as CharacterInput;
  try {
    buildCreation(opts.seed, character, opts.config);
  } catch (e) {
    throw new Error(`Personagem inválido no script: ${e instanceof Error ? e.message : String(e)}`);
  }
  return opts.quick ? { ...character, quickStart: true } : character;
}

function actionOptions(session: Session, opts: PlayOptions): Option[] {
  const { config, parties } = opts;
  const { state } = session;
  const { player } = state;
  const out: Option[] = [];
  if (player.phase === "civil") {
    if (player.civil.joinedPartyYear === null) {
      const party = parties.find((p) => p.id === player.party);
      out.push({ key: "join", label: strings.actionJoin(party?.acronym ?? player.party) });
    }
    for (const id of availableDoors(state, config)) {
      const check = checkDoor(state, id, config);
      out.push({
        key: `door:${id}`,
        label: strings.actionDoor(
          config.civil.doors[id]?.label ?? id,
          officeLabel(check.ok ? check.office : null, config),
        ),
      });
    }
    if (player.civil.lastChance) out.push({ key: "decline", label: strings.actionDecline });
  } else {
    for (const office of candidacyOptions(state, config)) {
      out.push({ key: `stand:${office}`, label: strings.actionStand(officeLabel(office, config)) });
    }
    if (player.age >= config.lifeEnd.retireMinAge) {
      out.push({ key: "retire", label: strings.actionRetire });
    }
  }
  out.push({
    key: "end",
    label: player.phase === "civil" ? strings.actionEndCivil : strings.actionEnd,
  });
  out.push({ key: "status", label: strings.actionStatus });
  out.push({ key: "save", label: strings.actionSave });
  out.push({ key: "quit", label: strings.actionQuit });
  return out;
}

/** Plays (or resumes) a whole career in the terminal; ends with the verdict or paused when the answers run out. */
export async function playGame(opts: PlayOptions): Promise<PlayResult> {
  const { io, catalog, config } = opts;
  let session: Session | null = opts.session ?? null;

  const record = (decision: Decision): void => {
    session = act(session!, catalog, decision, config);
    opts.onSave?.(session.save);
  };
  const printNews = (from: number): void => {
    for (const h of session!.state.player.history.slice(from)) {
      if (h.kind === "headline" && h.text) io.print(strings.headline(h.text));
      else if (h.kind === "election") {
        io.print(strings.election(officeLabel(h.office, config), Boolean(h.won), h.votePct ?? 0));
      }
    }
  };
  const historyLength = () => session!.state.player.history.length;

  try {
    if (!session) {
      io.print(strings.title);
      io.print(strings.subtitle);
      io.print(strings.seed(opts.seed));
      const character = opts.character ? scriptCharacter(opts) : await createCharacter(opts);
      session = createSession(opts.seed, character, opts.contentVersion, config);
      opts.onSave?.(session.save);
    }

    for (let guard = 0; guard < 100 && !session.state.ended; guard++) {
      if (!session.state.turnOpen) {
        session = { ...session, state: startTurn(session.state, catalog, config) };
      }
      const year = session.state.player.year;
      io.print(headerLine(session.state, config));
      for (const h of session.state.player.history) {
        if (h.year === year && h.kind === "anchor" && h.eventId) {
          const anchor = getEvent(catalog, h.eventId);
          io.print(strings.anchorNews(anchor.title));
          io.print(anchor.text);
        }
      }
      if (session.state.player.civil.lastChance) io.print(strings.lastChance);

      while (session.state.pending.length > 0) {
        const event = getEvent(catalog, session.state.pending[0] as string);
        io.print(strings.eventTitle(event.title));
        io.print(event.text);
        const choices = availableChoices(event, session.state);
        const id = await io.choose(
          strings.chooseEvent,
          choices.map((c) => ({ key: c.id, label: c.label })),
        );
        record({ t: "choice", id });
        const last = session.state.player.history.at(-1);
        if (last?.text) io.print(strings.outcome(last.text));
      }

      while (!session.state.ended) {
        const key = await io.choose(strings.actionPrompt, actionOptions(session, opts));
        const before = historyLength();
        if (key === "status") {
          for (const line of statusLines(session.state)) io.print(line);
        } else if (key === "save") {
          opts.onSave?.(session.save);
          io.print(strings.saved(opts.savePath ?? "o arquivo de save"));
        } else if (key === "quit") {
          throw new ScriptEnded("quit");
        } else if (key === "join") {
          record({ t: "join" });
          const party = opts.parties.find((p) => p.id === session!.state.player.party);
          io.print(strings.joined(party?.name ?? session.state.player.party));
        } else if (key.startsWith("door:")) {
          const id = key.slice("door:".length);
          record({ t: "door", id });
          io.print(
            strings.enteredPolitics(
              config.civil.doors[id]?.label ?? id,
              officeLabel(session.state.player.civil.plannedOffice, config),
            ),
          );
        } else if (key.startsWith("stand:")) {
          record({ t: "stand", office: key.slice("stand:".length) });
          printNews(before);
        } else if (key === "retire") {
          record({ t: "retire" });
        } else if (key === "decline") {
          record({ t: "decline" });
        } else if (key === "end") {
          record({ t: "end" });
          printNews(before);
          break;
        }
      }
    }
  } catch (e) {
    if (e instanceof ScriptEnded) return { status: "paused", session };
    throw e;
  }

  const final = session!;
  const verdict = evaluate(final.state, config);
  const titleOf = (id: string) => catalog.events.find((e) => e.id === id)?.title ?? id;
  for (const line of verdictLines(verdict, config, titleOf)) io.print(line);
  return { status: "ended", session: final, verdict };
}
