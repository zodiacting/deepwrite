import type { AdaptationGuideBook } from "./script-adaptation-progress";

export const guideAt = "2026-11-18T01:00:00.000Z";
export function guideBook(id = "adaptation_test"): AdaptationGuideBook {
  const document = (id: string, contentBytes = 0) => ({
    id,
    title: id,
    content: "" as const,
    contentBytes,
    contentStamp: `fs-v1:${id}:initial`,
    createdAt: guideAt,
    updatedAt: guideAt
  });
  return {
    id,
    title: "改编测试",
    bookType: "script",
    genre: "悬疑",
    status: "editing",
    projectRevision: 4,
    linkedMaterialIdsByKind: {
      character: [],
      gimmick: [],
      plot: [],
      draft: [],
      other: []
    },
    linkedSkillIdsByKind: { general: [], plot: [], style: [], other: [] },
    characterStructure: { format: "text" },
    plotStructure: { format: "list", items: [] },
    plotStages: [],
    adaptationSource: {
      bookId: "source_test",
      title: "来源测试",
      preparedAt: guideAt
    },
    documents: [
      document("character_design", 20),
      document("outline", 40),
      document("plot_design", 20),
      document("plot_refine"),
      document("adaptation_progress", 50)
    ],
    draft: {
      id: "draft",
      title: "剧集",
      createdAt: guideAt,
      updatedAt: guideAt,
      sections: Array.from({ length: 4 }, (_, index) => ({
        id: `section_${index + 1}`,
        title: `第${index + 1}集`,
        wordCountRequirement: "",
        createdAt: guideAt,
        updatedAt: guideAt,
        body: document(`section_${index + 1}_body`),
        characterState: document(`section_${index + 1}_state`)
      }))
    },
    createdAt: guideAt,
    updatedAt: guideAt
  };
}
