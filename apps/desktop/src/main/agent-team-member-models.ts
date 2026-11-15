import {
  AgentTeamMemberModelDiskSchema,
  AgentTeamMemberModelInputSchema,
  agentTeamMemberModelKey,
  agentTeamMemberParentId,
  withAgentTeamMemberModel,
  type ActiveAgentTeams,
  type AgentProviderRuntimeConfig,
  type AgentTeamCatalogSnapshot,
  type AgentTeamMemberModelBindings,
  type AgentTeamMemberModelInput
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
    if (!hasMember(snapshot, input))
      throw new Error("团队成员不存在或当前账号无权使用，请刷新团队列表。");
    if (input.modelId !== null) await this.requireModel(input.modelId);
    const bindings = withAgentTeamMemberModel(await this.read(), input);
    await atomicWriteAgentTeamJson(
      this.path,
      AgentTeamMemberModelDiskSchema.parse({ version: 1, bindings })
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
        binding.modelId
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
        const modelId = selected.get(
          agentTeamMemberModelKey({
            teamId: team.id,
            parentAgentId: group!.parentAgentId,
            memberId: member.id
          })
        );
        if (!modelId && !inheritByDefault) continue;
        delete member.modelId;
        delete member.thinkingLevel;
        delete member.temperature;
        member.modelMode = "inherit";
        if (!modelId) continue;
        const config =
          models.get(modelId) ?? (await this.requireModel(modelId));
        models.set(modelId, config);
        const settings = resolveModelRunSettings(config, {});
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
