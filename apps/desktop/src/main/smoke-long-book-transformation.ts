import type { BrowserWindow } from "electron";
import { CommandEnvelopeSchema, createEnvelope } from "@maomaoxiezuo/contracts";
import type { UtilitySupervisor } from "./supervisor";
import { transformationSmokeInRenderer } from "./smoke-long-book-transformation-renderer";

const SOURCE_ID = "long_book_analysis_source_smoke_transformation";

export async function runLongBookTransformationSmoke(
  window: BrowserWindow,
  supervisor: UtilitySupervisor,
  decompositionJobId: string
) {
  if (process.env.MAOMAOXIEZUO_APP_MODE !== "evaluation")
    throw new Error("Transformation smoke requires an evaluation build.");
  const workspaceDirectory = (await window.webContents.executeJavaScript(
    "window.maomaoxiezuo.workspaceDirectory.list().then(value => value.path)"
  )) as string;
  const totalCharacters = 176_726;
  const baseCharacters = Math.floor(totalCharacters / 72);
  const extraCharacters = totalCharacters % 72;
  const chapters = Array.from({ length: 72 }, (_, index) => {
    const title = `第${index + 1}章`;
    const characters = baseCharacters + (index < extraCharacters ? 1 : 0);
    const seed = `${title}。主角在雨夜拾到铜铃，决定查明它的来历。守门人认出铜铃后阻拦主角，最终让他带着新线索进城。`;
    const text = seed
      .repeat(Math.ceil(characters / seed.length))
      .slice(0, characters);
    return {
      id: `smoke_transformation_chapter_${index + 1}`,
      title,
      order: index + 1,
      volume: "第一卷",
      text,
      charCount: text.length,
      sourceName: "冒烟验证样书.txt"
    };
  });
  const source = {
    id: SOURCE_ID,
    name: "冒烟验证 72 章样书",
    kind: "txt",
    diagnostics: [],
    chapters
  };
  const saved = await supervisor.requestCommand(
    "core",
    CommandEnvelopeSchema.parse(
      createEnvelope(
        "longBookAnalysis.coreSource",
        { workspaceDirectory, operation: "import", source },
        { id: "smoke_transformation_source" }
      )
    )
  );
  if (saved.status === "rejected") throw new Error(saved.error.message);
  if (
    chapters.reduce((sum, chapter) => sum + chapter.charCount, 0) !==
    totalCharacters
  )
    throw new Error("Transformation smoke source size is invalid.");

  return window.webContents.executeJavaScript(
    `(${transformationSmokeInRenderer.toString()})(${JSON.stringify(decompositionJobId)})`
  );
}
