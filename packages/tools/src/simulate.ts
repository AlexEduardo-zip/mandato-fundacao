import {
  ATTR_IDS,
  Rng,
  availableChoices,
  availableDoors,
  checkDoor,
  candidacyOptions,
  createSession,
  defaultConfig,
  act,
  evaluate,
  getEvent,
  outcomeChance,
  hashSeed,
  startTurn,
  type AttrId,
  type Catalog,
  type Choice,
  type CharacterInput,
  type Decision,
  type EngineConfig,
  type GameState,
  type SaveGame,
  type Session,
  type Verdict,
} from "@mandato/engine";

/** `random` answers at random; `competent` picks what helps the next election and avoids scandal. */
export type Policy = "random" | "competent";

const VALUE_WEIGHTS: Record<string, number> = {
  base: 0.3,
  media: 0.15,
  money: 0.15,
  capital: 0.15,
  electoralStrategy: 0.1,
  integrity: 0.05,
  prestige: 0.2,
  network: 0.2,
  scandalRisk: -0.35,
};
const ENEMY_PENALTY = 2;

/** Expected value of a choice for a player who cares about votes and a clean record. */
export function choiceValue(choice: Choice, state: GameState): number {
  const chances = choice.outcomes.map((o) => outcomeChance(o, state));
  const total = chances.reduce((a, b) => a + b, 0) || 1;
  return choice.outcomes.reduce((acc, o, i) => {
    const gain = o.effects.reduce((sum, fx) => {
      if ("add" in fx) return sum + (VALUE_WEIGHTS[fx.add] ?? 0) * fx.value;
      if ("addTag" in fx && fx.addTag.startsWith("enemy_")) return sum - ENEMY_PENALTY;
      return sum;
    }, 0);
    return acc + ((chances[i] as number) / total) * gain;
  }, 0);
}

export interface RunSummary {
  /** Number of event decisions the player answered. */
  choices: number;
  seed: string;
  originId: string;
  ended: string | null;
  enteredPolitics: boolean;
  bestRank: number;
  bestOffice: string | null;
  removed: boolean;
  verdict: Verdict;
  firedEvents: string[];
  years: number;
  state: GameState;
  save: SaveGame;
}

export interface SimulationOptions {
  config?: EngineConfig;
  contentVersion?: string;
  /** Probability of opening an available door in a given civil year. */
  doorChance?: number;
  /** Safety bound on simulated years. */
  maxYears?: number;
  policy?: Policy;
  /** Called with the state after every recorded decision (for invariant checks). */
  onState?: (state: GameState) => void;
}

function randomCharacter(rng: Rng, config: EngineConfig): CharacterInput {
  const originId = rng.pick(Object.keys(config.origins));
  const origin = config.origins[originId];
  if (!origin) throw new Error(`unknown origin ${originId}`);
  const points: Partial<Record<AttrId, number>> = {};
  for (let left = config.civil.creation.freePoints; left > 0;) {
    const id = rng.pick(ATTR_IDS);
    const room = config.civil.creation.maxAttribute - config.defaultAttribute - (points[id] ?? 0);
    const add = Math.min(left, room, rng.int(1, 10));
    if (add <= 0) continue;
    points[id] = (points[id] ?? 0) + add;
    left -= add;
  }
  const [minAge, maxAge] = origin.ageRange;
  return {
    originId,
    party: "par_pdp",
    age: rng.int(minAge, maxAge),
    year: config.startYear,
    points,
  };
}

