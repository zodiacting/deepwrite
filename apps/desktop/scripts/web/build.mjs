import { build } from "vite";
import { resolve } from "node:path";
import { readFileSync, writeFileSync } from "node:fs";
const app = resolve(import.meta.dirname, "../..");
const root = resolve(app, "../..");
const local = (file) => resolve(import.meta.dirname, file);
const metadata = JSON.parse(readFileSync(resolve(app, "package.json"), "utf8"));
await build({
  configFile: false,
  envDir: false,
  publicDir: false,
  root: app,
  logLevel: "warn",
  define: { __WRITING_VERSION__: JSON.stringify(metadata.version) },
  resolve: {
    alias: [
      { find: /^electron$/, replacement: local("platform.mjs") },
      {
        find: /^(?:\.\.\/)*\.\/(?:services\/)?maomaoAuthService$/,
        replacement: local("identity.mjs")
      },
      {
        find: /^@maomaoxiezuo\/(contracts|shared|pi-runtime-adapter)$/,
        replacement: resolve(root, "packages/$1/src/index.ts")
      }
    ]
  },
  plugins: [
    {
      name: "writing-worker-runtime",
      enforce: "pre",
      resolveId(id, importer) {
        if (
          id === "./runtime" &&
          /\/utilities\/(?:core|agent)-entry\.ts$/.test(importer)
        )
          return local("runtime.mjs");
        if (id.endsWith("/maomaoAuthService")) return local("identity.mjs");
      }
    }
  ],
  ssr: { noExternal: true },
  build: {
    ssr: true,
    target: "node24",
    minify: false,
    emptyOutDir: true,
    outDir: resolve(root, "dist/writing-server"),
    rollupOptions: {
      input: {
        "export-profile": local("export-profile.mjs"),
        worker: local("worker.mjs"),
        "conversation-storage/worker-entry": resolve(
          app,
          "src/utilities/conversation-storage/worker-entry.ts"
        )
      },
      output: {
        entryFileNames: "[name].js",
        chunkFileNames: "chunks/[name]-[hash].js"
      }
    }
  }
});
for (const file of [
  "server.mjs",
  "pool.mjs",
  "methods.mjs",
  "admission.mjs",
  "snapshot.mjs",
  "snapshot-check.mjs",
  "volume.mjs"
]) {
  const { copyFileSync } = await import("node:fs");
  copyFileSync(local(file), resolve(root, "dist/writing-server", file));
}

writeFileSync(
  resolve(root, "dist/writing-server/package.json"),
  JSON.stringify({
    name: "maomao-writing-service",
    version: metadata.version,
    private: true,
    type: "module",
    engines: { node: ">=24.14.0" }
  }) + "\n"
);
