import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it, vi } from "vitest";

const handlers = new Map<string, (...args: unknown[]) => Promise<unknown>>();
const safeStorage = {
  getSelectedStorageBackend: () => "gnome_libsecret",
  isAsyncEncryptionAvailable: async () => true,
  encryptStringAsync: async (text: string) => Buffer.from(`local-key:${text}`),
  decryptStringAsync: async (text: Buffer) => ({
    result: text.toString().replace(/^local-key:/u, ""),
    shouldReEncrypt: false
  })
};
vi.mock("./services/officialFusionCatalog", () => ({
  getOfficialFusionCases: async () => ({
    schemaVersion: 1,
    version: "1.0.1",
    cases: []
  }),
  getOfficialFusionCatalog: async () => ({
    schemaVersion: 1,
    version: "1.0.0",
    cards: [
      {
        id: "clock-debt",
        zh: {
          title: "借来的钟",
          rule: "规则",
          genres: "奇幻",
          craft: "写法",
          example: "例子"
        },
        en: {
          title: "Borrowed clock",
          rule: "Rule",
          genres: "Fantasy",
          craft: "Craft",
          example: "Example"
        }
      }
    ],
    pairs: []
  })
}));
vi.mock("electron", () => ({
  app: {},
  BrowserWindow: class {},
  ipcMain: {
    handle: (
      name: string,
      callback: (...args: unknown[]) => Promise<unknown>
    ) => handlers.set(name, callback)
  },
  safeStorage
}));
const { FUSION_LIBRARY_IPC_CHANNELS } = await import("@maomaoxiezuo/contracts");
const { registerFusionLibraryIpc } = await import("./fusion-library-ipc");
const roots: string[] = [];
async function fixture() {
  const root = await mkdtemp(join(tmpdir(), "fusion-library-ipc-"));
  roots.push(root);
  const mainFrame = {};
  const sender = { mainFrame };
  let userId = "author-a";
  const auth = {
    getStatus: async () => ({
      authenticated: Boolean(userId),
      user: userId
        ? {
            id: userId,
            username: userId,
            displayName: null,
            email: null,
            role: null,
            approvalStatus: null
          }
        : null
    })
  };
  registerFusionLibraryIpc(
    () =>
      ({
        webContents: sender,
        isDestroyed: () => false
      }) as never,
    auth,
    root
  );
  return {
    root,
    sender,
    mainFrame,
    auth,
    setUser(value: string) {
      userId = value;
    }
  };
}
afterEach(async () => {
  handlers.clear();
  await Promise.all(
    roots.splice(0).map((root) => rm(root, { recursive: true, force: true }))
  );
});

it("derives the storage account from Main authentication, rejects foreign senders and keeps users isolated", async () => {
  const { sender, mainFrame, setUser } = await fixture();
  const call = (
    channel: string,
    eventSender: object = sender,
    input?: unknown,
    frame = mainFrame
  ) =>
    handlers.get(channel)!({ sender: eventSender, senderFrame: frame }, input);
  const list = async () =>
    (await call(FUSION_LIBRARY_IPC_CHANNELS.list)) as { personal: string[] };
  await expect(call(FUSION_LIBRARY_IPC_CHANNELS.list, {})).rejects.toThrow(
    "来源无效"
  );
  await expect(
    call(FUSION_LIBRARY_IPC_CHANNELS.list, sender, undefined, {})
  ).rejects.toThrow("来源无效");
  await call(FUSION_LIBRARY_IPC_CHANNELS.save, sender, {
    scope: "personal",
    bookId: "longbook_one",
    text: "账号甲私人机制"
  });
  setUser("author-b");
  expect((await list()).personal).toEqual([]);
  await expect(
    call(FUSION_LIBRARY_IPC_CHANNELS.save, sender, {
      scope: "personal",
      bookId: "longbook_one",
      text: "账号乙私人机制",
      userId: "author-a"
    })
  ).rejects.toThrow();
  expect((await list()).personal).toEqual([]);
});

