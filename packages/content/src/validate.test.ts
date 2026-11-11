import {
  ARCHETYPES,
  ENDINGS,
  createGameState,
  defaultConfig,
  evaluate,
  startTurn,
} from "@mandato/engine";
import { describe, expect, it } from "vitest";
import { loadRawContent } from "./load.js";
import {
  toCatalog,
  toOriginConfigs,
  toTexts,
  validateContent,
  type RawContent,
} from "./validate.js";

const real = () => loadRawContent();
const strict = { expectedAnchors: 17, expectedOrigins: 6 };

type Json = Record<string, unknown>;
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

function withAnchors(mutate: (anchors: Json[]) => void): RawContent {
  const raw = clone(real());
  mutate(raw.anchors as Json[]);
  return raw;
}

describe("real content", () => {
  it("passes validation with 17 anchors, 6 origins and the fictional parties", () => {
    const { errors, counts } = validateContent(real(), strict);
    expect(errors).toEqual([]);
    expect(counts).toEqual({ anchors: 17, events: 95, origins: 6, parties: 6, blocs: 3 });
  });

  it("keeps every item as a draft", () => {
    const raw = real();
    const statuses: string[] = [];
    const walk = (v: unknown) => {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === "object") {
        for (const [k, x] of Object.entries(v)) {
          if (k === "status") statuses.push(String(x));
          else walk(x);
        }
      }
    };
    walk(raw);
    expect(statuses.length).toBeGreaterThanOrEqual(17 + 6 + 6 + 3);
    expect(new Set(statuses)).toEqual(new Set(["rascunho"]));
  });

  it("covers the anchors of doc 04, one per year, each with date and source", () => {
    const anchors = real().anchors as { anchorYear: number; date: string; sources: unknown[] }[];
    expect(anchors.map((a) => a.anchorYear)).toEqual([
      1988, 1989, 1990, 1992, 1994, 1997, 1999, 2002, 2005, 2008, 2013, 2014, 2016, 2018, 2020,
      2022, 2023,
    ]);
    for (const a of anchors) {
      expect(a.date.startsWith(String(a.anchorYear))).toBe(true);
      expect(a.sources.length).toBeGreaterThan(0);
    }
  });

  it("uses the six fictional parties of doc 09", () => {
    const { parties } = real().parties as { parties: { acronym: string }[] };
    expect(parties.map((p) => p.acronym).sort()).toEqual(["APN", "CF", "FC", "MTT", "PDP", "POM"]);
  });

  it("origins in data match the engine defaults", () => {
    expect(toOriginConfigs(real().origins)).toEqual(defaultConfig.origins);
  });

  it("anchors become engine events that move the world in their year", () => {
    const catalog = toCatalog(real().anchors);
    expect(catalog.events).toHaveLength(17);
    expect(catalog.events[0]).not.toHaveProperty("status");
    const base = createGameState({
      seed: "s",
      originId: "ori_professor",
      party: "pdp",
      age: 30,
      year: 1990,
    });
    const after = startTurn(base, { events: catalog.events.filter((e) => e.anchorYear === 1990) });
    expect(after.world.economy).toBeLessThan(base.world.economy);
    expect(after.world.mood).toBeLessThan(base.world.mood);
  });
});

describe("civil events (E2-5)", () => {
  type Ev = { id: string; when: { all?: { origin?: string }[] }; tags: string[] };
  const events = () => (real().events as Ev[]).filter((e) => e.tags.includes("civil"));
  const originOf = (e: Ev) => e.when.all?.find((c) => c.origin)?.origin;

  it("has 10 generic events and 3 exclusive ones for each of the 6 origins", () => {
    const generic = events().filter((e) => !originOf(e));
    expect(generic).toHaveLength(10);
    const byOrigin = new Map<string, number>();
    for (const e of events()) {
      const o = originOf(e);
      if (o) byOrigin.set(o, (byOrigin.get(o) ?? 0) + 1);
    }
    expect([...byOrigin.keys()].sort()).toEqual(Object.keys(defaultConfig.origins).sort());
    for (const n of byOrigin.values()) expect(n).toBe(3);
  });

  it("every door has at least one event that can open it", () => {
    const tags = new Set(JSON.stringify(real().events).match(/"addTag": ?"[a-z_]+"/g));
    for (const t of ["entity_leader", "invite_post", "strong_ally", "crisis_call"]) {
      expect(
        [...tags].some((x) => x.includes(t)),
        t,
      ).toBe(true);
    }
  });

  it("rejects an event that schedules an unknown consequence or breaks the limits", () => {
    const raw = clone(real());
    const first = (raw.events as Json[])[0] as {
      choices: { outcomes: { effects: unknown[] }[] }[];
    };
    first.choices[0]!.outcomes[0]!.effects.push({
      schedule: { eventId: "ev_nao_existe", delayYears: 1 },
    });
    first.choices[0]!.outcomes[0]!.effects.push({ add: "money", value: 40 });
    const text = validateContent(raw, strict).errors.join();
    expect(text).toContain("schedules unknown event");
    expect(text).toContain("exceeds");
  });
});

