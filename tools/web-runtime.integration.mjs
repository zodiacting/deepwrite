import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { WritingPool } from "../dist/writing-server/pool.mjs";

test("隔离两位作者，拒绝过期保存，服务重启保留稿件", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "writing-"));
  let pool = new WritingPool(root);
  t.after(async () => {
    await pool.close();
    await rm(root, { recursive: true, force: true });
  });
  const call = (user, method, ...args) => pool.run(user, method, args);
  const a = (...args) => call("author-a", ...args),
    b = (...args) => call("author-b", ...args);
  const [book, other] = await Promise.all([
    a("catalog.createShortBook", { title: "雨夜", genre: "悬疑" }),
    b("catalog.createScriptBook", { title: "暖阳", genre: "其他" })
  ]);
  const read = {
    target: "document",
    projectId: book.id,
    documentId: "plot_design"
  };
  const doc = await a("catalog.readDocument", read);
  const save = {
    bookId: book.id,
    documentId: read.documentId,
    content: "雨落在青瓦上。",
    baseRevision: doc.revision,
    baseProjectRevision: doc.projectRevision
  };
  await a("catalog.saveDocument", save);
  await assert.rejects(
    a("catalog.saveDocument", { ...save, content: "过期的第二页" })
  );
  await assert.rejects(b("catalog.readDocument", read));
  assert.ok(!JSON.stringify(await a("catalog.index")).includes(other.id));
  assert.ok(!JSON.stringify(await b("catalog.index")).includes(book.id));
  for (const method of [
    "close",
    "manifest",
    "agent.prompt",
    "catalog.openProject",
    "constructor"
  ])
    await assert.rejects(b(method));
  const long = await a("long.create", { title: "长篇", genre: "科幻" });
  await pool.close();
  pool = new WritingPool(root);
  assert.equal((await a("catalog.readDocument", read)).content, save.content);
  assert.ok(JSON.stringify(await a("long.list")).includes(long.book.id));
  assert.ok(!JSON.stringify(await b("long.list")).includes(long.book.id));
});

test("导出正文复用桌面格式，不返回宿主路径，上传文件路径受限", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "writing-export-"));
  const pool = new WritingPool(root);
  t.after(async () => {
    await pool.close();
    await rm(root, { recursive: true, force: true });
  });
  for (const format of ["txt", "md", "docx", "epub"]) {
    const output = await pool.run("exporter", "manuscript.exportShort", [
      {
        book: { projectType: "short", projectId: "book-test" },
        title: "夜雨",
        format,
        sections: [{ title: "一", content: "雨落在青瓦上。" }]
      }
    ]);
    assert.equal(output.result.status, "saved");
    assert.ok(!output.result.filePath.includes("/"));
    const file = Buffer.from(output.download.base64, "base64");
    if (["txt", "md"].includes(format))
      assert.ok(file.toString().includes("雨落在青瓦上。"));
    else assert.equal(file.subarray(0, 2).toString(), "PK");
  }
  await assert.rejects(
    pool.run("exporter", "long.importPortable", [
      [{ name: "../other.json", base64: "e30=" }]
    ])
  );
  assert.equal(await pool.run("exporter", "long.importPortable", [[]]), null);
});

