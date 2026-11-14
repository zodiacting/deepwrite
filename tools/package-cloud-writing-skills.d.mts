export const cloudWritingSource: string;

export function cloudWritingBundleEntries(
  directory: string,
  prefix?: string
): Promise<Array<{ name: string; data: Buffer }>>;

export function packageCloudWritingSkills(output: string): Promise<{
  output: string;
  bundles: number;
  archive: string;
  sha256: string;
}>;
