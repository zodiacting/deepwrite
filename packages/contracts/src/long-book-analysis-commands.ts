import { z } from "zod";
import {
  AdaptationTextInputSchema, LongBookAnalysisSavedSourceIdSchema,
  LongBookAnalysisSourceKindSchema
} from "./long-book-analysis-sources";
import { EnvelopeBaseSchema } from "./envelope";
export const LongBookAnalysisChooseSourceCommandEnvelopeSchema =
  EnvelopeBaseSchema.extend({
    type: z.literal("longBookAnalysis.chooseSource"),
    payload: z.object({
      kind: LongBookAnalysisSourceKindSchema,
      textSource:AdaptationTextInputSchema.optional(),
      multiLimit: z.number().int().min(1).max(5).optional()
    })
  });

export const LongBookAnalysisListSourcesCommandEnvelopeSchema =
  EnvelopeBaseSchema.extend({
    type: z.literal("longBookAnalysis.listSources"),
    payload: z.object({})
  });

export const LongBookAnalysisLoadSourceCommandEnvelopeSchema =
  EnvelopeBaseSchema.extend({
    type: z.literal("longBookAnalysis.loadSource"),
    payload: z.object({ sourceId: LongBookAnalysisSavedSourceIdSchema })
  });

export const LongBookAnalysisDeleteSourceCommandEnvelopeSchema =
  EnvelopeBaseSchema.extend({
    type: z.literal("longBookAnalysis.deleteSource"),
    payload: z.object({ sourceId: LongBookAnalysisSavedSourceIdSchema })
  });
