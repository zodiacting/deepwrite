/** Conservatively capture explicit facts without constraining connective syntax.
 * This is a lexical guard, not a semantic proof; accepted patches still use the
 * normal author-reviewed proposal path.
 */
export function immutableTokens(text: string): string[] {
  const tokens: string[] =
    text.match(
      /[“「『"][^”」』"\n]*[”」』"]|《[^》\n]*》|【[^】\n]*】|\[[^\]\n]*\]|[“”「」『』"《》【】]|(?:第)?[零〇一二两三四五六七八九十百千万亿\d]+(?:[.．,，]\d+)*(?:年|月|日|时|分|秒|元|块|章|节|回|卷)?|今天|明天|昨天|今日|明日|昨日|今晚|明晚|昨晚|[A-Za-z][A-Za-z0-9_-]*|(?:叫作|名叫)[\p{Script=Han}]{2,4}/gu
    ) ?? [];
  // Chinese subjects before common state/action predicates. Preserve names even
  // when the edit is removing an AI expression immediately after the name.
  for (const match of text.matchAll(
    /(?:^|[，。！？；：])\s*((?!他|她|它|我|你|咱)[\p{Script=Han}]{2,4}?)(?=眼神|眯|垂|呼吸|心头|拿|把|将|从|向|对|走|说|问|答|喊|推|掏|扔|放|接|递|站|坐|攥|握|捏|拔|藏|带|抬|抱|扶|踢|拦|杀|救)/gu
  ))
    if (match[1] && !/^(?:然而|不过|于是|可是|随后|其实)$/u.test(match[1]))
      tokens.push(match[1]);
  // Actions involving objects, negation, and speech attribution remain facts.
  // Capture the object as well: 钥匙 -> 手枪 and 拿出 -> 扔掉 must both fail.
  for (const match of text.matchAll(
    /(?:拿出|掏出|攥着|握住|握着|捏着|拔出|带着|抬起|抱着|扶住|踢开|拦住|递给|交给|交出|卖掉|买下|推开|关上|打开|杀死|救下|放下|收起|藏起|抢走|还给|没有|并未|不曾|未能|不能|不会|不肯|不愿|拒绝|答应)[^，。！？；：\n“”]{1,16}|(?:说|问|答|喊)(?:道)?[：:](?=[“「『"])/gu
  ))
    tokens.push(match[0]);
  for (const match of text.matchAll(
    /把[^，。！？；：\n]{1,18}(?:放在|放到|放回|推到|推给|带到|交到)[^，。！？；：\n]{1,12}/gu
  ))
    tokens.push(match[0]);
  // Bind explicit speakers to their exact dialogue, so swapping two speakers
  // cannot pass just because the paragraph contains the same names and quotes.
  for (const match of text.matchAll(
    /(?:^|[，。！？；])([^，。！？；：“”]{1,12}?)(?:说|问|答|喊)(?:道)?[：:]([“「『"][^”」』"\n]*[”」』"])/gu
  ))
    tokens.push(`speaker:${match[1]}|${match[2]}`);
  return tokens.sort();
}

export function isSafeProseSurfaceRewrite(
  before: string,
  after: string
): boolean {
  return (
    JSON.stringify(immutableTokens(before)) ===
    JSON.stringify(immutableTokens(after))
  );
}
