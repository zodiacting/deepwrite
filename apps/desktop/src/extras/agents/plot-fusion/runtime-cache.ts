type RuntimeCache = {
  invalidateRuntimeCache(previousAccount?: string): unknown;
};
const caches = new Set<RuntimeCache>();
export function registerPlotFusionRuntimeCache(cache: RuntimeCache) {
  caches.add(cache);
  return () => caches.delete(cache);
}
export async function invalidatePlotFusionRuntimeCaches(
  previousAccount?: string
) {
  await Promise.all(
    [...caches].map((cache) => cache.invalidateRuntimeCache(previousAccount))
  );
}
