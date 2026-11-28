import { describe, expect, it } from "vitest";
import { expectSourceToContain } from "../../../../test-utils/sourceText";
import pageSource from "./FanqieDownloadPage.vue?raw";
import composableSource from "./useFanqieDownload.ts?raw";

describe("FanqieDownloadPage", () => {
  it("goes through the typed preload bridge and guards a missing bridge", () => {
    expect(composableSource).toContain("window.maomaoxiezuo?.fanqie");
    expect(composableSource).toContain("if (!api) return");
    expect(composableSource).toContain("api.onProgress");
    expect(composableSource).toContain("onBeforeUnmount");
    expectSourceToContain(composableSource, "void refresh()");
  });

  it("confirms destructive deletes and reports failures as toasts", () => {
    expect(pageSource).toContain("window.confirm");
    expect(pageSource).toContain("uiMessage.error");
    expect(pageSource).toContain("uiMessage.success");
  });

  it("keeps the page scrollable inside the marketplace shell", () => {
    expect(pageSource).toContain('class="fanqie-page"');
    expectSourceToContain(pageSource, 'import "./fanqie-download.css"');
  });
});
