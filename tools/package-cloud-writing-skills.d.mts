export const cloudWritingSource: string;

export function cloudWritingBundleEntries(
  directory: string,
  prefix?: string
): Promise<Array<{ name: string; data: Buffer }>>;

export interface CloudWritingPackageOptions {
  /** Compatibility audits only; omitted by default single-agent deliveries. */
  includeLegacyTeams?: boolean;
}

export function packageCloudWritingSkills(
  output: string,
  options?: CloudWritingPackageOptions
): Promise<{
  output: string;
  bundles: number;
  archive: string;
  sha256: string;
}>;

export const CLOUD_WRITING_SUITES: readonly [
  "shortdrama",
  "webnovel-long",
  "webnovel-short",
  "webnovel-exemplars"
];
export type CloudWritingSuite = (typeof CLOUD_WRITING_SUITES)[number];
export function cloudWritingSourceForSuite(suite: CloudWritingSuite): string;
export function packageCloudWritingSuite(
  suite: CloudWritingSuite,
  output: string,
  options?: CloudWritingPackageOptions
): ReturnType<typeof packageCloudWritingSkills>;
