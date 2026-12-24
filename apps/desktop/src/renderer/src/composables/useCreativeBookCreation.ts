import { t } from "../i18n";
import { ref, type Ref } from "vue";
import type {
  CatalogIndexSnapshot,
  CreateLongBookInput,
  WorkspaceAgentSettings
} from "@maomaoxiezuo/contracts";
import type {
  BookAgentTeamChoice,
  CreateCreativeBookPayload,
  CreateBookMode
} from "../components/WorkspaceDialogLayer.types";
import type { CreateShortOrScriptBookInput } from "./useShortBookLifecycleCoordinator";
import { uiMessage } from "../ui-feedback";
import type { CreateBookWebnovelSetupContext } from "./applyCreateBookWebnovelSetup";
export interface CreativeBookCreationOptions {
  open: Ref<boolean>;
  pending(): boolean;
  settings: Ref<WorkspaceAgentSettings[]>;
  catalog: Ref<CatalogIndexSnapshot | null>;
  createShort(input: CreateShortOrScriptBookInput): Promise<string | null>;
  createLong(
    input: CreateLongBookInput & BookAgentTeamChoice
  ): Promise<string | null>;
  webnovelSetupContext?(): Omit<
    CreateBookWebnovelSetupContext,
    "openWorkflowHub"
  >;
  openWorkflowHub?(): void;
  openSettings(category: string): Promise<void>;
}
export function useCreativeBookCreation(options: CreativeBookCreationOptions) {
  const createFromTemplate = ref(false);
  const initialCreationMode = ref<CreateBookMode>("standard");
  function closeCreateBookDialog() {
    if (!options.pending()) options.open.value = false;
  }
  function openCreateBookDialog(
    fromTemplate = false,
    creationMode: CreateBookMode = "standard"
  ) {
    if (!window.maomaoxiezuo) {
      uiMessage.warning(
        t(
          "workspace.creativeBookCreation.theBrowserPreviewCannotSaveProjectsCreateProjectsIn"
        )
      );
      return;
    }
    createFromTemplate.value = fromTemplate;
    initialCreationMode.value = creationMode;
    options.open.value = true;
  }
  async function createCreativeBook(input: CreateCreativeBookPayload) {
    const { submitCreativeBook } = await import("./submitCreativeBook");
    const bookId = await submitCreativeBook(input, options);
    if (bookId && input.webnovelSetup) {
      const { applyCreateBookWebnovelSetup } =
        await import("./applyCreateBookWebnovelSetup");
      const context = options.webnovelSetupContext?.();
      if (context)
        await applyCreateBookWebnovelSetup(bookId, input, {
          ...context,
          openWorkflowHub: () => options.openWorkflowHub?.()
        });
    }
    return bookId;
  }
  async function openTemplateSettings() {
    closeCreateBookDialog();
    await options.openSettings("short-agents");
  }
  return {
    createFromTemplate,
    initialCreationMode,
    closeCreateBookDialog,
    openCreateBookDialog,
    createCreativeBook,
    openTemplateSettings
  };
}
