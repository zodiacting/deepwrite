// @vitest-environment deepwrite-renderer
import { nextTick } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  AgentTeamCatalogView,
  AgentTeamProfileView,
  CloudSkillCatalogItem,
  LinkedSkillIdsByKind,
  ModelConfig
} from "@maomaoxiezuo/contracts/renderer";
import {
  DEFAULT_DUAL_MODEL_WORKFLOW_PREFERENCES,
  type DualModelWorkflowPreferences
} from "../utils/dualModelWorkflowPreferences";
import { BindingNode, renderBindings } from "./bookBindings.test-support";
import WebnovelOnboardingDialog from "./WebnovelOnboardingDialog.vue";

const models: ModelConfig[] = [
  {
    id: "planner-model",
    label: "规划模型",
    provider: "openai",
    modelId: "planner-v1",
    api: "openai-completions",
    baseUrl: "https://example.test/v1",
    reasoning: true,
    defaultThinkingLevel: "high",
    thinkingLevelOptions: ["low", "medium", "high"],
    temperatureOptions: [0.2, 0.7, 1],
    hasApiKey: true,
    managedBy: "maomao-writing"
  },
  {
    id: "writer-model",
    label: "写作模型",
    provider: "openai",
    modelId: "writer-v1",
    api: "openai-completions",
    baseUrl: "https://example.test/v1",
    reasoning: true,
    defaultThinkingLevel: "off",
    thinkingLevelOptions: ["low", "medium", "high"],
    temperatureOptions: [0.2, 0.7, 1],
    hasApiKey: true,
    managedBy: "maomao-writing"
  }
];
const team: AgentTeamProfileView = {
  id: "team-a",
  name: "云端创作团队",
  workspaceType: "long",
  settings: {
    parallelSubagents: false,
    teams: [
      {
        parentAgentId: "long",
        subagents: [
          {
            id: "planner",
            name: "剧情策划",
            description: "负责规划剧情和章卡",
            enabled: true
          },
          {
            id: "writer",
            name: "正文写手",
            description: "负责撰写正文",
            enabled: true
          }
        ]
      }
    ]
  }
};
const teamCatalog = {
  enabledTeamIds: { long: team.id },
  builtinSubagents: {},
  teams: [team],
  bookBindings: {}
} as unknown as AgentTeamCatalogView;
const skill = {
  skillId: "webnovel-method",
  slug: "webnovel-method",
  name: "网文节奏法",
  summary: "控制开篇与章末钩子",
  tags: [],
  status: "published",
  defaultChannel: "stable",
  latestByChannel: {}
} as CloudSkillCatalogItem;
const noSkills: LinkedSkillIdsByKind = {
  general: [],
  plot: [],
  style: [],
  other: []
};
const existingBook = {
  id: "book-old",
  title: "已有长篇",
  workspaceType: "long" as const,
  linkedSkillIdsByKind: {
    general: ["cloud:already-bound"],
    plot: [],
    style: [],
    other: []
  }
};
const cleanup: Array<() => void> = [];
let documentTarget: EventTarget & { activeElement?: BindingNode };

beforeEach(() => {
  documentTarget = new EventTarget();
  vi.stubGlobal("document", documentTarget);
  vi.stubGlobal(
    "window",
    Object.assign(new EventTarget(), { innerWidth: 1000, innerHeight: 800 })
  );
  for (const name of ["Node", "HTMLElement", "HTMLButtonElement"])
    vi.stubGlobal(name, BindingNode);
});

afterEach(() => {
  cleanup.splice(0).forEach((dispose) => dispose());
  vi.unstubAllGlobals();
});

function mount() {
  const save = vi.fn();
  const close = vi.fn();
  const view = renderBindings(WebnovelOnboardingDialog, {
    open: true,
    models,
    preferences: DEFAULT_DUAL_MODEL_WORKFLOW_PREFERENCES,
    currentCategory: "planning",
    books: [existingBook],
    activeBookId: null,
    activeWorkspaceType: null,
    agentTeamCatalog: teamCatalog,
    teamTargets: [],
    onSave: save,
    onClose: close
  });
  cleanup.push(() => view.app.unmount());
  const state = (view.vm.$ as unknown as { setupState: Record<string, any> })
    .setupState;
  return {
    ...view,
    state,
    save,
    close,
    bodyNodes: view.nodes().filter((node) => node instanceof BindingNode)
  };
}

