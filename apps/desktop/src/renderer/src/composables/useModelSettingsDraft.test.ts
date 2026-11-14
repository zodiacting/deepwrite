import { createPinia, setActivePinia } from "pinia";
import { effectScope, nextTick, reactive } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DraftModel } from "../components/modelSettingsDraft";
import {
  useModelSettingsDraft,
  type ModelSettingsDraftProps
} from "./useModelSettingsDraft";

const scopes: ReturnType<typeof effectScope>[] = [];

function model(id: string): DraftModel {
  return {
    id,
    label: id,
    provider: "maomao",
    modelId: id,
    api: "openai-completions",
    baseUrl: "https://example.test/v1",
    reasoning: false,
    defaultThinkingLevel: "off",
    thinkingLevelOptions: ["medium"],
    temperatureOptions: [0.1, 0.7, 1],
    hasApiKey: false,
    managedBy: "maomao-writing"
  };
}

function setup() {
  const props = reactive<ModelSettingsDraftProps>({
    active: true,
    modelScope: "custom",
    modelSettings: { models: [model("existing")], defaultModelId: "existing" },
    modelLoading: false,
    modelSaving: false,
    modelError: null,
    modelTestMessage: null,
    testingModelId: null
  });
  const saveModels = vi.fn();
  const scope = effectScope();
  scopes.push(scope);
  const draft = scope.run(() =>
    useModelSettingsDraft(props, {
      saveModels,
      testModel: vi.fn(),
      editorOpened: vi.fn()
    })
  )!;
  return { props, saveModels, draft };
}

beforeEach(() => setActivePinia(createPinia()));
afterEach(() => scopes.splice(0).forEach((scope) => scope.stop()));

describe("model configuration persistence", () => {
  it("tracks only the requested default while saving and reconciles after success", async () => {
    const { props, draft, saveModels } = setup();
    props.modelSettings = {
      models: [model("existing"), model("alternate")],
      defaultModelId: "existing"
    };
    await nextTick();
    draft.setDefaultModel("alternate");
    props.modelSaving = true;
    await nextTick();
    expect(draft.pendingDefaultModelId.value).toBe("alternate");
    expect(draft.draftDefaultModelId.value).toBe("alternate");
    expect(saveModels.mock.calls[0]![0].defaultModelId).toBe("alternate");
    draft.setDefaultModel("existing");
    expect(saveModels).toHaveBeenCalledOnce();

    props.modelSettings = {
      ...props.modelSettings,
      defaultModelId: "alternate"
    };
    props.modelSaving = false;
    await nextTick();
    expect(draft.pendingDefaultModelId.value).toBeNull();
    expect(draft.draftDefaultModelId.value).toBe("alternate");
    draft.setDefaultModel("alternate");
    expect(saveModels).toHaveBeenCalledOnce();
  });

  it("restores the saved default after failure and allows retry", async () => {
    const { props, draft, saveModels } = setup();
    props.modelSettings = {
      models: [model("existing"), model("alternate")],
      defaultModelId: "existing"
    };
    await nextTick();
    draft.setDefaultModel("alternate");
    props.modelSaving = true;
    await nextTick();
    props.modelError = "保存失败";
    props.modelSaving = false;
    await nextTick();
    expect(draft.pendingDefaultModelId.value).toBeNull();
    expect(draft.draftDefaultModelId.value).toBe("existing");
    draft.setDefaultModel("alternate");
    expect(saveModels).toHaveBeenCalledTimes(2);
  });

  it("does not expose deletion for cloud managed models", () => {
    const { draft, saveModels } = setup();
    draft.removeModel("existing");
    expect(saveModels).not.toHaveBeenCalled();
  });

  it("keeps cloud model drafts read-only", () => {
    const { draft, saveModels } = setup();
    draft.editModel(model("existing"));
    expect(draft.modelEditor.value).toBeNull();
    expect(saveModels).not.toHaveBeenCalled();
  });
});
