import type {
  BookPlotFusionBookRef,
  BookPlotFusionState,
  BookPlotFusionTargetLink,
  MaomaoxiezuoApi
} from "@maomaoxiezuo/contracts";

function mergeTargetLinks(
  existing: readonly BookPlotFusionTargetLink[],
  proposed: readonly BookPlotFusionTargetLink[],
  styleAnchor: boolean
): BookPlotFusionTargetLink[] {
  const merged = new Map<string, BookPlotFusionTargetLink>();
  for (const link of existing) {
    merged.set(`${link.kind}:${link.targetId}`, link);
  }
  for (const link of proposed) {
    const key = `${link.kind}:${link.targetId}`;
    if (!merged.has(key)) {
      merged.set(key, {
        ...link,
        relation: link.relation ?? (styleAnchor ? "style" : "source")
      });
    }
  }
  return [...merged.values()];
}

export async function linkApprovedFusionTargets(
  api: MaomaoxiezuoApi,
  book: BookPlotFusionBookRef,
  sourceNodeIds: readonly string[],
  targetLinks: readonly BookPlotFusionTargetLink[]
): Promise<BookPlotFusionState> {
  let state = await api.bookPlotFusion.getState({ book });
  for (const nodeId of new Set(sourceNodeIds)) {
    let linked = false;
    for (let attempt = 0; attempt < 4 && !linked; attempt += 1) {
      const node = state.tree.find((candidate) => candidate.nodeId === nodeId);
      if (!node) {
        linked = true;
        continue;
      }
      const links = mergeTargetLinks(
        node.targetLinks,
        targetLinks,
        node.styleAnchor
      );
      if (
        links.length === node.targetLinks.length &&
        links.every((link, index) => {
          const previous = node.targetLinks[index];
          return (
            previous?.kind === link.kind &&
            previous.targetId === link.targetId &&
            previous.relation === link.relation
          );
        })
      ) {
        linked = true;
        continue;
      }
      try {
        state = await api.bookPlotFusion.linkTargets({
          book,
          expectedRevision: state.revision,
          nodeId,
          links
        });
        linked = true;
      } catch (error) {
        if (attempt === 3) throw error;
        state = await api.bookPlotFusion.getState({ book });
      }
    }
  }
  return state;
}
