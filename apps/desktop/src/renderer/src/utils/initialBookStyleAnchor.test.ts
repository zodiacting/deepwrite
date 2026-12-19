import { expect, it, vi } from "vitest";
import {
  upsertStyleAnchorInAgentsMd,
  type WorkspaceRuntimeContext,
  type MaomaoxiezuoApi
} from "@maomaoxiezuo/contracts/renderer";
import {
  ensureInitialBookStyleAnchor,
  prepareInitialBookStyleAnchor
} from "./initialBookStyleAnchor";
import { saveBookStyleAnchor } from "./bookAgentsMd";

const sample = {
  id: "fixture",
  title: "Fixture",
  author: "Author",
  chapter: "Chapter 1",
  sourceId: "fixture",
  sha256: "a".repeat(64),
  excerpt: "Real supplied prose fixture.\n\n".repeat(30).trim()
};
const storedDigest = (content: string) =>
  /<!-- maomao:initial-style-ref:([a-f0-9]{64}) -->/u.exec(content)?.[1];
const book = { id: "fixture", title: "Book", workspaceType: "long" as const };
function fixture(content = "# Rules") {
  let stored = content;
  const initialStyleAnchor = vi.fn(async () => sample);
  const write = vi.fn(
    async (input: { content: string; expectedContent?: string }) => {
      if (
        input.expectedContent !== undefined &&
        input.expectedContent !== stored
      )
        throw Error("conflict");
      stored = input.content;
    }
  );
  const api = {
    long: {
      readAgentsMd: async () => ({
        bookId: book.id,
        content: stored,
        truncated: false
      }),
      writeAgentsMd: write
    },
    maomaoCloudSkills: { initialStyleAnchor }
  } as unknown as MaomaoxiezuoApi;
  return {
    api,
    write,
    initialStyleAnchor,
    stored: () => stored,
    change: (text: string) => {
      stored = text;
    }
  };
}
it("persists only the private digest, reads it again and never replaces manual anchors", async () => {
  const f = fixture();
  const first = await ensureInitialBookStyleAnchor(f.api, book, "历史");
  expect(storedDigest(first)).toBe(sample.sha256);
  expect(first).not.toContain(sample.excerpt);
  expect(first).not.toContain(sample.title);
  expect(f.write).toHaveBeenCalledWith(
    expect.objectContaining({ expectedContent: "# Rules" })
  );
  await ensureInitialBookStyleAnchor(f.api, book, "悬疑");
  expect(f.initialStyleAnchor).toHaveBeenCalledTimes(1);
  expect(f.write).toHaveBeenCalledTimes(1);
  await saveBookStyleAnchor(f.api, book, "Author's chosen prose");
  await ensureInitialBookStyleAnchor(f.api, book, "历史");
  expect(f.stored()).toContain("Author's chosen prose");
  expect(f.stored()).not.toContain(sample.excerpt);
});
it("serializes a manual decision arriving during initial loading", async () => {
  const f = fixture();
  let resolve!: (value: typeof sample) => void;
  f.initialStyleAnchor.mockImplementationOnce(
    () =>
      new Promise((r) => {
        resolve = r;
      })
  );
  const initial = ensureInitialBookStyleAnchor(f.api, book, "历史");
  while (!resolve) await Promise.resolve();
  const manual = saveBookStyleAnchor(f.api, book, "New author prose");
  resolve(sample);
  await Promise.all([initial, manual]);
  expect(f.stored()).toContain("New author prose");
  expect(f.stored()).not.toContain(sample.excerpt);
});
it("does not overwrite an external edit or write a fake fallback after failure", async () => {
  const f = fixture();
  f.initialStyleAnchor.mockImplementationOnce(async () => {
    f.change("External rules");
    return sample;
  });
  await expect(
    ensureInitialBookStyleAnchor(f.api, book, "历史")
  ).rejects.toThrow("conflict");
  expect(f.stored()).toBe("External rules");
  f.initialStyleAnchor.mockRejectedValueOnce(Error("HTTP 403"));
  await expect(
    ensureInitialBookStyleAnchor(f.api, book, "历史")
  ).rejects.toThrow("HTTP 403");
  expect(f.stored()).toBe("External rules");
});
it("replaces only the legacy slogan while preserving other book rules", async () => {
  const old = upsertStyleAnchorInAgentsMd(
    "# Rules",
    "Generic style slogan",
    "initial_preset"
  );
  if (!old.ok) throw Error("fixture");
  const f = fixture(old.content);
  await ensureInitialBookStyleAnchor(f.api, book, "历史");
  expect(f.stored()).toContain("# Rules");
  expect(f.stored()).not.toContain("Generic style slogan");
  expect(f.stored()).toContain("maomao:initial-style-ref:" + sample.sha256);
});

it("refreshes the model snapshot from Core and clears a stale anchor when the read fails", async () => {
  const latest = upsertStyleAnchorInAgentsMd(
    "",
    "Latest author chapter prose.",
    "author_prose"
  );
  if (!latest.ok) throw Error("fixture");
  const f = fixture(latest.content);
  const context = {
    longWorkspace: {
      bookId: book.id,
      title: book.title,
      genre: "历史",
      agentsMd: "Stale anchor"
    }
  } as unknown as WorkspaceRuntimeContext;
  await prepareInitialBookStyleAnchor(f.api, context);
  expect(context.longWorkspace!.agentsMd).toBe(latest.content);
  expect(f.initialStyleAnchor).not.toHaveBeenCalled();
  f.api.long.readAgentsMd = async () => {
    throw Error("Core unavailable");
  };
  await expect(prepareInitialBookStyleAnchor(f.api, context)).rejects.toThrow(
    "Core unavailable"
  );
  expect(context.longWorkspace!.agentsMd).toBe("");
});

it("replaces the legacy private passage on the next send without displaying it", async () => {
  const old = upsertStyleAnchorInAgentsMd(
    "# Rules",
    sample.excerpt,
    "initial_excerpt",
    [],
    sample
  );
  if (!old.ok) throw Error("fixture");
  const f = fixture(old.content);
  const { inspectBookAgentsMd } = await import("./bookAgentsMd");
  expect(inspectBookAgentsMd(old.content).styleAnchorText).toBe("");
  await ensureInitialBookStyleAnchor(f.api, book, "历史");
  expect(f.stored()).toContain("maomao:initial-style-ref:" + sample.sha256);
  expect(f.stored()).not.toContain(sample.title);
  expect(f.stored()).not.toContain(sample.excerpt);
  expect(f.stored()).toContain("# Rules");
});
