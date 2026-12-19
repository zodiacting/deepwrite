// Only desktop workspace formats belong in an upload, never adjacent files from the selected folder.
export const projectLimits = {
  bytes: 256 * 1024 * 1024,
  files: 20000,
  part: 16 * 1024 * 1024
};
export function projectFile(name) {
  if (
    typeof name !== "string" ||
    name.length > 512 ||
    name.split("/").length > 16 ||
    name
      .split("/")
      .some(
        (part) =>
          !part || part === "." || part === ".." || /[\\:\x00-\x1f]/.test(part)
      )
  )
    return false;
  if (
    /^(?:deepwrite\.json|AGENTS\.md|book-identity\/(?:identity\.json|cover\.png))$/.test(
      name
    )
  )
    return true;
  if (
    /^(?:images|book-identity\/covers)\/[^/]+\.(?:png|jpe?g|webp)$/i.test(name)
  )
    return true;
  if (
    /^\.deepwrite\/versions\/[^/]+\/(?:index\.json|[^/]+\.md\.gz)$/.test(name)
  )
    return true;
  return (
    /^(?:stages|entries|long)\/(?:[^./][^/]*\/)*[^./][^/]*\.(?:md|json)$/.test(
      name
    ) &&
    !/(?:^|\/)(?:login|credentials|tokens?|secrets?|passwords?|auth|model-config)\.json$/i.test(
      name
    )
  );
}
