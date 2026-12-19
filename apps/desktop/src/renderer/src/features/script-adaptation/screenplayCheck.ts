/** Mechanical checks for studio and classic screenplays. Never infer story quality. */
export type ScriptWarning = {
  line: number;
  code:
    | "episodeTitle"
    | "sceneHeading"
    | "sceneOrder"
    | "castLine"
    | "noScene"
    | "noAction"
    | "unknownSpeaker"
    | "mixedVoice"
    | "missingLine"
    | "bodyLine"
    | "episodeEnd";
  detail: string;
};

function episodeNumber(value: string) {
  let sum = 0,
    digit = 0;
  for (const char of value) {
    const place = " 十百千".indexOf(char);
    if (place > 0) {
      sum += (digit || 1) * 10 ** place;
      digit = 0;
    } else digit = "零一二三四五六七八九".indexOf(char);
  }
  return sum + digit;
}

// Costume and visual state annotations do not introduce an additional speaker.
function castName(label: string) {
  const plain = label
    .replace(/（[^）]+）$/u, "")
    .replace(/Q版$/iu, "")
    .trim();
  return plain || label;
}

export function checkScreenplay(text: string) {
  const lines = text
    .split(/\r?\n/u)
    .map((raw, i) => ({ line: i + 1, value: raw.trim() }))
    .filter((row) => row.value);
  const warnings: ScriptWarning[] = [];
  const warn = (line: number, code: ScriptWarning["code"], detail = "") =>
    warnings.push({ line, code, detail });
  const studio = lines.some(({ value }) => /^场\s*\d+\s*[-—－]/u.test(value));
  const title = lines[0]?.value.match(
    studio
      ? /^第(\d+|[零一二三四五六七八九十百千]+)集[：:]?$/u
      : /^第([零一二三四五六七八九十百千]+)集$/u
  );
  const episode =
    title &&
    (/^\d+$/u.test(title[1]!) ? Number(title[1]!) : episodeNumber(title[1]!));
  if (!episode) warn(lines[0]?.line ?? 1, "episodeTitle");
  const locations = new Set<string>();
  const characters = new Set<string>();
  let scenes = 0,
    dialogue = 0;
  let scene: { line: number; cast: Set<string>; visible: boolean } | undefined;
  function finishScene() {
    if (scene && !scene.visible) warn(scene.line, "noAction");
  }
  for (let i = title ? 1 : 0; i < lines.length; i++) {
    const { line, value } = lines[i]!;
    if (value === "（本集完）") {
      if (i !== lines.length - 1) warn(line, "episodeEnd");
      continue;
    }
    if (
      studio &&
      i === lines.length - 1 &&
      /^(?:第[一二三四五六七八九十百千零\d]+季|全剧|本季)[.。·\s]*完$/u.test(
        value
      )
    )
      continue;
    if (/^(?:场\s*)?\d+\s*[-—－]/u.test(value)) {
      finishScene();
      scenes++;
      const heading = studio
        ? value.match(
            /^场\s*(\d+)-(\d+)\s*[^\s\d]+\s+(?:内|外|内\/外|外\/内)\s+(.+)$/u
          )
        : value.match(/^(\d+)-(\d+)\s+(.+?)\s+\S+\s+(?:内|外)$/u);
      if (!heading) warn(line, "sceneHeading");
      else {
        if (
          (episode && Number(heading[1]) !== episode) ||
          Number(heading[2]) !== scenes
        )
          warn(line, "sceneOrder", `${episode || heading[1]}-${scenes}`);
        locations.add(heading[3]!);
      }
      const next = lines[i + 1];
      const cast = new Set<string>();
      const prefix = studio ? "人物：" : "出场人物：";
      if (next?.value.startsWith(prefix)) {
        const list = next.value.slice(prefix.length).trim();
        if (!list || /[,、。]|(^|，)\s*(，|$)/u.test(list))
          warn(next.line, "castLine");
        for (const name of list
          .split(studio ? /[，、,\s]+/u : /[，、,]/u)
          .map((s) => s.trim())
          .filter(Boolean)) {
          const member = studio ? castName(name) : name;
          cast.add(member);
          characters.add(member);
        }
        i++;
      } else warn(line, "castLine");
      scene = { line, cast, visible: false };
      continue;
    }
    if (!scene) {
      warn(line, "bodyLine");
      continue;
    }
    if (/^(?:【[^】]+】)*△\s*\S/u.test(value)) {
      scene.visible = true;
      continue;
    }
    if (
      studio &&
      /^(?:字幕|音效|音响|特效|特写|画面文字|短信|屏幕文字)[：:]\s*\S/u.test(
        value
      )
    )
      continue;
    if (
      studio &&
      /^(?:【|（)?(?:闪回|闪出|闪回结束|回到现实|闪回入|闪回出)(?:】|）)?$/u.test(
        value
      )
    )
      continue;
    const voice = value.startsWith("【VO】");
    const spoken = voice ? value.slice(4) : value;
    const speech = (
      studio
        ? spoken.replace(/（([^）]+)）\s*(OS|VO)\s*：/iu, "$2（$1）：")
        : spoken
    ).match(/^([^【：:（）]+)(?:（([^）]+)）)?：(.*)$/u);
    if (speech) {
      const speaker = speech[1]!.trim();
      const name = studio
        ? speaker.replace(/(?:\s*(?:OS|VO))+$/iu, "").trim()
        : speaker;
      const marks = (
        speaker.slice(name.length) + (speech[2] ?? "")
      ).toUpperCase();
      // A recording can name an already listed speaker. Do not relax live lines.
      const inCast = (member: string) => {
        const actor = castName(member);
        return (
          scene!.cast.has(actor) ||
          (marks.includes("VO") &&
            scene!.cast.has(
              actor.replace(/^(?:录像|录音|视频)(?:里|中)的/u, "")
            ))
        );
      };
      if (
        scene.cast.size &&
        !(studio && !name && marks === "VO") &&
        !(studio ? name.split("/").every(inCast) : scene.cast.has(name)) &&
        !(studio && /^(?:旁白|解说|画外音)$/u.test(name))
      )
        warn(line, "unknownSpeaker", name.slice(0, 40));
      if ((voice || marks.includes("VO")) && marks.includes("OS"))
        warn(line, "mixedVoice");
      if (!speech[3]?.trim()) warn(line, "missingLine");
      dialogue++;
    } else if (!/^【(?:VO】.+|字幕：.+】|[^】]+】$)/u.test(value))
      warn(line, "bodyLine");
  }
  finishScene();
  if (!scenes) warn(lines[0]?.line ?? 1, "noScene");
  if (!studio && lines.at(-1)?.value !== "（本集完）")
    warn(lines.at(-1)?.line ?? 1, "episodeEnd");
  return {
    episode,
    format: studio ? "studio" : "classic",
    scenes,
    locations: locations.size,
    characters: characters.size,
    dialogue,
    warnings
  };
}
