import { app } from "electron";
import fs from "node:fs/promises";
import path from "node:path";
import {
  ATTACHED_CONTEXT_MAX_ITEMS,
  CLOUD_SKILL_CLIENT,
  CloudSkillInstallInputSchema,
  CloudSkillResolveInputSchema,
  type CloudSkillCatalog,
  type CloudSkillInstallInput,
  type CloudSkillPreparation,
  type CloudSkillResolveInput,
  type CloudSkillResolveResult,
  type CloudSkillRuntimeSkill
} from "@maomaoxiezuo/contracts";
import { maomaoAuthService } from "./maomaoAuthService";
import { nativeText } from "../native-i18n";
import {
  readCloudSkillArchive,
  unpackCloudSkill
} from "./maomaoCloudSkillArchive";
import { selectInitialStyleAnchor } from "./initialStyleAnchor";
import { buildCloudSkillRuntime } from "./maomaoCloudSkillContent";
import {
  cloudSkillArtifactEndpoint,
  cloudSkillChannel,
  parseCloudSkillCatalog,
  parseCloudSkillResolve
} from "./maomaoCloudSkillProtocol";

export type {
  CloudSkillCatalog,
  CloudSkillRuntimeSkill
} from "@maomaoxiezuo/contracts";
export { extractCloudSkillBody } from "./maomaoCloudSkillArchive";

export class MaomaoCloudSkillService {
  private readonly catalogPath: string;
  private catalog: CloudSkillCatalog = { items: [], skills: [] };
  private readonly skillsPath: string;
  private readonly appVersion: () => string;
  private epoch = 0;
  private catalogPending: {
    epoch: number;
    task: Promise<CloudSkillCatalog>;
  } | null = null;
  private readonly resolvePending = new Map<
    string,
    Promise<CloudSkillResolveResult>
  >();
  private preparation: {
    epoch: number;
    selection: string;
    task: Promise<CloudSkillPreparation>;
  } | null = null;
  private readonly installations = new Map<
    string,
    Promise<CloudSkillRuntimeSkill[]>
  >();
  private readonly privateResources = new Map<
    string,
    import("./maomaoCloudSkillArchive").CloudSkillBundle
  >();
  private readonly releases = new Map<string, CloudSkillRuntimeSkill[]>();

  constructor(options: { userData?: string; appVersion?: () => string } = {}) {
    const userData = options.userData || app.getPath("userData");
    this.catalogPath = path.join(userData, "maomao-cloud-skills-catalog.json");
    this.skillsPath = path.join(userData, "maomao-cloud-skills");
    this.appVersion = options.appVersion || (() => app.getVersion());
  }

  async init(): Promise<void> {
    // Remove the old app-generated plaintext/ZIP cache. Releases now live in memory.
    await fs.rm(this.skillsPath, { recursive: true, force: true });
    await fs.rm(this.catalogPath, { force: true });
  }

  /** Auth bridge invalidates work captured before login, account change or logout. */
  invalidateRuntimeCache(): void {
    this.epoch += 1;
    this.catalogPending = null;
    this.resolvePending.clear();
    this.preparation = null;
    this.releases.clear();
    this.privateResources.clear();
    this.catalog = { items: [], skills: [] };
  }

  private assertEpoch(epoch: number): void {
    if (epoch !== this.epoch)
      throw new Error("Cloud skill account changed; please retry");
  }

