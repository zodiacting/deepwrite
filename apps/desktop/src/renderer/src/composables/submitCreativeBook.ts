import type { CreateCreativeBookPayload } from "../components/WorkspaceDialogLayer.types";
import type { CreativeBookCreationOptions } from "./useCreativeBookCreation";
import { withShortBookDefaultPlotStages } from "../utils/shortBookDefaultPlotStages";
export async function submitCreativeBook(
  input: CreateCreativeBookPayload,
  options: CreativeBookCreationOptions
): Promise<string | null> {
  // Creation inputs are JSON data, but dialog refs wrap nested bindings in
  // Vue proxies. Snapshot them before contextBridge copies the arguments;
  // Preload's schema validation runs after that boundary and cannot fix this.
  input = JSON.parse(JSON.stringify(input)) as CreateCreativeBookPayload;
  if (input.workspaceType === "long") {
    const {
      workspaceType: _workspaceType,
      webnovelSetup: _setup,
      creationMode: _creationMode,
      ...book
    } = input;
    return options.createLong(book);
  }
  const {
    webnovelSetup: _setup,
    creationMode: _creationMode,
    ...bookInput
  } = input;
  const result = await options.createShort(
    input.templateId
      ? bookInput
      : withShortBookDefaultPlotStages(
          bookInput,
          options.settings.value,
          options.catalog.value?.creativePlotStages ?? []
        )
  );
  return typeof result === "string" ? result : null;
}
