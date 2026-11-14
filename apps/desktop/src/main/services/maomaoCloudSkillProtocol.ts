import {
  CLOUD_SKILL_CLIENT,
  CloudSkillCatalogItemSchema,
  CloudSkillResolveResultSchema,
  type CloudSkillCatalog,
  type CloudSkillCatalogItem,
  type CloudSkillChannel,
  type CloudSkillResolveResult
} from "@maomaoxiezuo/contracts";

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Invalid cloud skill server response");
  }
  return value as Record<string, unknown>;
}

export function unwrapCloudSkillPayload(
  value: unknown
): Record<string, unknown> {
  const payload = record(value);
  if (payload.success === false) throw new Error("Cloud skill request failed");
  return payload.data ? record(payload.data) : payload;
}

export function cloudSkillIsAvailable(item: CloudSkillCatalogItem): boolean {
  return (
    (item.status === "published" || item.status === "deprecated") &&
    (!item.enabledClients || item.enabledClients.includes(CLOUD_SKILL_CLIENT))
  );
}

export function parseCloudSkillCatalog(value: unknown): CloudSkillCatalog {
  const payload = unwrapCloudSkillPayload(value);
  const entries = payload.items ?? payload.skills;
  if (!Array.isArray(entries) || entries.length > 2000) {
    throw new Error("Invalid cloud skill catalog");
  }
  const items = entries
    .map((entry) => {
      const raw = record(entry);
      return CloudSkillCatalogItemSchema.parse(
        raw.skillId
          ? raw
          : {
              ...raw,
              skillId: raw.id,
              slug: raw.id,
              summary: raw.description || "",
              status: "published",
              latestByChannel: { stable: raw.version }
            }
      );
    })
    .filter(cloudSkillIsAvailable);
  return {
    items,
    skills: items,
    revision: typeof payload.revision === "number" ? payload.revision : null,
    updatedAt: typeof payload.updatedAt === "string" ? payload.updatedAt : null,
    lastSync: new Date().toISOString()
  };
}

export function cloudSkillChannel(
  item: CloudSkillCatalogItem | undefined,
  requested?: CloudSkillChannel
): CloudSkillChannel {
  const preferred = requested || item?.defaultChannel || "stable";
  if (!item || item.latestByChannel[preferred]) return preferred;
  if (item.latestByChannel[item.defaultChannel]) return item.defaultChannel;
  return item.latestByChannel.stable
    ? "stable"
    : item.latestByChannel.canary
      ? "canary"
      : preferred;
}

export function parseCloudSkillResolve(
  value: unknown,
  skillId: string,
  channel: CloudSkillChannel
): CloudSkillResolveResult {
  const resolved = CloudSkillResolveResultSchema.parse(
    unwrapCloudSkillPayload(value)
  );
  if (resolved.skillId !== skillId || resolved.channel !== channel) {
    throw new Error("Cloud skill resolve identity does not match the request");
  }
  if (resolved.catalog && !cloudSkillIsAvailable(resolved.catalog)) {
    throw new Error("Cloud skill is no longer authorized");
  }
  return resolved;
}

/** Both the 毛毛 server route and AIONUI's file route stay on the auth origin. */
export function cloudSkillArtifactEndpoint(
  resolved: CloudSkillResolveResult
): string {
  const target = resolved.artifactUrl;
  if (!target.startsWith("/") || target.startsWith("//")) {
    throw new Error("Cloud skill artifact URL must use the desktop skill API");
  }
  const url = new URL(target, "https://example.test");
  const id = encodeURIComponent(resolved.skillId);
  const version = encodeURIComponent(resolved.resolvedVersion);
  const allowed = [
    `/api/desktop/skills/artifacts/${id}/${version}`,
    `/api/desktop/skills/artifacts/${id}-${version}.zip`
  ];
  if (!allowed.includes(url.pathname) || url.hash) {
    throw new Error(
      "Cloud skill artifact URL does not match the resolved release"
    );
  }
  url.searchParams.set("client", CLOUD_SKILL_CLIENT);
  return url.pathname + url.search;
}
