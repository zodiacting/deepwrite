import { basename } from "node:path";
import {
  ExportDiagnosticsResultSchema,
  type CommandEnvelope,
  type CommandResult
} from "@maomaoxiezuo/contracts";
import type { IpcCommandContext } from "./command-types";
import { nativeText } from "../native-i18n";
import {
  buildDiagnosticArchive,
  saveDiagnosticArchive,
  type DiagnosticEnvironment
} from "../diagnostic-export";

let exporting = false;
export async function handleDiagnosticCommand(
  ctx: Pick<IpcCommandContext, "dialog" | "getMainWindow"> & {
    directory(): string;
    environment(): DiagnosticEnvironment;
  },
  command: CommandEnvelope
): Promise<CommandResult> {
  if (exporting)
    return {
      status: "rejected",
      requestId: command.id,
      error: {
        code: "diagnostics.busy",
        message: nativeText("diagnosticExportBusy")
      }
    };
  exporting = true;
  try {
    const selection = await ctx.dialog.showSaveDialog(ctx.getMainWindow(), {
      title: nativeText("exportDiagnostics"),
      defaultPath: `maomao-diagnostics-${new Date().toISOString().replace(/[:.]/g, "-")}.zip`,
      filters: [{ name: nativeText("diagnosticArchive"), extensions: ["zip"] }],
      properties: ["createDirectory", "showOverwriteConfirmation"]
    });
    if (selection.canceled || !selection.filePath)
      return {
        status: "accepted",
        requestId: command.id,
        payload: ExportDiagnosticsResultSchema.parse({ canceled: true })
      };
    const archive = await buildDiagnosticArchive(
      ctx.directory(),
      ctx.environment()
    );
    await saveDiagnosticArchive(selection.filePath, archive);
    return {
      status: "accepted",
      requestId: command.id,
      payload: ExportDiagnosticsResultSchema.parse({
        canceled: false,
        fileName: basename(selection.filePath)
      })
    };
  } catch {
    return {
      status: "rejected",
      requestId: command.id,
      error: {
        code: "diagnostics.export_failed",
        message: nativeText("diagnosticExportFailed")
      }
    };
  } finally {
    exporting = false;
  }
}
