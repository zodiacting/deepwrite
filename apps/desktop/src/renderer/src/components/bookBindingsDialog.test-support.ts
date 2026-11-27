// @vitest-environment deepwrite-renderer
import { computed, nextTick, reactive, ref, type Ref } from "vue";
import { afterEach, beforeEach, vi } from "vitest";
import {
  bookBindingsTarget,
  type BookBindingsTarget
} from "../stores/bookBindingsDialog";
import BookBindingsDialog from "./BookBindingsDialog.vue";
import {
  activate,
  renderBindings,
  type BindingNode
} from "./bookBindings.test-support";

const sources = vi.hoisted(() => ({
  index: null as unknown,
  catalog: null as unknown,
  loaded: null as unknown,
  saveTeams: vi.fn(),
  messages: { error: vi.fn(), success: vi.fn(), warning: vi.fn() }
}));
vi.mock("../stores/catalogIndexStore", () => ({
  useCatalogIndexStore: () => sources.index
}));
vi.mock("../composables/useBookAgentTeamBinding", () => ({
  useBookAgentTeamCatalog: () => ({
    catalog: sources.catalog,
    loaded: sources.loaded
  }),
  saveBookAgentTeamBinding: sources.saveTeams
}));
vi.mock("../ui-feedback", () => ({ uiMessage: sources.messages }));
export const sharedSources = sources;
const cleanup: (() => void)[] = [];
export let syncCatalog: ReturnType<typeof vi.fn>;
export let loadRuntimeSkills: ReturnType<typeof vi.fn>;
export let localSkillRead: ReturnType<typeof vi.fn<() => never>>;
export let catalog: Ref<{
  teams: ReturnType<typeof team>[];
  enabledTeamIds: Record<string, string>;
  bookBindings: Record<string, string[]>;
}>;
export let loaded: Ref<boolean>;
export const emptySkills =
  (): import("@maomaoxiezuo/contracts").LinkedSkillIdsByKind => ({
    general: [],
    plot: [],
    style: [],
    other: []
  });
export const emptyMaterials =
  (): import("@maomaoxiezuo/contracts").LinkedMaterialIdsByKind => ({
    character: [],
    gimmick: [],
    plot: [],
    draft: [],
    other: []
  });
export const cloud = {
  skillId: "story",
  name: "Complete Cloud Story Method Name",
  summary: "Narrative method",
  tags: ["craft"],
  status: "published"
};
function team(id: string, workspaceType = "short") {
  return { id, name: `Cloud team ${id}`, workspaceType };
}
beforeEach(() => {
  vi.clearAllMocks();
  syncCatalog = vi.fn().mockResolvedValue({ items: [cloud] });
  loadRuntimeSkills = vi.fn();
  vi.stubGlobal("window", {
    maomaoxiezuo: { maomaoCloudSkills: { syncCatalog, loadRuntimeSkills } }
  });
  vi.stubGlobal("document", { activeElement: null });
  localSkillRead = vi.fn(() => {
    throw new Error("Local skill access forbidden");
  });
  const snapshot = {
    materials: [
      {
        id: "material",
        title: "Full Local Material Name",
        materialKind: "character",
        overview: "Material metadata",
        parentGenre: "",
        subGenre: ""
      }
    ],
    materialGroups: [
      {
        id: "group",
        title: "Material group",
        members: { character: "material" }
      }
    ],
    get skills() {
      return localSkillRead();
    }
  };
  sources.index = reactive({ snapshot });
  catalog = ref({
    teams: [team("a"), team("b", "script"), team("c", "long")],
    enabledTeamIds: { short: "a" },
    bookBindings: { book: ["a"] }
  });
  loaded = ref(true);
  sources.catalog = computed(() => catalog.value);
  sources.loaded = computed(() => loaded.value);
  sources.saveTeams.mockResolvedValue(undefined);
});
afterEach(() => {
  cleanup.splice(0).forEach((fn) => fn());
  bookBindingsTarget.value = null;
  vi.unstubAllGlobals();
});
export async function mount(
  workspaceType: BookBindingsTarget["workspaceType"] = "short",
  initialSkills = emptySkills()
) {
  const saveLibraries = vi.fn().mockResolvedValue(undefined);
  const close = vi.fn(() => {
    bookBindingsTarget.value = null;
  });
  bookBindingsTarget.value = {
    bookId: "book",
    title: "Book",
    workspaceType,
    initialSkills,
    initialMaterials: emptyMaterials(),
    saveLibraries,
    close
  };
  const view = renderBindings(BookBindingsDialog);
  cleanup.push(() => view.app.unmount());
  await settle();
  return { ...view, saveLibraries, close };
}
export async function settle() {
  for (let i = 0; i < 5; i++) {
    await Promise.resolve();
    await nextTick();
  }
}
export function byClass(nodes: BindingNode[], name: string) {
  return nodes.find(({ props }) =>
    String(props.class ?? "")
      .split(" ")
      .includes(name)
  )!;
}
export function check(view: ReturnType<typeof renderBindings>, title: string) {
  const label = view
    .nodes()
    .find(({ tag, props }) => tag === "label" && props.title === title)!;
  activate(
    label.children.find(({ tag }) => tag === "input")!,
    "onChange"
  );
}
export function section(
  view: ReturnType<typeof renderBindings>,
  index: number
) {
  activate(
    view
      .nodes()
      .filter(({ props }) => props.class === "book-bindings-section-button")[
      index
    ]!
  );
}
export async function submit(view: ReturnType<typeof renderBindings>) {
  await activate(
    view.nodes().find(({ tag }) => tag === "form")!,
    "onSubmit"
  );
  await settle();
}
