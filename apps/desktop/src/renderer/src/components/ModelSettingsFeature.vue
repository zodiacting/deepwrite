<script setup lang="ts">
import { createScopedTranslator } from "../i18n";
import {
  type ModelConfigInput,
  type ModelSettings,
  type ModelSettingsInput
} from "@maomaoxiezuo/contracts";
import { useModelProviderGroups } from "../composables/useModelProviderGroups";
import { useModelSettingsDraft } from "../composables/useModelSettingsDraft";
import AppIcon from "./AppIcon.vue";
import { thinkingLabel } from "./modelSettingsDraft";

const t = createScopedTranslator("components.modelSettingsFeature");
const cloudText = createScopedTranslator("workspace.cloudSkills");
const brandText = createScopedTranslator("components.leftSidebar");

const props = withDefaults(
  defineProps<{
    active?: boolean;
    modelScope?: "all" | "custom";
    embedded?: boolean;
    modelSettings: ModelSettings | null;
    modelLoading: boolean;
    modelSaving: boolean;
    modelError: string | null;
    modelTestMessage: string | null;
    testingModelId: string | null;
  }>(),
  {
    active: false,
    modelScope: "all",
    embedded: false
  }
);

const emit = defineEmits<{
  saveModels: [settings: ModelSettingsInput];
  testModel: [model: ModelConfigInput];
  refreshModels: [];
}>();

const {
  draftModels,
  draftDefaultModelId,
  pendingDefaultModelId,
  modelConfigRows,
  testDraftModel,
  setDefaultModel
} = useModelSettingsDraft(props, {
  saveModels: (settings) => emit("saveModels", settings),
  testModel: (model) => emit("testModel", model),
  editorOpened: () => undefined
});
const { modelProviderGroups, expandedProviders, toggleProvider } =
  useModelProviderGroups(modelConfigRows);
</script>

<template>
  <section
    class="workspace-settings-panel is-model-config"
    :class="{
      'is-embedded': embedded,
      'is-setting-default': modelSaving && pendingDefaultModelId !== null
    }"
  >
    <header v-if="!embedded">
      <div>
        <span class="dialog-eyebrow">{{ brandText("brandName") }}</span>
        <h2>{{ t("customModelSettings") }}</h2>
      </div>
    </header>

    <div class="dialog-content model-config-content">
      <div class="model-config-scroll-area">
        <div v-if="modelLoading" class="dialog-note">
          {{ t("readingModelSettings") }}
        </div>
        <template v-else>
          <div class="model-list-toolbar">
            <button
              class="model-list-add"
              type="button"
              :disabled="modelSaving"
              @click="emit('refreshModels')"
            >
              {{ cloudText("refreshModels") }}
            </button>
            <span class="model-list-summary"
              >{{
                t("providersMessage", {
                  arg0: modelProviderGroups.length ?? ""
                })
              }}<span class="model-list-dot">·</span
              >{{
                t("modelsMessage", {
                  arg0: draftModels.length ?? ""
                })
              }}</span
            >
          </div>
          <div
            v-if="modelError || modelSettings?.maomaoWritingMessage"
            role="alert"
            class="dialog-note"
          >
            {{ modelError || modelSettings?.maomaoWritingMessage }}
          </div>
          <div v-else-if="draftModels.length === 0" class="model-empty-state">
            <strong>{{ t("noCustomModelsConfigured") }}</strong>
            <span>{{
              t("afterAddingACustomModelTestItsConnectionManage")
            }}</span>
          </div>

          <section
            v-for="group in modelProviderGroups"
            :key="group.key"
            class="model-provider-group"
            :class="{ 'is-expanded': expandedProviders.has(group.key) }"
          >
            <button
              class="model-provider-heading"
              type="button"
              :aria-expanded="expandedProviders.has(group.key)"
              @click="toggleProvider(group.key)"
            >
              <span class="model-provider-icon" aria-hidden="true"
                ><AppIcon name="model" :size="16"
              /></span>
              <strong>{{ group.label }}</strong>
              <span class="model-provider-count">{{
                t("modelsMessage", {
                  arg0: group.count ?? ""
                })
              }}</span>
              <AppIcon
                name="chevron"
                :size="14"
                :class="{ 'is-expanded': expandedProviders.has(group.key) }"
              />
            </button>
            <div
              v-show="expandedProviders.has(group.key)"
              class="model-provider-content"
            >
              <template v-for="row in group.rows" :key="row.key">
                <article
                  v-if="row.type === 'model'"
                  class="model-card model-config-card"
                  :class="{
                    'is-default': draftDefaultModelId === row.model.id
                  }"
                >
                  <div class="model-config-details">
                    <strong>{{ row.model.label }}</strong>
                    <small>
                      {{
                        row.model.managedBy === "maomao-writing"
                          ? cloudText("writingModels")
                          : row.model.provider
                      }}
                      · {{ row.model.modelId }} · {{ row.model.api }}
                    </small>
                    <small>
                      {{
                        row.model.reasoning
                          ? t("reasoningValue", {
                              arg0: thinkingLabel(
                                row.model.defaultThinkingLevel
                              )
                            })
                          : t("temperatureValue", {
                              arg0: row.model.temperatureOptions.join(" / ")
                            })
                      }}
                      ·
                      {{
                        row.model.managedBy === "maomao-writing"
                          ? cloudText("accountAuth")
                          : row.model.hasApiKey || row.model.apiKey
                            ? t("keyConfigured")
                            : row.model.managedBy
                              ? t("managedAccess")
                              : t("noKeyConfigured")
                      }}
                    </small>
                  </div>
                  <div class="model-card-actions">
                    <button
                      class="model-default-action"
                      type="button"
                      :class="{
                        'is-active': draftDefaultModelId === row.model.id
                      }"
                      :disabled="modelSaving"
                      :aria-busy="
                        modelSaving && pendingDefaultModelId === row.model.id
                      "
                      @click="setDefaultModel(row.model.id)"
                    >
                      <span
                        v-for="label in [
                          t('saving'),
                          t('default'),
                          t('setAsDefault')
                        ]"
                        :key="label"
                        class="model-default-label-sizer"
                        aria-hidden="true"
                        >{{ label }}</span
                      >
                      <span>{{
                        modelSaving && pendingDefaultModelId === row.model.id
                          ? t("saving")
                          : draftDefaultModelId === row.model.id
                            ? t("default")
                            : t("setAsDefault")
                      }}</span>
                    </button>
                    <button
                      type="button"
                      :disabled="testingModelId !== null"
                      :title="t('testTheCurrentUnsavedSettings')"
                      @click="testDraftModel(row.model)"
                    >
                      {{
                        testingModelId === row.model.id
                          ? t("testing")
                          : t("testConnection")
                      }}
                    </button>
                  </div>
                </article>
              </template>
            </div>
          </section>
        </template>
      </div>
    </div>
  </section>
</template>

<style scoped src="../styles/model-settings-feature.css"></style>
