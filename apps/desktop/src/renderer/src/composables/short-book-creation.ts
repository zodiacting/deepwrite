import { createScopedTranslator } from "../i18n";
import type { Book } from "@maomaoxiezuo/contracts";
import { bindCreatedBookAgentTeams } from "./useBookAgentTeamBinding";
import type {
  CreateShortOrScriptBookInput,
  ShortBookLifecycleCoordinatorOptions
} from "./useShortBookLifecycleCoordinator";

const t = createScopedTranslator("workspace");
export function createShortBookCreator<Lease>(
  options: Pick<
    ShortBookLifecycleCoordinatorOptions,
    "catalog" | "state" | "resources" | "notifications"
  > & {
    acquirePendingLease(lane: "catalog"): Lease | null;
    runWithLease<Value>(
      lease: Lease,
      task: () => Promise<Value>
    ): Promise<Value>;
    leaseIsOwned(lease: Lease): boolean;
    leaseCanPublish(lease: Lease): boolean;
    refreshAfterDurableMutation(): Promise<boolean>;
    errorMessage(error: unknown, fallback: string): string;
  }
) {
  const {
    catalog,
    state,
    resources,
    notifications,
    acquirePendingLease,
    runWithLease,
    leaseIsOwned,
    leaseCanPublish,
    refreshAfterDurableMutation,
    errorMessage
  } = options;
  async function createBook(
    input: CreateShortOrScriptBookInput
  ): Promise<string | null> {
    const api = catalog.api();
    if (!api) {
      notifications.warning(
        t(
          "creativeBookCreation.theBrowserPreviewCannotSaveProjectsCreateProjectsIn"
        )
      );
      return null;
    }
    const lease = acquirePendingLease("catalog");
    if (!lease) return null;
    let createdBookId: string | null = null;
    await runWithLease(lease, async () => {
      let created: Book | null = null;
      try {
        created = input.templateId
          ? await api.createBookFromTemplate({
              templateId: input.templateId,
              title: input.title
            })
          : input.workspaceType === "script"
            ? await api.createScriptBook({
                defaultPlotStageIds: input.defaultPlotStageIds,
                title: input.title,
                genre: input.genre,
                characterFormat: input.characterFormat,
                linkedMaterialIdsByKind: input.linkedMaterialIdsByKind,
                linkedSkillIdsByKind: input.linkedSkillIdsByKind
              })
            : await api.createShortBook({
                title: input.title,
                genre: input.genre,
                characterFormat: input.characterFormat,
                defaultPlotStageIds: input.defaultPlotStageIds,
                linkedMaterialIdsByKind: input.linkedMaterialIdsByKind,
                linkedSkillIdsByKind: input.linkedSkillIdsByKind
              });
        if (created) {
          createdBookId = created.id;
          await bindCreatedBookAgentTeams(
            created.id,
            input.workspaceType,
            input.linkedAgentTeamIds
          );
        }
        if (!created || !leaseIsOwned(lease)) return createdBookId;

        let directoryRefreshFailed = false;
        try {
          await catalog.refreshWorkspaceDirectory();
        } catch {
          directoryRefreshFailed = true;
        }
        if (!leaseIsOwned(lease)) return createdBookId;
        const refreshed = await refreshAfterDurableMutation();
        if (!leaseIsOwned(lease)) return createdBookId;

        state.createBookDialogOpen.value = false;
        if (!refreshed || directoryRefreshFailed) {
          if (leaseCanPublish(lease)) {
            notifications.warning(
              t(
                "shortBookCreation.createdButFailedToRefreshTheProjectListRefresh",
                {
                  value:
                    input.workspaceType === "script"
                      ? t("catalogWorkspace.screenplay")
                      : t("catalogWorkspace.shortStory"),
                  title: created.title
                }
              )
            );
          }
          return createdBookId;
        }
        await resources.settleUi();
        if (!leaseCanPublish(lease)) return createdBookId;
        await resources.selectPreferredBook(created.id);
        if (leaseCanPublish(lease)) {
          notifications.success(
            t(
              "shortBookCreation.createdAndSavedTheMaterialAndSkillLibraryLinks",
              {
                value:
                  input.workspaceType === "script"
                    ? t("catalogWorkspace.screenplay")
                    : t("catalogWorkspace.shortStory"),
                title: created.title
              }
            )
          );
        }
        return createdBookId;
      } catch (error: unknown) {
        if (!leaseCanPublish(lease)) return createdBookId;
        if (created) {
          state.createBookDialogOpen.value = false;
          notifications.warning(
            t(
              "shortBookCreation.createdProjectButFailedToRefreshTheLocalList",
              { title: created.title }
            )
          );
        } else {
          notifications.error(
            errorMessage(error, t("shortBookCreation.failedToCreateProject"))
          );
        }
        return createdBookId;
      }
    });
    return createdBookId;
  }

  return createBook;
}
