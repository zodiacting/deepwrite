/**
 * electron-vite bundles every desktop runtime dependency into `out`.
 * Returning false prevents electron-builder from copying the same pnpm
 * production dependency tree into app.asar a second time.
 */
exports.beforeBuild = async function beforeBuild({ appDir }) {
  const { verifyBuiltRuntime } = await import("./package-runtime-files.mjs");
  verifyBuiltRuntime(appDir);
  const { verifyBuildProvenance } =
    await import("./build-runtime-provenance.mjs");
  verifyBuildProvenance(appDir);
  return false;
};
