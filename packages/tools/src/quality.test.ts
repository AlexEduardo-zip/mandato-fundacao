import { loadRawContent, toCatalog } from "@mandato/content";
import { defaultConfig } from "@mandato/engine";
import { describe, expect, it } from "vitest";
import { buildQualityReport, formatQuality, qualityProblems } from "./quality.js";
import { simulateBatch } from "./simulate.js";

const raw = loadRawContent();
const catalog = toCatalog(raw.anchors, raw.events);
const words = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`).join(" ");

const event = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  kind: "career",
  title: id,
  text: words(50),
  status: "rascunho",
  tags: ["carreira", "crise"],
  choices: [
    { id: "a", label: "A", outcomes: [{ chance: 1, text: "ok", effects: [] }] },
    { id: "b", label: "B", outcomes: [{ chance: 1, text: "ok", effects: [] }] },
  ],
  ...over,
});

function reportOf(events: unknown[]) {
  const cat = { events: events as never };
  return buildQualityReport({ anchors: [], events }, cat, defaultConfig);
}

describe("content quality report (E5-7)", () => {
  it("the real content has no quality problems", () => {
    const batch = simulateBatch(300, "q-test", catalog);
    const report = buildQualityReport(raw, catalog, defaultConfig, batch);
    expect(qualityProblems(report)).toEqual([]);
    expect(report.counts.anchors).toBeGreaterThanOrEqual(17);
    expect(report.counts.civil).toBeGreaterThanOrEqual(28);
    expect(report.coverage?.over20).toBeGreaterThan(0);
    expect(formatQuality(report)).toContain("Sem problemas.");
  }, 60_000);

  it("flags text outside 40-90 words, a single choice and repeated labels", () => {
    const r = reportOf([
      event("ev_curto", { text: words(10) }),
      event("ev_longo", { text: words(120) }),
      event("ev_solo", { choices: [event("x").choices[0]] }),
      event("ev_igual", {
        choices: [
          { id: "a", label: "Mesmo", outcomes: [{ chance: 1, text: "t", effects: [] }] },
          { id: "b", label: "Mesmo", outcomes: [{ chance: 1, text: "t", effects: [] }] },
        ],
      }),
    ]);
    expect(r.textsOutOfRange.map((t) => t.id)).toEqual(["ev_curto", "ev_longo"]);
    expect(r.singleChoice).toEqual(["ev_solo"]);
    expect(r.repeatedLabels).toEqual(["ev_igual"]);
    const problems = qualityProblems(r).join("\n");
    for (const id of ["ev_curto", "ev_longo", "ev_solo", "ev_igual"])
      expect(problems).toContain(id);
  });

  it("finds orphan tags in both directions", () => {
    const writer = event("ev_a", {
      choices: [
        {
          id: "a",
          label: "A",
          outcomes: [
            {
              chance: 1,
              text: "t",
              effects: [{ addTag: "so_escrita" }, { addTag: "style_reformer" }],
            },
          ],
        },
        { id: "b", label: "B", outcomes: [{ chance: 1, text: "t", effects: [] }] },
      ],
    });
    const reader = event("ev_b", { when: { hasTag: "so_lida" } });
    const r = reportOf([writer, reader]);
    expect(r.tagsNeverRead).toContain("so_escrita");
    expect(r.tagsNeverRead).not.toContain("style_reformer");
    expect(r.tagsNeverAdded).toContain("so_lida");
    expect(qualityProblems(r).some((p) => p.includes("so_lida"))).toBe(true);
  });

  it("counts events by theme and never-fired events from the batch", () => {
    const events = [event("ev_x"), event("ev_y", { tags: ["carreira", "pressao"] })];
    const batch = {
      runs: 100,
      eventFiredRuns: { ev_x: 50 },
      neverFired: ["ev_y"],
      lowFired: [],
    } as never;
    const r = buildQualityReport(
      { anchors: [], events },
      { events: events as never },
      defaultConfig,
      batch,
    );
    expect(r.byTheme.crise).toBe(1);
    expect(r.byTheme.pressao).toBe(1);
    expect(r.coverage?.never).toEqual(["ev_y"]);
    expect(qualityProblems(r)).toContain("evento que nunca dispara: ev_y");
  });
});