test("自主导入短篇、长篇和剧本，保留正文和编号，跳过重复项目", async (t) => {
  const { readFile, readdir } = await import("node:fs/promises");
  const { userKey } = await import("../dist/writing-server/pool.mjs");
  const root = await mkdtemp(join(tmpdir(), "writing-import-"));
  const pool = new WritingPool(root);
  t.after(async () => {
    await pool.close();
    await rm(root, { recursive: true, force: true });
  });
  const source = (method, ...args) => pool.run("source", method, args);
  const target = (method, ...args) => pool.run("target", method, args);
  const short = await source("catalog.createShortBook", {
    title: "落雪",
    genre: "悬疑"
  });
  const long = await source("long.create", { title: "长夜", genre: "科幻" });
  const script = await source("catalog.createScriptBook", {
    title: "深海",
    genre: "悬疑"
  });
  const doc = {
    target: "document",
    projectId: short.id,
    documentId: "plot_design"
  };
  const before = await source("catalog.readDocument", doc);
  await source("catalog.saveDocument", {
    bookId: short.id,
    documentId: doc.documentId,
    content: "烟花照亮了长街",
    baseRevision: before.revision,
    baseProjectRevision: before.projectRevision
  });
  await target("catalog.index");
  for (const title of ["落雪", "长夜", "深海"]) {
    const dir = join(root, userKey("source"), "workspace", "books", title);
    const files = [];
    for (const entry of await readdir(dir, {
      recursive: true,
      withFileTypes: true
    }))
      if (entry.isFile()) {
        const path = join(entry.parentPath, entry.name);
        files.push({
          name: path.slice(dir.length + 1),
          base64: (await readFile(path)).toString("base64")
        });
      }
    assert.equal(
      (await target("migration.importProject", files)).status,
      "imported"
    );
    assert.equal(
      (await target("migration.importProject", files)).status,
      "skipped"
    );
  }
  assert.equal(
    (await target("catalog.readDocument", doc)).content,
    "烟花照亮了长街"
  );
  assert.ok(
    (await target("catalog.index")).books.some((b) => b.id === script.id)
  );
  assert.ok(
    (await target("long.list")).books.some((b) => b.id === long.book.id)
  );
});

test("离线导出器只读提取会话与设置，不打包凭据", async (t) => {
  const { userKey } = await import("../dist/writing-server/pool.mjs");
  const { execFileSync } = await import("node:child_process");
  const { readFile, readdir, writeFile } = await import("node:fs/promises");
  const root = await mkdtemp(join(tmpdir(), "writing-archive-"));
  t.after(async () => rm(root, { recursive: true, force: true }));
  const pool = new WritingPool(root);
  const key = "conversation-history:test",
    sessionId = "session-1";
  try {
    const call = (method, ...args) => pool.run("source", method, args);
    const settings = await call("generalSettings.list");
    await call("generalSettings.save", {
      ...settings.settings,
      autoSave: false
    });
    await call("conversationPersistence.history.commit", {
      key,
      sessionId,
      expectedRevision: 0,
      generation: 0,
      sequence: 1,
      batchId: "batch-fixture",
      operations: [
        {
          type: "putMessage",
          messageId: "test-user",
          position: 0,
          value: { id: "test-user", role: "user", content: "雨中少年" }
        },
        {
          type: "setMetadata",
          value: {
            sessionId,
            draft: "暮色",
            title: "夜雨",
            apiKey: "DO_NOT_COPY"
          }
        }
      ]
    });
  } finally {
    await pool.close();
  }
  const path = join(root, userKey("source"));
  const output = join(root, "migration");
  await writeFile(join(path, "config", "login.json"), "DO_NOT_COPY");
  execFileSync(process.execPath, [
    "dist/writing-server/export-profile.js",
    path,
    output
  ]);
  const files = await Promise.all(
    (await readdir(output)).map(async (name) =>
      JSON.parse(await readFile(join(output, name), "utf8"))
    )
  );
  assert.equal(files.length, 2);
  assert.equal(
    files.find((f) => f.type === "history").records[0].value.content,
    "雨中少年"
  );
  assert.equal(
    files.find((f) => f.type === "generalSettings").settings.autoSave,
    false
  );
  assert.ok(!JSON.stringify(files).includes("DO_NOT_COPY"));
});