it("refuses unauthenticated access and does not write plaintext when system encryption is unavailable", async () => {
  const { sender, mainFrame, setUser } = await fixture();
  const call = (channel: string, input?: unknown) =>
    handlers.get(channel)!({ sender, senderFrame: mainFrame }, input);
  setUser("");
  await expect(call(FUSION_LIBRARY_IPC_CHANNELS.list)).rejects.toThrow(
    "请登录"
  );
  setUser("author-a");
  safeStorage.isAsyncEncryptionAvailable = async () => false;
  await expect(
    call(FUSION_LIBRARY_IPC_CHANNELS.save, {
      scope: "book",
      bookId: "longbook_one",
      text: "未加密不得落盘"
    })
  ).rejects.toThrow("安全存储暂不可用");
  safeStorage.isAsyncEncryptionAvailable = async () => true;
  expect(
    ((await call(FUSION_LIBRARY_IPC_CHANNELS.list)) as { personal: string[] })
      .personal
  ).toEqual([]);
});

it("serves the public official catalog without account login but only to the main frame", async () => {
  const { sender, mainFrame, setUser } = await fixture();
  const call = (eventSender: object = sender, frame = mainFrame) =>
    handlers.get(FUSION_LIBRARY_IPC_CHANNELS.officialCatalog)!({
      sender: eventSender,
      senderFrame: frame
    });
  setUser("");
  await expect(call()).resolves.toMatchObject({
    version: "1.0.0",
    cards: [{ id: "clock-debt" }]
  });
  await expect(call({}, mainFrame)).rejects.toThrow("来源无效");
  await expect(call(sender, {})).rejects.toThrow("来源无效");
});

it("requires the signed-in main frame for ideas and rejects a stale account even on create", async () => {
  const { sender, mainFrame, setUser } = await fixture();
  const { listIdeas, changeIdea } = FUSION_LIBRARY_IPC_CHANNELS;
  const invoke = (name: string, raw?: unknown, frame = mainFrame) =>
    handlers.get(name)!({ sender, senderFrame: frame }, raw);
  await expect(invoke(listIdeas, undefined, {})).rejects.toThrow("来源无效");
  const { shelfKey } = (await invoke(listIdeas)) as { shelfKey: string };
  const input = {
    action: "create",
    shelfKey,
    draft: {
      title: "雨夜",
      genre: "",
      synopsis: "雨里的秘密",
      hook: "",
      elements: "",
      relationships: "",
      conflict: "",
      opening: "",
      arc: "",
      questions: ""
    }
  };
  await expect(invoke(changeIdea, { ...input, userId: "b" })).rejects.toThrow();
  await expect(invoke(changeIdea, input)).resolves.toMatchObject({
    status: "saved"
  });
  setUser("author-b");
  await expect(invoke(changeIdea, input)).rejects.toThrow("账号");
  await expect(invoke(listIdeas)).resolves.toMatchObject({ ideas: [] });
  setUser("");
  await expect(invoke(changeIdea, input)).rejects.toThrow("请登录");
});

it("isolates the public case feed from private shelves and rejects foreign frames", async () => {
  const { sender, mainFrame, setUser } = await fixture();
  setUser("");
  const load = handlers.get(FUSION_LIBRARY_IPC_CHANNELS.officialCases)!;
  await expect(load({ sender, senderFrame: mainFrame })).resolves.toEqual({
    schemaVersion: 1,
    version: "1.0.1",
    cases: []
  });
  await expect(load({ sender: {}, senderFrame: mainFrame })).rejects.toThrow(
    "来源无效"
  );
  await expect(load({ sender, senderFrame: {} })).rejects.toThrow("来源无效");
  await expect(
    handlers.get(FUSION_LIBRARY_IPC_CHANNELS.listIdeas)!({
      sender,
      senderFrame: mainFrame
    })
  ).rejects.toThrow("请登录");
});

it("checks the requesting frame and authenticated account before progress reads and writes", async () => {
  const { sender, mainFrame, setUser } = await fixture();
  const event = { sender, senderFrame: mainFrame };
  const { shelfKey } = (await handlers.get(
    FUSION_LIBRARY_IPC_CHANNELS.listIdeas
  )!(event)) as { shelfKey: string };
  const request = {
    action: "read",
    shelfKey,
    sourceId: "source",
    revision: "V1",
    fingerprint: "f".repeat(64)
  };
  const progress = handlers.get(FUSION_LIBRARY_IPC_CHANNELS.progress)!;
  expect(await progress(event, request)).toMatchObject({ completed: 0 });
  await expect(
    progress({ ...event, senderFrame: {} }, request)
  ).rejects.toThrow();
  await expect(
    progress(event, { ...request, userId: "author-b" })
  ).rejects.toThrow();
  setUser("author-b");
  await expect(progress(event, request)).rejects.toThrow();
  setUser("");
  await expect(
    progress(event, { ...request, action: "clear", expectedHead: null })
  ).rejects.toThrow();
});
