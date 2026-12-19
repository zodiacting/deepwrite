import { computed, ref, type WritableComputedRef } from "vue";
import type { FusionLibraryScope } from "@maomaoxiezuo/contracts/renderer";
import { useFusionLibraryStore } from "../stores/fusionLibraryStore";
import { exportFusionLibrary } from "../utils/fusionLibraryExport";
import type { NoteScope } from "../utils/longFusionGenes";
import { uiMessage } from "../ui-feedback";

type LibraryMessageKey =
  | "geneLoadError"
  | "geneDuplicate"
  | "geneSaveError"
  | "geneRemoveError"
  | "geneExportError"
  | "geneExported";

interface Options {
  bookId: () => string;
  disabled: () => boolean;
  scope: () => "official" | NoteScope;
  draft: WritableComputedRef<string>;
  languageIsEnglish: () => boolean;
  translate: (key: LibraryMessageKey) => string;
}

export function useFusionLibraryShelf(options: Options) {
  const library = useFusionLibraryStore();
  const active = ref(0);
  const pending = computed(() => active.value > 0);
  async function run<T>(operation: () => Promise<T>): Promise<T> {
    active.value++;
    try {
      return await operation();
    } finally {
      active.value--;
    }
  }
  async function initialize() {
    try {
      await run(() => library.initialize());
    } catch {
      uiMessage.error(options.translate("geneLoadError"));
    }
  }
  async function save() {
    const scope = options.scope();
    if (options.disabled() || !library.ready || scope === "official") return;
    const text = options.draft.value;
    try {
      const changed = await run(() =>
        library.save(scope, options.bookId(), text)
      );
      if (changed && options.draft.value === text) options.draft.value = "";
      else uiMessage.info(options.translate("geneDuplicate"));
    } catch {
      uiMessage.error(options.translate("geneSaveError"));
    }
  }
  async function removeNote(scope: NoteScope, text: string) {
    try {
      await run(() => library.remove(scope, options.bookId(), text));
    } catch {
      uiMessage.error(options.translate("geneRemoveError"));
    }
  }
  async function exportShelf() {
    const scope = options.scope();
    if (scope === "official" || !library.ready) return;
    const bookId = options.bookId();
    const api = window.maomaoxiezuo?.conversationExport;
    if (!api) {
      uiMessage.error(options.translate("geneExportError"));
      return;
    }
    try {
      await run(async () => {
        await library.refresh();
        const result = await exportFusionLibrary(
          api,
          {
            version: 1,
            personal: library.personal,
            books: library.books
          },
          scope as FusionLibraryScope,
          bookId,
          options.languageIsEnglish()
        );
        if (result) uiMessage.success(options.translate("geneExported"));
      });
    } catch {
      uiMessage.error(options.translate("geneExportError"));
    }
  }
  return { pending, initialize, save, removeNote, exportShelf };
}
