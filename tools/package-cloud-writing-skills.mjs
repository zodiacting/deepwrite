import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createZip } from "../apps/desktop/src/main/zip-writer.ts";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const cloudWritingSource = join(
  repo,
  "resources/cloud-writing/shortdrama"
);
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

/** Source packages only: never touches app data, credentials or the network. */
export async function cloudWritingBundleEntries(directory, prefix = "") {
  const entries = [];
  for (const child of (await readdir(directory, { withFileTypes: true })).sort(
    (a, b) => a.name.localeCompare(b.name, "en")
  )) {
    const name = prefix + child.name;
    if (child.isSymbolicLink())
      throw new Error(`Symlink is not allowed: ${name}`);
    if (child.isDirectory()) {
      entries.push(
        ...(await cloudWritingBundleEntries(
          join(directory, child.name),
          name + "/"
        ))
      );
    } else if (child.isFile() && /\.(md|json|txt)$/u.test(child.name)) {
      entries.push({ name, data: await readFile(join(directory, child.name)) });
    } else {
      throw new Error(`Unexpected cloud writing source: ${name}`);
    }
  }
  return entries;
}

export async function packageCloudWritingSkills(output) {
  const target = resolve(output);
  if (
    target === cloudWritingSource ||
    target.startsWith(cloudWritingSource + "/")
  ) {
    throw new Error("Output must be outside the source packages.");
  }
  const manifest = JSON.parse(
    await readFile(join(cloudWritingSource, "manifest.json"), "utf8")
  );
  const built = [];
  const deliveryEntries = [];
  const modifiedAt = new Date("2026-11-15T00:00:00Z");
  for (const item of manifest.bundles) {
    if (!/^[a-z0-9-]+$/u.test(item.skillId))
      throw new Error("Invalid package ID");
    const entries = await cloudWritingBundleEntries(
      join(cloudWritingSource, item.skillId)
    );
    const zip = createZip(entries, modifiedAt);
    const filename = `${item.skillId}-${manifest.contentVersion}.zip`;
    const receipt = {
      ...item,
      filename,
      bytes: zip.length,
      sha256: sha256(zip),
      files: entries.map((entry) => ({
        path: entry.name,
        bytes: entry.data.length,
        sha256: sha256(entry.data)
      }))
    };
    built.push({ ...receipt, zip });
    for (const entry of entries)
      deliveryEntries.push({ ...entry, name: `${item.skillId}/${entry.name}` });
  }
  const receipt = {
    format: "maomao-cloud-writing-delivery",
    contentVersion: manifest.contentVersion,
    status: manifest.status,
    validation: manifest.validation,
    teamReference: manifest.teamReference,
    bundles: built.map(({ zip: _zip, ...item }) => item)
  };
  for (const filename of ["manifest.json", "defaults-team-reference.json"])
    deliveryEntries.push({
      name: filename,
      data: await readFile(join(cloudWritingSource, filename))
    });
  const releaseReceipt =
    manifest.releaseReceipt === "cloud-release-receipt.json"
      ? {
          name: manifest.releaseReceipt,
          data: await readFile(
            join(cloudWritingSource, manifest.releaseReceipt)
          )
        }
      : undefined;
  if (releaseReceipt) deliveryEntries.push(releaseReceipt);
  const instructions = Buffer.from(
    (await readFile(join(repo, "docs/短剧编剧团队.md"), "utf8")).replaceAll(
      "../resources/cloud-writing/shortdrama/cloud-release-receipt.json",
      "cloud-release-receipt.json"
    )
  );
  deliveryEntries.push({
    name: "上传与使用说明.md",
    data: instructions
  });
  await mkdir(target, { recursive: true });
  if (releaseReceipt)
    await writeFile(join(target, releaseReceipt.name), releaseReceipt.data);
  for (const { filename, zip } of built)
    await writeFile(join(target, filename), zip);
  const receiptBytes = Buffer.from(JSON.stringify(receipt, null, 2) + "\n");
  await writeFile(join(target, "delivery-manifest.json"), receiptBytes);
  await writeFile(
    join(target, "defaults-team-reference.json"),
    await readFile(join(cloudWritingSource, "defaults-team-reference.json"))
  );
  const allName = `短剧编剧云端技能包-${manifest.contentVersion}.zip`;
  const all = createZip(
    [
      ...deliveryEntries,
      { name: "delivery-manifest.json", data: receiptBytes }
    ],
    modifiedAt
  );
  await writeFile(join(target, allName), all);
  await writeFile(join(target, "上传与使用说明.md"), instructions);
  return {
    output: target,
    bundles: built.length,
    archive: allName,
    sha256: sha256(all)
  };
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  if (!process.argv[2])
    throw new Error(
      `Usage: node tools/${basename(fileURLToPath(import.meta.url))} <output-directory>`
    );
  console.log(JSON.stringify(await packageCloudWritingSkills(process.argv[2])));
}
