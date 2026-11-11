import type { Catalog, EngineConfig } from "@mandato/engine";
import type { BatchReport } from "./simulate.js";

const MIN_WORDS = 40;
const MAX_WORDS = 90;

export interface RawQualityInput {
  anchors: unknown;
  events: unknown;
}

interface Item {
  id: string;
  kind: "anchor" | "career";
  tags: string[];
  text: string;
  choices?: { id: string; label: string; outcomes: unknown[] }[];
}

export interface QualityReport {
  counts: { anchors: number; civil: number; career: number; scheduledOnly: number };
  /** Events and anchors per theme tag, to see thin spots. */
  byTheme: Record<string, number>;
  /** Text outside the 40-90 word pattern. */
  textsOutOfRange: { id: string; words: number }[];
  /** Playable events with fewer than two choices (no dilemma). */
  singleChoice: string[];
  /** Choices of one event with the same label. */
  repeatedLabels: string[];
  /** Tags created by events or the engine that no condition, door or evaluation ever reads. */
  tagsNeverRead: string[];
  /** Tags that a condition or the evaluation waits for but nothing ever creates. */
  tagsNeverAdded: string[];
  /** Fire rate buckets from a batch simulation, when one is given. */
  coverage?: { never: string[]; under5: string[]; from5to20: number; over20: number };
}

const THEMES = [
  "civil",
  "formacao",
  "ascensao",
  "auge",
  "crise",
  "legado",
  "sucessao",
  "reabilitacao",
  "pressao",
];

function* walk(value: unknown): Generator<Record<string, unknown>> {
  if (Array.isArray(value)) for (const v of value) yield* walk(v);
  else if (value && typeof value === "object") {
    yield value as Record<string, unknown>;
    for (const v of Object.values(value)) yield* walk(v);
  }
}

const wordCount = (text: string) => text.trim().split(/\s+/).length;

/** Tags the engine itself creates or reads, so content does not have to. */
function engineTags(config: EngineConfig) {
  const doorTags = Object.values(config.civil.doors).flatMap((d) => d.tags ?? []);
  const added = [
    ...doorTags,
    config.evaluation.tags.removed,
    config.evaluation.tags.retired,
    config.career.ineligibleTag,
    config.election.lossTag,
  ];
  const ev = config.evaluation;
  const read = [
    ...Object.keys(ev.styleTags),
    ...Object.keys(ev.legacyTagWeights),
    ev.fidelity.loyalTag,
    ev.fidelity.betrayalTag,
    ev.fidelity.promiseTag,
    ev.fidelity.keptTag,
    ev.tags.removed,
    ev.tags.retired,
    config.election.scandalTag,
    config.career.ineligibleTag,
    ...config.drift.exposure.enemyTags,
  ];
  for (const node of walk(config)) if (typeof node.hasTag === "string") read.push(node.hasTag);
  return { added: new Set(added), read: new Set(read) };
}

export function buildQualityReport(
  raw: RawQualityInput,
  catalog: Catalog,
  config: EngineConfig,
  batch?: BatchReport,
): QualityReport {
  const items = [...(raw.anchors as Item[]), ...(raw.events as Item[])];
  const events = raw.events as (Item & { scheduledOnly?: boolean })[];
  const civil = events.filter((e) => e.tags.includes("civil"));

  const byTheme: Record<string, number> = {};
  for (const theme of THEMES) {
    byTheme[theme] = items.filter((i) => i.tags.includes(theme)).length;
  }

  const textsOutOfRange = items
    .map((i) => ({ id: i.id, words: wordCount(i.text) }))
    .filter((t) => t.words < MIN_WORDS || t.words > MAX_WORDS);

  const playable = events.filter((e) => !e.scheduledOnly);
  const singleChoice = playable.filter((e) => (e.choices?.length ?? 0) < 2).map((e) => e.id);
  const repeatedLabels = events
    .filter((e) => {
      const labels = (e.choices ?? []).map((c) => c.label);
      return new Set(labels).size !== labels.length;
    })
    .map((e) => e.id);

  const engine = engineTags(config);
  const added = new Set<string>();
  const read = new Set<string>();
  for (const node of walk(catalog.events)) {
    if (typeof node.addTag === "string") added.add(node.addTag);
    if (typeof node.hasTag === "string") read.add(node.hasTag);
  }
  const tagsNeverRead = [...added].filter((t) => !read.has(t) && !engine.read.has(t)).sort();
  const tagsNeverAdded = [...read, ...engine.read]
    .filter((t) => !added.has(t) && !engine.added.has(t))
    .filter((t, i, all) => all.indexOf(t) === i)
    .sort();

  let coverage: QualityReport["coverage"];
  if (batch) {
    const rates = Object.values(batch.eventFiredRuns).map((n) => n / batch.runs);
    coverage = {
      never: batch.neverFired,
      under5: batch.lowFired,
      from5to20: rates.filter((r) => r >= 0.05 && r < 0.2).length,
      over20: rates.filter((r) => r >= 0.2).length,
    };
  }

  return {
    counts: {
      anchors: (raw.anchors as unknown[]).length,
      civil: civil.length,
      career: events.length - civil.length,
      scheduledOnly: events.filter((e) => e.scheduledOnly).length,
    },
    byTheme,
    textsOutOfRange,
    singleChoice,
    repeatedLabels,
    tagsNeverRead,
    tagsNeverAdded,
    ...(coverage ? { coverage } : {}),
  };
}

/** Problems that should fail a check; the rest of the report is information. */
export function qualityProblems(r: QualityReport): string[] {
  return [
    ...r.textsOutOfRange.map(
      (t) => `texto fora de ${MIN_WORDS}-${MAX_WORDS} palavras: ${t.id} (${t.words})`,
    ),
    ...r.singleChoice.map((id) => `evento sem dilema (menos de 2 escolhas): ${id}`),
    ...r.repeatedLabels.map((id) => `escolhas com o mesmo texto: ${id}`),
    ...r.tagsNeverAdded.map((t) => `tag esperada e nunca criada: ${t}`),
    ...(r.coverage?.never ?? []).map((id) => `evento que nunca dispara: ${id}`),
  ];
}

export function formatQuality(r: QualityReport): string {
  const lines = [
    `Conteúdo: ${r.counts.anchors} âncoras, ${r.counts.civil} eventos civis, ${r.counts.career} de carreira (${r.counts.scheduledOnly} só por consequência)`,
    `Por tema: ${Object.entries(r.byTheme)
      .map(([k, v]) => `${k} ${v}`)
      .join(" · ")}`,
    `Textos fora do padrão: ${r.textsOutOfRange.length}`,
    `Eventos sem dilema: ${r.singleChoice.length}`,
    `Tags criadas e nunca lidas (${r.tagsNeverRead.length}): ${r.tagsNeverRead.join(", ") || "-"}`,
    `Tags esperadas e nunca criadas (${r.tagsNeverAdded.length}): ${r.tagsNeverAdded.join(", ") || "-"}`,
  ];
  if (r.coverage) {
    lines.push(
      `Cobertura na simulação: ${r.coverage.never.length} nunca, ${r.coverage.under5.length} abaixo de 5%, ${r.coverage.from5to20} entre 5% e 20%, ${r.coverage.over20} acima de 20%`,
    );
  }
  const problems = qualityProblems(r);
  lines.push("", problems.length === 0 ? "Sem problemas." : `Problemas (${problems.length}):`);
  for (const p of problems) lines.push(`  - ${p}`);
  return lines.join("\n");
}
