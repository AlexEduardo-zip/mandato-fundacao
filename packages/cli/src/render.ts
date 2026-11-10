import {
  ATTR_IDS,
  RESOURCE_IDS,
  WORLD_KEYS,
  type EngineConfig,
  type GameState,
  type Verdict,
} from "@mandato/engine";
import { attrLabels, dimensionLabels, resourceLabels, strings, worldLabels } from "./strings.js";

export function officeLabel(office: string | null | undefined, config: EngineConfig): string {
  if (!office) return strings.none;
  return config.offices[office]?.label ?? office;
}

export function headerLine(state: GameState, config: EngineConfig): string {
  const { player } = state;
  const origin = config.origins[player.originId]?.label ?? player.originId;
  const where =
    player.phase === "civil"
      ? strings.civilLife
      : player.office
        ? officeLabel(player.office, config)
        : strings.noOffice;
  return strings.header(player.year, player.age, origin, where);
}

const join = (pairs: [string, number][]) => pairs.map(([k, v]) => `${k} ${v}`).join(" · ");

export function statusLines(state: GameState): string[] {
  const { player, world } = state;
  const lines = [
    `${strings.statusAttrs}: ${join(ATTR_IDS.map((a) => [attrLabels[a] ?? a, player.attributes[a]]))}`,
    `${strings.statusResources}: ${join(RESOURCE_IDS.map((r) => [resourceLabels[r] ?? r, player.resources[r]]))}`,
  ];
  if (player.phase === "civil") {
    lines.push(
      `${strings.statusCivil}: ${strings.prestige} ${player.civil.prestige} · ${strings.network} ${player.civil.network}`,
    );
  }
  lines.push(
    `${strings.statusWorld}: ${join(WORLD_KEYS.map((k) => [worldLabels[k] ?? k, world[k]]))}`,
  );
  return lines;
}

export function verdictLines(
  verdict: Verdict,
  config: EngineConfig,
  titleOf: (eventId: string) => string,
): string[] {
  const lines = [strings.verdictTitle];
  lines.push(`${strings.archetype}: ${verdict.archetypeLabel}`);
  lines.push(verdict.archetypeDescription ?? "");
  lines.push(strings.legacy(verdict.legacyLabel, verdict.legacyTier));
  if (verdict.legacySummary) lines.push(verdict.legacySummary);
  if (verdict.endingLabel) {
    lines.push(`${strings.ending}: ${verdict.endingLabel}`);
    if (verdict.endingDescription) lines.push(verdict.endingDescription);
  }
  lines.push(strings.bestOffice(officeLabel(verdict.bestOffice, config)));
  lines.push(strings.total(verdict.total));
  lines.push(
    Object.entries(verdict.dimensions)
      .map(([d, v]) => `${dimensionLabels[d] ?? d} ${Math.round(v)}`)
      .join(" · "),
  );
  lines.push(`\n${verdict.summary}`);
  const timeline = verdict.timeline.flatMap((h) => {
    if (h.kind === "election") {
      return [
        `${h.year} · ${strings.election(officeLabel(h.office, config), Boolean(h.won), h.votePct ?? 0)}`,
      ];
    }
    if (h.kind === "headline" && h.text) return [`${h.year} · ${strings.headline(h.text)}`];
    if (h.kind === "anchor" && h.eventId)
      return [`${h.year} · ${strings.anchorNews(titleOf(h.eventId))}`];
    return [];
  });
  if (timeline.length > 0) lines.push(`\n${strings.timeline}:`, ...timeline);
  return lines;
}