test("上传正文图，验证图片内容及跨账号不可读", async (t) => {
  const { PNG } = await import("pngjs");
  const root = await mkdtemp(join(tmpdir(), "writing-images-"));
  const pool = new WritingPool(root);
  t.after(async () => {
    await pool.close();
    await rm(root, { recursive: true, force: true });
  });
  const book = await pool.run("a", "catalog.createShortBook", [
    { title: "荷花", genre: "其他" }
  ]);
  const png = PNG.sync.write(new PNG({ width: 12, height: 14, fill: true }));
  const result = await pool.run("a", "bookImages.pick", [
    { book: { projectType: "short", projectId: book.id } },
    [{ name: "荷塘.png", base64: png.toString("base64") }]
  ]);
  assert.equal(result.images.length, 1);
  const url = `deepwrite-book-image://asset/short/${book.id}/${encodeURIComponent(result.images[0].path.slice(7))}`;
  const image = await pool.run("a", "assets.read", [url]);
  assert.equal(image.type, "image/png");
  assert.equal(image.base64, png.toString("base64"));
  await assert.rejects(pool.run("b", "assets.read", [url]));
});

test("同批导入资料库、分组和绑定作品，保留关联 ID 和素材条目", async (t) => {
  const { readFile, readdir } = await import("node:fs/promises");
  const { userKey } = await import("../dist/writing-server/pool.mjs");
  const root = await mkdtemp(join(tmpdir(), "writing-bindings-"));
  const pool = new WritingPool(root);
  t.after(async () => {
    await pool.close();
    await rm(root, { recursive: true, force: true });
  });
  const source = (method, ...args) => pool.run("source", method, args);
  const target = (method, ...args) => pool.run("target", method, args);
  const material = await source("catalog.createLibrary", {
    domain: "material",
    name: "剧情素材库",
    materialKind: "plot"
  });
  const entry = await source("catalog.createLibraryEntry", {
    domain: "material",
    libraryId: material.id,
    title: "守夜人",
    content: "守夜人只在雨夜出现。"
  });
  const group = await source("catalog.createLibraryGroup", {
    domain: "material",
    name: "素材组",
    members: { plot: material.id }
  });
  const skill = await source("catalog.createLibrary", {
    domain: "skill",
    name: "通用技能库",
    skillKind: "general"
  });
  const skillGroup = await source("catalog.createLibraryGroup", {
    domain: "skill",
    name: "技能组",
    members: { general: skill.id }
  });
  const book = await source("catalog.createShortBook", {
    title: "短篇",
    genre: "其他",
    linkedMaterialIdsByKind: { plot: [material.id] },
    linkedSkillIdsByKind: { general: [skill.id] }
  });
  const workspace = join(root, userKey("source"), "workspace");
  for (const part of [
    "materials/剧情素材库",
    "skills/通用技能库",
    "skill-groups/技能组",
    "material-groups/素材组",
    "books/短篇"
  ]) {
    const dir = join(workspace, part);
    const files = [];
    for (const item of await readdir(dir, {
      recursive: true,
      withFileTypes: true
    }))
      if (item.isFile()) {
        const path = join(item.parentPath, item.name);
        files.push({
          name: path.slice(dir.length + 1),
          base64: (await readFile(path)).toString("base64")
        });
      }
    assert.equal(
      (await target("migration.importProject", files)).status,
      "imported"
    );
  }
  const index = await target("catalog.index");
  assert.ok(JSON.stringify(index).includes(entry.id));
  const restored = index.books.find((b) => b.id === book.id);
  assert.deepEqual(restored.linkedMaterialIdsByKind.plot, [material.id]);
  assert.deepEqual(restored.linkedSkillIdsByKind.general, [skill.id]);
  for (const [id, kind, member] of [
    [group.id, "plot", material.id],
    [skillGroup.id, "general", skill.id]
  ]) {
    const found = Object.values(index)
      .filter(Array.isArray)
      .flat()
      .find((v) => v.id === id);
    assert.equal(found.members[kind], member);
  }
});

