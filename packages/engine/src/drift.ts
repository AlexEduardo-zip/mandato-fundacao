import { defaultConfig, type EngineConfig } from "./config.js";
import { RESOURCE_IDS, WORLD_KEYS, type GameState } from "./types.js";

const clamp = (v: number, config: EngineConfig) =>
  Math.min(config.statMax, Math.max(config.statMin, v));

/** Hostile attention for the year: what the press and powerful enemies add to the scandal risk. */
export function exposureOf(state: GameState, config: EngineConfig = defaultConfig): number {
  const { office, tags } = state.player;
  const { exposure } = config.drift;
  if (office === null) return 0;
  const rank = config.offices[office]?.rank ?? 0;
  const press =
    Math.max(0, state.world.mediaPressure - exposure.mediaPressure.above) *
    exposure.mediaPressure.coef;
  const enemies = Math.min(
    exposure.maxEnemies,
    exposure.enemyTags.reduce((acc, t) => acc + (tags[t] ?? 0), 0),
  );
  return exposure.perRank * rank + press + exposure.perEnemy * enemies;
}

/**
 * Year-end drift (deterministic): politicians are watched, the dust settles, offices pay a
 * little, and the world leans back toward its starting values.
 */
export function applyYearlyDrift(
  state: GameState,
  config: EngineConfig = defaultConfig,
): GameState {
  if (state.ended) return state;
  const { player } = state;
  const { drift } = config;

  let next = state;
  if (player.phase === "politica") {
    const risk = clamp(
      player.hidden.scandalRisk + exposureOf(state, config) - drift.scandalDecay,
      config,
    );
    next = { ...next, player: { ...next.player, hidden: { ...player.hidden, scandalRisk: risk } } };
  }
  if (player.phase === "politica") {
    const held = player.office !== null;
    const resources = { ...next.player.resources };
    for (const id of RESOURCE_IDS) {
      const gain = held ? (drift.officeYield[id as keyof typeof drift.officeYield] ?? 0) : 0;
      resources[id] = clamp(resources[id] + gain, config);
    }
    next = { ...next, player: { ...next.player, resources } };
  }
  const { everyYears, amount } = drift.enemyFade;
  if (player.phase === "politica" && player.year % everyYears === 0) {
    const tags = { ...next.player.tags };
    for (const tag of drift.exposure.enemyTags) {
      if (tags[tag] === undefined) continue;
      const left = tags[tag] - amount;
      if (left > 0) tags[tag] = left;
      else delete tags[tag];
    }
    next = { ...next, player: { ...next.player, tags } };
  }
  const world = { ...next.world };
  for (const key of WORLD_KEYS) {
    const home = config.initialWorld[key];
    const gap = home - world[key];
    world[key] = world[key] + Math.sign(gap) * Math.min(Math.abs(gap), drift.worldRegression);
  }
  return { ...next, world };
}