/** One full run with a random player: random character, random choices, random career moves. */
export function simulateRun(
  seed: string,
  catalog: Catalog,
  options: SimulationOptions = {},
): RunSummary {
  const config = options.config ?? defaultConfig;
  const competent = options.policy === "competent";
  const doorChance = options.doorChance ?? 0.5;
  const maxYears = options.maxYears ?? 60;
  const rng = new Rng(hashSeed(`policy:${seed}`));

  let session: Session = createSession(
    seed,
    randomCharacter(rng, config),
    options.contentVersion ?? "sim",
    config,
  );
  const record = (d: Decision) => {
    session = act(session, catalog, d, config);
    options.onState?.(session.state);
  };
  const fired = new Set<string>();
  let decisionCount = 0;
  const rankOf = (o: string) => config.offices[o]?.rank ?? 0;

  for (let year = 0; year < maxYears && !session.state.ended; year++) {
    let opened = startTurn(session.state, catalog, config);
    session = { ...session, state: opened };
    options.onState?.(opened);
    while (opened.pending.length > 0) {
      const event = getEvent(catalog, opened.pending[0] as string);
      const choices = availableChoices(event, opened);
      if (choices.length === 0) throw new Error(`no available choice for event ${event.id}`);
      const pick = competent
        ? choices.reduce((best, c) =>
            choiceValue(c, opened) > choiceValue(best, opened) ? c : best,
          )
        : rng.pick(choices);
      decisionCount++;
      record({ t: "choice", id: pick.id });
      opened = session.state;
    }
    for (const h of opened.player.history) {
      if (h.year === opened.player.year && h.eventId && h.kind !== "choice") fired.add(h.eventId);
    }

    const { player } = session.state;
    if (player.phase === "civil") {
      if (player.civil.joinedPartyYear === null && (competent || rng.chance(0.5))) {
        record({ t: "join" });
      }
      const doors = availableDoors(session.state, config);
      const target = (id: string) => {
        const check = checkDoor(session.state, id, config);
        return check.ok ? rankOf(check.office) : 0;
      };
      if (doors.length > 0 && (competent || rng.chance(doorChance))) {
        const id = competent
          ? doors.reduce((best, d) => (target(d) > target(best) ? d : best))
          : rng.pick(doors);
        record({ t: "door", id });
      } else if (player.civil.lastChance) {
        record({ t: "decline" });
      }
    } else {
      const options_ = candidacyOptions(session.state, config);
      if (options_.length > 0 && (competent || rng.chance(0.8))) {
        const office = competent
          ? options_.reduce((best, o) => (rankOf(o) > rankOf(best) ? o : best))
          : rng.pick(options_);
        record({ t: "stand", office });
      }
      if (!competent && player.age >= config.lifeEnd.retireMinAge && rng.chance(0.15)) {
        record({ t: "retire" });
        continue;
      }
    }
    if (!session.state.ended) record({ t: "end" });
  }

  const state = session.state;
  const verdict = evaluate(state, config);
  return {
    choices: decisionCount,
    seed,
    originId: state.player.originId,
    ended: state.ended,
    enteredPolitics: state.player.phase === "politica",
    bestRank: state.player.career.highestRank,
    bestOffice: verdict.bestOffice,
    removed: state.ended === "cassado",
    verdict,
    firedEvents: [...fired],
    years: state.player.year - config.startYear,
    state,
    save: session.save,
  };
}

export interface BatchReport {
  runs: number;
  enteredPolitics: number;
  removed: number;
  /** Runs that ended in a fall: removed from office or the "caído em desgraça" archetype. */
  fell: number;
  archetypes: Record<string, number>;
  endings: Record<string, number>;
  tiers: Record<string, number>;
  reachedOffice: Record<string, number>;
  reachedCongress: Record<string, { runs: number; reached: number }>;
  eventFiredRuns: Record<string, number>;
  neverFired: string[];
  lowFired: string[];
  meanYears: number;
  /** Mean number of event decisions per run. */
  meanChoices: number;
  policy: Policy;
}

const bump = (map: Record<string, number>, key: string) => {
  map[key] = (map[key] ?? 0) + 1;
};

export function simulateBatch(
  runs: number,
  baseSeed: string,
  catalog: Catalog,
  options: SimulationOptions = {},
): BatchReport {
  const config = options.config ?? defaultConfig;
  const report: BatchReport = {
    runs,
    enteredPolitics: 0,
    removed: 0,
    fell: 0,
    archetypes: {},
    endings: {},
    tiers: {},
    reachedOffice: {},
    reachedCongress: {},
    eventFiredRuns: {},
    neverFired: [],
    lowFired: [],
    meanYears: 0,
    meanChoices: 0,
    policy: options.policy ?? "random",
  };
  let years = 0;
  let choiceTotal = 0;
  const congressRank = config.offices.deputado?.rank ?? 3;

  for (let i = 0; i < runs; i++) {
    const run = simulateRun(`${baseSeed}:${i}`, catalog, options);
    years += run.years;
    choiceTotal += run.choices;
    if (run.enteredPolitics) report.enteredPolitics++;
    if (run.removed) report.removed++;
    if (run.removed || run.verdict.archetype === "caido_desgraca") report.fell++;
    bump(report.archetypes, run.verdict.archetype);
    bump(report.tiers, run.verdict.legacyLabel);
    if (run.verdict.ending) bump(report.endings, run.verdict.ending);
    if (run.bestOffice) bump(report.reachedOffice, run.bestOffice);
    const origin = (report.reachedCongress[run.originId] ??= { runs: 0, reached: 0 });
    origin.runs++;
    if (run.bestRank >= congressRank) origin.reached++;
    for (const id of run.firedEvents) bump(report.eventFiredRuns, id);
  }

  report.meanYears = runs === 0 ? 0 : years / runs;
  report.meanChoices = runs === 0 ? 0 : choiceTotal / runs;
  for (const e of catalog.events) {
    if (e.scheduledOnly) continue;
    const fired = report.eventFiredRuns[e.id] ?? 0;
    if (fired === 0) report.neverFired.push(e.id);
    else if (fired / runs < 0.05) report.lowFired.push(e.id);
  }
  return report;
}

