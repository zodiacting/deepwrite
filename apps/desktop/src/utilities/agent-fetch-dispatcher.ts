const UNDICI_GLOBAL_DISPATCHER_SYMBOL = Symbol.for("undici.globalDispatcher.1");

type UndiciDispatcherConstructor = new (options: {
  headersTimeout?: number;
  bodyTimeout?: number;
  connectTimeout?: number;
}) => unknown;

let configured = false;

/**
 * Node's built-in undici fetch dispatcher enforces 300s headersTimeout and
 * 300s bodyTimeout by default. Long agent generations and deep reasoning turns
 * rely on explicit idle timers and AbortSignals instead of hidden transport
 * cutoffs, so disable the global headers/body timeouts once at utility boot.
 */
export async function configureAgentFetchDispatcher(): Promise<void> {
  if (configured) return;
  configured = true;
  const globalStore = globalThis as Record<PropertyKey, unknown>;
  if (!globalStore[UNDICI_GLOBAL_DISPATCHER_SYMBOL]) {
    // Trigger Node's lazy globalDispatcher initialization without sending a
    // network request.
    const controller = new AbortController();
    controller.abort();
    await fetch("http://127.0.0.1:1/", { signal: controller.signal }).catch(
      () => undefined
    );
  }
  const current = globalStore[UNDICI_GLOBAL_DISPATCHER_SYMBOL] as
    { constructor?: unknown } | undefined;
  const AgentCtor = current?.constructor;
  if (typeof AgentCtor !== "function") return;
  try {
    globalStore[UNDICI_GLOBAL_DISPATCHER_SYMBOL] = new (
      AgentCtor as UndiciDispatcherConstructor
    )({
      connectTimeout: 30_000,
      headersTimeout: 0,
      bodyTimeout: 0
    });
  } catch {
    // Keep the runtime's default dispatcher if its constructor signature differs.
  }
}
