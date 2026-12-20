/* global __WRITING_VERSION__ */
import { backgroundAnalysis } from "./analysis.mjs";
import { backgroundTransformation } from "./transformation.mjs";
import { backgroundDecomposition } from "./decomposition.mjs";
import { replyReceipts } from "./replies.mjs";
import { assetReader } from "./assets.mjs";
import { pickBookImages } from "../../src/main/book-images/pick.ts";
import { randomUUID } from "node:crypto";
import { createEnvelope } from "@maomaoxiezuo/contracts";
import { handleTeamManagementCommand } from "../../src/main/team-management-bridge.ts";
import { handleBookIdentitySubmission } from "../../src/extras/book-identity/submit-bridge.ts";
import { releaseTransformationAttempt } from "../../src/extras/agents/long-book-transformation/commands.ts";
import {
  exportWorkspace,
  restoreProject,
  detachedProjects
} from "./personal-archive.mjs";
import { importProject } from "./project-import.mjs";
import { teamPromptReviews } from "../../src/main/team-prompt-reviews.ts";
import { transfer, hasPendingImport } from "./transfers.mjs";
import { handleLibraryPackageCommands } from "../../src/main/ipc/library-package-commands.ts";
import { ImportPreviewRegistry } from "../../src/main/import-preview-registry.ts";
import { handleBookIdentityCommands } from "../../src/extras/book-identity/commands.ts";
import { bindMethods } from "./methods.mjs";
import { ContinuationImportPreviewRegistry } from "../../src/main/continuation-import-preview-registry.ts";
import { LegacySyncPreviewRegistry } from "../../src/main/legacy-sync-preview-registry.ts";
import { readExternalLibraryEntries } from "../../src/main/external-library-import.ts";
import { parentPort, workerData } from "node:worker_threads";
import { join } from "node:path";
import { mkdir } from "node:fs/promises";
import { api, ipcMain, dialog } from "./platform.mjs";
import { FusionLibraryStore } from "../../src/main/fusion-library-store.ts";
import {
  getOfficialFusionCatalog,
  getOfficialFusionCases
} from "../../src/main/services/officialFusionCatalog.ts";
import { services } from "./runtime.mjs";
import { updateGrant } from "./identity.mjs";
import "../../src/preload/index.ts";
import { identityStore } from "../../src/utilities/core-entry.ts";
import { manualCover } from "./manual-cover.mjs";
import {
  CommandEnvelopeSchema,
  IPC_COMMAND_CHANNEL,
  SystemEventEnvelopeSchema
} from "@maomaoxiezuo/contracts";
import { dispatchCommand } from "../../src/main/ipc/dispatch-command.ts";
import { isForbiddenRendererCommand } from "../../src/main/ipc/forbidden-commands.ts";
import {
  workspaceGroupParent,
  workspaceResourceParent
} from "../../src/main/ipc/workspace-paths.ts";
import { GeneralSettingsStore } from "../../src/main/general-settings-store.ts";
import { AppearanceService } from "../../src/main/appearance-service.ts";
import { WorkspaceAgentConfigStore } from "../../src/main/workspace-agent-config-store.ts";
import { LibraryAgentConfigStore } from "../../src/main/library-agent-config-store.ts";
import { LongAgentConfigStore } from "../../src/main/long-agent-config-store.ts";
import { AgentTeamConfigStore } from "../../src/main/agent-team-config-store.ts";
import { ModelConfigStore } from "../../src/main/model-config-store.ts";
import { ModelUsageStore } from "../../src/main/model-usage-store.ts";
import { maomaoWritingModelService } from "../../src/main/services/maomaoWritingModelService.ts";
import { maomaoCloudSkillService } from "../../src/main/services/maomaoCloudSkillService.ts";
import { MaomaoCloudTeamCatalog } from "../../src/main/services/maomaoCloudTeamCatalog.ts";
import { initMaomaoCloudSkillsBridge } from "../../src/main/bridge/maomaoCloudSkillsBridge.ts";
import {
  AGENT_CORE_QUERY_COMMANDS,
  authorizeMainInternalCommand
} from "../../src/main/internal-command-authorizer.ts";
import { handleMaomaoCredentialCommand } from "../../src/main/maomao-credential-bridge.ts";
import { publicSubagentCallEvent } from "../../src/main/subagent-call-journal.ts";
import { releaseDrainedAgentRun } from "../../src/main/ipc/agent-run-drain.ts";
import { recordUsageObservation } from "../../src/main/usage-observation.ts";
import { exportLongManuscript } from "../../src/main/long-manuscript-export.ts";
import { exportShortManuscript } from "../../src/main/short-manuscript-export.ts";
import { createExtrasAgentService } from "../../src/extras/agents/index.ts";
import { acquireConversationOperation } from "../../src/main/ipc/conversation-operation-guard.ts";
import { resolveContextCompactionRun } from "../../src/main/context-compaction-run.ts";
const directory = workerData.directory;
const fusionLibrary = new FusionLibraryStore(directory, workerData.owner);
const workspace = join(directory, "workspace");
await Promise.all(
  ["books", "materials", "skills", "material-groups", "skill-groups"].map(
    (name) => mkdir(join(workspace, name), { recursive: true, mode: 0o700 })
  )
);
const general = new GeneralSettingsStore(directory),
  appearance = new AppearanceService(directory),
  creative = new WorkspaceAgentConfigStore(directory),
  library = new LibraryAgentConfigStore(directory),
  long = new LongAgentConfigStore(directory),
  models = new ModelConfigStore(directory, {
    writingModelCatalog: maomaoWritingModelService
  }),
  usage = new ModelUsageStore(directory);
