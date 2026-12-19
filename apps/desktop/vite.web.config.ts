import { resolve } from "node:path";
import { defineConfig } from "vite";
import desktop from "./electron.vite.config";

// Share Vue, locale generation and chunking. Vite builds the renderer alone.
const renderer = desktop.renderer;
if (!renderer?.root || !renderer.plugins)
  throw new Error("Missing renderer configuration");

export default defineConfig({
  ...renderer,
  base: "/writing/",
  envDir: false,
  publicDir: false,
  plugins: [
    {
      name: "writing-web-entry",
      enforce: "pre",
      resolveId(id) {
        if (id === "/src/main.ts")
          return resolve(import.meta.dirname, "scripts/web/client.mjs");
      }
    },
    ...renderer.plugins.filter(
      (plugin) =>
        !(
          plugin &&
          "name" in plugin &&
          plugin.name === "deepwrite-dev-shutdown"
        )
    )
  ],
  build: {
    ...renderer.build,
    // Keep the desktop runtime and its release manifest untouched.
    outDir: resolve(import.meta.dirname, "../../dist/writing"),
    emptyOutDir: true
  }
});