describe("career events of formation and rise (E2-6)", () => {
  type Ev = {
    id: string;
    tags: string[];
    when?: unknown;
    scheduledOnly?: boolean;
  };
  const career = () =>
    (real().events as Ev[]).filter(
      (e) => e.tags.includes("formacao") || e.tags.includes("ascensao"),
    );

  it("has at least 20 events, all for the political phase", () => {
    expect(career().length).toBeGreaterThanOrEqual(20);
    for (const e of career()) {
      expect(e.tags, e.id).toContain("carreira");
      expect(JSON.stringify(e.when), e.id).toContain('"phase":"politica"');
    }
  });

  it("every scheduled-only consequence is scheduled by some other event", () => {
    const text = JSON.stringify(real().events);
    for (const e of career().filter((x) => x.scheduledOnly)) {
      expect(text, e.id).toContain(`"eventId":"${e.id}"`);
    }
  });

  it("feeds the style, legacy and fidelity tags used by the final evaluation", () => {
    const text = JSON.stringify(career());
    const tags = [
      ...Object.keys(defaultConfig.evaluation.styleTags),
      "legacy_law",
      "legacy_work",
      "origin_loyal",
      "origin_betrayal",
      "promessa_categoria",
      "promessa_cumprida",
    ];
    for (const t of tags) expect(text, t).toContain(`"addTag":"${t}"`);
  });
});

describe("career events of peak and crisis (E2-7)", () => {
  type Ev = { id: string; tags: string[]; when?: unknown };
  const crisis = () =>
    (real().events as Ev[]).filter(
      (e) => e.tags.includes("carreira") && (e.tags.includes("auge") || e.tags.includes("crise")),
    );

  it("has at least 20 events, all for the political phase", () => {
    expect(crisis().length).toBeGreaterThanOrEqual(20);
    for (const e of crisis()) expect(JSON.stringify(e.when), e.id).toContain('"phase":"politica"');
  });

  it("opens a scandal event when the hidden risk is above 60 (doc 09)", () => {
    const threshold = defaultConfig.election.scandalRiskThreshold;
    const gated = crisis().filter((e) =>
      JSON.stringify(e.when).includes(`"attr":"scandalRisk","op":">=","value":${threshold + 1}`),
    );
    expect(gated.length).toBeGreaterThan(0);
  });

  it("can start and clear an active scandal and mark a negative legacy", () => {
    const text = JSON.stringify(crisis());
    for (const t of [defaultConfig.election.scandalTag, "legacy_scandal", "legacy_failure"]) {
      expect(text, t).toContain(`"addTag":"${t}"`);
    }
    expect(text).toContain(`"removeTag":"${defaultConfig.election.scandalTag}"`);
  });
});

describe("career events of legacy, succession and rehabilitation (E2-8)", () => {
  type Ev = { id: string; tags: string[]; when?: unknown };
  const stages = ["legado", "sucessao", "reabilitacao"];
  const late = () =>
    (real().events as Ev[]).filter(
      (e) => e.tags.includes("carreira") && stages.some((s) => e.tags.includes(s)),
    );

  it("has at least 20 events covering the three themes, all for the political phase", () => {
    expect(late().length).toBeGreaterThanOrEqual(20);
    for (const s of stages)
      expect(
        late().some((e) => e.tags.includes(s)),
        s,
      ).toBe(true);
    for (const e of late()) expect(JSON.stringify(e.when), e.id).toContain('"phase":"politica"');
  });

  it("rehabilitation can undo a scandal or a betrayal", () => {
    const text = JSON.stringify(late().filter((e) => e.tags.includes("reabilitacao")));
    expect(text).toContain('"addTag":"legacy_scandal","value":-1');
    expect(text).toContain('"addTag":"origin_betrayal","value":-1');
    expect(text).toContain(`"removeTag":"${defaultConfig.election.scandalTag}"`);
  });
});

