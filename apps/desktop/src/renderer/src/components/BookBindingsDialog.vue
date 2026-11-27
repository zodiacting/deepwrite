<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import { saveBookAgentTeamBinding } from "../composables/useBookAgentTeamBinding";
import { useBookBindingsDraft } from "../composables/useBookBindingsDraft";
import { createScopedTranslator } from "../i18n";
import { formatError } from "../i18n/errors";
import { bookBindingsTarget as target } from "../stores/bookBindingsDialog";
import { uiMessage } from "../ui-feedback";
import AppIcon from "./AppIcon.vue";
import BookBindingsPicker from "./BookBindingsPicker.vue";
import { bindingsT } from "./bookBindingsLabels";
import "./book-bindings-dialog.css";
const {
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
} = useBookBindingsDraft();
const saving = ref(false);
const confirming = ref(false);
const root = ref<HTMLElement>();
const keepEditingButton = ref<HTMLButtonElement>();
const libraryT = createScopedTranslator("components.bookLibraryBindings");
const menuT = createScopedTranslator("components.longBookActionMenu");
const teamT = createScopedTranslator("components.bookAgentTeamBindings");
const cloudT = createScopedTranslator("workspace.cloudSkills");
const discardT = createScopedTranslator("components.agentTeamCatalogDialogs");
const previousFocus =
  typeof document === "undefined"
    ? null
    : (document.activeElement as HTMLElement | null);
function close(): void {
  if (saving.value) return;
  if (changed.value) {
    confirming.value = true;
    void nextTick(() => keepEditingButton.value?.focus());
  } else target.value?.close();
}
function keepEditing(): void {
  confirming.value = false;
  void nextTick(() => root.value?.focus());
}
async function save(): Promise<void> {
  const current = target.value;
  if (!current || saving.value || !changed.value) return;
  saving.value = true;
  try {
    if (isDirty("skill") || isDirty("material")) {
      await current.saveLibraries({
        linkedSkillIdsByKind: copySkills(selectedSkills),
        linkedMaterialIdsByKind: copyMaterials(selectedMaterials)
      });
      markLibrariesSaved();
      if (target.value !== current) return;
    }
    if (isDirty("team")) {
      await saveBookAgentTeamBinding({
        bookId: current.bookId,
        workspaceType: current.workspaceType,
        teamIds: [...selectedTeams.value]
      });
      markTeamsSaved();
    }
    if (target.value === current) {
      uiMessage.success(bindingsT("saved"));
      current.close();
    }
  } catch (error) {
    if (target.value === current)
      uiMessage.error(formatError(error, bindingsT("failed")));
  } finally {
    saving.value = false;
  }
}
function onKeydown(event: KeyboardEvent): void {
  if (event.key === "Escape") {
    event.stopPropagation();
    if (confirming.value) keepEditing();
    else close();
  }
  if (event.key !== "Tab") return;
  const focusable = [
    ...(root.value?.querySelectorAll<HTMLElement>(
      'button:not(:disabled), input:not(:disabled), [tabindex="0"]'
    ) ?? [])
  ].filter((node) => node.getClientRects().length);
  const first = focusable[0];
  const last = focusable.at(-1);
  if (
    event.shiftKey &&
    (document.activeElement === first || document.activeElement === root.value)
  ) {
    event.preventDefault();
    last?.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first?.focus();
  }
}
onMounted(() => root.value?.focus());
onBeforeUnmount(() => {
  if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
});
</script>