  private async request(
    endpoint: string,
    init: RequestInit = {},
    download = false
  ): Promise<Response> {
    const epoch = this.epoch;
    let rejectedAccessToken: string | undefined;
    const send = async (forceRefresh: boolean): Promise<Response> => {
      const credential = await maomaoAuthService.getBootstrapCredential({
        forceRefresh,
        ...(rejectedAccessToken ? { rejectedAccessToken } : {})
      });
      this.assertEpoch(epoch);
      if (!credential?.accessToken)
        throw new Error(nativeText("cloudSkillsLoginRequired"));
      rejectedAccessToken = credential.accessToken;
      const base = credential.baseUrl.replace(/\/+$/u, "");
      const target = new URL(endpoint, base + "/");
      if (
        target.origin !== new URL(base).origin ||
        !target.pathname.startsWith("/api/desktop/skills/")
      ) {
        throw new Error(
          "Cloud skill request is outside the existing cloud service"
        );
      }
      return fetch(target, {
        ...init,
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${credential.accessToken}`,
          ...credential.headers
        },
        redirect: "error",
        signal: AbortSignal.timeout(download ? 60_000 : 15_000)
      });
    };
    let response = await send(false);
    if (response.status === 401 || response.status === 403) {
      await response.body?.cancel().catch(() => {});
      response = await send(true);
    }
    this.assertEpoch(epoch);
    if (!response.ok) {
      // Never pass raw server URLs, request headers or tokens through IPC errors.
      await response.body?.cancel().catch(() => {});
      throw new Error(`Cloud skill request failed (HTTP ${response.status})`);
    }
    return response;
  }

  async listCatalog(): Promise<CloudSkillCatalog> {
    return this.syncCatalog();
  }

  async syncCatalog(): Promise<CloudSkillCatalog> {
    const epoch = this.epoch;
    if (this.catalogPending?.epoch === epoch) return this.catalogPending.task;
    const task = (async () => {
      const response = await this.request(
        `/api/desktop/skills/catalog?client=${CLOUD_SKILL_CLIENT}`
      );
      const catalog = parseCloudSkillCatalog(await response.json());
      this.assertEpoch(epoch);
      this.catalog = catalog;
      return catalog;
    })().finally(() => {
      if (this.catalogPending?.task === task) this.catalogPending = null;
    });
    this.catalogPending = { epoch, task };
    return task;
  }

  private async readPrivateBundle(skillId: string) {
    const epoch = this.epoch;
    const resolved = await this.resolveSkill(skillId);
    const key = JSON.stringify([
      epoch,
      skillId,
      resolved.resolvedVersion,
      resolved.checksum
    ]);
    let bundle = this.privateResources.get(key);
    if (!bundle) {
      const response = await this.request(
        cloudSkillArtifactEndpoint(resolved),
        {},
        true
      );
      bundle = await unpackCloudSkill(
        resolved,
        await readCloudSkillArchive(response)
      );
      this.assertEpoch(epoch);
      for (const stored of this.privateResources.keys())
        if (JSON.parse(stored)[1] === skillId)
          this.privateResources.delete(stored);
      const size = bundle.resources.reduce(
        (total, resource) => total + resource.content.length,
        0
      );
      const used = () =>
        [...this.privateResources.values()].reduce(
          (total, stored) =>
            total +
            stored.resources.reduce(
              (sum, resource) => sum + resource.content.length,
              0
            ),
          0
        );
      while (this.privateResources.size && used() + size > 10_000_000)
        this.privateResources.delete(
          this.privateResources.keys().next().value!
        );
      if (size <= 10_000_000) this.privateResources.set(key, bundle);
    }
    this.assertEpoch(epoch);
    return bundle;
  }

  async readInitialStyleAnchor(
    kind: "long" | "short",
    input: { query: string } | { sha256: string }
  ) {
    const skillId = `maomao-webnovel-${kind}-prose`;
    const bundle = await this.readPrivateBundle(skillId);
    return selectInitialStyleAnchor(
      bundle.resources.map(({ name, content }) => ({
        skillId,
        title: name,
        content
      })),
      { skillIds: [skillId], ...input }
    );
  }

  /** Main-only: native team/default JSON is never part of public discovery. */
  async readPrivateResource(skillId: string, name: string): Promise<string> {
    const bundle = await this.readPrivateBundle(skillId);
    const resource = bundle.resources.find(
      (resource) => resource.name === name
    );
    if (!resource) throw new Error("Cloud configuration resource is missing");
    return resource.content;
  }

  async resolveSkill(
    skillId: string,
    options: Omit<CloudSkillResolveInput, "skillId"> = {}
  ): Promise<CloudSkillResolveResult> {
    const input = CloudSkillResolveInputSchema.parse({ skillId, ...options });
    const catalog = this.catalog;
    const item = catalog.items.find(
      (candidate) => candidate.skillId === input.skillId
    );
    const channel = cloudSkillChannel(item, input.channel);
    const epoch = this.epoch;
    const key = JSON.stringify([
      epoch,
      input.skillId,
      channel,
      input.agentType || ""
    ]);
    const existing = this.resolvePending.get(key);
    if (existing) return existing;
    const task = (async () => {
      const response = await this.request("/api/desktop/skills/resolve", {
        method: "POST",
        body: JSON.stringify({
          skillId: input.skillId,
          channel,
          appVersion: this.appVersion(),
          // 毛毛 uses Markdown prompt skills rather than an AIONUI ACP backend.
          agentType: input.agentType || "",
          client: CLOUD_SKILL_CLIENT
        })
      });
      const resolved = parseCloudSkillResolve(
        await response.json(),
        input.skillId,
        channel
      );
      this.assertEpoch(epoch);
      cloudSkillArtifactEndpoint(resolved);
      return resolved;
    })().finally(() => {
      if (this.resolvePending.get(key) === task)
        this.resolvePending.delete(key);
    });
    this.resolvePending.set(key, task);
    return task;
  }

  async ensureInstalled(
    skillId: string,
    options: Omit<CloudSkillInstallInput, "skillId"> = {}
  ): Promise<CloudSkillRuntimeSkill[]> {
    const input = CloudSkillInstallInputSchema.parse({ skillId, ...options });
    const epoch = this.epoch;
    const key = JSON.stringify([
      epoch,
      input.skillId,
      input.channel,
      input.agentType,
      input.force
    ]);
    const existing = this.installations.get(key);
    if (existing) return existing;
    const task = this.install(input, epoch).finally(() => {
      if (this.installations.get(key) === task) this.installations.delete(key);
    });
    this.installations.set(key, task);
    return task;
  }

  private async install(
    input: CloudSkillInstallInput,
    epoch: number
  ): Promise<CloudSkillRuntimeSkill[]> {
    const { skillId, channel, agentType } = input;
    const resolved = await this.resolveSkill(skillId, {
      ...(channel ? { channel } : {}),
      ...(agentType ? { agentType } : {})
    });
    const dependencies = resolved.manifest.remoteDependencies.filter(
      (item) => item.required
    );
    if (dependencies.length) {
      throw new Error(
        `Requires external capabilities: ${dependencies
          .map((item) => item.displayName || item.serviceId)
          .join(", ")
          .slice(0, 200)}`
      );
    }
    this.assertEpoch(epoch);
    const key = `${resolved.skillId}:${resolved.resolvedVersion}:${resolved.checksum}`;
    const existing = this.releases.get(key);
    if (!input.force && existing) return existing;
    const response = await this.request(
      cloudSkillArtifactEndpoint(resolved),
      {},
      true
    );
    const bytes = await readCloudSkillArchive(response);
    this.assertEpoch(epoch);
    const bundle = await unpackCloudSkill(resolved, bytes);
    const item =
      resolved.catalog ||
      this.catalog.items.find((item) => item.skillId === skillId);
    if (!item) throw new Error("Cloud skill catalog entry is missing");
    const skills = buildCloudSkillRuntime(item, resolved, bundle);
    this.assertEpoch(epoch);
    // Bound process memory and discard superseded releases before caching.
    for (const stored of this.releases.keys())
      if (stored.startsWith(`${skillId}:`)) this.releases.delete(stored);
    const characters = () =>
      [...this.releases.values()].reduce(
        (total, entries) =>
          total + entries.reduce((sum, entry) => sum + entry.content.length, 0),
        0
      );
    const size = skills.reduce((sum, entry) => sum + entry.content.length, 0);
    while (this.releases.size && characters() + size > 10_000_000)
      this.releases.delete(this.releases.keys().next().value!);
    if (size <= 10_000_000) this.releases.set(key, skills);
    return skills;
  }

  async readRuntimeSkills(
    skillIds: readonly string[] = []
  ): Promise<CloudSkillPreparation> {
    const selected = [...new Set(skillIds)].sort();
    if (!selected.length) return { skills: [], notices: [] };
    const selection = JSON.stringify(selected);
    if (
      this.preparation?.epoch === this.epoch &&
      this.preparation.selection === selection
    )
      return this.preparation.task;
    const epoch = this.epoch;
    const task = this.prepare(epoch, new Set(selected)).finally(() => {
      if (this.preparation?.task === task) this.preparation = null;
    });
    this.preparation = { epoch, selection, task };
    return task;
  }

  private async prepare(
    epoch: number,
    selected: ReadonlySet<string>
  ): Promise<CloudSkillPreparation> {
    // Check authorization on every send; disk caches are never an authorization fallback.
    const catalog = await this.syncCatalog();
    this.assertEpoch(epoch);
    const available = catalog.items.filter((item) =>
      selected.has(item.skillId)
    );
    const candidates = available.slice(0, ATTACHED_CONTEXT_MAX_ITEMS);
    const prepared: Array<CloudSkillRuntimeSkill[] | undefined> = new Array(
      candidates.length
    );
    const notices: string[] = [];
    if (available.length > candidates.length) {
      notices.push(
        `Cloud skill limit reached; ${available.length - candidates.length} skills were omitted`
      );
    }
    let next = 0;
    const workers = await Promise.allSettled(
      Array.from({ length: Math.min(3, candidates.length) }, async () => {
        while (next < candidates.length) {
          const index = next++;
          const item = candidates[index]!;
          try {
            prepared[index] = await this.ensureInstalled(item.skillId, {
              channel: item.defaultChannel
            });
          } catch (error) {
            notices.push(
              `${item.name}: ${error instanceof Error ? error.message : "Unavailable"}`.slice(
                0,
                500
              )
            );
          }
        }
      })
    );
    for (const worker of workers) {
      if (worker.status === "rejected") throw worker.reason;
    }
    this.assertEpoch(epoch);
    // Preserve all primary skills first, then fit their optional references.
    const groups = prepared.filter((item): item is CloudSkillRuntimeSkill[] =>
      Boolean(item)
    );
    const skills = [
      ...groups.map((group) => group[0]!),
      ...groups.flatMap((group) => group.slice(1))
    ];
    if (skills.length > ATTACHED_CONTEXT_MAX_ITEMS)
      notices.push(
        `Cloud skill resource limit reached; ${skills.length - ATTACHED_CONTEXT_MAX_ITEMS} resources were omitted`
      );
    return { skills: skills.slice(0, ATTACHED_CONTEXT_MAX_ITEMS), notices };
  }
}

export const maomaoCloudSkillService = new MaomaoCloudSkillService();
