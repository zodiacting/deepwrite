import type { PlotFusionSourceRef } from "../extras-agent/plot-fusion";
import type { BookPlotFusionState } from "./state";

export type PlotFusionMainSourceScopeKind = "long_volume" | "script_season";
export interface PlotFusionMainSourceScope {
  kind: PlotFusionMainSourceScopeKind;
  id: string;
}

export function plotFusionSourceId(source: PlotFusionSourceRef): string {
  switch (source.kind) {
    case "saved":
      return `saved:${source.sourceId}`;
    case "decomposition":
      return `decomposition:${source.sourceId ?? source.jobId}`;
    case "long":
      return `long:${source.bookId}`;
    case "reference":
      return `reference:${source.catalogBookId}`;
    case "story_block_pack":
      return `story_block_pack:${source.packId}`;
    case "shelf":
      return `shelf:${source.workId}`;
    case "paste":
      return `paste:${source.pasteId}`;
  }
}

export function plotFusionSourceTitle(source: PlotFusionSourceRef): string {
  switch (source.kind) {
    case "saved":
      return source.sourceName;
    case "decomposition":
      return source.jobName;
    case "long":
      return source.bookTitle;
    case "reference":
      return source.bookTitle;
    case "story_block_pack":
      return source.packTitle;
    case "shelf":
    case "paste":
      return source.title;
  }
}

export function resolvePlotFusionMainSourceId(
  state: Pick<
    BookPlotFusionState,
    "mainSourceId" | "mainSourceOverrides"
  >,
  scope?: PlotFusionMainSourceScope
): string | null | undefined {
  if (!scope) return state.mainSourceId;
  const override = state.mainSourceOverrides.find(
    (entry) => entry.scopeKind === scope.kind && entry.scopeId === scope.id
  );
  return override ? override.sourceId : state.mainSourceId;
}