describe("verdict texts (E2-9)", () => {
  it("covers every archetype, tier and special ending with a long description", () => {
    const texts = toTexts(real().texts);
    for (const a of ARCHETYPES) expect(texts.archetypes[a]?.description, a).toBeTruthy();
    for (const e of ENDINGS) expect(texts.endings[e]?.description, e).toBeTruthy();
    expect(texts.tiers).toEqual(defaultConfig.texts.tiers);
    expect(texts.tierSummaries).toHaveLength(5);
  });

  it("reaches the final verdict through the engine config", () => {
    const config = { ...defaultConfig, texts: toTexts(real().texts) };
    const state = createGameState({
      seed: "texts",
      originId: "ori_professor",
      party: "par_pdp",
      age: 30,
    });
    const verdict = evaluate(state, config);
    expect(verdict.archetypeDescription).toBe(
      config.texts.archetypes[verdict.archetype]?.description,
    );
    expect(verdict.legacySummary).toBe(config.texts.tierSummaries[verdict.legacyTier - 1]);
    expect(verdict.endingDescription).toBe(config.texts.endings.vida_civil?.description);
  });

  it("rejects a missing archetype, a renamed label or a description out of range", () => {
    const raw = clone(real());
    const t = raw.texts as {
      archetypes: Record<string, { label: string; description: string }>;
    };
    delete t.archetypes.estadista;
    t.archetypes.reformador!.label = "Reformista";
    t.archetypes.populista!.description = "Curto demais.";
    const text = validateContent(raw, strict).errors.join();
    expect(text).toContain("missing archetype estadista");
    expect(text).toContain("differs from doc 09");
    expect(text).toContain("description has 2 words");
  });
});

describe("pressure from the press and powerful interests (E5-1)", () => {
  type Ev = { id: string; tags: string[]; when?: unknown };
  const pressure = () =>
    (real().events as Ev[]).filter(
      (e) => e.tags.includes("carreira") && e.tags.includes("pressao"),
    );
  const text = () => JSON.stringify(real().events);

  it("has events driven by hostile media, adversaries and powerful sectors", () => {
    expect(pressure().length).toBeGreaterThanOrEqual(6);
    for (const tag of ["pressao_midia", "pressao_poder", "dossie"]) {
      expect(
        pressure().some((e) => e.tags.includes(tag)),
        tag,
      ).toBe(true);
    }
    for (const e of pressure()) expect(JSON.stringify(e.when), e.id).toContain('"office"');
  });

  it("choices that cross interests make enemies, and some choices can end the feud", () => {
    for (const tag of defaultConfig.drift.exposure.enemyTags) {
      expect(text(), tag).toContain(`"addTag":"${tag}"`);
      expect(text(), tag).toContain(`"addTag":"${tag}","value":-1`);
    }
  });

  it("campaign events only happen in an election year", () => {
    const events = real().events as { id: string; when: unknown }[];
    for (const id of ["ev_car_debate_tv", "ev_car_deepfake"]) {
      expect(JSON.stringify(events.find((e) => e.id === id)?.when), id).toContain(
        '"electionYear":true',
      );
    }
  });
});

describe("goal 6 counts", () => {
  it("requires 28 civil and 60 career events", () => {
    const options = { ...strict, minCivilEvents: 28, minCareerEvents: 60 };
    expect(validateContent(real(), options).errors).toEqual([]);
    const raw = clone(real());
    raw.events = (raw.events as { tags: string[] }[]).filter((e) => !e.tags.includes("civil"));
    expect(validateContent(raw, options).errors.join()).toContain("tagged civil");
  });
});

