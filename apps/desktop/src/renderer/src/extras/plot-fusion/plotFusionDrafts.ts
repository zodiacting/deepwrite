import type {
  PlotFusionDraftRevision,
  PlotFusionDraftTarget,
  PlotFusionSession
} from "@maomaoxiezuo/contracts/renderer";

const MAX_DRAFT_REVISIONS = 60;

function commitRevision(
  session: PlotFusionSession,
  content: string,
  source: PlotFusionDraftRevision | undefined,
  sourceTurnId?: string
) {
  const version =
    session.drafts.reduce(
      (maximum, draft) => Math.max(maximum, draft.version),
      0
    ) + 1;
  const draft: PlotFusionDraftRevision = {
    draftId: crypto.randomUUID(),
    parentDraftId: source?.draftId ?? null,
    version,
    title: `当前稿 V${version}`,
    content,
    createdAt: new Date().toISOString(),
    ...(sourceTurnId
      ? { sourceTurnId }
      : source?.sourceTurnId
        ? { sourceTurnId: source.sourceTurnId }
        : {}),
    treeVersion: session.treeVersion
  };
  const drafts = [...session.drafts, draft].slice(-MAX_DRAFT_REVISIONS);
  const retainedParent = drafts[0]?.parentDraftId;
  if (retainedParent && !drafts.some((item) => item.draftId === retainedParent))
    drafts[0] = { ...drafts[0]!, parentDraftId: null };
  return { drafts, activeDraftId: draft.draftId };
}

export function adoptAssistantDraft(
  session: PlotFusionSession,
  content: string,
  sourceTurnId?: string
) {
  if (!content.trim()) return null;
  const parent = session.drafts.find(
    (draft) => draft.draftId === session.activeDraftId
  );
  return commitRevision(session, content, parent, sourceTurnId);
}

export function saveEditedDraft(session: PlotFusionSession, content: string) {
  if (!content.trim()) return null;
  const active = session.drafts.find(
    (draft) => draft.draftId === session.activeDraftId
  );
  if (!active) return null;
  return commitRevision(session, content, active);
}

export function replaceDraftTarget(
  draft: PlotFusionDraftRevision,
  target: PlotFusionDraftTarget,
  replacement: string
): string | null {
  if (
    draft.draftId !== target.draftId ||
    draft.content.slice(target.start, target.end) !== target.text
  )
    return null;
  return (
    draft.content.slice(0, target.start) +
    replacement +
    draft.content.slice(target.end)
  );
}