const teams = new AgentTeamConfigStore(
  directory,
  new MaomaoCloudTeamCatalog(maomaoCloudSkillService),
  (id) => models.resolve(id)
);
const activeRuns = new Map(),
  terminalRuns = new Set(),
  pendingUsageContexts = new Map();
export function assertWebAgentAllowed(command) {
  const agentId =
    command?.payload?.task?.agentId ??
    command?.payload?.agentId ??
    command?.payload?.profileId;
  if (
    ["extrasAgent.run", "extrasAgentConfig.list", "extrasAgentConfig.save", "extrasAgentConfig.reset"].includes(command?.type) &&
    ["plot-fusion", "plot-fusion-slice"].includes(agentId)
  )
    throw new Error("融梗智能体仅限桌面端使用，Web Worker 已拒绝该请求。");
}
const analysis = backgroundAnalysis(api, directory);
const decomposition = backgroundDecomposition(api);
const transformation = backgroundTransformation(api);
const receipts = replyReceipts(directory, activeRuns);
const remember = (id) => {
  terminalRuns.add(id);
  if (terminalRuns.size > 2048)
    terminalRuns.delete(terminalRuns.values().next().value);
};
function releaseTransformation(runId, outcome) {
  const run = activeRuns.get(runId);
  if (run?.transformation)
    void releaseTransformationAttempt({
      run: { ...run, runId },
      outcome,
      requestCore: core
    }).catch(() => {});
}
function broadcastEvent(raw) {
  const event = publicSubagentCallEvent(SystemEventEnvelopeSchema.parse(raw));
  if (event.type === "agent.user_input_requested")
    teamPromptReviews.receive(event.payload);
  if (event.type === "agent.run_drained") {
    teamPromptReviews.clear(event.payload.runId);
    releaseTransformation(event.payload.runId, "failed");
    releaseDrainedAgentRun(activeRuns, pendingUsageContexts, event, remember);
    return;
  }
  if (event.type === "agent.usage_observed") {
    recordUsageObservation(event, usage, activeRuns, pendingUsageContexts);
    if (
      event.payload.status !== "completed" ||
      !event.payload.hadToolCall ||
      event.payload.parentToolCallId ||
      event.payload.subagentRunId
    )
      return;
  }
  const { runId, sessionId, runtime } = event.payload;
  if (
    runId &&
    sessionId &&
    runtime &&
    !terminalRuns.has(runId) &&
    !activeRuns.has(runId) &&
    !["subagent.planned", "subagent.draw_updated"].includes(event.type)
  ) {
    const correlationId = event.context.correlationId;
    activeRuns.set(runId, {
      sessionId,
      correlationId,
      runtime,
      accepted: false,
      usageContext: pendingUsageContexts.get(correlationId)
    });
  }
  if (["agent.message_completed", "agent.error"].includes(event.type)) {
    if (event.type === "agent.message_completed") {
      try {
        receipts.completed(event);
      } catch {
        console.warn("Writing reply receipt could not be saved");
      }
    }
    remember(event.payload.runId);
    const run = activeRuns.get(event.payload.runId);
    if (run) {
      run.accepted = false;
      releaseTransformation(
        event.payload.runId,
        event.type === "agent.message_completed"
          ? "completed"
          : event.payload.code === "pi_agent.aborted"
            ? "stopped"
            : "failed"
      );
    }
    pendingUsageContexts.delete(
      run?.correlationId ?? event.context.correlationId
    );
  }
  analysis.handle(event);
  decomposition.handle(event);
  transformation.handle(event);
  parentPort.postMessage({ event });
}
async function requestCommand(name, raw) {
  const command = CommandEnvelopeSchema.parse(raw);
  assertWebAgentAllowed(command);
  if (name === "agent" && !services.has("agent"))
    await import("../../src/utilities/agent-entry.ts");
  const service = services.get(name);
  if (!service) throw new Error("服务未就绪");
  return service.commandHandler(command, broadcastEvent, {
    worker: name,
    requestId: command.id,
    async requestInternalCommand(target, query) {
      const context = {
        source: name,
        target,
        message: {
          worker: name,
          parentRequestId: command.id,
          command: CommandEnvelopeSchema.parse(query)
        }
      };
      if (
        target !== "core" ||
        name !== "agent" ||
        !AGENT_CORE_QUERY_COMMANDS.includes(query.type)
      )
        throw new Error("服务内部请求超出允许范围");
      const decision = authorizeMainInternalCommand(context, activeRuns);
      if (decision !== true)
        return {
          status: "rejected",
          requestId: query.id,
          error: { code: decision.code, message: decision.message }
        };
      const credential = await handleMaomaoCredentialCommand(context);
      if (credential) return credential;
      const team = await handleTeamManagementCommand(
        context,
        activeRuns,
        () => teams,
        (teamId) =>
          broadcastEvent(
            createEnvelope(
              "agentTeams.prompt_saved",
              { teamId },
              { id: randomUUID() }
            )
          )
      );
      if (team) return team;
      return (
        (await handleBookIdentitySubmission(context, activeRuns, core)) ??
        requestCommand(target, query)
      );
    }
  });
}
const core = (command) => requestCommand("core", command);
const extras = createExtrasAgentService(directory);
const ctx = {
  senderWebContentsId: 1,
  continuationImportPreviews: new ContinuationImportPreviewRegistry(),
  legacySyncPreviews: new LegacySyncPreviewRegistry(),
  readExternalLibraryEntries,
  activeRuns,
  terminalRuns,
  pendingUsageContexts,
  broadcastEvent,
  supervisor: { requestCommand },
  dialog,
  getMainWindow: () => undefined,
  getDocumentsPath: () => workspace,
  requireSelectedWorkspaceDirectory: async () => workspace,
  workspaceGroupParent,
  workspaceResourceParent,
  requireModelConfigStore: () => models,
  requireModelUsageStore: () => usage,
  requireWorkspaceAgentConfigStore: () => creative,
  requireLibraryAgentConfigStore: () => library,
  requireLongAgentConfigStore: () => long,
  requireAgentTeamConfigStore: () => teams,
  requireGeneralSettingsStore: () => general,
  requireAppearanceService: () => appearance,
  syncNativeAppearanceChrome() {},
  syncGeneralSettings() {},
  exportLongManuscript,
  exportShortManuscript
};
const extraContext = {
  ...ctx,
  chatSources: {
    core,
    listModels: () => models.list(),
    queryUsage: (query) => usage.query(query),
    appVersion: () => __WRITING_VERSION__
  },
  core,
  coreLong: core,
  getWorkspaceDirectory: async () => workspace,
  resolveModel: (id) => models.resolve(id),
  requestAgent: (command) => requestCommand("agent", command),
  acquireConversation: (id, owner) =>
    acquireConversationOperation(activeRuns, id, "prompt", owner),
  resolveContextCompaction: async (id) =>
    resolveContextCompactionRun(
      async () => (await general.list()).settings,
      (key) => models.resolve(key),
      id
    )
};
const packageContext = {
  ...ctx,
  window: undefined,
  documentsPath: workspace,
  appVersion: __WRITING_VERSION__,
  webContentsId: 1,
  previews: new ImportPreviewRegistry({
    idPrefix: "library-package-preview",
    expiredMessage: "导入预览已失效，请重新选择。",
    ttlMs: 1800000,
    now: Date.now
  })
};
initMaomaoCloudSkillsBridge();
ipcMain.handle(IPC_COMMAND_CHANNEL, async (_, raw) => {
  const command = CommandEnvelopeSchema.parse(raw);
  if (isForbiddenRendererCommand(command.type)) throw new Error("不支持的命令");
  if (command.type === "bookImages.pick")
    return {
      status: "accepted",
      requestId: command.id,
      payload: await pickBookImages(null, command.payload, core)
    };
  if (command.type.startsWith("bookIdentity."))
    return handleBookIdentityCommands(command, core, undefined, 1);
  return (
    (await handleLibraryPackageCommands(packageContext, command)) ??
    (await extras.handle(extraContext, command)) ??
    dispatchCommand(ctx, command)
  );
});
const methods = bindMethods(api, {
  "fusionLibrary.progress": (input) => fusionLibrary.progress(input),
  "fusionLibrary.listIdeas": () => fusionLibrary.listIdeas(),
  "fusionLibrary.changeIdea": (input) => fusionLibrary.changeIdea(input),
  "fusionLibrary.list": () => fusionLibrary.list(),
  "fusionLibrary.save": (input) => fusionLibrary.save(input),
  "fusionLibrary.remove": (input) => fusionLibrary.remove(input),
  "fusionLibrary.getOfficialCases": () => getOfficialFusionCases(),
  "fusionLibrary.getOfficialCatalog": (channel) =>
    getOfficialFusionCatalog(undefined, channel),
  "longBookAnalysis.background": analysis.command,
  "longBookAnalysis.sources.delete": (id) =>
    analysis.mutateSource(id, () => api.longBookAnalysis.sources.delete(id)),
  "longBookAnalysis.sources.save": (input) =>
    analysis.mutateSource(input?.sourceId, () =>
      api.longBookAnalysis.sources.save(input)
    ),
  "longBookTransformation.background": transformation.command,
  "longBookDecomposition.background": decomposition.command,
  "conversationPersistence.history.recoverReply": receipts.read,
  "bookIdentity.uploadCover": manualCover(identityStore, (book, revision) =>
    broadcastEvent(
      createEnvelope(
        "book_identity.updated",
        { bookKey: `${book.projectType}:${book.projectId}`, revision },
        { id: randomUUID() }
      )
    )
  ),
  "assets.read": assetReader(core, appearance),
  "migration.importProject": importProject,
  "migration.restoreProject": restoreProject,
  "migration.detachedProjects": detachedProjects,
  "migration.exportWorkspace": exportWorkspace
});
parentPort.on("message", async ({ id, method, args, grant }) => {
  try {
    if (method === "close") {
      await Promise.allSettled([
        analysis.close(),
        decomposition.close(),
        transformation.close()
      ]);
      await services.get("core").onShutdown();
      receipts.close();
      parentPort.postMessage({ id, ok: true });
      parentPort.close();
      return;
    }
    if (grant) updateGrant(grant);
    if (method === "idle") {
      parentPort.postMessage({
        id,
        ok: true,
        value:
          !analysis.busy() &&
          !transformation.busy() &&
          !decomposition.busy() &&
          activeRuns.size === 0 &&
          (args[0] === "import" || !hasPendingImport())
      });
      return;
    }
    if (method === "renew") return;
    if (!methods.has(method) || !Array.isArray(args) || args.length > 10)
      throw new Error("不支持的网页操作");
    const value = await transfer(method, args, methods.get(method));
    if (
      [
        "conversationPersistence.history.commit",
        "conversationPersistence.history.purge"
      ].includes(method)
    ) {
      try {
        receipts.committed(method, args[0]);
      } catch {
        console.warn("Writing reply receipt cleanup failed");
      }
    }
    parentPort.postMessage({ id, ok: true, value });
  } catch (error) {
    const message = error?.message ?? "";
    parentPort.postMessage({
      id,
      ok: false,
      error: {
        code: error?.code || "writing.failed",
        message:
          message.length > 0 &&
          message.length <= 400 &&
          !message.includes(directory) &&
          !/(?:Bearer |ENOENT|EACCES|https?:\/\/)/i.test(message)
            ? message
            : "写作请求未完成，请检查输入并重试。"
      }
    });
  }
});
