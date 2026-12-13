const HUB_MESSAGES = {
  "zh-CN": {
    hubStageOne: "当前作品与技能配置总览",
    hubStageTwo: "冷启动：本地样章节奏指纹（零模型消耗）",
    hubStageThree: "成型升级：作者本人精修正文样章",
    hubStageFour: "日更防平闭环 · 一键发指令",
    hubExemplar: "参考策略：{state}",
    hubLegacyReference: "旧结构库绑定保留，创作不加载；正文可用短语流片段",
    hubVoiceReference: "正文可用短语流片段，作者样章优先",
    hubBound: "已绑定",
    hubUnbound: "未绑定",
    hubAnchor_none: "尚未设置文风锚点",
    hubAnchor_initial_preset: "冷启动 · 赛道默认初始锚点",
    hubAnchor_initial_excerpt: "真实正文片段 · 可手选章节替换",
    hubAnchor_fingerprint: "冷启动 · 本地真样章实测指纹",
    hubAnchor_author_prose: "已成型 · 作者黄金正文样章",
    hubAnchor_legacy_auto_chapter: "旧版自动首章锚点（建议重新手动选章）",
    hubAnchor_book_chapter: "章节风格锚点 · 查看或调整",
    hubEditSetup: "修改作品技能与叙事设置",
    hubNewBook: "新建作品",
    hubGoCreate: "+ 去开书（新建作品）",
    hubConfigureDefaults: "打开写作引导",
    hubNewActiveBook: "+ 新建作品",
    hubNoBook: "还没有打开的作品",
    hubLongBook: "长篇",
    hubShortBook: "短篇",
    hubSummarySkills: "云端技能",
    hubNarrativeModeLabel: "创作轨道",
    hubNarrativeModeShort: "短剧改编向（默认）",
    hubNarrativeModeStandard: "正常网文向",
    hubNarrativeModeUnset: "未设定，默认短剧改编向",
    hubNarrativeModeShortHint: "主角主动推进，叙事锚定主角视角。",
    hubNarrativeModeStandardHint:
      "可按题材安排多视角与慢热铺垫，标清边界并回到主角利害。",
    hubNarrativeModeSaved: "创作轨道已保存到本书规则。",
    hubNarrativeModeSaveFailed: "创作轨道保存失败，已恢复原选择。",
    hubAnchorPreview: "文风锚点 · {count} 字",
    hubClearAnchor: "清空文风锚点",
    hubSampleLabel: "粘贴 1–3 章本地参考样章",
    hubSamplePlaceholder: "样章只在本地计算，不会上传…",
    hubTonePlaceholder: "可选语气备注：轻喜带刺、多算账细节、少心理独白",
    hubStats:
      "字数 {chars} · 句长 {sentence} · 短句 {short}% · 短段 {paragraph}% · 对白 {dialogue}%",
    hubFingerprint: "⚡ 一键写入定量节奏指纹",
    hubLocalOnly: "样章仅在本地统计与写入锚点，不会上传。",
    hubLocalSample: "本地真实样章",
    hubLongAnalysis: "去长篇拆书",
    hubShortAnalysis: "去短篇拆书",
    hubStyleCompare: "去文风比对",
    hubAuthorExplain:
      "精修出喜欢的正文段落后粘贴于此，也可在编辑器「网文精修」中设为锚点。只学节奏与表达，不照搬原句。",
    hubAuthorLabel: "作者自有精修正文样章",
    hubAuthorPlaceholder: "粘贴你认可的正文片段，最多 1500 字…",
    hubCount: "{value} / 1500",
    hubAuthorButton: "设为本书自有正文样章锚点",
    hubFill: "填入对话",
    hubSend: "直接发送",
    hubLoadFailed: "读取本书文风锚点失败。",
    hubSaveFailed: "保存文风锚点失败。",
    hubFingerprintSaved: "定量节奏指纹已写入本书。",
    hubAuthorSaved: "作者正文样章已设为本书文风锚点。",
    hubCleared: "文风锚点已清空。",
    globalOnlyBook: "请选择作品",
    saveDefaults: "查看写作引导",
    saveAndCreateBook: "新建作品",
    saveAndCreateBookShort: "新建作品",
    saveAndApply: "保存并应用"
  },
  "en-US": {
    hubStageOne: "Book and cloud skills",
    hubStageTwo: "Cold start: local sample rhythm fingerprint",
    hubStageThree: "Upgrade with your polished prose sample",
    hubStageFour: "Daily writing loop · quick prompts",
    hubExemplar: "References: {state}",
    hubLegacyReference:
      "legacy library retained but excluded; prose may use short voice excerpts",
    hubVoiceReference: "short prose voice excerpts; author samples first",
    hubBound: "bound",
    hubUnbound: "not bound",
    hubAnchor_none: "No style anchor",
    hubAnchor_initial_preset: "Cold start · track preset anchor",
    hubAnchor_initial_excerpt:
      "Real prose passage · replace with selected chapters",
    hubAnchor_fingerprint: "Cold start · measured local sample",
    hubAnchor_author_prose: "Mature · author-approved prose sample",
    hubAnchor_legacy_auto_chapter:
      "Legacy automatic first-chapter anchor (select chapters manually)",
    hubAnchor_book_chapter: "Chapter style anchors · view or adjust",
    hubEditSetup: "Edit book skills and narrative settings",
    hubNewBook: "Create book",
    hubGoCreate: "+ Create a book",
    hubConfigureDefaults: "Open writing guide",
    hubNewActiveBook: "+ Create book",
    hubNoBook: "No active book",
    hubLongBook: "Long-form",
    hubShortBook: "Short fiction",
    hubSummarySkills: "Cloud skills",
    hubNarrativeModeLabel: "Narrative track",
    hubNarrativeModeShort: "Short-drama adapted (default)",
    hubNarrativeModeStandard: "Standard web novel",
    hubNarrativeModeUnset: "Unset; short-drama adapted by default",
    hubNarrativeModeShortHint:
      "Protagonist-led action anchored to the protagonist's POV.",
    hubNarrativeModeStandardHint:
      "Genre-led multi-POV and slower setup are allowed with clear boundaries and a return to protagonist stakes.",
    hubNarrativeModeSaved: "Narrative track saved to this book's rules.",
    hubNarrativeModeSaveFailed:
      "Could not save the narrative track; the prior choice was restored.",
    hubAnchorPreview: "Style anchor · {count} chars",
    hubClearAnchor: "Clear style anchor",
    hubSampleLabel: "Paste 1–3 local reference chapters",
    hubSamplePlaceholder: "Measured locally; never uploaded…",
    hubTonePlaceholder: "Optional tone note",
    hubStats:
      "Chars {chars} · sentence {sentence} · short {short}% · short paras {paragraph}% · dialogue {dialogue}%",
    hubFingerprint: "⚡ Save measured rhythm fingerprint",
    hubLocalOnly:
      "The sample is measured and saved locally; it is never uploaded.",
    hubLocalSample: "local reference sample",
    hubLongAnalysis: "Long-book analysis",
    hubShortAnalysis: "Short-book analysis",
    hubStyleCompare: "Style comparison",
    hubAuthorExplain:
      "Paste a polished passage you love, or set it as the style anchor from Web Novel Polish in the editor. It guides rhythm and expression without copying lines.",
    hubAuthorLabel: "Author-approved polished prose",
    hubAuthorPlaceholder:
      "Paste your own polished passage, up to 1,500 characters…",
    hubCount: "{value} / 1500",
    hubAuthorButton: "Set as this book’s prose anchor",
    hubFill: "Fill composer",
    hubSend: "Send now",
    hubLoadFailed: "Could not read this book’s style anchor.",
    hubSaveFailed: "Could not save the style anchor.",
    hubFingerprintSaved: "Measured rhythm fingerprint saved.",
    hubAuthorSaved: "Author prose sample set as the style anchor.",
    hubCleared: "Style anchor cleared.",
    globalOnlyBook: "Choose a book",
    saveDefaults: "View writing guide",
    saveAndCreateBook: "Create book",
    saveAndCreateBookShort: "Create book",
    saveAndApply: "Save and apply"
  }
} as const;

export type HubTextKey = keyof (typeof HUB_MESSAGES)["zh-CN"];

export function formatWebnovelHubText(
  locale: "zh-CN" | "en-US",
  key: HubTextKey,
  params?: Record<string, string | number>
): string {
  const template: string = HUB_MESSAGES[locale][key];
  if (!params) return template;
  return template.replace(/\{(\w+)\}/gu, (_, name: string) =>
    String(params[name] ?? "")
  );
}