describe("validator rejects bad content", () => {
  const errorsOf = (raw: RawContent, options = strict) => validateContent(raw, options).errors;

  it("wrong shape, with the file and the path in the message", () => {
    const errors = errorsOf(withAnchors((a) => delete a[0]!.title));
    expect(errors.some((e) => e.startsWith("anchors.json: 0.title"))).toBe(true);
    const bad = withAnchors((a) => (a[0]!.worldEffects = [{ addWorld: "weather", value: 1 }]));
    expect(errorsOf(bad).length).toBeGreaterThan(0);
  });

  it("unknown keys and invalid ids", () => {
    expect(errorsOf(withAnchors((a) => (a[0]!.extra = 1))).length).toBeGreaterThan(0);
    expect(errorsOf(withAnchors((a) => (a[0]!.id = "Anchor 1"))).length).toBeGreaterThan(0);
  });

  it("missing sources, date or year out of the era", () => {
    expect(errorsOf(withAnchors((a) => (a[1]!.sources = []))).join()).toContain("source");
    expect(errorsOf(withAnchors((a) => delete a[1]!.date)).join()).toContain("date is required");
    expect(errorsOf(withAnchors((a) => (a[1]!.date = "1990-01-01"))).join()).toContain(
      "does not match",
    );
    expect(errorsOf(withAnchors((a) => (a[1]!.anchorYear = 1970))).join()).toContain(
      "outside the era",
    );
  });

  it("duplicate ids and years", () => {
    const dup = withAnchors((a) => {
      a[1]!.id = a[0]!.id;
      a[1]!.anchorYear = a[0]!.anchorYear;
    });
    const text = errorsOf(dup).join("\n");
    expect(text).toContain("duplicate id");
    expect(text).toContain("more than one anchor");
  });

  it("text length outside 40-90 words", () => {
    expect(errorsOf(withAnchors((a) => (a[0]!.text = "Curto demais."))).join()).toContain("words");
    expect(errorsOf(withAnchors((a) => (a[0]!.text = "palavra ".repeat(120)))).join()).toContain(
      "words",
    );
  });

  it("world effects that are missing, oversized or of the wrong kind", () => {
    expect(errorsOf(withAnchors((a) => (a[0]!.worldEffects = []))).join()).toContain("required");
    expect(
      errorsOf(
        withAnchors((a) => (a[0]!.worldEffects = [{ addWorld: "economy", value: 40 }])),
      ).join(),
    ).toContain("exceeds");
    expect(
      errorsOf(withAnchors((a) => (a[0]!.worldEffects = [{ add: "money", value: 5 }]))).join(),
    ).toContain("addWorld");
  });

  it("anything beyond draft before human review", () => {
    const text = errorsOf(withAnchors((a) => (a[0]!.status = "aprovado"))).join();
    expect(text).toContain("rascunho");
    expect(
      validateContent(
        withAnchors((a) => (a[0]!.status = "aprovado")),
        { ...strict, requireDraft: false },
      ).errors,
    ).toEqual([]);
  });

  it("real parties and public figures", () => {
    const party = withAnchors((a) => (a[0]!.text = `${String(a[0]!.text)} O PSDB comemora.`));
    expect(errorsOf(party).join()).toContain("PSDB");
    const person = withAnchors((a) => (a[0]!.title = "Discurso de Lula"));
    expect(errorsOf(person).join()).toContain("Lula");
    expect(errorsOf(real())).toEqual([]);
  });

  it("wrong counts", () => {
    expect(errorsOf(withAnchors((a) => a.pop())).join()).toContain("expected 17");
  });

  it("conversion multipliers outside 0.6-1.2", () => {
    const raw = clone(real());
    (raw.origins as Json[])[2]!.conversion = { toBase: 2, toCapital: 1, toMoney: 1 };
    expect(errorsOf(raw).join()).toContain("conversion.toBase");
  });

  it("origin and party consistency", () => {
    const raw = clone(real());
    const origins = raw.origins as Json[];
    origins[0]!.ageRange = [40, 25];
    origins[1]!.naturalDoors = ["janela"];
    const parties = (raw.parties as { parties: Json[] }).parties;
    parties[0]!.blocId = "blk_inexistente";
    parties[1]!.acronym = parties[0]!.acronym;
    const text = errorsOf(raw).join("\n");
    expect(text).toContain("ageRange is inverted");
    expect(text).toContain("unknown door");
    expect(text).toContain("unknown bloc");
    expect(text).toContain("duplicate acronym");
  });
});
