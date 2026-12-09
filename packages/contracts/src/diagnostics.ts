import { z } from "zod";
import { EnvelopeBaseSchema } from "./envelope";

export const ExportDiagnosticsCommandSchema = EnvelopeBaseSchema.extend({
  type: z.literal("system.exportDiagnostics"),
  payload: z.object({}).strict()
});

/** The selected physical path stays in Main. */
export const ExportDiagnosticsResultSchema = z.discriminatedUnion("canceled", [
  z.object({ canceled: z.literal(true) }).strict(),
  z.object({ canceled: z.literal(false), fileName: z.string().min(1) }).strict()
]);
export type ExportDiagnosticsResult = z.infer<
  typeof ExportDiagnosticsResultSchema
>;
