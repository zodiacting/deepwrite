import {
  LongBookAnalysisSourceSchema,
  CommandEnvelopeSchema,
  createEnvelope,
  type CommandEnvelope,
  type CommandResult
} from "@maomaoxiezuo/contracts";
import type { BrowserWindow, Dialog } from "electron";
import { readLongBookAnalysisSource,textSource } from "./long-book-source-reader";

export interface LongBookAnalysisCommandContext {
  dialog: Pick<Dialog, "showOpenDialog">;
  getMainWindow(): BrowserWindow;
  getWorkspaceDirectory(): Promise<string | null>;
  core(command: CommandEnvelope): Promise<CommandResult>;
}

async function sourceCommand(
  context: LongBookAnalysisCommandContext,
  command: CommandEnvelope,
  payload: Record<string, unknown>,
  expectedWorkspace?: string
): Promise<CommandResult> {
  const workspaceDirectory = await context.getWorkspaceDirectory();
  if (expectedWorkspace && workspaceDirectory !== expectedWorkspace)
    throw new Error("工作目录已变更。");
  if (!workspaceDirectory) throw new Error("请先选择工作目录。");
  const result = await context.core(
    CommandEnvelopeSchema.parse(
      createEnvelope(
        "longBookAnalysis.coreSource",
        { workspaceDirectory, ...payload },
        { id: command.id + "-core", context: command.context }
      )
    )
  );
  return { ...result, requestId: command.id };
}

function failure(
  command: CommandEnvelope,
  code: string,
  fallback: string,
  error: unknown
): CommandResult {
  return {
    status: "rejected",
    requestId: command.id,
    error: {
      code,
      message: error instanceof Error ? error.message : fallback
    }
  };
}

export async function handleLongBookSourceCommands(
  context: LongBookAnalysisCommandContext,
  command: CommandEnvelope
): Promise<CommandResult | undefined> {
  if (command.type === "longBookAnalysis.chooseSource") {
    try {
      const { kind, multiLimit } = command.payload;
      if (command.payload.textSource) {
        if (multiLimit || kind !== "txt")
          throw new Error("文本来源不能与文件夹或多选混用。");
        const { name, text, origin } = command.payload.textSource;
        return sourceCommand(context, command, {
          operation: "import",
          source: { ...textSource(text, name), ...(origin ? { origin } : {}) }
        });
      }
      if (multiLimit && kind !== "txt")
        throw new Error("只能批量导入 TXT 文件。");
      const selection = await context.dialog.showOpenDialog(
        context.getMainWindow(),
        kind === "txt"
          ? {
              title: multiLimit?"选择长篇 TXT":"选择小说文件",
              properties: multiLimit
                ? ["openFile", "multiSelections"]
                : ["openFile"],
              filters: multiLimit?[{ name: "TXT 正文", extensions: ["txt"] }]:[{name:"小说正文",extensions:["txt","docx","pdf"]}]
            }
          : {
              title: "选择按章节整理的文件夹",
              properties: ["openDirectory"]
            }
      );
      if (selection.canceled || !selection.filePaths[0]) {
        return { status: "accepted", requestId: command.id, payload: null };
      }
      if (multiLimit) {
        if (selection.filePaths.length > multiLimit)
          throw new Error(`本次最多选择 ${multiLimit} 本。`);
        const workspace = await context.getWorkspaceDirectory();
        if (!workspace) throw new Error("请先选择工作目录。");
        const ids: string[] = [];
        // Process one file at a time. Only return IDs, never an array of manuscripts.
        for (const path of selection.filePaths) {
          const source = await readLongBookAnalysisSource("txt", path);
          const result = await sourceCommand(
            context,
            { ...command, id: `${command.id}-${ids.length}` },
            { operation: "import", source },
            workspace
          );
          if (result.status !== "accepted") throw new Error("无法导入书稿。");
          ids.push(source.id);
        }
        return { status: "accepted", requestId: command.id, payload: ids };
      }
      const source = LongBookAnalysisSourceSchema.parse(
        await readLongBookAnalysisSource(kind, selection.filePaths[0])
      );
      return sourceCommand(context, command, { operation: "import", source });
    } catch (error: unknown) {
      return failure(
        command,
        "long_book_analysis.source_failed",
        "读取长篇拆书来源失败。",
        error
      );
    }
  }

  const operation =
    command.type === "longBookAnalysis.listSources"
      ? "list"
      : command.type === "longBookAnalysis.loadSource"
        ? "load"
        : command.type === "longBookAnalysis.deleteSource"
          ? "delete"
          : command.type === "longBookAnalysis.saveSource"
            ? "save"
            : command.type === "longBookAnalysis.confirmSource"
              ? "confirm"
              : undefined;
  if (operation) {
    try {
      return await sourceCommand(context, command, {
        operation,
        ...(command.type === "longBookAnalysis.loadSource" ||
        command.type === "longBookAnalysis.deleteSource"
          ? { sourceId: command.payload.sourceId }
          : {}),
        ...(command.type === "longBookAnalysis.saveSource"
          ? { save: command.payload }
          : {}),
        ...(command.type === "longBookAnalysis.confirmSource"
          ? { confirm: command.payload }
          : {})
      });
    } catch (error) {
      return failure(
        command,
        "long_book_analysis.source_failed",
        "来源操作失败。",
        error
      );
    }
  }

  return undefined;
}
