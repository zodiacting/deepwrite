import type {
  MaomaoxiezuoApi,
  WorkspaceRuntimeContext
} from "@maomaoxiezuo/contracts";
import { LibraryAgentWorkspaceSnapshotSchema } from "@maomaoxiezuo/contracts/renderer";
import type { WorkspaceDocument } from "../../types/workspace";
import type { WorkspaceContextAttachments } from "./types";
import type { AgentConversationContext } from "./context";
import { getBookPlotFusionFocus } from "../../features/book-plot-fusion/focus";
type Context = Pick<
  AgentConversationContext,
  "epoch" | "sessionId" | "options"
>;
type RequestContext =
  { contextSnapshot: WorkspaceRuntimeContext | undefined } | undefined;
export function preparePromptContext(
  ctx: Context,
  api: MaomaoxiezuoApi,
  sourceDocument: WorkspaceDocument | null,
  workspaceDocuments: WorkspaceDocument[],
  attachments: WorkspaceContextAttachments,
  contextOverride: WorkspaceRuntimeContext | undefined,
  chat: boolean,
  sendEpoch: number,
  sendSessionId: string
): RequestContext | Promise<RequestContext> {
  const activeDocument = sourceDocument
    ? { ...sourceDocument, path: [...sourceDocument.path] }
    : null;
  const creative =
    activeDocument?.domain === "creation" &&
    (activeDocument.workspaceType === "short" ||
      activeDocument.workspaceType === "script");
  const originalLength = creative ? 0 : (activeDocument?.content.length ?? 0);
  const snapshotContent = creative
    ? ""
    : (activeDocument?.content.slice(0, 20000) ?? "");
  // Chat agents get their context from Main, never from the editor.
  const contextSnapshot: WorkspaceRuntimeContext | undefined = chat
    ? undefined
    : (contextOverride ??
      (activeDocument
        ? {
            activeResource: {
              id: activeDocument.id,
              domain: activeDocument.domain,
              title: activeDocument.title,
              path: [...activeDocument.path],
              ...(activeDocument.format
                ? { format: activeDocument.format }
                : {}),
              source: "live-editor" as const,
              content: snapshotContent,
              ...(originalLength > snapshotContent.length
                ? { truncated: true as const, originalLength }
                : {})
            }
          }
        : undefined));
  if (contextSnapshot && attachments.attachedSkills?.length) {
    contextSnapshot.attachedSkills = attachments.attachedSkills.map(
      (skill) => ({
        ...skill
      })
    );
  }
  if (contextSnapshot && attachments.attachedMaterials?.length) {
    contextSnapshot.attachedMaterials = attachments.attachedMaterials.map(
      (material) => ({
        ...material
      })
    );
  }
  if (!contextOverride && attachments.libraryWorkspace) {
    if (!contextSnapshot) return;
    contextSnapshot.libraryWorkspace =
      LibraryAgentWorkspaceSnapshotSchema.parse(attachments.libraryWorkspace);
  }
  if (
    !contextOverride &&
    contextSnapshot &&
    activeDocument &&
    (activeDocument.workspaceType === "short" ||
      activeDocument.workspaceType === "script") &&
    activeDocument.workspaceId &&
    activeDocument.workspaceTitle &&
    activeDocument.stageId
  ) {
    const documentSnapshots = workspaceDocuments.map((document) => ({
      ...document
    }));
    return (async () => {
      const { buildCreativeWorkspaceContext, loadWritingContextForPrompt } =
        await import("./creative-workspace-context");
      if (ctx.epoch !== sendEpoch || ctx.sessionId.value !== sendSessionId)
        return;
      const creativeContext = buildCreativeWorkspaceContext(
        activeDocument,
        documentSnapshots
      );
      if (creativeContext) {
        const agentsMd = await loadWritingContextForPrompt(
          api.catalog,
          activeDocument.workspaceId!,
          activeDocument.workspaceType!,
          ctx.options.onContextWarning
        );
        if (ctx.epoch !== sendEpoch || ctx.sessionId.value !== sendSessionId)
          return;
        const creativeWorkspace =
          creativeContext.scriptWorkspace ?? creativeContext.shortWorkspace;
        if (creativeWorkspace && agentsMd !== undefined)
          creativeWorkspace.agentsMd = agentsMd;
        Object.assign(contextSnapshot, creativeContext);
      }
      const projectType = activeDocument.workspaceType;
      const projectId = activeDocument.workspaceId;
      const fusionFocus =
        projectType && projectId
          ? getBookPlotFusionFocus({ projectType, projectId })
          : undefined;
      if (fusionFocus) {
        contextSnapshot.bookPlotFusionFocus = fusionFocus;
      } else if (activeDocument.bookPlotFusionView) {
        contextSnapshot.bookPlotFusionFocus = { view: "fusion" };
      } else if (activeDocument.plotItemId) {
        contextSnapshot.bookPlotFusionFocus = {
          view: "workspace",
          targetIds: [activeDocument.plotItemId]
        };
      } else if (activeDocument.expertSectionId) {
        contextSnapshot.bookPlotFusionFocus = {
          view: "workspace",
          targetIds: [activeDocument.expertSectionId]
        };
      } else if (activeDocument.characterItemId) {
        contextSnapshot.bookPlotFusionFocus = {
          view: "workspace",
          targetIds: [activeDocument.characterItemId]
        };
      } else if (activeDocument.stageId) {
        contextSnapshot.bookPlotFusionFocus = {
          view: "workspace",
          targetIds: [activeDocument.stageId]
        };
      }
      return { contextSnapshot };
    })();
  }

  return { contextSnapshot };
}
