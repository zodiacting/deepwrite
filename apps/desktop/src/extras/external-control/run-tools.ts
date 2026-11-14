import {
  ExternalAgentRunSchema,
  type ExternalAgentRunInput,
  type ExternalAnswerAgentQuestionInput,
  type ExternalOpenInAppInput,
  type ExternalRunAgentInput,
  type ExternalWindowTarget
} from "@maomaoxiezuo/contracts";
import { ExternalControlError } from "./errors";
import { findLibrary } from "./library-read-tools";
import { assertNoActiveRun, type RunContext } from "./run-context";
import { getWork, readCatalogIndex } from "./work-read-tools";

const { parse: parseRun } = ExternalAgentRunSchema;

async function resolveTarget(
  context: RunContext,
  input: { workId?: string | undefined; libraryId?: string | undefined }
): Promise<ExternalWindowTarget> {
  const { workId, libraryId } = input;
  if ((workId === undefined) === (libraryId === undefined)) {
    throw new ExternalControlError(
      "external.invalid_input",
      "需要且只能传 workId 或 libraryId 其中一个。"
    );
  }
  if (workId) {
    const { type } = await getWork(context.core, { workId });
    return { kind: type, id: workId };
  }
  const { value } = findLibrary(
    await readCatalogIndex(context.core),
    libraryId as string
  );
  return { kind: "library", id: value.id };
}

function assertWindowReady(context: RunContext): void {
  if (!context.rendererReady()) {
    throw new ExternalControlError(
      "external.not_ready",
      "毛毛写作 窗口还没有加载完成。请稍后重试。"
    );
  }
}

export async function openInApp(
  context: RunContext,
  input: ExternalOpenInAppInput
): Promise<{ id: string }> {
  assertWindowReady(context);
  const target = await resolveTarget(context, input);
  await context.windowRequest({ action: "open_target", target });
  return { id: target.id };
}

export async function runAgent(
  context: RunContext,
  input: ExternalRunAgentInput
) {
  assertWindowReady(context);
  assertNoActiveRun(context, [input.workId ?? input.libraryId ?? ""]);
  const target = await resolveTarget(context, input);
  return parseRun(
    await context.windowRequest({
      action: "start_run",
      target,
      message: input.message,
      ...(input.newConversation ? { newConversation: true } : {}),
      ...(input.sessionId ? { sessionId: input.sessionId } : {}),
      ...(input.mode ? { mode: input.mode } : {})
    })
  );
}

export async function getAgentRun(
  context: RunContext,
  input: ExternalAgentRunInput
) {
  return parseRun(
    await context.windowRequest({ action: "run_status", runId: input.runId })
  );
}

export async function answerAgentQuestion(
  context: RunContext,
  input: ExternalAnswerAgentQuestionInput
) {
  return parseRun(
    await context.windowRequest({
      action: "answer_run",
      runId: input.runId,
      answers: input.answers
    })
  );
}

export async function stopAgentRun(
  context: RunContext,
  input: ExternalAgentRunInput
) {
  return parseRun(
    await context.windowRequest({ action: "stop_run", runId: input.runId })
  );
}
