import {
  AgentTeamMemberModelDiskSchema,
  AgentTeamMemberModelInputSchema,
  AgentTeamMemberModelsBatchInputSchema,
  agentTeamMemberModelKey,
  agentTeamMemberParentId,
  withAgentTeamMemberModels,
  type ActiveAgentTeams,
  type AgentProviderRuntimeConfig,
  type AgentTeamCatalogSnapshot,
  type AgentTeamMemberModelBindings,
  type AgentTeamMemberModelInput,
  type AgentTeamMemberModelsBatchInput
} from "@maomaoxiezuo/contracts";
import {
  atomicWriteAgentTeamJson,
  readAgentTeamJson
} from "./agent-team-config-migration";
import { resolveModelRunSettings } from "./model-run-settings";
import { ModelNotFoundError } from "./model-config-errors";

export type ResolveTeamMemberModel = (
  modelId: string
) => Promise<AgentProviderRuntimeConfig | undefined>;

function hasMember(
  snapshot: AgentTeamCatalogSnapshot,
  input: AgentTeamMemberModelInput
): boolean {
  return Boolean(
    snapshot.teams
      .find((team) => team.id === input.teamId)
      ?.settings.teams.find(
        (group) => group.parentAgentId === input.parentAgentId
      )
      ?.subagents.some((member) => member.id === input.memberId)
  );
}

/** Uses the catalog store's configuration lock; never stores model bodies or keys. */
export class AgentTeamMemberModels {
  constructor(
    private readonly path: string,
    private readonly resolveModel?: ResolveTeamMemberModel
  ) {}

  async read(): Promise<AgentTeamMemberModelBindings> {
    const raw = await readAgentTeamJson(this.path);
    if (raw === undefined) return [];
    const parsed = AgentTeamMemberModelDiskSchema.safeParse(raw);
    if (!parsed.success)
      throw new Error("团队成员模型绑定配置无效，请检查配置文件后重试。");
    return parsed.data.bindings;
  }

  async forCatalog(
    snapshot: AgentTeamCatalogSnapshot
  ): Promise<AgentTeamMemberModelBindings> {
    return (await this.read()).filter((binding) =>
      hasMember(snapshot, binding)
    );
  }

  async set(
    snapshot: AgentTeamCatalogSnapshot,
    rawInput: AgentTeamMemberModelInput
  ): Promise<void> {
    const input = AgentTeamMemberModelInputSchema.parse(rawInput);
    await this.setBatch(snapshot, { bindings: [input] });
  }

  async setBatch(
    snapshot: AgentTeamCatalogSnapshot,
    rawInput: AgentTeamMemberModelsBatchInput
  ): Promise<void> {
    const { bindings: inputs } =
      AgentTeamMemberModelsBatchInputSchema.parse(rawInput);
    const normalized: AgentTeamMemberModelInput[] = [];
    for (const input of inputs) {
      if (!hasMember(snapshot, input))
        throw new Error("团队成员不存在或当前账号无权使用，请刷新团队列表。");
      if (input.modelId === null) {
        normalized.push(input);
        continue;
      }
      const config = await this.requireModel(input.modelId);
      const settings = resolveModelRunSettings(config, {
        thinkingLevel: input.thinkingLevel,
        temperature: input.temperature
      });
      normalized.push({
        ...input,
        ...(settings.thinkingLevel !== undefined
          ? { thinkingLevel: settings.thinkingLevel }
          : {}),
        ...(settings.thinkingLevel === "off" &&
        settings.temperature !== undefined
          ? { temperature: settings.temperature }
          : {})
      });
    }
    const updated = withAgentTeamMemberModels(await this.read(), normalized);
    await atomicWriteAgentTeamJson(
      this.path,
      AgentTeamMemberModelDiskSchema.parse({ version: 1, bindings: updated })
    );
  }

  private async requireModel(
    modelId: string
  ): Promise<AgentProviderRuntimeConfig> {
    const model = await this.resolveModel?.(modelId).catch((error: unknown) => {
      if (error instanceof ModelNotFoundError) return undefined;
      throw error;
    });
    if (!model)
      throw new Error(
        "成员指定的模型不可用，请在智能体团队中重新选择模型或切回继承当前模型。"
      );
    return model;
  }

  /** Apply before merging teams so colliding member ids keep their own binding. */
  async apply(
    active: ActiveAgentTeams,
    parentAgentId: string,
    bindings: AgentTeamMemberModelBindings | undefined,
    inheritByDefault: boolean
  ): Promise<void> {
    const selected = new Map(
      (bindings ?? []).map((binding) => [
        agentTeamMemberModelKey(binding),
        binding
      ])
    );
    const models = new Map<string, AgentProviderRuntimeConfig>();
    for (const team of active.teams) {
      const group = team.settings.teams.find(
        (candidate) =>
          candidate.parentAgentId ===
          agentTeamMemberParentId(team, parentAgentId)
      );
      for (const member of group?.subagents ?? []) {
        if (!member.enabled) continue;
        const binding = selected.get(
          agentTeamMemberModelKey({
            teamId: team.id,
            parentAgentId: group!.parentAgentId,
            memberId: member.id
          })
        );
        if (!binding && !inheritByDefault) continue;
        delete member.modelId;
        delete member.thinkingLevel;
        delete member.temperature;
        member.modelMode = "inherit";
        if (!binding) continue;
        const modelId = binding.modelId;
        const config =
          models.get(modelId) ?? (await this.requireModel(modelId));
        models.set(modelId, config);
        let settings;
        try {
          settings = resolveModelRunSettings(config, {
            thinkingLevel: binding.thinkingLevel,
            temperature: binding.temperature
          });
        } catch {
          settings = resolveModelRunSettings(config, {});
        }
        Object.assign(member, {
          modelMode: "custom",
          modelId,
          thinkingLevel: settings.thinkingLevel ?? "medium",
          ...(settings.temperature !== undefined
            ? { temperature: settings.temperature }
            : {})
        });
      }
    }
  }
}