test("分批导入先暂存，拒绝乱序、账号串用和无关文件，齐件后才注册", async (t) => {
  const { randomUUID } = await import("node:crypto");
  const { readFile, readdir } = await import("node:fs/promises");
  const { userKey } = await import("../dist/writing-server/pool.mjs");
  const root = await mkdtemp(join(tmpdir(), "writing-batch-"));
  const pool = new WritingPool(root);
  t.after(async () => {
    await pool.close();
    await rm(root, { recursive: true, force: true });
  });
  const source = await pool.run("source", "catalog.createShortBook", [
    { title: "长街", genre: "其他" }
  ]);
  const path = join(root, userKey("source"), "workspace/books/长街");
  const file = async (name) => ({
    name,
    base64: (await readFile(join(path, name))).toString("base64")
  });
  const first = await file("deepwrite.json");
  const second = await Promise.all(
    (await readdir(path, { recursive: true, withFileTypes: true }))
      .filter((d) => d.isFile() && d.name !== "deepwrite.json")
      .map((d) => file(join(d.parentPath, d.name).slice(path.length + 1)))
  );
  const id = randomUUID();
  const request = (owner, index, final, part) =>
    pool.run(owner, "migration.importProject", [
      { id, index, final, total: second.length + 1 },
      Array.isArray(part) ? part : [part]
    ]);
  await assert.rejects(
    request("new", 0, false, { name: "config/login.json", base64: "e30=" })
  );
  assert.equal((await request("new", 0, false, first)).status, "staged");
  assert.equal((await pool.run("new", "catalog.index")).books.length, 0);
  await assert.rejects(request("other", 1, true, second));
  await assert.rejects(request("new", 2, true, second));
  assert.equal((await request("new", 1, true, second)).id, source.id);
  assert.equal((await pool.run("new", "catalog.index")).books[0].id, source.id);
});

test("手动封面上传、预览、采用及导出不调用生图服务", async (t) => {
  const { PNG } = await import("pngjs");
  const { default: jpeg } = await import("jpeg-js");
  const root = await mkdtemp(join(tmpdir(), "writing-cover-"));
  const pool = new WritingPool(root);
  t.after(async () => {
    await pool.close();
    await rm(root, { recursive: true, force: true });
  });
  const call = (method, ...args) => pool.run("author", method, args);
  const created = await call("catalog.createShortBook", {
    title: "封面样书",
    genre: "悬疑"
  });
  const book = { projectId: created.id, projectType: "short" };
  const bitmap = new PNG({ width: 12, height: 16, fill: true });
  bitmap.data.fill(127);
  const png = PNG.sync.write(bitmap).toString("base64");
  const jpegData = jpeg.encode(bitmap, 80).data.toString("base64");
  const result = await call(
    "bookIdentity.uploadCover",
    { book },
    png,
    jpegData
  );
  const round = result.rounds[0],
    candidate = round.candidates[0],
    image = candidate.images[0];
  assert.equal(round.source, "manual");
  assert.equal(result.adopted.cover, undefined);
  assert.equal(
    (
      await call(
        "assets.read",
        `maomaoxiezuo-cover://asset/short/${created.id}/${image.file}`
      )
    ).base64,
    png
  );
  await call("bookIdentity.adopt", {
    book,
    field: "cover",
    roundId: round.id,
    candidateId: candidate.id,
    imageId: image.id
  });
  const file = await call("bookIdentity.exportCover", {
    book,
    size: "original"
  });
  assert.equal(file.download.base64, png);
  assert.equal(file.result.path, "cover.png");
  await assert.rejects(
    pool.run("other", "bookIdentity.uploadCover", [{ book }, png, jpegData])
  );
});

