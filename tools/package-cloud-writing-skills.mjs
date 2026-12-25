import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { createZip } from "../apps/desktop/src/main/zip-writer.ts";
import { AI_DRAMA_DELIVERY_REFERENCE } from "../packages/contracts/src/screenplay-delivery.ts";

// The shared workflow imports extensionless TS modules. Use the same pinned
// loader as the suite validator instead of copying the contract into this CLI.
let adaptation;
async function adaptationContract() {
  const require = createRequire(
    new URL("../apps/desktop/package.json", import.meta.url)
  );
  const { createJiti } = createRequire(require.resolve("vite"))("jiti");
  adaptation ??= createJiti(import.meta.url, { fsCache: false }).import(
    "../packages/contracts/src/script-adaptation.ts"
  );
  return adaptation;
}

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const CLOUD_WRITING_SUITES = Object.freeze([
  "shortdrama",
  "webnovel-long",
  "webnovel-short",
  "webnovel-exemplars"
]);
export function cloudWritingSourceForSuite(suite) {
  if (!CLOUD_WRITING_SUITES.includes(suite))
    throw new Error(`Unknown cloud writing suite: ${suite}`);
  return join(repo, "resources/cloud-writing", suite);
}
export const cloudWritingSource = cloudWritingSourceForSuite("shortdrama");
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const generatedContractName = "references/ai-drama-delivery.md";
const teamContractMarker = "【AI剧正文交付契约（由共享源生成）】";
const writingBundleIds = new Set([
  "maomao-shortdrama-team",
  "maomao-drama-market-radar",
  "maomao-drama-story-design",
  "maomao-drama-screenplay",
  "maomao-drama-quality-review"
]);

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
  if (!prefix && writingBundleIds.has(basename(directory))) {
    const { SCRIPT_ADAPTATION_WORKFLOW } = await adaptationContract();
    if (entries.some((entry) => entry.name === generatedContractName))
      throw new Error(
        "AI-drama contract is generated; remove the duplicate source."
      );
    entries.push({
      name: generatedContractName,
      data: Buffer.from(
        AI_DRAMA_DELIVERY_REFERENCE +
          (basename(directory) === "maomao-drama-market-radar"
            ? ""
            : "\n\n" + SCRIPT_ADAPTATION_WORKFLOW)
      )
    });
    const teamEntry = entries.find((entry) => entry.name === "agent-team.json");
    if (teamEntry) {
      const team = JSON.parse(teamEntry.data.toString("utf8"));
      for (const group of team.profile.settings.teams)
        for (const member of group.subagents)
          member.systemPrompt = `${member.systemPrompt.split(teamContractMarker)[0].trim()}\n\n${teamContractMarker}\n${AI_DRAMA_DELIVERY_REFERENCE}\n\n${SCRIPT_ADAPTATION_WORKFLOW}`;
      teamEntry.data = Buffer.from(JSON.stringify(team, null, 2) + "\n");
    }
    if (
      !entries
        .find((entry) => entry.name === "SKILL.md")
        ?.data.toString("utf8")
        .includes(`](${generatedContractName})`)
    )
      throw new Error(
        "Every writing entry must link its generated body contract."
      );
  }
  return entries;
}

export function packageCloudWritingSkills(output, options) {
  return packageCloudWritingSuite("shortdrama", output, options);
}

