import type { LongWorkspaceRuntimeContext } from "@maomaoxiezuo/contracts";
import { LongWorkspaceRuntimeContextSchema } from "@maomaoxiezuo/contracts/renderer";

/** Long-form context validation is only needed when a user submits a turn. */
export function validateLongRuntimeContext(
  context: LongWorkspaceRuntimeContext
): LongWorkspaceRuntimeContext {
  return LongWorkspaceRuntimeContextSchema.parse(context);
}
