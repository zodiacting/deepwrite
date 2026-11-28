import { describe, expect, it, vi } from "vitest";
import type {
  FanqieBook,
  FanqieCommand,
  FanqieTaskSnapshot
} from "@maomaoxiezuo/contracts";

const { openPath } = vi.hoisted(() => ({
  openPath: vi.fn(async () => "")
}));

vi.mock("electron", () => ({
  shell: { openPath },
  BrowserWindow: class {}
}));

import { CommandEnvelopeSchema, createEnvelope } from "@maomaoxiezuo/contracts";
import { fanqieProgressEvent, handleFanqieCommand } from "./commands";
import type { FanqieService } from "./service";

const BOOK: FanqieBook = {
  bookId: "7000000000000000000",
  title: "测试书",
  author: "作者",
  abstract: "简介",
  coverUrl: null,
  chapterCount: 1,
  volumes: [
    {
      name: "第一卷",
      chapters: [
        {
          itemId: "7000000000000000001",
          title: "第1章",
          order: 1,
          locked: false
        }
      ]
    }
  ]
};

const TASK: FanqieTaskSnapshot = {
  taskId: "task-1",
  bookId: BOOK.bookId,
  title: BOOK.title,
  status: "running",
  total: 1,
  completed: 0,
  failed: 0,
  currentTitle: "第1章",
  message: "",
  needsLogin: false,
  outputDir: "/tmp/fanqie",
  startedAt: "2026-01-01T00:00:00.000Z",
  finishedAt: null
};

function createHandlers() {
  const service = {
    search: vi.fn(async () => ({
      candidates: [
        {
          bookId: BOOK.bookId,
          title: BOOK.title,
          author: BOOK.author,
          coverUrl: null,
          chapterCount: 1,
          abstract: "简介"
        }
      ]
    })),
    book: vi.fn(async () => BOOK),
    start: vi.fn(async () => TASK),
    cancel: vi.fn(() => TASK),
    snapshot: vi.fn(() => TASK),
    library: vi.fn(async () => ({ books: [], rootDir: "/tmp/fanqie" })),
    removeBook: vi.fn(async () => undefined),
    resolveBookDir: vi.fn(async () => "/tmp/fanqie/测试书"),
    outputRoot: "/tmp/fanqie"
  };
  const session = {
    login: vi.fn(async () => ({ loggedIn: true, hint: "ok" })),
    state: vi.fn(async () => ({ loggedIn: true, hint: "ok" })),
    logout: vi.fn(async () => undefined)
  };
  return {
    service: service as unknown as FanqieService,
    session: session as never,
    getMainWindow: () => null,
    raw: { service, session }
  };
}

function envelope(
  type: FanqieCommand["type"],
  payload: unknown
): FanqieCommand {
  const raw = createEnvelope(type, payload, {
    id: `id_${type}`,
    correlationId: `id_${type}`
  });
  return CommandEnvelopeSchema.parse(raw) as FanqieCommand;
}

describe("fanqie command dispatch", () => {
  it("accepts every fanqie command in the envelope union", () => {
    for (const [type, payload] of [
      ["fanqie.search", { query: "测试书" }],
      ["fanqie.book", { bookId: BOOK.bookId }],
      [
        "fanqie.start",
        { bookId: BOOK.bookId, chapterIds: ["7000000000000000001"] }
      ],
      ["fanqie.cancel", {}],
      ["fanqie.task", {}],
      ["fanqie.library", {}],
      ["fanqie.removeBook", { bookId: BOOK.bookId }],
      ["fanqie.openFolder", { bookId: BOOK.bookId }],
      ["fanqie.login", {}],
      ["fanqie.loginState", {}],
      ["fanqie.logout", {}]
    ] as const) {
      expect(envelope(type, payload).type).toBe(type);
    }
  });

  it("routes commands and returns schema-valid payloads", async () => {
    const handlers = createHandlers();
    const search = await handleFanqieCommand(
      envelope("fanqie.search", { query: "测试书" }),
      handlers
    );
    expect(search).toEqual({
      candidates: [expect.objectContaining({ title: "测试书" })]
    });

    await expect(
      handleFanqieCommand(
        envelope("fanqie.book", { bookId: BOOK.bookId }),
        handlers
      )
    ).resolves.toEqual({ book: BOOK });

    const started = await handleFanqieCommand(
      envelope("fanqie.start", {
        bookId: BOOK.bookId,
        chapterIds: ["7000000000000000001"]
      }),
      handlers
    );
    expect(started).toEqual({ task: TASK });

    await expect(
      handleFanqieCommand(envelope("fanqie.library", {}), handlers)
    ).resolves.toEqual({ books: [], rootDir: "/tmp/fanqie" });

    await expect(
      handleFanqieCommand(
        envelope("fanqie.openFolder", { bookId: BOOK.bookId }),
        handlers
      )
    ).resolves.toEqual({ ok: true, message: "已打开文件夹。" });
    expect(openPath).toHaveBeenCalledWith("/tmp/fanqie/测试书");
  });

  it("wraps task snapshots in a progress event", () => {
    const event = fanqieProgressEvent(TASK);
    expect(event.type).toBe("fanqie.progress");
    expect(event.payload.completed).toBe(0);
  });
});
