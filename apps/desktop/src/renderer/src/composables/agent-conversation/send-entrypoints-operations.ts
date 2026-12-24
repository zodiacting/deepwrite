import type {
  ExtrasChatTask,
  LongWorkspaceRuntimeContext,
  UserPromptAttachment,
  WorkspaceRuntimeContext
} from "@maomaoxiezuo/contracts";
import type { ConversationMessageRewriteRequest } from "../../types/conversation";
import type { WorkspaceDocument } from "../../types/workspace";
import type { WorkspaceContextAttachments } from "./types";
import type { BookPlotFusionFocus } from "@maomaoxiezuo/contracts/renderer";
export interface SendEntrypointsOperations {
  sendAssistantMessage(
    task: ExtrasChatTask,
    attachments?: UserPromptAttachment[]
  ): Promise<void>;
  resendMessage(
    request: ConversationMessageRewriteRequest,
    activeDocument: WorkspaceDocument,
    workspaceDocuments?: WorkspaceDocument[],
    attachments?: WorkspaceContextAttachments
  ): Promise<boolean>;
  sendLongMessage(
    context: LongWorkspaceRuntimeContext,
    attachments?: Pick<
      WorkspaceRuntimeContext,
      "attachedSkills" | "attachedMaterials"
    >,
    promptAttachments?: UserPromptAttachment[],
    bookPlotFusionFocus?: BookPlotFusionFocus
  ): Promise<void>;
  resendLongMessage(
    request: ConversationMessageRewriteRequest,
    context: LongWorkspaceRuntimeContext,
    attachments?: Pick<
      WorkspaceRuntimeContext,
      "attachedSkills" | "attachedMaterials"
    >,
    bookPlotFusionFocus?: BookPlotFusionFocus
  ): Promise<boolean>;
}
