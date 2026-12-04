// @vitest-environment deepwrite-renderer
import { nextTick } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AgentUserInputRequestedPayload } from "@maomaoxiezuo/contracts";
import {
  activate,
  BindingNode,
  renderBindings
} from "./bookBindings.test-support";

vi.mock("./AppIcon.vue", () => ({ default: { template: "<i />" } }));
vi.mock("./AgentTeamPromptReview.vue", () => ({
  default: { template: "<div />" }
}));

import AgentUserInputCard from "./AgentUserInputCard.vue";

const cleanup: Array<() => void> = [];
afterEach(() => {
  cleanup.splice(0).forEach((dispose) => dispose());
  vi.unstubAllGlobals();
});

function mountCard(request: AgentUserInputRequestedPayload) {
  vi.stubGlobal(
    "window",
    Object.assign(new EventTarget(), { innerWidth: 1000, innerHeight: 800 })
  );
  vi.stubGlobal("document", new EventTarget());
  vi.stubGlobal("Node", BindingNode);
  vi.stubGlobal("HTMLElement", BindingNode);
  vi.stubGlobal("HTMLButtonElement", BindingNode);
  vi.stubGlobal("HTMLTextAreaElement", BindingNode);
  const view = renderBindings(AgentUserInputCard, {
    request,
    submitting: false
  });
  cleanup.push(() => view.app.unmount());
  return view;
}

const multiQuestionRequest: AgentUserInputRequestedPayload = {
  sessionId: "session-1",
  runId: "run-1",
  requestId: "req-multi",
  toolCallId: "tool-req-multi",
  source: "ask_user_question",
  runtime: {
    provider: "faux",
    model: "test-model",
    mode: "local-faux"
  },
  questions: [
    {
      id: "channel",
      header: "受众频道",
      question: "选择受众频道",
      options: [
        { id: "male", label: "男频" },
        { id: "female", label: "女频" }
      ]
    },
    {
      id: "engine",
      header: "开篇引擎",
      question: "选择开篇引擎",
      options: [
        { id: "craft", label: "实操积累" },
        { id: "fast", label: "强冲突快爽" }
      ]
    }
  ]
};

describe("AgentUserInputCard", () => {
  it("lets users revisit and change earlier answers in multi-question cards before submitting", async () => {
    const view = mountCard(multiQuestionRequest);
    await nextTick();

    const submitted: unknown[] = [];
    vi.spyOn(view.vm.$, "emit").mockImplementation(
      (event: string, payload?: unknown) => {
        if (event === "submit") submitted.push(payload);
      }
    );

    const hasClass = (node: { props: Record<string, unknown> }, name: string) =>
      String(node.props.class ?? "")
        .split(/\s+/u)
        .includes(name);

    const tabs = () =>
      view.nodes().filter((node) => hasClass(node, "agent-user-input-tab"));
    const options = () =>
      view.nodes().filter((node) => hasClass(node, "agent-user-input-option"));
    const backButton = () =>
      view.nodes().find((node) => hasClass(node, "agent-user-input-back"));
    const submitButton = () =>
      view.nodes().find((node) => hasClass(node, "agent-user-input-submit"));

    expect(tabs()).toHaveLength(2);
    expect(backButton()).toBeUndefined();

    // Pick question 1 option -> advances to question 2 without submitting.
    await activate(options()[0]!);
    await nextTick();
    expect(submitted).toHaveLength(0);
    expect(backButton()).toBeDefined();

    // Pick question 2 option -> stays on card so user can review/edit before final confirm.
    await activate(options()[1]!);
    await nextTick();
    expect(submitted).toHaveLength(0);
    expect(String(tabs()[0]!.props.title)).toContain("男频");
    expect(String(tabs()[1]!.props.title)).toContain("强冲突快爽");

    // Navigate back to question 1 via tab and change choice from male to female.
    await activate(tabs()[0]!);
    await nextTick();
    await activate(options()[1]!);
    await nextTick();
    expect(String(tabs()[0]!.props.title)).toContain("女频");

    // Advance to question 2 and confirm final submission with the updated answer.
    await activate(tabs()[1]!);
    await nextTick();
    await activate(submitButton()!);
    await nextTick();

    expect(submitted).toEqual([
      [
        { id: "channel", selectedOptionIds: ["female"] },
        { id: "engine", selectedOptionIds: ["fast"] }
      ]
    ]);
  });

  it("submits immediately on single-choice click when there is only one question", async () => {
    const view = mountCard({
      ...multiQuestionRequest,
      requestId: "req-single",
      questions: [multiQuestionRequest.questions[0]!]
    });
    await nextTick();

    const submitted: unknown[] = [];
    vi.spyOn(view.vm.$, "emit").mockImplementation(
      (event: string, payload?: unknown) => {
        if (event === "submit") submitted.push(payload);
      }
    );

    const options = view.nodes().filter((node) =>
      String(node.props.class ?? "")
        .split(/\s+/u)
        .includes("agent-user-input-option")
    );
    await activate(options[0]!);
    await nextTick();

    expect(submitted).toEqual([
      [{ id: "channel", selectedOptionIds: ["male"] }]
    ]);
  });
});
