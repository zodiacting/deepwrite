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
