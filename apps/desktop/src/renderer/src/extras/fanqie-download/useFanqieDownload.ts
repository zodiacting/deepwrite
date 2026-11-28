import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import type {
  FanqieBook,
  FanqieLibraryBook,
  FanqieLoginState,
  FanqieSearchCandidate,
  FanqieTaskSnapshot
} from "@maomaoxiezuo/contracts/renderer";

const FIRST_BATCH_SIZE = 30;

export function useFanqieDownload() {
  const api = window.maomaoxiezuo?.fanqie;
  const login = ref<FanqieLoginState | null>(null);
  const candidates = ref<FanqieSearchCandidate[]>([]);
  const book = ref<FanqieBook | null>(null);
  const selected = ref<ReadonlySet<string>>(new Set());
  const task = ref<FanqieTaskSnapshot | null>(null);
  const library = ref<FanqieLibraryBook[]>([]);
  const rootDir = ref("");
  const searching = ref(false);
  const loadingBook = ref(false);
  const starting = ref(false);
  const loggingIn = ref(false);
  const searched = ref(false);

  const chapters = computed(() =>
    (book.value?.volumes ?? []).flatMap((volume) => volume.chapters)
  );
  const selectedCount = computed(() => selected.value.size);
  const running = computed(() => task.value?.status === "running");
  const available = computed(() => Boolean(api));

  const progressPercent = computed(() => {
    const snapshot = task.value;
    if (!snapshot || snapshot.total === 0) return 0;
    return Math.min(
      100,
      Math.round(
        ((snapshot.completed + snapshot.failed) / snapshot.total) * 100
      )
    );
  });

  async function refresh(): Promise<void> {
    if (!api) return;
    const [state, current, shelf] = await Promise.all([
      api.loginState(),
      api.task(),
      api.library()
    ]);
    login.value = state;
    task.value = current.task;
    library.value = shelf.books;
    rootDir.value = shelf.rootDir;
  }

  async function search(query: string): Promise<void> {
    if (!api) return;
    searching.value = true;
    searched.value = true;
    try {
      const result = await api.search(query);
      candidates.value = result.candidates;
      book.value = null;
    } finally {
      searching.value = false;
    }
  }

  async function openBook(candidate: FanqieSearchCandidate): Promise<void> {
    if (!api) return;
    loadingBook.value = true;
    try {
      const result = await api.book(candidate.bookId);
      book.value = result.book;
      selected.value = new Set(
        result.book.volumes.flatMap((volume) =>
          volume.chapters.map((chapter) => chapter.itemId)
        )
      );
    } finally {
      loadingBook.value = false;
    }
  }

  function closeBook(): void {
    book.value = null;
    selected.value = new Set();
  }

  function setSelection(ids: ReadonlySet<string>): void {
    selected.value = new Set(ids);
  }

  function selectAll(): void {
    setSelection(new Set(chapters.value.map((chapter) => chapter.itemId)));
  }

  function selectNone(): void {
    setSelection(new Set());
  }

  function selectFirst(count = FIRST_BATCH_SIZE): void {
    setSelection(new Set(chapters.value.slice(0, count).map((c) => c.itemId)));
  }

  function toggleChapter(itemId: string, checked: boolean): void {
    const next = new Set(selected.value);
    if (checked) next.add(itemId);
    else next.delete(itemId);
    selected.value = next;
  }

  async function startDownload(): Promise<void> {
    if (!api || !book.value) return;
    starting.value = true;
    try {
      const result = await api.start(book.value.bookId, [...selected.value]);
      task.value = result.task;
    } finally {
      starting.value = false;
    }
  }

  async function cancel(): Promise<void> {
    if (!api) return;
    const result = await api.cancel();
    task.value = result.task;
  }

  async function openFolder(bookId?: string): Promise<void> {
    await api?.openFolder(bookId);
  }

  async function removeBook(entry: FanqieLibraryBook): Promise<void> {
    if (!api) return;
    await api.removeBook(entry.bookId);
    await refreshLibrary();
  }

  async function refreshLibrary(): Promise<void> {
    if (!api) return;
    const shelf = await api.library();
    library.value = shelf.books;
    rootDir.value = shelf.rootDir;
  }

  async function loginToFanqie(): Promise<void> {
    if (!api) return;
    loggingIn.value = true;
    try {
      login.value = await api.login();
    } finally {
      loggingIn.value = false;
    }
  }

  async function logout(): Promise<void> {
    if (!api) return;
    await api.logout();
    login.value = await api.loginState();
  }

  let unsubscribe: (() => void) | null = null;

  onMounted(() => {
    if (!api) return;
    void refresh();
    unsubscribe = api.onProgress((event) => {
      task.value = event.payload;
      if (event.payload.status !== "running") void refreshLibrary();
    });
  });

  onBeforeUnmount(() => {
    unsubscribe?.();
    unsubscribe = null;
  });

  return {
    available,
    login,
    candidates,
    book,
    selected,
    task,
    library,
    rootDir,
    searching,
    loadingBook,
    starting,
    loggingIn,
    searched,
    chapters,
    selectedCount,
    running,
    progressPercent,
    refresh,
    search,
    openBook,
    closeBook,
    setSelection,
    selectAll,
    selectNone,
    selectFirst,
    toggleChapter,
    startDownload,
    cancel,
    openFolder,
    removeBook,
    refreshLibrary,
    loginToFanqie,
    logout
  };
}
