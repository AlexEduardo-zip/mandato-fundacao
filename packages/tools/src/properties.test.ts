import { loadRawContent, toCatalog } from "@mandato/content";
import {
  ATTR_IDS,
  RESOURCE_IDS,
  WORLD_KEYS,
  defaultConfig,
  parseSave,
  replay,
  serializeSave,
  type GameState,
} from "@mandato/engine";
import { describe, expect, it } from "vitest";
import { simulateRun } from "./simulate.js";

const catalog = (() => {
  const raw = loadRawContent();
  return toCatalog(raw.anchors, raw.events);
})();
const RUNS = 120;

const inRange = (v: number) => Number.isFinite(v) && v >= 0 && v <= 100;

/** Readable list of the game invariants the state breaks (empty when valid). */
function invariantErrors(state: GameState, startAgeGap: number): string[] {
  const { player, world } = state;
  const errors: string[] = [];
  const check = (ok: boolean, what: string) => {
    if (!ok) errors.push(what);
  };
  for (const a of ATTR_IDS) check(inRange(player.attributes[a]), `attribute ${a}`);
  for (const r of RESOURCE_IDS) check(inRange(player.resources[r]), `resource ${r}`);
  for (const k of WORLD_KEYS) check(inRange(world[k]), `world ${k}`);
  check(inRange(player.civil.prestige), "prestige");
  check(inRange(player.civil.network), "network");
  check(inRange(player.hidden.scandalRisk), "scandalRisk");
  check(Number.isInteger(player.year) && Number.isInteger(player.age), "integer year and age");
  check(player.year - player.age === startAgeGap, "age and year advance together");
  check(Number.isInteger(state.rng) && state.rng >= 0, "rng state");

  if (player.office === null) {
    check(player.career.termStartYear === null, "no office, no mandate");
    check(player.career.parallel.length === 0, "no office, no parallel office");
  } else {
    const cfg = defaultConfig.offices[player.office];
    check(cfg !== undefined, `known office ${player.office}`);
    check(player.career.highestRank >= (cfg?.rank ?? 0), "highest rank covers the office");
    check(player.career.termStartYear !== null, "office has a mandate");
    check(player.phase === "politica", "office only in politics");
  }
  if (player.phase === "politica") check(player.civil.entryDoor !== null, "entered by a door");
  if (player.phase === "civil") {
    check(player.office === null, "civil without office");
    check(player.career.highestRank === 0, "civil without rank");
  }
  for (const v of Object.values(player.tags)) check(Number.isFinite(v), "finite tags");
  for (const s of player.scheduled) check(s.dueYear >= player.year, "scheduled in the future");
  if (state.ended) check(state.pending.length === 0, "ended without pending decisions");
  return errors;
}

describe(`property tests over ${RUNS} random runs`, () => {
  it("keeps every state valid after every decision", () => {
    for (let i = 0; i < RUNS; i++) {
      let gap: number | undefined;
      const broken: string[] = [];
      simulateRun(`prop-${i}`, catalog, {
        onState: (state) => {
          gap ??= state.player.year - state.player.age;
          const errors = invariantErrors(state, gap);
          if (errors.length > 0) broken.push(`${state.player.year}: ${errors.join(", ")}`);
        },
      });
      expect(broken, `prop-${i}`).toEqual([]);
    }
  });

  it("is deterministic: the same seed gives the identical run", () => {
    for (let i = 0; i < 20; i++) {
      const a = simulateRun(`det-${i}`, catalog);
      const b = simulateRun(`det-${i}`, catalog);
      expect(b.state).toEqual(a.state);
      expect(b.save).toEqual(a.save);
    }
  });

  it("replays from the save to the same final state, through JSON", () => {
    for (let i = 0; i < 40; i++) {
      const run = simulateRun(`rep-${i}`, catalog);
      const loaded = parseSave(serializeSave(run.save));
      expect(replay(loaded, catalog, "sim").state, run.seed).toEqual(run.state);
    }
  });

  it("every run ends within the era limits and has a coherent verdict", () => {
    for (let i = 0; i < RUNS; i++) {
      const run = simulateRun(`end-${i}`, catalog);
      expect(run.ended, run.seed).not.toBeNull();
      expect(run.state.player.year).toBeLessThanOrEqual(defaultConfig.eraEndYear + 1);
      expect(run.state.player.age).toBeLessThanOrEqual(defaultConfig.lifeEnd.retireForcedAge);
      const v = run.verdict;
      expect(v.legacyTier).toBeGreaterThanOrEqual(1);
      expect(v.legacyTier).toBeLessThanOrEqual(5);
      for (const d of Object.values(v.dimensions)) expect(inRange(d)).toBe(true);
      if (run.state.ended === "vida_civil") expect(v.ending).toBe("vida_civil");
      if (run.state.ended === "cassado") expect(v.ending).toBe("cassado");
    }
  });

  it("different seeds explore different runs", () => {
    const rngs = new Set(
      Array.from({ length: 30 }, (_, i) => simulateRun(`div-${i}`, catalog).state.rng),
    );
    expect(rngs.size).toBeGreaterThan(20);
  });
});