test("章节目录保留原名和自然顺序，编辑后回读，取消不导入", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "writing-chapters-"));
  const pool = new WritingPool(root);
  t.after(async () => {
    await pool.close();
    await rm(root, { recursive: true, force: true });
  });
  const call = (method, ...args) =>
    pool.run("author", "longBookAnalysis." + method, args);
  assert.equal(await call("chooseSource", "directory", []), null);
  const inputs = ["第10章.txt", "第2章.md"].map((name) => ({
    name: `上卷/${name}`,
    base64: Buffer.from("正文 " + name).toString("base64")
  }));
  await assert.rejects(
    call("chooseSource", "directory", { folder: "../other", inputs })
  );
  const source = await call("chooseSource", "directory", {
    folder: "雾中灯",
    inputs
  });
  assert.equal(source.name, "雾中灯");
  assert.deepEqual(
    source.chapters.map((c) => c.title),
    ["第2章", "第10章"]
  );
  const update = {
    sourceId: source.id,
    baseRevision: source.revision,
    chapters: source.chapters.map((c) => ({ ...c, text: c.text + " 已编辑" }))
  };
  await call("sources.save", update);
  await assert.rejects(call("sources.save", update));
  assert.equal(
    (await call("sources.load", source.id)).chapters[0].text,
    "正文 第2章.md 已编辑"
  );
  await call("sources.delete", source.id);
});

test("移出作品后按账号重新打开，个人 ZIP 排除账号文件并保留长短篇、设置和历史", async (t) => {
  const { userKey } = await import("../dist/writing-server/pool.mjs");
  const { writeFile, mkdir } = await import("node:fs/promises");
  const root = await mkdtemp(join(tmpdir(), "writing-archive-"));
  const pool = new WritingPool(root);
  t.after(async () => {
    await pool.close();
    await rm(root, { recursive: true, force: true });
  });
  const call = (method, ...args) => pool.run("a", method, args);
  const book = await call("catalog.createShortBook", {
    title: "金秋",
    genre: "悬疑"
  });
  const long = await call("long.create", { title: "长风", genre: "科幻" });
  const settings = await call("generalSettings.list");
  await call("generalSettings.save", settings.settings);
  await call("conversationPersistence.history.commit", {
    key: "conversation-history:backup",
    sessionId: "old",
    sequence: 1,
    generation: 0,
    expectedRevision: 0,
    batchId: "backup-fixture",
    operations: [
      { type: "setMetadata", value: { sessionId: "old", draft: "结尾" } }
    ]
  });
  const path = join(root, userKey("a"), "config");
  await mkdir(path, { recursive: true });
  await writeFile(join(path, "login.json"), "NEVER_EXPORT");
  assert.deepEqual(await call("migration.detachedProjects"), []);
  await call("catalog.unregisterProject", {
    domain: "book",
    projectId: book.id
  });
  await call("long.unregister", { bookId: long.book.id });
  const detached = await call("migration.detachedProjects");
  assert.deepEqual(detached.map((item) => item.title).sort(), ["金秋", "长风"]);
  await assert.rejects(
    pool.run("b", "migration.restoreProject", [detached[0].key])
  );
  for (const item of detached) await call("migration.restoreProject", item.key);
  assert.ok((await call("catalog.index")).books.some((b) => b.id === book.id));
  assert.ok(JSON.stringify(await call("long.list")).includes(long.book.id));
  const { download } = await call("migration.exportWorkspace");
  assert.ok(download.name.endsWith(".zip"));
  const zip = Buffer.from(download.base64, "base64").toString("utf8");
  assert.ok(zip.includes("project-1/deepwrite.json"));
  assert.ok(zip.includes("project-2/deepwrite.json"));
  assert.ok(zip.includes(".writing.json"));
  assert.ok(!zip.includes("login.json"));
  assert.ok(!zip.includes("registry.json"));
});

