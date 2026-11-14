import { readdirSync, readFileSync } from "node:fs";
import { createRequire, isBuiltin } from "node:module";
import { join, posix, relative } from "node:path";
import ts from "typescript";
import {
  BUILD_PROVENANCE_FILE,
  verifyBuildProvenance
} from "./build-runtime-provenance.mjs";

export const REQUIRED_RUNTIME_FILES = [
  "package.json",
  "out/main/index.js",
  "out/main/utilities/core-entry.js",
  "out/main/utilities/agent-entry.js",
  "out/main/utilities/tool-entry.js",
  "out/main/utilities/conversation-storage/worker-entry.js",
  "out/preload/index.js",
  "out/renderer/index.html",
  "out/renderer/app-icon.png"
];

function isOptionalRequire(node) {
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (ts.isFunctionLike(parent)) return false;
    if (
      ts.isBlock(parent) &&
      ts.isTryStatement(parent.parent) &&
      parent.parent.tryBlock === parent &&
      parent.parent.catchClause
    )
      return true;
  }
  return false;
}

function moduleImports(file, source) {
  const imports = [];
  const visit = (node) => {
    const isRequire =
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      ["require", "__require"].includes(node.expression.text);
    const specifier =
      ts.isImportDeclaration(node) || ts.isExportDeclaration(node)
        ? node.moduleSpecifier
        : ts.isCallExpression(node) &&
            (node.expression.kind === ts.SyntaxKind.ImportKeyword || isRequire)
          ? node.arguments[0]
          : undefined;
    if (specifier && ts.isStringLiteralLike(specifier))
      imports.push({
        specifier: specifier.text,
        // PDF.js probes optional native canvas in a guarded require; it is not
        // needed for the application's text extraction path.
        optional: isRequire && isOptionalRequire(node)
      });
    ts.forEachChild(node, visit);
  };
  visit(
    ts.createSourceFile(
      file,
      source,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.JS
    )
  );
  return imports;
}

/** Validate archive contents, including shared bundles referenced by the nested worker entry. */
export function validateRuntimeFiles(files, read) {
  const entries = new Set(
    files.map((file) => file.replace(/^[/\\]+/, "").replaceAll("\\", "/"))
  );
  for (const file of REQUIRED_RUNTIME_FILES)
    if (!entries.has(file))
      throw new Error(`Packaged runtime file is missing: ${file}`);
  const checked = new Set();
  const pending = REQUIRED_RUNTIME_FILES.filter((file) => file.endsWith(".js"));
  while (pending.length) {
    const file = pending.pop();
    if (checked.has(file)) continue;
    checked.add(file);
    const source = read(file);
    for (const { specifier, optional } of moduleImports(file, source)) {
      if (!specifier.startsWith(".")) {
        if (
          !optional &&
          !isBuiltin(specifier) &&
          specifier !== "electron" &&
          !specifier.startsWith("electron/")
        )
          throw new Error(
            `Packaged runtime dependency must be bundled: ${specifier} (from ${file})`
          );
        continue;
      }
      const dependency = posix.normalize(
        posix.join(posix.dirname(file), specifier)
      );
      if (!entries.has(dependency))
        throw new Error(
          `Packaged runtime dependency is missing: ${dependency} (from ${file})`
        );
      if (dependency.endsWith(".js")) pending.push(dependency);
    }
  }
  return { entries: entries.size, checkedModules: checked.size };
}

export function verifyBuiltRuntime(appDirectory) {
  const files = [
    "package.json",
    ...readdirSync(join(appDirectory, "out"), {
      recursive: true,
      withFileTypes: true
    })
      .filter((entry) => entry.isFile())
      .map((entry) =>
        relative(appDirectory, join(entry.parentPath, entry.name)).replaceAll(
          "\\",
          "/"
        )
      )
  ];
  return validateRuntimeFiles(files, (file) =>
    readFileSync(join(appDirectory, file), "utf8")
  );
}

export function packagingRequire() {
  // Reuse electron-builder's pinned ASAR reader rather than introducing a parallel packaging dependency.
  const require = createRequire(new URL("../package.json", import.meta.url));
  const builderRequire = createRequire(require.resolve("electron-builder"));
  const appBuilderRequire = createRequire(
    builderRequire.resolve("app-builder-lib")
  );
  return appBuilderRequire;
}

/** Check every compiled file, including lazy Renderer JS, CSS, locales and assets. */
export function verifyPackagedRuntime(archive, appDirectory) {
  const asar = packagingRequire()("@electron/asar");
  const files = asar.listPackage(archive);
  const inventory = validateRuntimeFiles(files, (file) =>
    asar.extractFile(archive, file).toString("utf8")
  );
  if (!appDirectory) return inventory;
  const provenance = verifyBuildProvenance(appDirectory);
  const expected = [
    ...Object.keys(provenance.runtimeFiles),
    BUILD_PROVENANCE_FILE
  ].sort();
  const actual = files
    .map((file) => file.replaceAll("\\", "/").replace(/^\//, ""))
    .filter(
      (file) => file.startsWith("out/") && !asar.statFile(archive, file).files
    )
    .sort();
  if (JSON.stringify(actual) !== JSON.stringify(expected))
    throw new Error(
      "Packaged runtime file inventory differs from the current build."
    );
  for (const file of expected) {
    if (
      !asar
        .extractFile(archive, file)
        .equals(readFileSync(join(appDirectory, file)))
    )
      throw new Error(
        `Packaged runtime content differs from the current build: ${file}`
      );
  }
  const metadata = JSON.parse(
    asar.extractFile(archive, "package.json").toString("utf8")
  );
  const current = JSON.parse(
    readFileSync(join(appDirectory, "package.json"), "utf8")
  );
  if (
    metadata.name !== provenance.name ||
    metadata.version !== provenance.appVersion ||
    metadata.main !== current.main
  )
    throw new Error(
      "Packaged application identity differs from the current build."
    );
  return {
    ...inventory,
    checkedContentFiles: expected.length,
    sourceDigest: provenance.sourceDigest
  };
}
