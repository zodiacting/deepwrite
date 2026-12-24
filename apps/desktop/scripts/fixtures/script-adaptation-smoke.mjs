import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

/** Actual Core envelopes in the disposable profile; no account or model calls. */
export async function prepareScriptAdaptationSmoke(core, profile) {
  const parentDirectory = join(profile, "adaptation-workspace");
  await mkdir(parentDirectory);
  const original = "女儿：爸，我回来了。😀\n△他藏起手中的信。\n".repeat(1100);
  const notes = "已确认：100集规划，保留父女关系，开场使用原著对白。\n".repeat(
    1100
  );
  const source = await core.command("long.createBookAtPath", {
    parentDirectory,
    input: { title: "改编验收原书", genre: "悬疑" }
  });
  const chapter = source.book.workspaceIndex.chapters[0];
  await core.command("long.writeDocument", {
    bookId: source.book.id,
    fileId: chapter.body.id,
    content: original
  });
  await core.command("long.writeDocument", {
    bookId: source.book.id,
    fileId: chapter.card.id,
    content: "拆书成果：本章父女重逢，信件伏笔暂不揭露。"
  });
  const now = new Date().toISOString();
  await core.command("long.applyOperations", {
    bookId: source.book.id,
    batch: {
      updatedAt: now,
      operations: [
        {
          type: "character.create",
          character: {
            id: "character_smoke_father",
            name: "父亲",
            group: "protagonist",
            order: 1,
            aliases: []
          },
          files: {
            characterId: "character_smoke_father",
            coreProfile: {
              id: "file_character_smoke_father:core-profile",
              path: "long/characters/smoke-father/core-profile.md",
              updatedAt: now
            },
            relationships: {
              id: "file_character_smoke_father:relationships",
              path: "long/characters/smoke-father/relationships.md",
              updatedAt: now
            }
          }
        },
        {
          type: "foreshadowing.create",
          thread: {
            id: "foreshadow_smoke_letter",
            title: "信件寄件人",
            coreQuestion: "是谁寄信？",
            truthEventId: null,
            expectedReaderEffect: "期待重逢",
            status: "planned",
            beats: []
          }
        }
      ]
    }
  });
  await core.command("long.writeDocument", {
    bookId: source.book.id,
    fileId: "file_character_smoke_father:core-profile",
    content: "原著人物档案：父亲守着家书。"
  });
  const target = await core.command("catalog.createScriptBookAtPath", {
    parentDirectory,
    input: {
      title: "改编验收剧本",
      genre: "其他",
      linkedSkillIdsByKind: { general: ["cloud:screenplay-test"] },
      adaptation: {
        source: {
          bookId: source.book.id,
          title: "旧标题",
          sessionId: "session_smoke"
        },
        planningNotes: notes
      }
    }
  });
  assert.equal(target.adaptationSource.title, "改编验收原书");
  assert.ok(target.plotStages.find((stage) => stage.id === "outline").enabled);
  assert.ok(target.adaptationSource.preparedAt);
  assert.equal(target.characterStructure.format, "list");
  assert.equal(target.characterStructure.items[0].title, "父亲");
  const sourceRecords = await core.command("catalog.readDocument", {
    projectId: target.id,
    target: "document",
    documentId: "adaptation_sources"
  });
  assert.ok(sourceRecords.content.includes("信件寄件人"));
  assert.ok(sourceRecords.content.includes("信件伏笔暂不揭露"));
  const bodyId = target.draft.sections[0].body.id;
  const screenplay =
    "1-1 内景 客厅 夜\n人物：父亲、女儿\n△门开了。\n女儿：爸，我回来了。";
  await core.command("catalog.saveDocument", {
    bookId: target.id,
    documentId: bodyId,
    content: screenplay
  });
  return {
    sourceId: source.book.id,
    chapter,
    targetId: target.id,
    bodyId,
    original,
    notes,
    screenplay
  };
}

export async function verifyScriptAdaptationSmoke(core, saved) {
  const index = await core.command("catalog.index", {});
  assert.equal(index.materials.length, 0);
  const target = index.books.find((book) => book.id === saved.targetId);
  assert.equal(target.adaptationSource.bookId, saved.sourceId);
  assert.equal(target.adaptationSource.sessionId, "session_smoke");
  const preparedAgain = await core.command("catalog.prepareScriptAdaptation", {
    bookId: target.id
  });
  assert.equal(preparedAgain.projectRevision, target.projectRevision);
  assert.equal(preparedAgain.characterStructure.items.length, 1);
  const cardCopy = await core.command("catalog.readDocument", {
    projectId: target.id,
    target: "document",
    documentId: target.characterStructure.items[0].id
  });
  assert.ok(cardCopy.content.includes("父亲守着家书"));
  const progress = await core.command("catalog.readDocument", {
    projectId: target.id,
    target: "document",
    documentId: "adaptation_progress"
  });
  assert.ok(progress.content.includes("## 已承接"));
  assert.ok(progress.content.includes("## 下一步"));
  const checkpoint = progress.content.match(
    /<!-- maomao-adaptation-checkpoint\r?\n([\s\S]*?)\r?\n-->/u
  );
  assert.ok(checkpoint);
  assert.deepEqual(JSON.parse(checkpoint[1]), {
    version: 1,
    production: { strategy: "commercial", mode: "auto", format: "studio" }
  });
  const plan = await core.command("catalog.readDocument", {
    projectId: saved.targetId,
    target: "document",
    documentId: "outline"
  });
  assert.equal(plan.content, saved.notes);
  const screenplay = await core.command("catalog.readDocument", {
    projectId: saved.targetId,
    target: "document",
    documentId: saved.bodyId
  });
  assert.equal(screenplay.content, saved.screenplay);
  let received = "",
    offset = 0;
  do {
    const page = await core.command("long.readDocument", {
      bookId: saved.sourceId,
      fileId: saved.chapter.body.id,
      offset,
      maxCharacters: 7000
    });
    received += page.content;
    offset = page.nextOffset;
  } while (offset !== null);
  assert.equal(received, saved.original);
  const card = await core.command("long.readDocument", {
    bookId: saved.sourceId,
    fileId: saved.chapter.card.id,
    offset: 0,
    maxCharacters: 7000
  });
  assert.ok(card.content.includes("信件伏笔暂不揭露"));
  return {
    planCharacters: plan.content.length,
    sourceCharacters: received.length,
    separateScreenplay: true,
    nativeSourceCardsAndMapping: true,
    preparationIdempotentAfterRestart: true,
    materialLibraries: index.materials.length
  };
}