test("融梗创意收藏按门户账号隔离，并在服务重启后保留作品范围", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "writing-fusion-library-"));
  let pool = new WritingPool(root);
  t.after(async () => {
    await pool.close();
    await rm(root, { recursive: true, force: true });
  });
  const save = (owner, scope, bookId, text) =>
    pool.run(owner, "fusionLibrary.save", [{ scope, bookId, text }]);
  await Promise.all([
    save("author-a", "personal", "longbook_one", "甲作者的私人机制"),
    save("author-a", "book", "longbook_one", "只属于甲书的机制"),
    save("author-a", "book", "longbook_two", "只属于乙书的机制"),
    save("author-b", "personal", "longbook_one", "乙作者的私人机制")
  ]);
  assert.deepEqual(
    (await pool.run("author-a", "fusionLibrary.list", [])).personal,
    ["甲作者的私人机制"]
  );
  assert.deepEqual(
    (await pool.run("author-b", "fusionLibrary.list", [])).personal,
    ["乙作者的私人机制"]
  );
  assert.deepEqual(
    (await pool.run("author-a", "fusionLibrary.list", [])).books,
    {
      longbook_one: ["只属于甲书的机制"],
      longbook_two: ["只属于乙书的机制"]
    }
  );
  await pool.close();
  pool = new WritingPool(root);
  assert.equal(
    (await pool.run("author-a", "fusionLibrary.list", [])).books
      .longbook_one[0],
    "只属于甲书的机制"
  );
  await pool.run("author-b", "fusionLibrary.remove", [
    {
      scope: "book",
      bookId: "longbook_one",
      text: "只属于甲书的机制"
    }
  ]);
  assert.deepEqual(
    (await pool.run("author-b", "fusionLibrary.list", [])).books,
    {}
  );
  assert.deepEqual(
    (await pool.run("author-a", "fusionLibrary.list", [])).books.longbook_one,
    ["只属于甲书的机制"]
  );
});

test("创意孵化器独立于书籍和短收藏，Web 账号切换与重启后版本受保护", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "writing-incubator-"));
  let pool = new WritingPool(root);
  t.after(async () => {
    await pool.close();
    await rm(root, { recursive: true, force: true });
  });
  const read = (owner) => pool.run(owner, "fusionLibrary.listIdeas", []);
  const { shelfKey } = await read("author-a");
  const input = {
    shelfKey,
    action: "create",
    draft: {
      title: "暗潮",
      genre: "历史",
      synopsis: "一封丢失的信",
      hook: "",
      elements: "",
      relationships: "",
      conflict: "",
      opening: "",
      arc: "",
      questions: ""
    }
  };
  const { shelf } = await pool.run("author-a", "fusionLibrary.changeIdea", [
    input
  ]);
  assert.deepEqual((await read("author-b")).ideas, []);
  await assert.rejects(
    pool.run("author-b", "fusionLibrary.changeIdea", [input])
  );
  const base = shelf.ideas[0].versions[0].id;
  const append = {
    ...input,
    action: "append",
    ideaId: shelf.ideas[0].id,
    parentId: base,
    expectedHead: base,
    draft: { ...input.draft, synopsis: "信从未丢失" },
    decisions: [
      { topic: "线索", text: "藏信", status: "confirmed" },
      { topic: "线索", text: "丢信", status: "alternative" }
    ],
    branchIndex: 1
  };
  const saved = await pool.run("author-a", "fusionLibrary.changeIdea", [
    append
  ]);
  assert.equal(saved.status, "saved");
  assert.deepEqual(
    saved.shelf.ideas[0].versions.map((v) => v.parentId),
    [null, base, base]
  );
  assert.equal(
    saved.shelf.ideas[0].versions[1].decisions[1].status,
    "confirmed"
  );
  assert.deepEqual(
    saved.shelf.ideas[0].versions[2].decisions,
    append.decisions
  );
  assert.equal(
    (await pool.run("author-a", "fusionLibrary.changeIdea", [append])).status,
    "conflict"
  );
  await assert.rejects(
    pool.run("author-b", "fusionLibrary.changeIdea", [append])
  );
  await pool.close();
  pool = new WritingPool(root);
  assert.deepEqual(await read("author-a"), saved.shelf);
  assert.deepEqual((await read("author-b")).ideas, []);
  assert.deepEqual(
    (await pool.run("author-a", "fusionLibrary.list", [])).personal,
    []
  );
});
