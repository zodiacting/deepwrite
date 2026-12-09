import {
  ExportDiagnosticsResultSchema,
  createEnvelope
} from "@maomaoxiezuo/contracts";
import { browserId, invokeCommand } from "./invoke";

export async function exportDiagnostics() {
  const id = browserId("cmd_diagnostics_export");
  return ExportDiagnosticsResultSchema.parse(
    await invokeCommand(
      createEnvelope("system.exportDiagnostics", {}, { id, correlationId: id })
    )
  );
}