const pct = (n: number, total: number) => `${total === 0 ? 0 : ((100 * n) / total).toFixed(1)}%`;

function table(title: string, map: Record<string, number>, total: number): string[] {
  const rows = Object.entries(map).sort((a, b) => b[1] - a[1]);
  return [
    title,
    ...rows.map(([k, v]) => `  ${k.padEnd(28)} ${String(v).padStart(5)}  ${pct(v, total)}`),
  ];
}

export interface TargetCheck {
  name: string;
  value: string;
  ok: boolean;
}

/** Balance goals of the backlog (E5-1) plus the doc 09 pace; the competent profile has its own presidency goal. */
export function balanceTargets(r: BatchReport): TargetCheck[] {
  const share = (n: number) => (r.runs === 0 ? 0 : (100 * n) / r.runs);
  const within = (v: number, min: number, max: number) => v >= min && v <= max;
  const check = (name: string, v: number, min: number, max: number): TargetCheck => ({
    name: `${name} (${min}% a ${max}%)`,
    value: `${v.toFixed(1)}%`,
    ok: within(v, min, max),
  });
  const presidency = share(r.reachedOffice.presidente ?? 0);
  const rates = Object.values(r.reachedCongress).map((o) =>
    o.runs === 0 ? 0 : (100 * o.reached) / o.runs,
  );
  const congress = {
    max: Math.max(0, ...rates),
    mean: rates.length === 0 ? 0 : rates.reduce((a, b) => a + b, 0) / rates.length,
  };
  const topArchetype = Object.entries(r.archetypes).sort((a, b) => b[1] - a[1])[0];
  const perYear = r.meanYears === 0 ? 0 : r.meanChoices / r.meanYears;
  const checks: TargetCheck[] = [
    r.policy === "competent"
      ? check("Presidência, jogador competente (bot guloso, teto de um humano)", presidency, 10, 85)
      : check("Presidência, decisões aleatórias", presidency, 1, 3),
    // The competent bot avoids scandals and wins, so only the random player is held to these two.
    ...(r.policy === "random"
      ? [
          {
            name: "Nenhum arquétipo acima de 30%",
            value: topArchetype ? `${topArchetype[0]} ${share(topArchetype[1]).toFixed(1)}%` : "-",
            ok: !topArchetype || share(topArchetype[1]) <= 30,
          },
          check(
            'Queda por escândalo (cassado; quem cai vira "caído em desgraça")',
            share(r.fell),
            10,
            20,
          ),
          {
            name: "Nenhuma origem chega ao Congresso mais que o dobro da média",
            value: `${congress.max.toFixed(1)}% (média ${congress.mean.toFixed(1)}%)`,
            ok: congress.max <= 2 * congress.mean,
          },
        ]
      : []),
    ...(r.policy === "random"
      ? [
          check("Entrada na política", share(r.enteredPolitics), 85, 95),
          {
            name: "Todo evento em pelo menos 5% das partidas",
            value: `${r.neverFired.length + r.lowFired.length} abaixo`,
            ok: r.neverFired.length + r.lowFired.length === 0,
          },
        ]
      : []),
    {
      name: "1 a 2 decisões por turno (doc 09)",
      value: `${perYear.toFixed(2)} (${r.meanChoices.toFixed(1)} por partida)`,
      ok: within(perYear, 1, 2),
    },
  ];
  return checks;
}

export function formatReport(r: BatchReport): string {
  const lines = [
    `Partidas simuladas: ${r.runs} (jogador ${r.policy}, média de ${r.meanYears.toFixed(1)} anos e ${r.meanChoices.toFixed(1)} decisões)`,
    `Entraram na política: ${pct(r.enteredPolitics, r.runs)}`,
    `Cassados: ${pct(r.removed, r.runs)}`,
    "",
    ...table("Arquétipos:", r.archetypes, r.runs),
    "",
    ...table("Níveis de legado:", r.tiers, r.runs),
    "",
    ...table("Finais especiais:", r.endings, r.runs),
    "",
    ...table("Cargo mais alto:", r.reachedOffice, r.runs),
    "",
    "Chegada ao Congresso por origem:",
    ...Object.entries(r.reachedCongress).map(
      ([o, v]) => `  ${o.padEnd(28)} ${pct(v.reached, v.runs)} (${v.reached}/${v.runs})`,
    ),
    "",
    `Eventos que nunca dispararam (${r.neverFired.length}): ${r.neverFired.join(", ") || "-"}`,
    `Eventos abaixo de 5% das partidas (${r.lowFired.length}): ${r.lowFired.join(", ") || "-"}`,
    "",
    "Metas de balanceamento:",
    ...balanceTargets(r).map((t) => `  [${t.ok ? "ok" : "!!"}] ${t.name}: ${t.value}`),
  ];
  return lines.join("\n");
}
