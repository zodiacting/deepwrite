import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { access, mkdtemp, readFile, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { assertElectronLaunchAllowed } from "../../../tools/electron-launch-environment.mjs";

assertElectronLaunchAllowed();
const closedStderr = process.argv.includes("--closed-stderr");
const scripts = dirname(fileURLToPath(import.meta.url));
const root = resolve(scripts, "../../..");
const dist =
  process.env.ELECTRON_OVERRIDE_DIST_PATH ||
  join(root, "node_modules/electron/dist");
const binary =
  process.platform === "darwin"
    ? join(dist, "Electron.app/Contents/MacOS/Electron")
    : join(dist, process.platform === "win32" ? "electron.exe" : "electron");
const preload = join(root, "apps/desktop/out/preload/index.js");
await Promise.all([access(binary), access(preload)]);
const profile = await mkdtemp(join(tmpdir(), "maomao-cloud-skills-smoke-"));
try {
  const bundle = join(profile, "bundle");
  await build({
    configFile: false,
    root,
    logLevel: "error",
    resolve: {
      alias: {
        "@maomaoxiezuo/contracts": join(root, "packages/contracts/src/index.ts")
      }
    },
    ssr: { noExternal: true, external: ["electron"] },
    build: {
      ssr: join(scripts, "fixtures/cloud-skills-smoke-main.ts"),
      outDir: bundle,
      emptyOutDir: true,
      rollupOptions: {
        external: ["electron"],
        output: { format: "cjs", entryFileNames: "main.cjs" }
      }
    }
  });
  const environment = { ...process.env };
  await symlink(
    join(root, "apps/desktop/out/main/utilities"),
    join(bundle, "utilities"),
    process.platform === "win32" ? "junction" : "dir"
  );
  delete environment.ELECTRON_RUN_AS_NODE;
  const child = spawn(
    binary,
    [join(bundle, "main.cjs"), "--use-mock-keychain"],
    {
      env: {
        ...environment,
        MAOMAOXIEZUO_CLOUD_SKILLS_SMOKE_PROFILE: profile,
        MAOMAOXIEZUO_CLOUD_SKILLS_SMOKE_PRELOAD: preload,
        MAOMAOXIEZUO_CLOUD_SKILLS_SMOKE_CLOSED_STDERR: closedStderr ? "1" : "0"
      },
      stdio: ["ignore", "pipe", "pipe"]
    }
  );
  let output = "";
  child.stdout.on("data", (chunk) => {
    output += chunk;
  });
  if (closedStderr) child.stderr.destroy();
  else {
    child.stderr.on("data", (chunk) => {
      output += chunk;
    });
  }
  const timeout = setTimeout(() => child.kill("SIGKILL"), 30_000);
  const exit = await new Promise((resolveExit, reject) => {
    child.once("error", reject);
    child.once("close", resolveExit);
  }).finally(() => clearTimeout(timeout));
  assert.equal(exit, 0, output);
  assert.ok(output.includes("MAOMAOXIEZUO_CLOUD_SKILLS_SMOKE_OK"), output);
  assert.ok(output.includes("MAOMAOXIEZUO_CLOUD_TEAMS_SMOKE_OK"), output);
  assert.ok(output.includes("MAOMAOXIEZUO_CLOUD_AUTH_SMOKE_OK"), output);
  if (closedStderr) {
    const diagnostics = await readFile(
      join(profile, "diagnostics/startup.log"),
      "utf8"
    );
    assert.ok(diagnostics.includes('"event":"stdio.stderr.pipe-closed"'));
    assert.ok(!diagnostics.includes('"event":"main.uncaught-exception"'));
  }
  console.log(
    "Cloud skills, native teams and continuous auth passed real Electron IPC privacy and Main/Agent credential recovery; five tool turns survived 401 without duplicate tool execution using a disposable test server." +
      (closedStderr
        ? " IPC remains usable with a disconnected stderr pipe."
        : "")
  );
} finally {
  await rm(profile, { recursive: true, force: true });
}
