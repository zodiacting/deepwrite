import { computed, type Ref } from "vue";
import type {
  LinkedMaterialIdsByKind,
  LinkedSkillIdsByKind,
  MaterialKind,
  SkillKind
} from "@maomaoxiezuo/contracts";
import { agentTeamSupportsBook } from "@maomaoxiezuo/contracts/renderer";
import type { BookBindingsTarget } from "../stores/bookBindingsDialog";
import { bindingsT } from "../components/bookBindingsLabels";
import { useCatalogIndexStore } from "../stores/catalogIndexStore";
import { bindingPickerItems } from "./bookBindingsItems";
import { useBookCloudSkills } from "./useBookCloudSkills";
import { useBookAgentTeamCatalog } from "./useBookAgentTeamBinding";

interface BindingCatalogSelection {
  target: Readonly<Ref<BookBindingsTarget | null>>;
  active: Ref<"skill" | "material" | "team">;
  query: Ref<string>;
  skillKind: Ref<SkillKind>;
  materialKind: Ref<MaterialKind>;
  selectedSkills: LinkedSkillIdsByKind;
  selectedMaterials: LinkedMaterialIdsByKind;
  selectedTeams: Ref<string[]>;
  materialKinds: readonly MaterialKind[];
}
/** Metadata discovery and filtered catalog projection; no instruction loading. */
export function useBookBindingsCatalog(selection: BindingCatalogSelection) {
  const {
    target,
    active,
    query,
    skillKind,
    materialKind,
    selectedSkills,
    selectedMaterials,
    selectedTeams,
    materialKinds
  } = selection;
  const catalogIndex = useCatalogIndexStore();
  const {
    items: cloudItems,
    options: cloudOptions,
    loading: cloudLoading,
    loaded: cloudLoaded,
    error: cloudError,
    refresh: refreshCloud
  } = useBookCloudSkills();
  const { catalog: teamCatalog, loaded: teamsLoaded } =
    useBookAgentTeamCatalog();
  const teamId = computed(() => target.value?.bookId ?? "");
  const teams = computed(() =>
    (teamCatalog.value?.teams ?? []).filter(
      (team) =>
        target.value && agentTeamSupportsBook(team, target.value.workspaceType)
    )
  );
  const availableMaterials = computed(() =>
    (catalogIndex.snapshot?.materials ?? []).filter((item) => !item.isUnbound)
  );
  const enabledTeamName = computed(() => {
    const type = target.value?.workspaceType;
    const enabledId = type
      ? teamCatalog.value?.enabledTeamIds[type]
      : undefined;
    return teams.value.find((team) => team.id === enabledId)?.name;
  });
  const items = computed(() => {
    if (active.value === "skill") {
      return bindingPickerItems(
        cloudItems.value.map((item) => ({
          id: `cloud:${item.skillId}`,
          title: item.name,
          meta: item.summary || item.description || "",
          tag: item.tags.join(" · ")
        })),
        selectedSkills[skillKind.value],
        query.value
      );
    }
    if (active.value === "material") {
      return bindingPickerItems(
        availableMaterials.value
          .filter(
            (item) =>
              item.materialKind === materialKind.value ||
              item.materialKind === "mixed"
          )
          .map((item) => ({
            id: item.id,
            title: item.title,
            meta: item.overview,
            tag: [item.parentGenre, item.subGenre].filter(Boolean).join(" · ")
          })),
        selectedMaterials[materialKind.value],
        query.value
      );
    }
    return bindingPickerItems(
      teams.value.map((team) => ({
        id: team.id,
        title: team.name,
        tag:
          team.id ===
          teamCatalog.value?.enabledTeamIds[
            target.value?.workspaceType ?? "short"
          ]
            ? bindingsT("enabled")
            : ""
      })),
      selectedTeams.value,
      query.value
    );
  });
  const materialGroups = computed(() =>
    (catalogIndex.snapshot?.materialGroups ?? []).flatMap((group) => {
      const members = materialKinds.flatMap((kind) => {
        const id = group.members[kind];
        return id &&
          availableMaterials.value.some(
            (item) =>
              item.id === id &&
              (item.materialKind === kind || item.materialKind === "mixed")
          )
          ? [{ kind, id }]
          : [];
      });
      if (
        !members.length ||
        !group.title
          .toLocaleLowerCase()
          .includes(query.value.trim().toLocaleLowerCase())
      )
        return [];
      return [
        {
          id: group.id,
          title: group.title,
          members,
          active: members.every(({ kind, id }) =>
            selectedMaterials[kind].includes(id)
          )
        }
      ];
    })
  );
  const loading = computed(() =>
    active.value === "skill"
      ? cloudLoading.value
      : active.value === "team"
        ? !teamsLoaded.value
        : !catalogIndex.snapshot
  );
  const emptyText = computed(() =>
    loading.value
      ? bindingsT("loading")
      : query.value.trim()
        ? bindingsT("noMatches")
        : bindingsT(
            active.value === "skill"
              ? "noSkills"
              : active.value === "material"
                ? "noMaterials"
                : "noTeams"
          )
  );

  function titleFor(
    section: "skill" | "material" | "team",
    id: string
  ): string {
    if (section === "skill")
      return cloudOptions.value.find((item) => item.value === id)?.label ?? id;
    if (section === "material")
      return (
        availableMaterials.value.find((item) => item.id === id)?.title ?? id
      );
    return teamCatalog.value?.teams.find((team) => team.id === id)?.name ?? id;
  }
  return {
    cloudLoading,
    cloudLoaded,
    cloudError,
    refreshCloud,
    teamsLoaded,
    teamCatalog,
    teamId,
    cloudOptions,
    availableMaterials,
    enabledTeamName,
    items,
    materialGroups,
    loading,
    emptyText,
    titleFor
  };
}
