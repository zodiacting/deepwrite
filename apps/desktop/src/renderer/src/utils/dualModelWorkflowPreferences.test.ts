import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_DUAL_MODEL_WORKFLOW_PREFERENCES,
  applyDualModelStageSlot,
  updateDualModelWorkflowPreferences,
  useDualModelWorkflowPreferences,
  DUAL_MODEL_WORKFLOW_STORAGE_KEY,
  loadDualModelWorkflowPreferences,
  parseDualModelWorkflowPreferences,
  resolveEffectiveStageCategory,
  saveDualModelWorkflowPreferences,
  stageCategoryForLongRoot,
  stageCategoryForShortStage
} from "./dualModelWorkflowPreferences";

describe("dual model workflow preferences", () => {
  it("uses safe defaults for missing, invalid, and unavailable storage", () => {
    expect(parseDualModelWorkflowPreferences(null)).toEqual(
      DEFAULT_DUAL_MODEL_WORKFLOW_PREFERENCES
    );
    expect(parseDualModelWorkflowPreferences("{")).toEqual(
      DEFAULT_DUAL_MODEL_WORKFLOW_PREFERENCES
    );
    expect(
      loadDualModelWorkflowPreferences({
        getItem: () => {
          throw Error("storage denied");
        }
      })
    ).toEqual(DEFAULT_DUAL_MODEL_WORKFLOW_PREFERENCES);
  });

  it("reads and writes validated preferences under the stable key", () => {
    let savedKey = "";
    let savedValue = "";
    const value = {
      enabled: true,
      planning: { modelId: "reasoner", thinkingLevel: "high" as const },
      drafting: {
        modelId: "writer",
        thinkingLevel: "off" as const,
        temperature: 0.7
      },
      onboardingDismissed: true
    };
    expect(
      saveDualModelWorkflowPreferences(
        {
          setItem(key, stored) {
            savedKey = key;
            savedValue = stored;
          }
        },
        value
      )
    ).toBe(true);
    expect(savedKey).toBe(DUAL_MODEL_WORKFLOW_STORAGE_KEY);
    expect(
      loadDualModelWorkflowPreferences({ getItem: () => savedValue })
    ).toEqual({ ...value, enabled: false });
    expect(
      saveDualModelWorkflowPreferences(
        {
          setItem: () => {
            throw Error("quota");
          }
        },
        value
      )
    ).toBe(false);
  });

  it("cannot activate or apply legacy slots even if callers pass enabled preferences", () => {
    const legacy = {
      ...DEFAULT_DUAL_MODEL_WORKFLOW_PREFERENCES,
      enabled: true,
      planning: { modelId: "planner" },
      drafting: { modelId: "writer" }
    };
    updateDualModelWorkflowPreferences(legacy);
    expect(useDualModelWorkflowPreferences().preferences.value).toEqual({
      ...legacy,
      enabled: false
    });
    const actions = {
      selectModel: vi.fn(),
      selectThinking: vi.fn(),
      selectTemperature: vi.fn()
    };
    expect(applyDualModelStageSlot("planning", [], actions, legacy)).toBe(
      false
    );
    expect(applyDualModelStageSlot("drafting", [], actions, legacy)).toBe(
      false
    );
    for (const action of Object.values(actions))
      expect(action).not.toHaveBeenCalled();
    updateDualModelWorkflowPreferences(DEFAULT_DUAL_MODEL_WORKFLOW_PREFERENCES);
  });

  it("maps drafting stages and roots while treating other stages as planning", () => {
    expect(stageCategoryForShortStage("draft")).toBe("drafting");
    expect(stageCategoryForShortStage("outline")).toBe("planning");
    expect(stageCategoryForLongRoot("draft")).toBe("drafting");
    expect(stageCategoryForLongRoot("plot_design")).toBe("planning");
  });

  it("resolves the actual stage without team-specific routing", () => {
    expect(resolveEffectiveStageCategory("drafting")).toBe("drafting");
    expect(resolveEffectiveStageCategory("planning")).toBe("planning");
    expect(resolveEffectiveStageCategory(null)).toBeNull();
  });

  it.each([{ modelId: "flash", thinkingLevel: "off" }, "obsolete-value"])(
    "ignores legacy dispatching data %j without resetting the two slots",
    (dispatching) => {
      const saved = {
        enabled: true,
        onboardingDismissed: true,
        planning: { modelId: "reasoner", thinkingLevel: "high" },
        drafting: { modelId: "writer", thinkingLevel: "off", temperature: 0.9 }
      };
      expect(
        parseDualModelWorkflowPreferences(
          JSON.stringify({ ...saved, dispatching })
        )
      ).toEqual({ ...saved, enabled: false });
    }
  );
});
