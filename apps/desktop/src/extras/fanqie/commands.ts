import { BrowserWindow, shell } from "electron";
import {
  FanqieBookResultSchema,
  FanqieLibraryResultSchema,
  FanqieLoginStateSchema,
  FanqieProgressEventEnvelopeSchema,
  FanqieSearchResultSchema,
  FanqieSimpleResultSchema,
  FanqieTaskResultSchema,
  createEnvelope,
  type FanqieCommand,
  type FanqieTaskSnapshot
} from "@maomaoxiezuo/contracts";
import { FanqieError } from "./page-parsers";
import type { FanqieService } from "./service";
import type { FanqieSession } from "./session";
import { ensureDirectory } from "./storage";

export interface FanqieHandlers {
  service: FanqieService;
  session: FanqieSession;
  getMainWindow: () => BrowserWindow | null;
}

export async function handleFanqieCommand(
  command: FanqieCommand,
  handlers: FanqieHandlers
): Promise<unknown> {
  const { service, session } = handlers;
  switch (command.type) {
    case "fanqie.search":
      return FanqieSearchResultSchema.parse(
        await service.search(command.payload.query)
      );
    case "fanqie.book":
      return FanqieBookResultSchema.parse({
        book: await service.book(command.payload.bookId)
      });
    case "fanqie.start":
      return FanqieTaskResultSchema.parse({
        task: await service.start(
          command.payload.bookId,
          command.payload.chapterIds
        )
      });
    case "fanqie.cancel":
      return FanqieTaskResultSchema.parse({ task: service.cancel() });
    case "fanqie.task":
      return FanqieTaskResultSchema.parse({ task: service.snapshot() });
    case "fanqie.library":
      return FanqieLibraryResultSchema.parse(await service.library());
    case "fanqie.removeBook":
      await service.removeBook(command.payload.bookId);
      return FanqieSimpleResultSchema.parse({
        ok: true,
        message: "已删除这本书的下载文件。"
      });
    case "fanqie.openFolder":
      return FanqieSimpleResultSchema.parse(
        await openFolder(service, command.payload.bookId)
      );
    case "fanqie.login":
      return FanqieLoginStateSchema.parse(await session.login());
    case "fanqie.loginState":
      return FanqieLoginStateSchema.parse(await session.state());
    case "fanqie.logout":
      await session.logout();
      return FanqieSimpleResultSchema.parse({
        ok: true,
        message: "已退出番茄登录。"
      });
  }
}

export function fanqieProgressEvent(
  snapshot: FanqieTaskSnapshot
): ReturnType<typeof FanqieProgressEventEnvelopeSchema.parse> {
  const id = `evt_fanqie_${snapshot.taskId}_${snapshot.completed}_${snapshot.failed}`;
  return FanqieProgressEventEnvelopeSchema.parse(
    createEnvelope("fanqie.progress", snapshot, { id })
  );
}

async function openFolder(
  service: FanqieService,
  bookId: string | undefined
): Promise<{ ok: boolean; message: string }> {
  const directory = bookId
    ? await service.resolveBookDir(bookId)
    : service.outputRoot;
  if (!directory) {
    throw new FanqieError("fanqie.not_found", "还没有下载这本书。");
  }
  await ensureDirectory(directory);
  const error = await shell.openPath(directory);
  if (error) {
    throw new FanqieError("fanqie.open_failed", `无法打开文件夹：${error}`);
  }
  return { ok: true, message: "已打开文件夹。" };
}
