import { defineStore } from "pinia";
import { ref } from "vue";
import type {
  FusionLibrarySnapshot,
  FusionLibraryApi
} from "@maomaoxiezuo/contracts/renderer";
import {
  fusionNoteLimit,
  matchesOfficialRule,
  type NoteScope
} from "../utils/longFusionGenes";

function api(): FusionLibraryApi {
  const value = window.maomaoxiezuo?.fusionLibrary;
  if (!value) throw new Error("私人创意收藏服务暂不可用。");
  return value;
}

export const useFusionLibraryStore = defineStore("fusionLibrary", () => {
  const personal = ref<string[]>([]);
  const books = ref<Record<string, string[]>>({});
  const ready = ref(false);
  let initialization: Promise<void> | undefined;
  function replace(snapshot: FusionLibrarySnapshot) {
    personal.value = [...snapshot.personal];
    books.value = Object.fromEntries(
      Object.entries(snapshot.books).map(([bookId, notes]) => [
        bookId,
        [...notes]
      ])
    );
  }
  async function refresh() {
    replace(await api().list());
    ready.value = true;
  }
  async function initialize() {
    initialization ??= refresh().catch((error) => {
      initialization = undefined;
      throw error;
    });
    return initialization;
  }
  function list(scope: NoteScope, bookId: string): readonly string[] {
    if (!bookId) return [];
    return scope === "personal" ? personal.value : (books.value[bookId] ?? []);
  }
  async function save(scope: NoteScope, bookId: string, raw: string) {
    const text = raw.trim();
    const existing = list(scope, bookId);
    if (
      !ready.value ||
      !bookId ||
      !text ||
      text.length > fusionNoteLimit ||
      matchesOfficialRule(text) ||
      existing.includes(text)
    )
      return false;
    const result = await api().save({ scope, bookId, text });
    replace(result.snapshot);
    return result.changed;
  }
  async function remove(scope: NoteScope, bookId: string, text: string) {
    if (!ready.value || !bookId) return;
    replace(await api().remove({ scope, bookId, text }));
  }
  return { personal, books, ready, initialize, refresh, list, save, remove };
});
