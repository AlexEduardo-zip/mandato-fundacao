import { describe, expect, it } from "vitest";
import { stand } from "./career.js";
import { checkRemoval } from "./lifeend.js";
import { defaultConfig } from "./config.js";
import { evaluateCondition } from "./conditions.js";
import { applyYearlyDrift, exposureOf } from "./drift.js";
import { makeState } from "./test-utils.js";
import { endTurn, startTurn } from "./turn.js";

const holder = (over: Parameters<typeof makeState>[0] = {}) => {
  const s = makeState({ year: 2000, office: "deputado", ...over });
  return { ...s, player: { ...s.player, career: { ...s.player.career, termStartYear: 1998 } } };
};

describe("hostile exposure and yearly drift", () => {
  it("nobody is watched without an office", () => {
    expect(exposureOf(makeState({ office: null }))).toBe(0);
  });

  it("grows with the rank of the office", () => {
    const low = exposureOf(holder({ office: "vereador" }));
    const high = exposureOf(holder({ office: "presidente" }));
    expect(high).toBeGreaterThan(low);
  });

  it("an aggressive press and powerful enemies raise the scandal risk each year", () => {
    const calm = holder();
    const hostile = {
      ...calm,
      world: { ...calm.world, mediaPressure: 90 },
      player: { ...calm.player, tags: { enemy_power: 2, enemy_media: 1 } },
    };
    expect(exposureOf(hostile)).toBeGreaterThan(exposureOf(calm));
    expect(applyYearlyDrift(hostile).player.hidden.scandalRisk).toBeGreaterThan(
      applyYearlyDrift(calm).player.hidden.scandalRisk,
    );
  });

  it("the count of enemies is capped", () => {
    const s = holder();
    const many = { ...s, player: { ...s.player, tags: { enemy_power: 50 } } };
    const capped = {
      ...s,
      player: { ...s.player, tags: { enemy_power: defaultConfig.drift.exposure.maxEnemies } },
    };
    expect(exposureOf(many)).toBe(exposureOf(capped));
  });

  it("the dust settles: a politician without an office loses scandal risk each year", () => {
    const s = makeState({ office: null });
    const risky = {
      ...s,
      player: { ...s.player, hidden: { ...s.player.hidden, scandalRisk: 50 } },
    };
    expect(applyYearlyDrift(risky).player.hidden.scandalRisk).toBe(
      50 - defaultConfig.drift.scandalDecay,
    );
  });

  it("grudges fade with time, in the configured years only", () => {
    const { everyYears, amount } = defaultConfig.drift.enemyFade;
    const base = holder({ year: everyYears * 500 });
    const withEnemies = (year: number) => ({
      ...base,
      player: { ...base.player, year, tags: { enemy_power: 2, enemy_media: 1 } },
    });
    const fading = applyYearlyDrift(withEnemies(everyYears * 500)).player.tags;
    expect(fading.enemy_power).toBe(2 - amount);
    expect(fading.enemy_media).toBeUndefined();
    const other = applyYearlyDrift(withEnemies(everyYears * 500 + 1)).player.tags;
    expect(other).toEqual({ enemy_power: 2, enemy_media: 1 });
  });

  it("the risk never leaves 0..100 and the dust settles for the clean", () => {
    const clean = makeState({ office: null });
    expect(applyYearlyDrift(clean).player.hidden.scandalRisk).toBe(0);
    const s = holder();
    const maxed = {
      ...s,
      player: { ...s.player, hidden: { ...s.player.hidden, scandalRisk: 100 } },
    };
    expect(applyYearlyDrift(maxed).player.hidden.scandalRisk).toBeLessThanOrEqual(100);
  });

  it("offices pay a little and the world leans back to its start", () => {
    const s = holder();
    const bent = { ...s, world: { ...s.world, economy: 80, mood: 20 } };
    const next = applyYearlyDrift(bent);
    expect(next.player.resources.capital).toBe(
      s.player.resources.capital + defaultConfig.drift.officeYield.capital,
    );
    expect(next.world.economy).toBe(80 - defaultConfig.drift.worldRegression);
    expect(next.world.mood).toBe(20 + defaultConfig.drift.worldRegression);
    expect(applyYearlyDrift(makeState({ office: null })).player.resources.capital).toBe(
      makeState().player.resources.capital,
    );
  });

  it("runs when the year closes", () => {
    const s = startTurn(holder(), { events: [] });
    expect(endTurn(s).world.economy).toBe(s.world.economy);
    const bent = { ...s, world: { ...s.world, economy: 90 } };
    expect(endTurn(bent).world.economy).toBe(90 - defaultConfig.drift.worldRegression);
  });
});

describe("election cost", () => {
  it("a race spends money and capital, never below zero", () => {
    const rich = makeState({
      year: 1988,
      resources: { money: 50, capital: 50, base: 50, media: 50 },
    });
    const { state } = stand(rich, "vereador");
    expect(state.player.resources.money).toBe(50 - defaultConfig.election.cost.money);
    expect(state.player.resources.capital).toBe(50 - defaultConfig.election.cost.capital);
    const poor = makeState({ year: 1988, resources: { money: 0, capital: 0, base: 0, media: 0 } });
    expect(stand(poor, "vereador").state.player.resources.money).toBe(0);
  });
});

describe("removal clears the mandate", () => {
  it("a removed officeholder keeps no mandate or parallel office", () => {
    const s = holder({ year: 2000 });
    const risky = {
      ...s,
      world: { ...s.world, oversight: 100 },
      player: { ...s.player, hidden: { ...s.player.hidden, scandalRisk: 100 } },
    };
    const removed = checkRemoval(risky);
    expect(removed.ended).toBe("cassado");
    expect(removed.player.career.termStartYear).toBeNull();
    expect(removed.player.career.parallel).toEqual([]);
  });
});

describe("electionYear condition", () => {
  it("holds in an election year of an office the player can run for, never in other years", () => {
    const cond = { electionYear: true } as const;
    const ctx = (office: string, year: number) => {
      const s = makeState({ office, year });
      const rank = defaultConfig.offices[office]?.rank ?? 0;
      return {
        player: { ...s.player, career: { ...s.player.career, highestRank: rank } },
        world: s.world,
      };
    };
    expect(evaluateCondition(cond, ctx("deputado", 1994))).toBe(true);
    expect(evaluateCondition(cond, ctx("prefeito", 1992))).toBe(true);
    expect(evaluateCondition(cond, ctx("deputado", 1993))).toBe(false);
    expect(evaluateCondition(cond, ctx("prefeito", 1993))).toBe(false);
  });

  it("counts the elections of offices the player can climb to", () => {
    const s = makeState({ office: "prefeito", year: 1994 });
    const mayor = {
      player: { ...s.player, career: { ...s.player.career, highestRank: 2 } },
      world: s.world,
    };
    expect(evaluateCondition({ electionYear: true }, mayor)).toBe(true);
    expect(
      evaluateCondition(
        { electionYear: true },
        { ...mayor, player: { ...mayor.player, year: 1993 } },
      ),
    ).toBe(false);
  });

  it("uses the config it is given", () => {
    const s = makeState({ office: null, year: 1990 });
    const ctx = { player: s.player, world: s.world };
    expect(evaluateCondition({ electionYear: true }, ctx)).toBe(true);
    const onlyMayor = {
      ...defaultConfig,
      career: { ...defaultConfig.career, entryOffices: ["prefeito"] },
    };
    expect(evaluateCondition({ electionYear: true }, ctx, onlyMayor)).toBe(false);
  });
});
