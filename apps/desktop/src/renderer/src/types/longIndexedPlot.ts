import type {
  LongBookSummary,
  LongWorkspaceIndexSnapshot
} from "@maomaoxiezuo/contracts";

type PlotPoint =
  | LongBookSummary["navigation"]["arcs"][number]
  | LongWorkspaceIndexSnapshot["plot"]["arcs"][number];

/** Indexes only the plot data needed to project and resolve plot-point rows. */
export function createLongPlotLookup(
  summary: LongBookSummary,
  index: LongWorkspaceIndexSnapshot
) {
  const arcs = index.plot.arcs?.length
    ? index.plot.arcs
    : summary.navigation.arcs;
  const arcsByVolume = new Map<string, PlotPoint[]>();
  for (const arc of arcs) {
    const volumeArcs = arcsByVolume.get(arc.volumeId) ?? [];
    volumeArcs.push(arc);
    arcsByVolume.set(arc.volumeId, volumeArcs);
  }
  for (const volumeArcs of arcsByVolume.values()) {
    volumeArcs.sort(
      (left, right) =>
        left.order - right.order || left.id.localeCompare(right.id)
    );
  }

  const storyPlotsByArc = new Map<
    string,
    NonNullable<LongWorkspaceIndexSnapshot["plot"]["storyPlots"]>
  >();
  for (const storyPlot of index.plot.storyPlots ?? []) {
    const arcId = storyPlot.arcId;
    const arcStoryPlots = storyPlotsByArc.get(arcId) ?? [];
    arcStoryPlots.push(storyPlot);
    storyPlotsByArc.set(arcId, arcStoryPlots);
  }
  for (const arcStoryPlots of storyPlotsByArc.values()) {
    arcStoryPlots.sort(
      (left, right) =>
        left.order - right.order || left.id.localeCompare(right.id)
    );
  }

  return {
    arcsByVolume,
    indexedArcsById: new Map(index.plot.arcs.map((arc) => [arc.id, arc])),
    storyPlotsByArc
  };
}

export type LongPlotLookup = ReturnType<typeof createLongPlotLookup>;
