import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import {
  CloudAgentTeamPackageSchema,
  CloudSkillCatalogItemSchema,
  CloudSkillResolveResultSchema,
  type CloudSkillRuntimeSkill,
  type CloudSkillCatalogItem
} from "@maomaoxiezuo/contracts";
import {
  packageCloudWritingSuite,
  cloudWritingSourceForSuite,
  type CloudWritingSuite
} from "../../../../../tools/package-cloud-writing-skills.mjs";
import { cloudSkillDigest, unpackCloudSkill } from "./maomaoCloudSkillArchive";
import { buildCloudSkillRuntime } from "./maomaoCloudSkillContent";

export const novelSuites = [
  "webnovel-long",
  "webnovel-short",
  "webnovel-exemplars"
] as const;
export interface BundleReceipt {
  skillId: string;
  name: string;
  purpose: string;
  filename: string;
  bytes: number;
  sha256: string;
  files: Array<{ path: string; bytes: number; sha256: string }>;
}
export interface DeliveryReceipt {
  suite: string;
  contentVersion: string;
  teamReference?: { skillId: string; teamId: string };
  bundles: BundleReceipt[];
}
export const jsonFile = async (path: string) =>
  JSON.parse(await readFile(path, "utf8"));
export function catalogItem(
  skillId: string,
  name: string,
  version: string,
  team = false
) {
  return CloudSkillCatalogItemSchema.parse({
    skillId,
    name,
    tags: team ? ["maomao-agent-team-v1"] : [],
    status: "published",
    enabledClients: ["maomaoxiezuo"],
    latestByChannel: { stable: version }
  });
}
export function resolvedArchive(
  item: CloudSkillCatalogItem,
  bytes: Buffer,
  files: string[]
) {
  return CloudSkillResolveResultSchema.parse({
    skillId: item.skillId,
    channel: "stable",
    resolvedVersion: item.latestByChannel.stable,
    artifactUrl: "https://example.test/fixture.zip",
    checksum: cloudSkillDigest(bytes),
    manifest: { entry: "SKILL.md", assets: files, remoteDependencies: [] },
    catalog: item
  });
}
export async function deliveredSuite(root: string, suite: CloudWritingSuite) {
  const output = join(root, suite);
  const result = await packageCloudWritingSuite(suite, output);
  const receipt: DeliveryReceipt = await jsonFile(
    join(output, "delivery-manifest.json")
  );
  const bundles = await Promise.all(
    receipt.bundles.map(async (entry) => {
      const bytes = await readFile(join(output, entry.filename));
      const item = catalogItem(
        entry.skillId,
        entry.name,
        receipt.contentVersion,
        entry.purpose === "team"
      );
      const resolved = resolvedArchive(
        item,
        bytes,
        entry.files.map((file) => file.path)
      );
      const bundle = await unpackCloudSkill(resolved, bytes);
      const runtime = buildCloudSkillRuntime(item, resolved, bundle);
      return { entry, bytes, item, resolved, bundle, runtime };
    })
  );
  const runtime: CloudSkillRuntimeSkill[] = bundles.flatMap(
    (bundle) => bundle.runtime
  );
  const teamBundle = bundles.find((bundle) => bundle.entry.purpose === "team");
  const team = teamBundle
    ? CloudAgentTeamPackageSchema.parse(
        JSON.parse(
          teamBundle.bundle.resources.find(
            (file) => file.name === "agent-team.json"
          )!.content
        )
      )
    : undefined;
  return {
    suite,
    source: cloudWritingSourceForSuite(suite),
    output,
    result,
    receipt,
    bundles,
    runtime,
    team
  };
}
export type DeliveredSuite = Awaited<ReturnType<typeof deliveredSuite>>;
export async function textFiles(root: string): Promise<string[]> {
  const entries = await readdir(root, { withFileTypes: true });
  return (
    await Promise.all(
      entries.map(async (entry) => {
        const name = join(root, entry.name);
        return entry.isDirectory()
          ? textFiles(name)
          : [await readFile(name, "utf8")];
      })
    )
  ).flat();
}
