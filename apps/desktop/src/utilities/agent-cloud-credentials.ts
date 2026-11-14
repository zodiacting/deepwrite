import {
  MaomaoCloudCredentialSchema,
  MaomaoResolveCredentialCommandEnvelopeSchema,
  createEnvelope,
  type MaomaoCloudCredential,
  type MaomaoCredentialRequest
} from "@maomaoxiezuo/contracts";
import {
  withMaomaoCredentialProvider,
  MaomaoCredentialError
} from "@maomaoxiezuo/pi-runtime-adapter";
import { createId } from "@maomaoxiezuo/shared";
import type { UtilityCommandHandlerContext } from "./runtime";

export function withAgentCloudCredentials<T>(
  context: UtilityCommandHandlerContext | undefined,
  action: () => T
): T {
  const pending = new Map<string, Promise<MaomaoCloudCredential>>();
  const resolve = async (
    payload: MaomaoCredentialRequest
  ): Promise<MaomaoCloudCredential> => {
    if (!context) throw new Error("毛毛登录凭证通道不可用，请重启应用后继续。");
    const command = MaomaoResolveCredentialCommandEnvelopeSchema.parse(
      createEnvelope("agent.resolveCloudCredential", payload, {
        id: createId("cloud_credential")
      })
    );
    const result = await context.requestInternalCommand("core", command, {
      timeoutMs: 15_000
    });
    if (result.status !== "accepted")
      throw new MaomaoCredentialError(result.error.message);
    return MaomaoCloudCredentialSchema.parse(result.payload);
  };
  return withMaomaoCredentialProvider((payload) => {
    // Parallel subagents share only pending resolutions, never a cached token.
    const key = JSON.stringify(payload);
    const existing = pending.get(key);
    if (existing) return existing;
    const task = resolve(payload);
    pending.set(key, task);
    const clear = () => {
      pending.delete(key);
    };
    void task.then(clear, clear);
    return task;
  }, action);
}
