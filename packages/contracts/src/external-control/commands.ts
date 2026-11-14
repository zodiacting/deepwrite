import { z } from "zod";
import { EnvelopeBaseSchema } from "../envelope";

/** Local settings only; never contains the endpoint's authentication token. */
export const ExternalControlOverviewSchema = z
  .object({
    enabled: z.boolean(),
    clients: z.array(
      z
        .object({
          name: z.string().min(1),
          approvedAt: z.string().datetime()
        })
        .strict()
    ),
    activity: z.array(
      z
        .object({
          time: z.string(),
          client: z.string(),
          tool: z.string(),
          result: z.string()
        })
        .strict()
    ),
    configs: z.array(
      z
        .object({
          id: z.string().min(1),
          label: z.string().min(1),
          kind: z.enum(["command", "file"]),
          file: z.string().optional(),
          text: z.string().min(1)
        })
        .strict()
    )
  })
  .strict();
export type ExternalControlOverview = z.infer<
  typeof ExternalControlOverviewSchema
>;

export const ExternalControlSettingsCommandSchemas = [
  EnvelopeBaseSchema.extend({
    type: z.literal("externalControl.overview"),
    payload: z.object({}).strict()
  }),
  EnvelopeBaseSchema.extend({
    type: z.literal("externalControl.revokeClient"),
    payload: z.object({ name: z.string().trim().min(1).max(120) }).strict()
  })
] as const;

const SETTINGS_COMMAND_TYPES = new Set<string>(
  ExternalControlSettingsCommandSchemas.map((schema) => schema.shape.type.value)
);
export function isExternalControlSettingsCommand(type: string): boolean {
  return SETTINGS_COMMAND_TYPES.has(type);
}
