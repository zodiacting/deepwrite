exports.afterPack = async function afterPack({ appOutDir, packager }) {
  const { join } = await import("node:path");
  const { verifyPackagedRuntime } = await import("./package-runtime-files.mjs");
  const archive = join(packager.getResourcesDir(appOutDir), "app.asar");
  const inventory = verifyPackagedRuntime(archive, packager.info.appDir);
  console.log(
    `PACKAGE_RUNTIME_FILES_OK entries=${inventory.entries} checkedModules=${inventory.checkedModules} checkedContentFiles=${inventory.checkedContentFiles} sourceDigest=${inventory.sourceDigest}`
  );
};
