import type {
  ProseAiSignalEvidence,
  ProseAiSignalsReport
} from "./prose-ai-signals";

export interface ProseAiSignalFilterOptions {
  mandatoryOnly?: boolean;
  needsEditOnly?: boolean;
  position?: "opening" | "ending";
  localOnly?: boolean;
}

export function filterProseAiSignalHits(
  report: ProseAiSignalsReport,
  options: ProseAiSignalFilterOptions = {}
): ProseAiSignalEvidence[] {
  const { mandatoryOnly, needsEditOnly, position, localOnly } = options;
  return report.hits.filter(
    (hit) =>
      (!mandatoryOnly || hit.mandatory) &&
      (!needsEditOnly || hit.needsEdit) &&
      (!position || hit.position === position) &&
      (!localOnly || hit.scope === "local")
  );
}
