import { useBookBindingsCatalog } from "./useBookBindingsCatalog";
import { computed, reactive, ref, watch } from "vue";
import type {
  LinkedMaterialIdsByKind,
  LinkedSkillIdsByKind,
  MaterialKind,
  SkillKind
} from "@maomaoxiezuo/contracts";
import { bookBindingsTarget as target } from "../stores/bookBindingsDialog";
import { bindingsT } from "../components/bookBindingsLabels";
import { MATERIAL_KINDS, SKILL_KINDS } from "./bookLibraryKinds";

export function useBookBindingsDraft() {
  const sectionIds = ["skill", "material", "team"] as const;
  type Section = (typeof sectionIds)[number];
  const skillKinds: readonly SkillKind[] = [
    "general",
    "plot",
    "style",
    "other"
  ];
  const materialKinds: readonly MaterialKind[] = [
    "character",
    "gimmick",
    "plot",
    "draft",
    "other"
  ];
  const skillLabels = computed(
    () =>
      Object.fromEntries(
        SKILL_KINDS.map(({ id, label }) => [id, label])
      ) as Record<SkillKind, string>
  );
  const materialLabels = computed(
    () =>
      Object.fromEntries(
        MATERIAL_KINDS.map(({ id, label }) => [id, label])
      ) as Record<MaterialKind, string>
  );
  const sectionLabels = computed(() => ({
    skill: bindingsT("skills"),
    material: bindingsT("materials"),
    team: bindingsT("teams")
  }));
  const sectionIcons = {
    skill: "library",
    material: "archive",
    team: "brain"
  } as const;
  const active = ref<Section>("skill");
  const query = ref("");
  const skillKind = ref<SkillKind>("general");
  const materialKind = ref<MaterialKind>("character");
  const savedSkills = ref<LinkedSkillIdsByKind>({
    general: [],
    plot: [],
    style: [],
    other: []
  });
  const savedMaterials = ref<LinkedMaterialIdsByKind>({
    character: [],
    gimmick: [],
    plot: [],
    draft: [],
    other: []
  });
  const selectedSkills = reactive<LinkedSkillIdsByKind>({
    general: [],
    plot: [],
    style: [],
    other: []
  });
  const selectedMaterials = reactive<LinkedMaterialIdsByKind>({
    character: [],
    gimmick: [],
    plot: [],
    draft: [],
    other: []
  });
  const selectedTeams = ref<string[]>([]);
  const savedTeams = ref<string[]>([]);
  const {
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
  } = useBookBindingsCatalog({
    target,
    active,
    query,
    skillKind,
    materialKind,
    selectedSkills,
    selectedMaterials,
    selectedTeams,
    materialKinds
  });
  const selectedIds = computed(() => {
    if (active.value === "skill")
      return new Set(selectedSkills[skillKind.value]);
    if (active.value === "material")
      return new Set(selectedMaterials[materialKind.value]);
    return new Set(selectedTeams.value);
  });
  function toggleMaterialGroup(groupId: string): void {
    const group = materialGroups.value.find(({ id }) => id === groupId);
    if (!group) return;
    for (const { kind, id } of group.members) {
      selectedMaterials[kind] = group.active
        ? selectedMaterials[kind].filter((item) => item !== id)
        : [...new Set([...selectedMaterials[kind], id])];
    }
  }
  function copySkills(value: LinkedSkillIdsByKind): LinkedSkillIdsByKind {
    return {
      general: [...value.general],
      plot: [...value.plot],
      style: [...value.style],
      other: [...value.other]
    };
  }
  function copyMaterials(
    value: LinkedMaterialIdsByKind
  ): LinkedMaterialIdsByKind {
    return {
      character: [...value.character],
      gimmick: [...value.gimmick],
      plot: [...value.plot],
      draft: [...value.draft],
      other: [...value.other]
    };
  }
  function toggle(id: string): void {
    if (active.value === "skill") {
      const kind = skillKind.value;
      selectedSkills[kind] = selectedSkills[kind].includes(id)
        ? selectedSkills[kind].filter((entry) => entry !== id)
        : [...selectedSkills[kind], id];
    } else if (active.value === "material") {
      const kind = materialKind.value;
      selectedMaterials[kind] = selectedMaterials[kind].includes(id)
        ? selectedMaterials[kind].filter((entry) => entry !== id)
        : [...selectedMaterials[kind], id];
    } else {
      selectedTeams.value = selectedTeams.value.includes(id)
        ? selectedTeams.value.filter((entry) => entry !== id)
        : [...selectedTeams.value, id];
    }
  }
  function isDirty(section: Section): boolean {
    if (section === "skill")
      return skillKinds.some(
        (kind) => !sameIds(selectedSkills[kind], savedSkills.value[kind])
      );
    if (section === "material")
      return materialKinds.some(
        (kind) => !sameIds(selectedMaterials[kind], savedMaterials.value[kind])
      );
    return !sameIds(selectedTeams.value, savedTeams.value);
  }
  function sameIds(a: readonly string[], b: readonly string[]): boolean {
    return a.length === b.length && a.every((id) => b.includes(id));
  }
  function remove(section: Section, kind: string, id: string): void {
    if (section === "skill")
      selectedSkills[kind as SkillKind] = selectedSkills[
        kind as SkillKind
      ].filter((entry) => entry !== id);
    else if (section === "material")
      selectedMaterials[kind as MaterialKind] = selectedMaterials[
        kind as MaterialKind
      ].filter((entry) => entry !== id);
    else
      selectedTeams.value = selectedTeams.value.filter((entry) => entry !== id);
  }

  const current = target.value;
  if (current) {
    savedSkills.value = copySkills(current.initialSkills);
    Object.assign(selectedSkills, copySkills(current.initialSkills));
    savedMaterials.value = copyMaterials(current.initialMaterials);
    Object.assign(selectedMaterials, copyMaterials(current.initialMaterials));
  }
  let teamInitialized = false;
  watch(
    [teamsLoaded, teamId],
    ([loaded]) => {
      if (!loaded || !teamId.value || teamInitialized) return;
      teamInitialized = true;
      const ids = [...(teamCatalog.value?.bookBindings?.[teamId.value] ?? [])];
      savedTeams.value = ids;
      selectedTeams.value = [...ids];
    },
    { immediate: true }
  );
  function markLibrariesSaved(): void {
    savedSkills.value = copySkills(selectedSkills);
    savedMaterials.value = copyMaterials(selectedMaterials);
  }
  function markTeamsSaved(): void {
    savedTeams.value = [...selectedTeams.value];
  }
  const overview = computed(() => ({
    skill: skillKinds.flatMap((kind) =>
      selectedSkills[kind].map((id) => ({
        id,
        kind,
        label: skillLabels.value[kind],
        title: titleFor("skill", id),
        missing:
          cloudLoaded.value &&
          !cloudLoading.value &&
          !cloudError.value &&
          !cloudOptions.value.some((item) => item.value === id)
      }))
    ),
    material: materialKinds.flatMap((kind) =>
      selectedMaterials[kind].map((id) => ({
        id,
        kind,
        label: materialLabels.value[kind],
        title: titleFor("material", id),
        missing: !availableMaterials.value.some((item) => item.id === id)
      }))
    ),
    team: selectedTeams.value.map((id) => ({
      id,
      kind: "team",
      label: "",
      title: titleFor("team", id),
      missing: !teamCatalog.value?.teams.some((item) => item.id === id)
    }))
  }));
  const changed = computed(() => sectionIds.some(isDirty));
  return {
    sectionIds,
    sectionLabels,
    sectionIcons,
    skillKinds,
    materialKinds,
    skillLabels,
    materialLabels,
    active,
    query,
    skillKind,
    materialKind,
    cloudLoading,
    cloudError,
    refreshCloud,
    teamsLoaded,
    selectedSkills,
    selectedMaterials,
    selectedTeams,
    enabledTeamName,
    selectedIds,
    items,
    loading,
    emptyText,
    toggle,
    overview,
    remove,
    materialGroups,
    toggleMaterialGroup,
    isDirty,
    changed,
    copySkills,
    copyMaterials,
    markLibrariesSaved,
    markTeamsSaved
  };
}