<template>
  <Teleport to="body">
    <div
      v-if="target"
      class="dialog-backdrop"
      @mousedown.self="confirming ? keepEditing() : close()"
    >
      <section
        ref="root"
        tabindex="-1"
        class="workspace-dialog book-bindings-dialog"
        role="dialog"
        @keydown="onKeydown"
        aria-modal="true"
        aria-labelledby="book-bindings-title"
      >
        <header>
          <div>
            <span class="dialog-eyebrow">{{ target.title }}</span>
            <h2 id="book-bindings-title">{{ menuT("bindings") }}</h2>
          </div>
          <button
            class="dialog-close"
            type="button"
            :aria-label="bindingsT('close')"
            :disabled="saving"
            @click="close"
          >
            ×
          </button>
        </header>
        <form
          v-if="!confirming"
          class="book-bindings-form"
          @submit.prevent="save"
        >
          <div class="book-bindings-layout">
            <aside class="book-bindings-overview">
              <h3>{{ bindingsT("currentBindings") }}</h3>
              <section v-for="section in sectionIds" :key="section">
                <button
                  class="book-bindings-section-button"
                  type="button"
                  :aria-current="active === section"
                  @click="active = section"
                >
                  <AppIcon :name="sectionIcons[section]" :size="15" /><span>{{
                    sectionLabels[section]
                  }}</span
                  ><small>{{ overview[section].length }}</small>
                </button>
                <ul
                  v-if="overview[section].length"
                  class="book-bindings-current"
                >
                  <li
                    v-for="item in overview[section]"
                    :key="`${section}:${item.kind}:${item.id}`"
                    :title="item.title"
                    :class="{ 'is-missing': item.missing }"
                  >
                    <small v-if="item.label">{{ item.label }} · </small
                    ><span>{{ item.title }}</span>
                    <small v-if="item.missing">{{
                      bindingsT("unavailableFlag")
                    }}</small>
                    <button
                      type="button"
                      :disabled="saving"
                      :aria-label="teamT('unbindValue', { name: item.title })"
                      @click="remove(section, item.kind, item.id)"
                    >
                      ×
                    </button>
                  </li>
                </ul>
                <p v-else class="book-bindings-current">
                  {{
                    section === "team"
                      ? enabledTeamName
                        ? bindingsT("usesEnabledTeam", {
                            name: enabledTeamName
                          })
                        : bindingsT("noEnabledTeam")
                      : bindingsT("notBound")
                  }}
                </p>
              </section>
            </aside>
            <section class="book-bindings-editor">
              <h3>{{ sectionLabels[active] }}</h3>
              <div
                v-if="active === 'skill'"
                class="book-bindings-kind-tabs"
                role="group"
                :aria-label="bindingsT('skills')"
              >
                <button
                  v-for="kind in skillKinds"
                  :key="kind"
                  type="button"
                  :aria-pressed="skillKind === kind"
                  @click="skillKind = kind"
                >
                  {{ skillLabels[kind] }}
                </button>
              </div>
              <div
                v-if="active === 'material'"
                class="book-bindings-kind-tabs"
                role="group"
                :aria-label="bindingsT('materials')"
              >
                <button
                  v-for="kind in materialKinds"
                  :key="kind"
                  type="button"
                  :aria-pressed="materialKind === kind"
                  @click="materialKind = kind"
                >
                  {{ materialLabels[kind] }}
                </button>
              </div>
              <input
                v-model="query"
                class="book-bindings-search"
                type="search"
                autocomplete="off"
                :placeholder="bindingsT('search')"
                :aria-label="bindingsT('search')"
              />
              <div
                v-if="active === 'skill'"
                class="book-bindings-error"
                role="status"
              >
                <span
                  :title="
                    cloudError
                      ? formatError(cloudError, cloudT('syncFailed'))
                      : ''
                  "
                  >{{
                    cloudLoading
                      ? bindingsT("loading")
                      : cloudError
                        ? cloudT("syncFailed")
                        : cloudT("bookBindingHint")
                  }}</span
                >
                <button
                  type="button"
                  :disabled="cloudLoading || saving"
                  @click="refreshCloud"
                >
                  {{ bindingsT("retry") }}
                </button>
              </div>
              <div
                v-if="active === 'material' && materialGroups.length"
                class="book-bindings-groups"
                role="group"
                :aria-label="libraryT('selectGroup')"
              >
                <button
                  v-for="group in materialGroups"
                  :key="group.id"
                  type="button"
                  :title="group.title"
                  :aria-pressed="group.active"
                  :disabled="saving"
                  @click="toggleMaterialGroup(group.id)"
                >
                  {{ group.title }}
                </button>
              </div>
              <BookBindingsPicker
                :items="items"
                :selected="selectedIds"
                :loading="loading || saving"
                :empty-text="emptyText"
                @toggle="toggle"
              />
              <p
                v-if="active === 'team' && selectedTeams.length === 0"
                class="book-bindings-editor-note"
              >
                {{
                  enabledTeamName
                    ? bindingsT("usesEnabledTeam", { name: enabledTeamName })
                    : bindingsT("noEnabledTeam")
                }}
              </p>
            </section>
          </div>
          <div class="book-bindings-actions">
            <button
              class="dialog-secondary-button"
              type="button"
              :disabled="saving"
              @click="close"
            >
              {{ bindingsT("cancel") }}</button
            ><button
              class="dialog-primary-button"
              type="submit"
              :disabled="saving || !changed"
            >
              {{ saving ? bindingsT("saving") : bindingsT("save") }}
            </button>
          </div>
        </form>
        <div v-else class="dialog-content">
          <h3>{{ discardT("discardUnsavedChanges") }}</h3>
          <div class="dialog-actions">
            <button
              ref="keepEditingButton"
              class="dialog-secondary-button"
              type="button"
              @click="keepEditing"
            >
              {{ discardT("keepEditing") }}
            </button>
            <button
              class="dialog-primary-button"
              type="button"
              @click="target?.close()"
            >
              {{ discardT("discardAndLeave") }}
            </button>
          </div>
        </div>
      </section>
    </div>
  </Teleport>
</template>
