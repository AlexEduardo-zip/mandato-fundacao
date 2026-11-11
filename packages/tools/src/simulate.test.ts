import { loadRawContent, toCatalog } from "@mandato/content";
import { describe, expect, it } from "vitest";
import { balanceTargets, formatReport, simulateBatch, simulateRun } from "./simulate.js";

const catalog = (() => {
  const raw = loadRawContent();
  return toCatalog(raw.anchors, raw.events);
})();

describe("simulateRun", () => {
  it("is deterministic per seed", () => {
    expect(simulateRun("a", catalog)).toEqual(simulateRun("a", catalog));
  });

  it("always reaches an ending with a verdict", () => {
    for (let i = 0; i < 30; i++) {
      const run = simulateRun(`end-${i}`, catalog);
      expect(run.ended, run.seed).not.toBeNull();
      expect(run.verdict.total).toBeGreaterThanOrEqual(0);
      expect(run.verdict.total).toBeLessThanOrEqual(100);
    }
  });
});

describe("simulateBatch", () => {
  const report = simulateBatch(60, "batch", catalog);

  it("is deterministic", () => {
    expect(simulateBatch(60, "batch", catalog)).toEqual(report);
  });

  it("accounts for every run in each distribution", () => {
    const sum = (m: Record<string, number>) => Object.values(m).reduce((a, b) => a + b, 0);
    expect(report.runs).toBe(60);
    expect(sum(report.archetypes)).toBe(60);
    expect(sum(report.tiers)).toBe(60);
    expect(Object.values(report.reachedCongress).reduce((a, v) => a + v.runs, 0)).toBe(60);
  });

  it("lists events that never fired", () => {
    const withDead = {
      events: [
        ...catalog.events,
        {
          id: "ev_dead",
          kind: "career" as const,
          title: "x",
          text: "x",
          when: { yearBetween: [3000, 3001] as [number, number] },
        },
      ],
    };
    const r = simulateBatch(20, "dead", withDead);
    expect(r.neverFired).toContain("ev_dead");
    expect(r.neverFired).not.toContain("ev_anchor_1990_plano_bloqueio");
  });

  it("formats a readable report", () => {
    const text = formatReport(report);
    expect(text).toContain("Partidas simuladas: 60");
    expect(text).toContain("Arquétipos:");
    expect(text).toContain("Chegada ao Congresso por origem:");
    expect(text).toContain("Eventos que nunca dispararam");
  });
});

describe("balance (E5-1)", () => {
  const random = simulateBatch(600, "bal-test", catalog);
  const competent = simulateBatch(300, "bal-test", catalog, { policy: "competent" });
  const share = (n: number | undefined, of: number) => (100 * (n ?? 0)) / of;

  it("keeps the random player inside loose bands around the backlog goals", () => {
    expect(share(random.enteredPolitics, 600)).toBeGreaterThan(80);
    expect(share(random.enteredPolitics, 600)).toBeLessThan(98);
    expect(share(random.fell, 600)).toBeGreaterThan(5);
    expect(share(random.fell, 600)).toBeLessThan(30);
    expect(share(random.reachedOffice.presidente, 600)).toBeLessThan(6);
    const top = Math.max(...Object.values(random.archetypes));
    expect(share(top, 600)).toBeLessThan(40);
  });

  it("a competent player does much better than a random one, without a guaranteed win", () => {
    const random_ = share(random.reachedOffice.presidente, 600);
    const skilled = share(competent.reachedOffice.presidente, 300);
    expect(skilled).toBeGreaterThan(random_ * 5);
    expect(skilled).toBeLessThan(95);
  });

  it("reports a pass or fail for every goal", () => {
    const targets = balanceTargets(random);
    expect(targets.length).toBeGreaterThanOrEqual(6);
    for (const t of targets) expect(typeof t.ok).toBe("boolean");
    expect(formatReport(random)).toContain("Metas de balanceamento");
  });

  it("counts decisions per run and stays deterministic", () => {
    expect(random.meanChoices).toBeGreaterThan(10);
    const again = simulateBatch(50, "det", catalog, { policy: "competent" });
    expect(simulateBatch(50, "det", catalog, { policy: "competent" })).toEqual(again);
  });
});
