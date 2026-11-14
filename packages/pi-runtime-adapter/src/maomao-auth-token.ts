import { AsyncLocalStorage } from "node:async_hooks";
import type {
  MaomaoCloudCredential,
  MaomaoCredentialRequest
} from "@maomaoxiezuo/contracts";

type MaomaoCredentialProvider = (
  request: MaomaoCredentialRequest
) => Promise<MaomaoCloudCredential>;
const credentialProviders = new AsyncLocalStorage<MaomaoCredentialProvider>();

/** Main's credential bridge returns sanitized, user-facing errors. */
export class MaomaoCredentialError extends Error {}

/** Bind the Main bridge to this command's async tasks, including parallel subagents. */
export function withMaomaoCredentialProvider<T>(
  provider: MaomaoCredentialProvider,
  action: () => T
): T {
  return credentialProviders.run(provider, action);
}

export async function resolveMaomaoCredential(
  request: MaomaoCredentialRequest
): Promise<MaomaoCloudCredential> {
  const provider = credentialProviders.getStore();
  if (!provider)
    throw new MaomaoCredentialError(
      "毛毛登录凭证通道不可用，请重启应用后继续。"
    );
  return provider(request);
}

/**
 * Maomao authentication token injection for cloud API requests.
 * This module provides a way to inject authentication tokens into
 * API requests for models using the maomao provider.
 */

let maomaoTokenProvider: (() => Promise<string | null>) | null = null;

/**
 * Register a function that provides the maomao access token.
 * This should be called once during application initialization.
 */
export function registerMaomaoTokenProvider(
  provider: () => Promise<string | null>
): void {
  maomaoTokenProvider = provider;
}

/**
 * Get the current maomao access token.
 * Returns null if no token is available or the provider is not registered.
 */
export async function getMaomaoAccessToken(): Promise<string | null> {
  if (!maomaoTokenProvider) {
    return null;
  }
  try {
    return await maomaoTokenProvider();
  } catch {
    return null;
  }
}

/**
 * Check if a provider name indicates a maomao cloud provider.
 */
export function isMaomaoProvider(provider: string): boolean {
  return provider.toLowerCase() === "maomao";
}
