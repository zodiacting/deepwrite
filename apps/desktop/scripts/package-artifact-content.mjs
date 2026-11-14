import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  packagingRequire,
  verifyPackagedRuntime
} from "./package-runtime-files.mjs";

export async function packageConfiguration(appDirectory) {
  const { parse } = packagingRequire()("yaml");
  const metadata = JSON.parse(
    await readFile(join(appDirectory, "package.json"), "utf8")
  );
  const config = parse(
    await readFile(join(appDirectory, "electron-builder.yml"), "utf8")
  );
  return {
    metadata,
    config,
    productName: config.productName ?? metadata.productName ?? metadata.name
  };
}

export async function testPackageLayout(appDirectory, platform, arch) {
  const { metadata, config, productName } =
    await packageConfiguration(appDirectory);
  const releaseDirectory = resolve(
    appDirectory,
    config.directories?.output ?? "dist"
  );
  const extension =
    platform === "mac" ? "dmg" : platform === "linux" ? "deb" : "exe";
  const artifactName = (ext, artifactArch) => {
    const values = {
      productName,
      name: metadata.name,
      version: metadata.version,
      os: platform,
      arch: artifactArch,
      ext
    };
    return (
      config.artifactName ?? "${productName}-${version}-${os}-${arch}.${ext}"
    ).replace(/\$\{(\w+)\}/g, (_, key) => {
      if (!(key in values))
        throw new Error(`Unsupported artifact name variable: ${key}`);
      return values[key];
    });
  };
  const executableName =
    config[platform]?.executableName ?? config.executableName ?? productName;
  const unpackedDirectory = join(
    releaseDirectory,
    platform === "mac"
      ? arch === "arm64"
        ? "mac-arm64"
        : "mac"
      : `${platform}-unpacked`
  );
  const appBundleName = `${executableName}.app`;
  const resources =
    platform === "mac"
      ? join(unpackedDirectory, appBundleName, "Contents/Resources")
      : join(unpackedDirectory, "resources");
  const executable =
    platform === "mac"
      ? join(unpackedDirectory, appBundleName, "Contents/MacOS", executableName)
      : join(
          unpackedDirectory,
          platform === "win" ? `${executableName}.exe` : executableName
        );
  return {
    artifact: join(
      releaseDirectory,
      artifactName(
        extension,
        platform === "linux" && arch === "x64" ? "amd64" : arch
      )
    ),
    appImage: join(
      releaseDirectory,
      artifactName("AppImage", arch === "x64" ? "x86_64" : arch)
    ),
    appBundle: join(unpackedDirectory, appBundleName),
    appBundleName,
    executableName,
    resources,
    executable
  };
}

function extract(sevenZip, archive, destination, file) {
  try {
    execFileSync(
      sevenZip,
      ["e", "-y", `-o${destination}`, resolve(archive), file],
      {
        encoding: "utf8",
        maxBuffer: 4 * 1024 * 1024,
        timeout: 60_000
      }
    );
  } catch (error) {
    throw new Error(`Cannot inspect installer content: ${error.message}`);
  }
}

/** Read the final NSIS payload, never a neighboring unpacked build. Does not run the installer. */
export async function verifyWindowsInstallerContent(
  installer,
  appDirectory,
  arch = "x64"
) {
  const payload = {
    x64: "app-64.7z",
    ia32: "app-32.7z",
    arm64: "app-arm64.7z"
  }[arch];
  if (!payload)
    throw new Error(`Unsupported Windows installer architecture: ${arch}`);
  const sevenZip = await packagingRequire()(
    "app-builder-lib/out/toolsets/7zip.js"
  ).getPath7za();
  const temporary = await mkdtemp(
    join(tmpdir(), "maomaoxiezuo-installer-content-")
  );
  try {
    extract(sevenZip, installer, temporary, `$PLUGINSDIR/${payload}`);
    extract(
      sevenZip,
      join(temporary, payload),
      temporary,
      "resources/app.asar"
    );
    return verifyPackagedRuntime(join(temporary, "app.asar"), appDirectory);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}
