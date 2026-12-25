import { writingContinuationUiSmoke } from "./smoke-writing-continuation-renderer";
import { presetProtectionUiSmoke } from "./smoke-preset-protection-renderer";
import type { BrowserWindow } from "electron";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { decompositionUiStep } from "./smoke-decomposition-ui-renderer";
import { createScriptAdaptationSmokeModel } from "./smoke-script-adaptation-model";
import {
  scriptAdaptationUiSmoke,
  writingEntrySmoke
} from "./smoke-script-adaptation-renderer";
import { scriptAdaptationWritingUiSmoke } from "./smoke-script-adaptation-writing-renderer";
import { decompositionAdaptationUiSmoke } from "./smoke-decomposition-adaptation-renderer";
import { setDecompositionSmokeModel } from "./smoke-model-config";

export async function runDecompositionUiSmoke(window: BrowserWindow) {
  if (process.env.MAOMAOXIEZUO_SMOKE !== "1")
    throw new Error("UI smoke requires an isolated profile.");
  window.showInactive();
  window.webContents.setBackgroundThrottling(false);
  // Configure before mounting the real form so Renderer uses the saved catalog.
  setDecompositionSmokeModel({
    id: "decomposition_smoke_model",
    label: "Faux 整书拆解",
    provider: "decomposition-smoke",
    modelId: "faux",
    api: "openai-completions",
    baseUrl: "https://example.test/v1",
    apiKey: "invalid-smoke-placeholder",
    reasoning: false,
    defaultThinkingLevel: "off",
    thinkingLevelOptions: ["low"],
    temperatureOptions: [0.1, 0.7, 1],
    contextWindow: 128000,
    maxTokens: 8192
  });
  // The optional analysis page is hidden by default. Enable it in this disposable
  // profile only; the primary adaptation action remains available either way.
  await window.webContents.executeJavaScript(`(async () => {
    const api = window.maomaoxiezuo;
    const {settings} = await api.generalSettings.list();
    await api.generalSettings.save({...settings, moreFeatures: settings.moreFeatures.map(item =>
      item.id === "long-book-decomposition" ? {...item, visible: true} : item)});
  })()`);
  await new Promise<void>((resolve) => {
    window.webContents.once("did-finish-load", resolve);
    window.reload();
  });
  const results = [];
  for (const [step, theme, fontSize, width] of [
    ["setup", "light", 14, 1200],
    ["progress", "dark", 14, 1200],
    ["registry", "light", 24, 1120],
    ["modal", "dark", 10, 1120]
  ] as const) {
    window.setSize(width, fontSize === 14 ? 780 : 700);
    try {
      results.push(
        await window.webContents.executeJavaScript(
          `(${decompositionUiStep.toString()})(${JSON.stringify(step)},${JSON.stringify(theme)},${fontSize})`
        )
      );
    } catch (error) {
      await writeFile(
        join(tmpdir(), "deepwrite-decomposition-ui-failure.png"),
        (await window.capturePage()).toPNG()
      );
      throw error;
    }
    await writeFile(
      join(tmpdir(), `deepwrite-decomposition-${step}.png`),
      (await window.capturePage()).toPNG()
    );
  }
  const presetProtection = await runPresetProtectionSmoke(window);
  let writingContinuation: unknown;
  try {
    writingContinuation = await window.webContents.executeJavaScript(
      `(${writingContinuationUiSmoke.toString()})()`
    );
  } catch (error) {
    await writeFile(
      join(tmpdir(), "deepwrite-writing-continuation-failure.png"),
      (await window.capturePage()).toPNG()
    );
    throw error;
  }
  await writeFile(
    join(tmpdir(), "deepwrite-decomposition-actions.png"),
    (await window.capturePage()).toPNG()
  );
  const adaptationMode = await window.webContents
    .executeJavaScript(`(${decompositionAdaptationUiSmoke.toString()})()`)
    .catch(async (error: unknown) => {
      await writeFile(
        join(tmpdir(), "deepwrite-decomposition-adaptation-failure.png"),
        (await window.capturePage()).toPNG()
      );
      throw error;
    });
  await writeFile(
    join(tmpdir(), "deepwrite-decomposition-adaptation.png"),
    (await window.capturePage()).toPNG()
  );
  await new Promise<void>((resolve) => {
    window.webContents.once("did-finish-load", resolve);
    window.reload();
  });
  const adaptationModeReopen = await window.webContents.executeJavaScript(
    `(${decompositionAdaptationUiSmoke.toString()})()`
  );
  const provider = await createScriptAdaptationSmokeModel();
  let adaptation: unknown;
  let adaptationWriting: unknown;
  let adaptationReopen: unknown;
  let writingEntries: unknown;
  try {
    await window.webContents.executeJavaScript(
      `(async () => { const api = window.maomaoxiezuo; const { settings } = await api.generalSettings.list(); await api.generalSettings.save({ ...settings, permissionMode: "auto-approve" }); })()`
    );
    setDecompositionSmokeModel({
      id: "adaptation-ui-fixture",
      label: "关联剧本验收",
      provider: "openai",
      modelId: "adaptation-fixture",
      api: "openai-completions",
      baseUrl: provider.baseUrl,
      apiKey: "invalid-smoke-fixture-key",
      reasoning: false,
      defaultThinkingLevel: "off",
      thinkingLevelOptions: ["low"],
      temperatureOptions: [0.1, 0.7, 1],
      contextWindow: 128000,
      maxTokens: 8192
    });
    await new Promise<void>((resolve) => {
      window.webContents.once("did-finish-load", resolve);
      window.reload();
    });
    adaptation = await window.webContents.executeJavaScript(
      `(${scriptAdaptationUiSmoke.toString()})(${JSON.stringify((writingContinuation as { sourceBookId: string }).sourceBookId)})`
    );
    if (provider.requests() !== 5)
      throw new Error("Adaptation UI: unexpected model request count");
    const sourceBookId = (writingContinuation as { sourceBookId: string })
      .sourceBookId;
    const target = adaptation as { scriptBookId: string; sourceFileId: string };
    provider.setTargets(target.sourceFileId);
    adaptationWriting = await window.webContents.executeJavaScript(
      `(${scriptAdaptationWritingUiSmoke.toString()})(${JSON.stringify({ sourceBookId, scriptBookId: target.scriptBookId })})`
    );
    provider.setTargets(
      target.sourceFileId,
      (adaptationWriting as { sectionId: string }).sectionId
    );
    const edits = await window.webContents.executeJavaScript(
      `(${scriptAdaptationWritingUiSmoke.toString()})(${JSON.stringify({ sourceBookId, scriptBookId: target.scriptBookId, sectionId: (adaptationWriting as { sectionId: string }).sectionId, phase: "edit" })})`
    );
    adaptationWriting = { ...(adaptationWriting as object), ...edits };
    await new Promise<void>((resolve) => {
      window.webContents.once("did-finish-load", resolve);
      window.reload();
    });
    adaptationReopen = await window.webContents.executeJavaScript(
      `(${scriptAdaptationWritingUiSmoke.toString()})(${JSON.stringify({ sourceBookId, scriptBookId: target.scriptBookId, sectionId: (adaptationWriting as { sectionId: string }).sectionId })})`
    );
    await new Promise<void>((resolve) => {
      window.webContents.once("did-finish-load", resolve);
      window.reload();
    });
    const records = await window.webContents.executeJavaScript(
      `(${scriptAdaptationWritingUiSmoke.toString()})(${JSON.stringify({ sourceBookId, scriptBookId: target.scriptBookId, sectionId: (adaptationWriting as { sectionId: string }).sectionId, phase: "records" })})`
    );
    adaptationReopen = { ...(adaptationReopen as object), ...records };
    if (
      provider.requests() !== 23 ||
      !provider.stateDrafts() ||
      provider.failures().length
    )
      throw new Error(
        `Adaptation writing request mismatch: ${provider.requests()}; ${provider.failures().join("; ")}`
      );
    adaptationWriting = {
      ...(adaptationWriting as object),
      writingRequests: provider.requests(),
      stateDrafts: provider.stateDrafts()
    };
    await writeFile(
      join(tmpdir(), "deepwrite-associated-screenplay.png"),
      (await window.capturePage()).toPNG()
    );
    const entryBooks = await window.webContents.executeJavaScript(`(async()=>{
      const api=window.maomaoxiezuo;
      const novel=await api.long.create({title:"融梗成书入口样书",genre:"其他"});
      const short=await api.catalog.createShortBook({title:"短篇入口样书",genre:"其他"});
      const script=await api.catalog.createScriptBook({title:"原创剧本入口样书",genre:"其他"});
      const {settings}=await api.generalSettings.list();
      await api.generalSettings.save({...settings,moreFeatures:settings.moreFeatures.map(item=>item.id==="long-book-decomposition"?{...item,visible:false}:item)});
      return {novel:novel.book.id,short:short.id,script:script.id};
    })()`);
    await new Promise<void>((resolve) => {
      window.webContents.once("did-finish-load", resolve);
      window.reload();
    });
    window.setSize(1540, 850);
    writingEntries = await window.webContents.executeJavaScript(
      `(${writingEntrySmoke.toString()})(${JSON.stringify({ ...entryBooks, reference: target.scriptBookId })})`
    );
    // Only the author's explicit send of the edited novel plan may add a turn.
    if (provider.requests() !== 24 || provider.failures().length)
      throw new Error(
        "Opening a toolbar action dispatched an unrequested model turn"
      );
    await writeFile(
      join(tmpdir(), "deepwrite-original-screenplay.png"),
      (await window.capturePage()).toPNG()
    );
  } catch (error) {
    await writeFile(
      join(tmpdir(), "deepwrite-associated-screenplay-failure.png"),
      (await window.capturePage()).toPNG()
    );
    throw new Error(
      `${String(error)}; provider step=${provider.requests()}; ${provider.failures().join("; ")}`
    );
  } finally {
    await provider.close();
  }
  return {
    status: "ok",
    views: results,
    presetProtection,
    writingContinuation,
    adaptationMode,
    adaptationModeReopen,
    adaptation,
    adaptationWriting,
    adaptationReopen,
    writingEntries
  };
}

export async function runPresetProtectionSmoke(window: BrowserWindow) {
  if (process.env.MAOMAOXIEZUO_SMOKE !== "1")
    throw new Error("Preset UI smoke requires an isolated profile.");
  window.showInactive();
  window.webContents.setBackgroundThrottling(false);
  return window.webContents.executeJavaScript(
    `(${presetProtectionUiSmoke.toString()})()`
  );
}
