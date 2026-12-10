import { describe, expect, it, vi } from "vitest";
import { DEFAULT_DUAL_MODEL_WORKFLOW_PREFERENCES } from "../utils/dualModelWorkflowPreferences";
import { useWebnovelOnboardingExecution } from "./useWebnovelOnboardingExecution";

function makePorts(overrides: Record<string, unknown> = {}) {
  return {
    api: () => undefined,
    isSettingsOpen: () => false,
    closeSettings: vi.fn(),
    showConversation: vi.fn(),
    activeBookId: () => null,
    openBook: vi.fn(async () => {}),
    refreshCatalog: vi.fn(async () => {}),
    refreshLongBooks: vi.fn(async () => {}),
    saveBookTeamBinding: vi.fn(async () => {}),
    setAgentTeamMemberModels: vi.fn(async () => {}),
    savePreferences: vi.fn(() => true),
    currentCategory: vi.fn(() => "planning" as const),
    teamLeadActive: vi.fn(() => false),
    selectModel: vi.fn(),
    selectThinking: vi.fn(),
    selectTemperature: vi.fn(),
    selectAgentTeamMode: vi.fn(),
    nextTick: vi.fn(async () => {}),
    drainConversationRegistry: vi.fn(async () => {}),
    updateDraft: vi.fn(),
    sendMessage: vi.fn(async () => {}),
    focusComposer: vi.fn(),
    closeDialog: vi.fn(),
    success: vi.fn(),
    warning: vi.fn(),
    error: vi.fn(),
    ...overrides
  };
}

const input = {
  bookPlan: { mode: "none" as const },
  linkedSkillIdsByKind: { general: [], plot: [], style: [], other: [] },
  skillsLoaded: false,
  selectedTeamId: null,
  selectedTeam: null,
  syncTeam: false,
  teamBindings: [],
  preferences: {
    ...DEFAULT_DUAL_MODEL_WORKFLOW_PREFERENCES,
    planning: { modelId: "planner", thinkingLevel: "high" as const },
    drafting: {
      modelId: "writer",
      thinkingLevel: "off" as const,
      temperature: 0.8
    }
  },
  locale: "zh-CN" as const,
  initialPrompt: "",
  sendImmediately: false
};

describe("useWebnovelOnboardingExecution", () => {
  it.each([true, false])(
    "keeps the selected model despite legacy team and dual-model bindings (%s)",
    async (allBound) => {
      const ports = makePorts({
        api: () => ({ catalog: { index: async () => ({ books: [] }) } }),
        activeBookId: () => "book-1",
        currentCategory: () => "drafting",
        teamLeadActive: () => allBound
      });
      const binding = {
        teamId: "team-1",
        parentAgentId: "short",
        memberId: "writer",
        modelId: "writer"
      };
      const result = await useWebnovelOnboardingExecution(ports).execute({
        ...input,
        bookPlan: {
          mode: "existing",
          bookId: "book-1",
          workspaceType: "short",
          trackPresetId: "none"
        },
        selectedTeamId: binding.teamId,
        selectedTeam: {
          id: binding.teamId,
          name: "Writing team",
          workspaceType: "short",
          settings: {
            parallelSubagents: false,
            teams: [
              {
                parentAgentId: binding.parentAgentId,
                subagents: [
                  {
                    id: "writer",
                    name: "Writer",
                    description: "",
                    enabled: true
                  },
                  {
                    id: "review",
                    name: "Reviewer",
                    description: "",
                    enabled: true
                  }
                ]
              }
            ]
          }
        },
        syncTeam: true,
        teamBindings: allBound
          ? [binding, { ...binding, memberId: "review", modelId: "planner" }]
          : [binding],
        preferences: { ...input.preferences, enabled: true }
      });

      expect(result.ok).toBe(true);
      expect(ports.selectAgentTeamMode).not.toHaveBeenCalled();
      expect(ports.setAgentTeamMemberModels).not.toHaveBeenCalled();
      expect(ports.saveBookTeamBinding).not.toHaveBeenCalled();
      expect(ports.selectModel).not.toHaveBeenCalled();
      expect(ports.savePreferences).not.toHaveBeenCalled();
      expect(ports.selectThinking).not.toHaveBeenCalled();
      expect(ports.selectTemperature).not.toHaveBeenCalled();
    }
  );

  it("does not write model defaults when an old caller submits without a book", async () => {
    const ports = makePorts();
    const result = await useWebnovelOnboardingExecution(ports).execute(input);

    expect(result.ok).toBe(true);
    expect(ports.savePreferences).not.toHaveBeenCalled();
    expect(ports.selectModel).not.toHaveBeenCalled();
    expect(ports.closeDialog).toHaveBeenCalledOnce();
    expect(ports.openBook).not.toHaveBeenCalled();
    expect(ports.sendMessage).not.toHaveBeenCalled();
  });

  it("does not depend on the retired global preference writer", async () => {
    const ports = makePorts({ savePreferences: vi.fn(() => false) });
    const onComplete = vi.fn();
    const result = await useWebnovelOnboardingExecution(ports).execute({
      ...input,
      onComplete
    });

    expect(result.ok).toBe(true);
    expect(onComplete).toHaveBeenCalledWith(true);
    expect(ports.savePreferences).not.toHaveBeenCalled();
    expect(ports.error).not.toHaveBeenCalled();
    expect(ports.closeDialog).toHaveBeenCalledOnce();
  });

  it("writes a selected narrative mode into an existing book AGENTS.md", async () => {
    const writeWritingContext = vi.fn(async () => ({}));
    const api = {
      catalog: {
        index: vi.fn(async () => ({
          books: [
            {
              id: "book-1",
              title: "Book",
              workspaceType: "short"
            }
          ]
        })),
        readWritingContext: vi.fn(async ({ bookId }: { bookId: string }) => ({
          bookId,
          content: "# Book rules",
          truncated: false
        })),
        writeWritingContext
      }
    };
    const ports = makePorts({
      api: () => api,
      activeBookId: () => "book-1"
    });
    const result = await useWebnovelOnboardingExecution(ports).execute({
      ...input,
      bookPlan: {
        mode: "existing",
        bookId: "book-1",
        workspaceType: "short",
        trackPresetId: "none",
        narrativeMode: "standard_webnovel"
      }
    });

    expect(result.ok).toBe(true);
    expect(writeWritingContext).toHaveBeenCalledWith(
      expect.objectContaining({
        bookId: "book-1",
        content: expect.stringContaining("mode: standard_webnovel")
      })
    );
  });

  it.each(["hub", "create-book"] as const)(
    "reports the successful %s action to the UI",
    async (afterSave) => {
      const onSaved = vi.fn();
      const onComplete = vi.fn();
      const ports = makePorts({ onSaved });
      const result = await useWebnovelOnboardingExecution(ports).execute({
        ...input,
        afterSave,
        onComplete
      });

      expect(result.ok).toBe(true);
      expect(onSaved).toHaveBeenCalledWith(afterSave);
      expect(onComplete).toHaveBeenCalledWith(true);
      expect(ports.closeDialog).not.toHaveBeenCalled();
    }
  );
});
