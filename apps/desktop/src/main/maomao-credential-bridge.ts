import {
  MaomaoCloudCredentialSchema,
  type CommandResult
} from "@maomaoxiezuo/contracts";
import { maomaoAuthService } from "./services/maomaoAuthService";
import { describeMaomaoAuthError } from "./services/maomao-auth-error";
import type { UtilityInternalCommandAuthorizationContext } from "./supervisor";

/** Intercepts the existing private bridge; credentials never reach Core or Renderer. */
export async function handleMaomaoCredentialCommand(
  context: UtilityInternalCommandAuthorizationContext
): Promise<CommandResult | undefined> {
  const command = context.message.command;
  if (command.type !== "agent.resolveCloudCredential") return undefined;
  try {
    if (
      context.source !== "agent" ||
      context.message.worker !== "agent" ||
      context.target !== "core"
    )
      throw new Error("登录凭证请求来源无效。");
    const credential = await maomaoAuthService.getBootstrapCredential({
      sessionId: command.payload.sessionId,
      ...(command.payload.rejectedAccessToken
        ? { rejectedAccessToken: command.payload.rejectedAccessToken }
        : {})
    });
    if (!credential?.accessToken)
      return {
        status: "rejected",
        requestId: command.id,
        error: {
          code: "maomao.auth_required",
          message: "毛毛登录已失效或账号已切换，请重新登录后继续。"
        }
      };
    return {
      status: "accepted",
      requestId: command.id,
      payload: MaomaoCloudCredentialSchema.parse(credential)
    };
  } catch (error) {
    return {
      status: "rejected",
      requestId: command.id,
      error: {
        code: "maomao.auth_refresh_failed",
        message: describeMaomaoAuthError(error)
      }
    };
  }
}