export async function packageCloudWritingSuite(suite, output, options = {}) {
  const source = cloudWritingSourceForSuite(suite);
  const novel = suite !== "shortdrama";
  const target = resolve(output);
  if (
    target === source ||
    target.startsWith(source + "/") ||
    (novel &&
      CLOUD_WRITING_SUITES.some(
        (name) =>
          target === cloudWritingSourceForSuite(name) ||
          target.startsWith(cloudWritingSourceForSuite(name) + "/")
      ))
  ) {
    throw new Error("Output must be outside the source packages.");
  }
  const sourceManifest = JSON.parse(
    await readFile(join(source, "manifest.json"), "utf8")
  );
  // Retain source identities for compatibility audits; ordinary deliveries never
  // distribute retired orchestration prompts or their default-team reference.
  const {
    teamReference,
    releaseReceipt: _releaseReceipt,
    cloudReleases: _cloudReleases,
    cloudDefaultsVersion: _cloudDefaultsVersion,
    ...skillManifest
  } = sourceManifest;
  const manifest = options.includeLegacyTeams
    ? sourceManifest
    : {
        ...skillManifest,
        bundles: sourceManifest.bundles.filter(
          (item) => item.purpose !== "team"
        )
      };
  const validation = await import("./cloud-writing-suite-validation.mjs");
  const reference =
    options.includeLegacyTeams && teamReference
      ? JSON.parse(
          await readFile(join(source, "defaults-team-reference.json"), "utf8")
        )
      : undefined;
  if (novel)
    validation.validateCloudWritingManifest(suite, manifest, reference);
  const built = [];
  const deliveryEntries = [];
  // ZIP stores a timezone-free DOS calendar. New suites use fixed midnight in
  // every build timezone; retain the legacy timestamp bytes for shortdrama.
  const modifiedAt = novel
    ? new Date(2026, 10, 15, 0, 0, 0)
    : new Date("2026-11-15T00:00:00Z");
  for (const item of manifest.bundles) {
    if (!/^[a-z0-9-]+$/u.test(item.skillId))
      throw new Error("Invalid package ID");
    const entries = await cloudWritingBundleEntries(join(source, item.skillId));
    if (novel)
      await validation.validateCloudWritingBundle(
        suite,
        item,
        entries,
        reference
      );
    else {
      validation.validateStageInstructions(entries);
      validation.validateCloudWritingMarkdownLinks(entries);
    }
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
    ...(novel ? { suite } : {}),
    contentVersion: manifest.contentVersion,
    status: manifest.status,
    validation: manifest.validation,
    ...(reference ? { teamReference: manifest.teamReference } : {}),
    bundles: built.map(({ zip: _zip, ...item }) => item)
  };
  deliveryEntries.push({
    name: "manifest.json",
    data: Buffer.from(JSON.stringify(manifest, null, 2) + "\n")
  });
  if (reference)
    deliveryEntries.push({
      name: "defaults-team-reference.json",
      data: await readFile(join(source, "defaults-team-reference.json"))
    });
  const releaseReceipt =
    options.includeLegacyTeams &&
    manifest.releaseReceipt === "cloud-release-receipt.json"
      ? {
          name: manifest.releaseReceipt,
          data: await readFile(join(source, manifest.releaseReceipt))
        }
      : undefined;
  if (releaseReceipt) deliveryEntries.push(releaseReceipt);
  const sourceInstructions = await readFile(
    join(repo, novel ? "docs/网文创作团队与技能包.md" : "docs/短剧编剧团队.md"),
    "utf8"
  );
  const stageInstructions = sourceInstructions.match(
    /<!-- single-agent-delivery:start -->([\s\S]*?)<!-- single-agent-delivery:end -->/u
  )?.[1];
  if (!options.includeLegacyTeams && !stageInstructions)
    throw new Error("Missing single-agent delivery instructions");
  const instructions = Buffer.from(
    (options.includeLegacyTeams
      ? sourceInstructions
      : stageInstructions.trim()
    ).replaceAll("../resources/cloud-writing/shortdrama/", "")
  );
  deliveryEntries.push({
    name: "上传与使用说明.md",
    data: instructions
  });
  await mkdir(target, { recursive: true });
  if (!options.includeLegacyTeams) {
    const retiredIds = sourceManifest.bundles
      .filter((item) => item.purpose === "team")
      .map((item) => item.skillId);
    for (const filename of await readdir(target)) {
      if (
        filename === "defaults-team-reference.json" ||
        filename === sourceManifest.releaseReceipt ||
        retiredIds.some(
          (id) => filename.startsWith(`${id}-`) && filename.endsWith(".zip")
        )
      )
        await rm(join(target, filename), { force: true });
    }
  }
  if (releaseReceipt)
    await writeFile(join(target, releaseReceipt.name), releaseReceipt.data);
  for (const { filename, zip } of built)
    await writeFile(join(target, filename), zip);
  const receiptBytes = Buffer.from(JSON.stringify(receipt, null, 2) + "\n");
  await writeFile(join(target, "delivery-manifest.json"), receiptBytes);
  if (reference)
    await writeFile(
      join(target, "defaults-team-reference.json"),
      await readFile(join(source, "defaults-team-reference.json"))
    );
  const suiteLabel =
    suite === "shortdrama"
      ? "短剧编剧"
      : suite === "webnovel-long"
        ? "长篇网文"
        : suite === "webnovel-exemplars"
          ? "番茄网文标杆样章库"
          : "短篇网文";
  const allName = `${suiteLabel}云端技能包-${manifest.contentVersion}.zip`;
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
  const { values, positionals } = parseArgs({
    options: {
      suite: { type: "string", default: "shortdrama" },
      "include-legacy-teams": { type: "boolean", default: false }
    },
    allowPositionals: true
  });
  if (positionals.length !== 1)
    throw new Error(
      `Usage: node tools/${basename(fileURLToPath(import.meta.url))} [--suite shortdrama|webnovel-long|webnovel-short|all] [--include-legacy-teams] <output-directory>`
    );
  const result =
    values.suite === "all"
      ? await Promise.all(
          CLOUD_WRITING_SUITES.map((suite) =>
            packageCloudWritingSuite(suite, join(positionals[0], suite), {
              includeLegacyTeams: values["include-legacy-teams"]
            })
          )
        )
      : await packageCloudWritingSuite(values.suite, positionals[0], {
          includeLegacyTeams: values["include-legacy-teams"]
        });
  console.log(JSON.stringify(result));
}
