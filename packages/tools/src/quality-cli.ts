import { loadRawContent, toCatalog } from "@mandato/content";
import { defaultConfig } from "@mandato/engine";
import { buildQualityReport, formatQuality, qualityProblems } from "./quality.js";
import { simulateBatch } from "./simulate.js";

const runs = Number(process.argv[2] ?? 1000);
const raw = loadRawContent();
const catalog = toCatalog(raw.anchors, raw.events);
const batch = runs > 0 ? simulateBatch(runs, "quality", catalog) : undefined;
const report = buildQualityReport(raw, catalog, defaultConfig, batch);

console.log(formatQuality(report));
if (qualityProblems(report).length > 0) process.exitCode = 1;