describe("WebnovelOnboardingDialog", () => {
  it("initializes immediately when mounted under the parent v-if", () => {
    const view = mount();
    expect(view.state.planning.modelId).toBe("planner-model");
    expect(view.state.drafting.modelId).toBe("writer-model");
    expect(view.state.autoSwitch).toBe(true);
    expect(view.state.syncTeam).toBe(true);
    expect(view.state.bookMode).toBe("create");
    expect(view.state.step).toBe(1);
    expect(
      view.bodyNodes.some((node) => node.text.includes("新建一部网文作品"))
    ).toBe(true);
  });

  it("covers all three steps, team roles, opt-in cloud skills, and the submit payload", async () => {
    const view = mount();
    view.state.title = "星海长夜";
    view.state.genre = "玄幻";
    view.state.createWorkspaceType = "long";
    view.state.step = 2;
    await nextTick();
    view.state.selectedTeamId = team.id;
    view.state.cloudSkills = [skill];
    view.state.skillsLoaded = true;
    await nextTick();

    expect(
      view.state.teamMemberTargets.map(
        (member: { role: string }) => member.role
      )
    ).toEqual(["planning", "drafting"]);
    expect(view.state.skillSelected(skill.skillId)).toBe(false);
    expect(
      view
        .nodes()
        .some(
          (node) =>
            node instanceof BindingNode && node.text.includes("网文节奏法")
        )
    ).toBe(true);

    view.state.toggleSkill(skill, true);
    expect(view.state.skillSelected(skill.skillId)).toBe(true);
    expect(view.state.linkedSkillIdsByKind.general).toEqual([
      "cloud:webnovel-method"
    ]);
    view.state.step = 3;
    view.state.initialPrompt = "先搭建黄金三章规划。";
    await nextTick();
    expect(
      view
        .nodes()
        .some(
          (node) =>
            node instanceof BindingNode &&
            node.text.includes("确认实际生效的配置")
        )
    ).toBe(true);
    expect(
      view
        .nodes()
        .some(
          (node) =>
            node instanceof BindingNode && node.text.includes("星海长夜")
        )
    ).toBe(true);

    (view.state.saveAndApply as (send: boolean) => void)(true);
    expect(view.save).toHaveBeenCalledWith(
      expect.objectContaining({
        bookPlan: {
          mode: "create",
          workspaceType: "long",
          title: "星海长夜",
          genre: "玄幻",
          trackPresetId: "fanqie_fast"
        },
        preferences: expect.objectContaining({
          planning: { modelId: "planner-model", thinkingLevel: "high" },
          drafting: {
            modelId: "writer-model",
            thinkingLevel: "off",
            temperature: 0.7
          }
        } satisfies Partial<DualModelWorkflowPreferences>),
        teamBindings: expect.arrayContaining([
          expect.objectContaining({
            teamId: team.id,
            memberId: "planner"
          }),
          expect.objectContaining({ teamId: team.id, memberId: "writer" })
        ]),
        linkedSkillIdsByKind: {
          general: ["cloud:webnovel-method"],
          plot: [],
          style: [],
          other: []
        },
        skillsLoaded: true,
        selectedTeamId: team.id,
        selectedTeam: team,
        syncTeam: true,
        initialPrompt: "先搭建黄金三章规划。",
        sendImmediately: true,
        locale: "zh-CN"
      })
    );
  });

  it("switches to an existing book and never preselects every cloud skill", async () => {
    const view = mount();
    view.state.bookMode = "existing";
    view.state.existingWorkspaceType = "long";
    view.state.selectedBookId = existingBook.id;
    view.state.step = 1;
    await nextTick();
    expect(view.state.selectedTeamId).toBeNull();
    expect(view.state.linkedSkillIdsByKind).toEqual(
      existingBook.linkedSkillIdsByKind
    );
    expect(view.state.skillSelected("webnovel-method")).toBe(false);
    expect(view.state.createTrackPresetId).toBe("fanqie_fast");
    expect(view.state.existingTrackPresetId).toBe("none");
  });
});
