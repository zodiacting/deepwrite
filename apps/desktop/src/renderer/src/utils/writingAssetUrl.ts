/** Native links stay unchanged on the desktop. The web gateway resolves assets under the signed-in account. */
export function writingAssetUrl(source: string) {
  const account =
    typeof document === "undefined"
      ? undefined
      : document.documentElement.dataset.writingAccount;
  if (!account) return source;
  const query = new URLSearchParams({ account, asset: source });
  const build = document.querySelector<HTMLMetaElement>(
    'meta[name="writing-build"]'
  )?.content;
  if (build) query.set("build", build);
  return `/api/portal/writing?${query}`;
}
