import {
  EXTERNAL_CONTROL_PROTOCOL_VERSION,
  GetAppStatusResultSchema,
  findExternalControlTool,
  type ExternalAgentRunInput,
  type ExternalAnswerAgentQuestionInput,
  type ExternalGetLibraryInput,
  type ExternalGetWorkInput,
  type ExternalListLibrariesInput,
  type ExternalListWorksInput,
  type ExternalOpenInAppInput,
  type ExternalReadDocumentInput,
  type ExternalReadEntryInput,
  type ExternalRunAgentInput,
  type ExternalSearchTextInput
} from "@maomaoxiezuo/contracts";
import { ExternalControlError } from "./errors";
import { getLibrary, listLibraries, readEntry } from "./library-read-tools";
import { queueExternalOperation } from "./operation-queue";
import type { RunContext } from "./run-context";
import {
  answerAgentQuestion,
  getAgentRun,
  openInApp,
  runAgent,
  stopAgentRun
} from "./run-tools";
import { searchText } from "./search-text";
import { getWork, listWorks, readDocument } from "./work-read-tools";

export interface ExternalControlAppState extends RunContext {
  appVersion: string;
  platform: NodeJS.Platform;
  dataDirectory(): string;
}

/** Only named, schema-validated capabilities can reach the app. */
export async function callExternalControlTool(
  state: ExternalControlAppState,
  name: string,
  rawArguments: Record<string, unknown>,
  assertAllowed: () => void = () => undefined
): Promise<unknown> {
  const tool = findExternalControlTool(name);
  if (!tool)
    throw new ExternalControlError(
      "external.invalid_input",
      "未知或未开放的工具。"
    );
  const parsed = tool.inputSchema.safeParse(rawArguments);
  if (!parsed.success)
    throw new ExternalControlError(
      "external.invalid_input",
      `${name} 参数格式无效：${parsed.error.issues.map((issue) => issue.path.join(".")).join(", ")}。`
    );
  const input = <T>() => parsed.data as T;
  const runContext = {
    ...state,
    windowRequest: (request: Parameters<RunContext["windowRequest"]>[0]) => {
      assertAllowed();
      return state.windowRequest(request);
    }
  };
  const dispatch = async (): Promise<unknown> => {
    assertAllowed();
    switch (name) {
      case "get_app_status":
        return GetAppStatusResultSchema.parse({
          appVersion: state.appVersion,
          protocolVersion: EXTERNAL_CONTROL_PROTOCOL_VERSION,
          platform: state.platform,
          rendererReady: state.rendererReady(),
          activeRunCount: state.activeRunCount(),
          permissionMode: state.generalSettings().permissionMode,
          crossStageAutoApprove: false
        });
      case "list_works":
        return listWorks(state.core, input<ExternalListWorksInput>());
      case "get_work":
        return getWork(state.core, input<ExternalGetWorkInput>());
      case "read_document":
        return readDocument(state.core, input<ExternalReadDocumentInput>());
      case "search_text":
        return searchText(state.core, input<ExternalSearchTextInput>());
      case "list_libraries":
        return listLibraries(state.core, input<ExternalListLibrariesInput>());
      case "get_library":
        return getLibrary(state.core, input<ExternalGetLibraryInput>());
      case "read_entry":
        return readEntry(state.core, input<ExternalReadEntryInput>());
      case "open_in_app":
        return openInApp(runContext, input<ExternalOpenInAppInput>());
      case "run_agent":
        return runAgent(runContext, input<ExternalRunAgentInput>());
      case "get_agent_run":
        return getAgentRun(runContext, input<ExternalAgentRunInput>());
      case "answer_agent_question":
        return answerAgentQuestion(
          runContext,
          input<ExternalAnswerAgentQuestionInput>()
        );
      case "stop_agent_run":
        return stopAgentRun(runContext, input<ExternalAgentRunInput>());
      default:
        throw new ExternalControlError(
          "external.invalid_input",
          "工具尚未开放。"
        );
    }
  };
  return tool.annotations.readOnlyHint ||
    ["answer_agent_question", "stop_agent_run"].includes(name)
    ? dispatch()
    : queueExternalOperation(state, dispatch);
}
