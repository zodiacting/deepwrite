import { z } from "zod";
import { EnvelopeBaseSchema } from "./envelope";

/** Private Main/Agent capability. Never expose it through Renderer APIs. */
export const MaomaoResolveCredentialCommandEnvelopeSchema =
  EnvelopeBaseSchema.extend({
    type: z.literal("agent.resolveCloudCredential"),
    payload: z.object({
      sessionId: z.string().uuid(),
      rejectedAccessToken: z.string().min(1).max(16_000).optional()
    })
  });

export const MaomaoCloudCredentialSchema = z.object({
  baseUrl: z.url().max(2_000),
  accessToken: z.string().min(1).max(16_000),
  headers: z
    .object({
      "x-organization-id": z.string().max(240).optional(),
      "x-team-id": z.string().max(240).optional()
    })
    .optional()
});
export type MaomaoCloudCredential = z.infer<typeof MaomaoCloudCredentialSchema>;
export type MaomaoCredentialRequest = z.infer<
  typeof MaomaoResolveCredentialCommandEnvelopeSchema
>["payload"];
