import { computed, ref, shallowRef, onMounted } from "vue";
import {
  FusionIdeaDraftSchema,
  FusionDecisionsSchema,
  type FusionIdeaChange,
  type FusionIdeaShelf,
  type FusionIdeaDraft,
  type FusionIdea
} from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../i18n";
import { uiMessage } from "../ui-feedback";
import type { ReviewedIdea } from "../utils/fusionDecisions";
import { emptyIdea, ideaFields } from "../utils/fusionIncubator";
import type { IncubatorSeed } from "./fusionIncubatorContext";

const t = createScopedTranslator("components.longWorkspaceModule");
export function useFusionIncubator(seed: IncubatorSeed) {
  const api = window.maomaoxiezuo?.fusionLibrary;
  const shelf = shallowRef<FusionIdeaShelf>();
  const idea = shallowRef<FusionIdea>();
  const versionId = ref("");
  const version = computed(() =>
    idea.value?.versions.find((v) => v.id === versionId.value)
  );
  const draft = ref<FusionIdeaDraft>({ ...emptyIdea, ...seed });
  const dirty = computed(
    () =>
      JSON.stringify(draft.value) !==
      JSON.stringify(version.value?.draft ?? emptyIdea)
  );
  const busy = ref(false);
  const saved = computed(() => !!version.value && !dirty.value);
  const hasChanges = () => dirty.value && !window.confirm(t("incDiscard"));
  function select(next?: FusionIdea, id = next?.versions.at(-1)?.id) {
    idea.value = next;
    versionId.value = id ?? "";
    draft.value = { ...(version.value?.draft ?? emptyIdea) };
  }
  async function load() {
    if (busy.value) return;
    if (!api) {
      uiMessage.error(t("geneLoadError"));
      return;
    }
    busy.value = true;
    try {
      const result = await api.listIdeas();
      shelf.value = result;
      if (!dirty.value) select(result.ideas[0]);
    } catch {
      uiMessage.error(t("geneLoadError"));
    } finally {
      busy.value = false;
    }
  }
  onMounted(load);
  async function change(input: FusionIdeaChange) {
    if (!api || busy.value) return;
    busy.value = true;
    try {
      const result = await api.changeIdea(input);
      shelf.value = result.shelf;
      switch (result.status) {
        case "saved":
        case "deleted":
          select(result.shelf.ideas[0]);
          uiMessage.success(
            t(result.status === "saved" ? "incSaved" : "incDeleted")
          );
          return true;
        case "conflict": {
          // Refresh the expected head but keep the author's unsaved branch intact.
          const latest = result.shelf.ideas.find(
            (i) => i.id === idea.value?.id
          );
          idea.value = latest;
          if (!latest) versionId.value = "";
          uiMessage.warning(t("incConflict"));
          break;
        }
        case "duplicate":
          uiMessage.info(t("incDuplicate"));
          break;
        case "full":
          uiMessage.warning(t("incFull"));
          break;
      }
    } catch {
      uiMessage.error(t("incSaveError"));
    } finally {
      busy.value = false;
    }
  }
  function save(review?: ReviewedIdea) {
    if (!shelf.value || busy.value) return;
    if (review && !saved.value) {
      uiMessage.warning(t("incConflict"));
      return;
    }
    const parsed = FusionIdeaDraftSchema.safeParse(
      review?.draft ?? draft.value
    );
    const decisions = FusionDecisionsSchema.safeParse(
      review?.decisions ?? version.value?.decisions ?? []
    );
    if (!decisions.success) {
      uiMessage.warning(t("memInvalid"));
      return;
    }
    if (!parsed.success) {
      uiMessage.warning(t("incInvalid"));
      return;
    }
    const shelfKey = shelf.value.shelfKey;
    const head = idea.value?.versions.at(-1);
    return change(
      idea.value && head && version.value
        ? {
            action: "append",
            shelfKey,
            ideaId: idea.value.id,
            expectedHead: head.id,
            parentId: version.value.id,
            ...(review || decisions.data.length
              ? { decisions: decisions.data }
              : {}),
            ...(review?.branchIndex !== undefined
              ? { branchIndex: review.branchIndex }
              : {}),
            draft: parsed.data
          }
        : { action: "create", shelfKey, draft: parsed.data }
    );
  }
  // Only the unedited, complete opening can take this shortcut. Compare every
  // field, not the title; never inherit a different idea's decision history.
  async function saveForBook() {
    const currentShelf = shelf.value;
    if (!currentShelf || busy.value) return false;
    const parsed = FusionIdeaDraftSchema.safeParse({ ...emptyIdea, ...seed });
    if (
      !parsed.success ||
      !parsed.data.genre ||
      !parsed.data.hook ||
      !parsed.data.arc
    ) {
      uiMessage.warning(t("incInvalid"));
      return false;
    }
    const matches = (item: FusionIdea["versions"][number] | undefined) =>
      item &&
      !item.decisions?.length &&
      ideaFields.every((key) => item.draft[key] === parsed.data[key]);
    if (!saved.value) {
      const existing = currentShelf.ideas.find((row) =>
        matches(row.versions.at(-1))
      );
      if (existing) select(existing);
      else if (!(await save())) return false;
    }
    if (
      shelf.value?.shelfKey !== currentShelf.shelfKey ||
      !saved.value ||
      !matches(version.value)
    ) {
      uiMessage.warning(t("incConflict"));
      return false;
    }
    return true;
  }
  function remove() {
    const head = idea.value?.versions.at(-1);
    if (
      !shelf.value ||
      !idea.value ||
      !head ||
      busy.value ||
      dirty.value ||
      !window.confirm(
        t("incConfirmDelete", {
          title: head.draft.title,
          count: idea.value.versions.length
        })
      )
    )
      return;
    return change({
      action: "delete",
      shelfKey: shelf.value.shelfKey,
      ideaId: idea.value.id,
      expectedHead: head.id
    });
  }
  // Recheck account and saved version before sharing outside the private shelf.
  async function verifyVersion() {
    const current = version.value;
    if (!api || !current || !saved.value) return false;
    const fresh = await api.listIdeas();
    return (
      fresh.shelfKey === shelf.value?.shelfKey &&
      current === version.value &&
      saved.value &&
      fresh.ideas.some(
        (i) =>
          i.id === idea.value?.id && i.versions.some((v) => v.id === current.id)
      )
    );
  }
  return {
    shelf,
    idea,
    version,
    versionId,
    draft,
    dirty,
    saved,
    busy,
    load,
    select,
    hasChanges,
    save,
    saveForBook,
    remove,
    verifyVersion
  };
}
