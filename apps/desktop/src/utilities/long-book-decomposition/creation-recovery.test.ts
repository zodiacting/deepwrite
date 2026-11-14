import { rm } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { LongBookDecompositionJobSchema } from "@maomaoxiezuo/contracts";
import { decompositionFixture } from "./test-support";
import { runDecompositionFaux } from "./faux-run.test-support";
import { DecompositionService } from "./service";
import { readDecompositionRegistry } from "./query-records";
import { decompositionRecordId } from "./record-store";
import { cleanupDecompositionRoots } from "./fixture-cleanup.test-support";

const roots: string[] = [];
afterEach(async () => {
  vi.restoreAllMocks();
  await cleanupDecompositionRoots(roots);
});

it("续写源文写入后创建中断，继续同一任务保留正文且不重复建长篇", async () => {
  const f = await decompositionFixture("continuation", 3);
  roots.push(f.root);
  const job = LongBookDecompositionJobSchema.parse({
    ...f.job,
    id: "ldjob_creation_recovery",
    target: undefined,
    phase: "prepare_target",
    status: "idle",
    units: {}
  });
  const original = f.longs.store.transactManaged.bind(f.longs.store);
  let transactions = 0;
  vi.spyOn(f.longs.store, "transactManaged").mockImplementation(
    async (path, mutate) => {
      const result = await original(path, mutate);
      if (++transactions === 2) throw new Error("模拟源文写入后断开");
      return result;
    }
  );
  const created = await f.service.create(job, {
    book: join(f.root, "books"),
    materials: join(f.root, "materials"),
    groups: join(f.root, "groups")
  });
  expect(created).toMatchObject({
    id: job.id,
    phase: "prepare_target",
    status: "failed",
    lastError: "模拟源文写入后断开"
  });
  expect(await f.service.state.load(job.id)).toMatchObject({
    status: "failed"
  });
  const resumed = await f.service.control({ jobId: job.id, action: "resume" });
  expect(resumed).toMatchObject({
    id: job.id,
    phase: "read",
    status: "idle",
    target: { kind: "long", state: "ready" }
  });
  expect(resumed).not.toHaveProperty("lastError");
  if (resumed?.target?.kind !== "long") throw new Error("目标未恢复");
  const opened = await f.longs.catalog.open(resumed.target.bookId);
  expect(opened.book.workspaceIndex.chapters).toHaveLength(3);
  for (const [
    index,
    chapter
  ] of opened.book.workspaceIndex.chapters.entries()) {
    const document = await f.longs.store.readDocument(opened.projectDirectory, {
      fileId: chapter.body.id
    });
    expect(document.content).toBe(f.source.chapters[index]!.text);
  }
  await f.service.control({ jobId: job.id, action: "resume" });
  const books = await f.longs.catalog.list();
  expect(books.books).toHaveLength(2);
  expect(
    (await f.longs.catalog.open(resumed.target.bookId)).book.workspaceIndex
      .chapters
  ).toHaveLength(3);
}, 30_000);

it.each([
  ["continuation", "continuation"],
  ["continuation", "materials"],
  ["materials", "continuation"],
  ["materials", "materials"]
] as const)(
  "复用 %s 到 %s 后重启仍可校对名册，并校验新任务自己的回执",
  async (sourceMode, targetMode) => {
    const f = await decompositionFixture(sourceMode, 3);
    roots.push(f.root);
    const original = await runDecompositionFaux(f);
    expect(original.phase).toBe("done");
    const created = await f.service.create(
      LongBookDecompositionJobSchema.parse({
        ...f.job,
        id: `ldjob_reuse_${targetMode}`,
        mode: targetMode,
        target: undefined,
        targetSelection: {
          action: "create",
          kind: targetMode === "continuation" ? "long" : "material-group",
          title: "复用结果"
        },
        phase: "prepare_target",
        status: "idle",
        units: {},
        autoContinue: false,
        reusedFromJobId: original.id
      }),
      {
        book: join(f.root, "books"),
        materials: join(f.root, "materials"),
        groups: join(f.root, "groups")
      }
    );
    expect(created.lastError).toBeUndefined();
    const restarted = new DecompositionService(f.root, f.longs, f.catalog);
    const recovered = await restarted.recover(
      await restarted.state.load(created.id),
      true
    );
    expect(
      Object.values(recovered.units).every(({ status }) => status === "done")
    ).toBe(true);
    const paused = (await restarted.control({
      jobId: created.id,
      action: "advance"
    }))!;
    expect(paused.phase).toBe("registry_review");
    const registry = await readDecompositionRegistry(paused, restarted.reader);
    const edited = await restarted.saveRegistry({
      jobId: paused.id,
      baseRevision: registry.version,
      registry,
      confirm: false
    });
    expect(
      (await readDecompositionRegistry(edited, restarted.reader)).version
    ).toBe(registry.version + 1);
    expect(
      Object.values(
        (await restarted.recover(await restarted.state.load(created.id))).units
      ).every(({ status }) => status === "done")
    ).toBe(true);
    // A source record cannot stand in for a missing copy in the new task.
    await rm(
      join(
        restarted.state.directory(created.id),
        "records",
        `${decompositionRecordId(edited, "registry:merge")}.json`
      )
    );
    const damaged = await restarted.recover(
      await restarted.state.load(created.id)
    );
    expect(damaged.units["registry:merge"]!.status).toBe("conflict");
    expect(await restarted.state.load(original.id)).toEqual(original);
  },
  60_000
);
