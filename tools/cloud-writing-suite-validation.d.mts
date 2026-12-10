import type { ZipEntry } from "../apps/desktop/src/main/zip-writer";
import type { CloudWritingSuite } from "./package-cloud-writing-skills.mjs";
export function validateCloudWritingMarkdownLinks(
  entries: readonly ZipEntry[]
): number;
export function validateLongGenreAbstraction(
  suite: CloudWritingSuite,
  item: { skillId: string },
  entries: readonly ZipEntry[]
): void;
export function validateCloudWritingBundle(
  suite: CloudWritingSuite,
  item: { skillId: string; purpose: string },
  entries: readonly ZipEntry[],
  reference?: { skillId: string; teamId: string }
): Promise<void>;
export function validateCloudWritingManifest(
  suite: CloudWritingSuite,
  manifest: unknown,
  reference: unknown
): void;

export function validateProseGuidance(
  item: { skillId: string },
  entries: readonly ZipEntry[]
): void;

export function validateStageInstructions(entries: readonly ZipEntry[]): void;
