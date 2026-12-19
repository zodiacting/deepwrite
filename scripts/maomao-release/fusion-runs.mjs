// Maintenance only. Edition-bound coordinates and known terms only. No
// generated summaries, extracted names, source sentences or inferred causal edge.
const moves = [
  [
    "订金 定金 预付款 货款 尾款 欠款 回款 赊账 赊销",
    "先算拿到手的那笔钱够不够下一步，欠条不能当现钱花"
  ],
  [
    "货源 进货 批发 拿货 采购 进价 厂价 原材料 供货",
    "手头的钱只够试一小批，用头一笔回款争取更好的条件"
  ],
  [
    "运费 运送 送货 运输 货车 车队 跑一趟",
    "把路程、人手和损耗算进来，再决定接不接这一单"
  ],
  [
    "加盟 代理商 经销商 代理权 代理费 加盟费",
    "先让一个不肯担风险的人试卖，第二次由他来争资格"
  ],
  [
    "展销 模特 表演队 广告 宣传 抽奖 中奖 开业",
    "让原本只来看热闹的人亲手试一次，赢来的口碑要能查证"
  ],
  [
    "打折 降价 涨价 售价 标价 报价 价格战 差价 砍价",
    "让降价伤到老主顾的利益，主角得想办法保住两边的信任"
  ],
  [
    "分成 分红 分账 利润 纯利 净赚 酬劳 工钱 工资",
    "先扣成本再当面分账，让出力最多的人重新开条件"
  ],
  [
    "开店 门面 店铺 铺子 租金 房租 摊位 商铺",
    "把固定开销摊到每天，第一位回头客比开张时的人潮更重要"
  ],
  [
    "订单 订货 销量 销路 销售额 售罄 脱销 滞销 库存",
    "让第一批货的真实去向改变第二批的做法，别只报赚了多少"
  ],
  [
    "生产线 零件 设备 技术员 工程师 样机 研发 专利",
    "让样品先过最挑剔的用户那关，批量做时再暴露一个新难题"
  ],
  [
    "招工 招人 雇人 招聘 徒工 学徒 帮工 临时工",
    "主角腾手做下一件事之前，先让新帮手独自过一次关"
  ],
  [
    "配方 手艺 绣活 绣工 绣花 针法 厨艺 裁缝 木匠",
    "同一门手艺换个人上手，成色差在哪，谁肯出钱一眼就能看出"
  ],
  [
    "庄稼 收成 粮种 播种 果苗 播撒 开荒 春耕 秋收 种植",
    "把等收成的日子写进去，眼前开销和错过时令的损失只能先顾一头"
  ],
  [
    "猎物 狩猎 打猎 赶山 下套 下网 鱼获 渔获 赶海",
    "这一趟先为家里留够，剩下的赶在贬值前换成下一趟的本钱"
  ],
  [
    "粮票 肉票 布票 口粮 工分 细粮 粗粮 年货 分粮",
    "让家里那顿饭先有变化，谁多吃了一口，谁开始愿意帮忙"
  ],
  [
    "名额 转正 顶替 录取 回城 下乡 招生 推荐信",
    "只够一人的机会到了手，主角先得决定欠谁一份人情"
  ],
  [
    "分家 断亲 过继 赡养 抚养 养家 家产 遗产 房契 地契",
    "分清谁拿东西、谁担责任，下次有事按这次定的规矩来"
  ],
  [
    "退婚 休妻 和离 婚约 休书 解除婚约 悔婚",
    "先让当事人拿回一项决定权，再看旧关系还能卡住什么"
  ],
  [
    "提亲 说亲 定亲 亲事 议亲 相看 嫁妆 聘礼 彩礼 赐婚",
    "把两家谈的条件和当事人真正想要的东西放到同一场谈话里"
  ],
  [
    "掌家 管家权 对账 账簿 账本 账册 月钱 私房钱",
    "让第一次做主的人接手一笔旧账，查清后必须处置一个熟人"
  ],
  [
    "流言 谣言 名声 名节 清白 闲话 非议",
    "让第一个传话的人不得不当着原来的听众改口"
  ],
  [
    "心疼 舍不得 吃醋 心意 动心 表白 心上人",
    "让向来不肯破例的人为对方破一次例，事后却要付出代价"
  ],
  [
    "恩情 人情 报恩 救命之恩 欠了 恩人",
    "让受过帮助的人换一种方式还情，这次由他主动做决定"
  ],
  [
    "药方 医治 看诊 诊脉 解毒 伤势 救治 治病",
    "先让一个看得见的变化赢回信任，再决定谁肯把下一件事托付过来"
  ],
  [
    "诗会 文会 诗词 作诗 赋诗 对联 诗作 诗句 诗文",
    "让挑刺的人先定题和评法，胜负落到一项实在的资格上"
  ],
  [
    "科举 科考 乡试 会试 殿试 院试 童试 考取 放榜 中举 考卷",
    "把名次变成一扇能进的门，进门后才发现旧办法不再管用"
  ],
  [
    "弹劾 奏折 上奏 早朝 朝会 朝堂 谏言 谏臣",
    "先逼反对者当众说出标准，再让他承担按这标准办事的后果"
  ],
  [
    "官印 官职 升迁 任命 调任 册封 封赏 圣旨 任职",
    "头衔先带来一桩必须担责的差事，办成才有人肯听调遣"
  ],
  [
    "赈灾 灾民 饥荒 粮草 军饷 粮饷 粮仓 赈济",
    "把账面能救的人数和实际能送到的份数摊开，逼经手人表态"
  ],
  [
    "证据 口供 证词 审问 查案 破案 审案 人证 对质",
    "证物先排除一种误判，让先前不敢开口的人有理由站出来"
  ],
  [
    "兵权 调兵 兵符 军令 领兵 行军 守城 出兵 战功",
    "把发号施令和承担损失放到同一个人身上，看他还敢不敢照旧下令"
  ],
  [
    "太子 储君 东宫 夺嫡 皇位 继位 立储",
    "让支持者先付出一次能被旁人看见的代价，站队才算数"
  ],
  [
    "收徒 徒弟 拜师 师尊 传授 师父 门下",
    "让学到本事的人独自办成一件事，再反过来替传授者打开新机会"
  ],
  [
    "返还 暴击奖励 获得奖励 奖励到账 任务完成 完成任务 领取奖励 系统奖励",
    "先写清触发条件，奖励到手只解决眼前一难，下一轮得换个用法"
  ],
  [
    "突破境界 境界 突破瓶颈 晋升 晋级 修为 渡劫 筑基",
    "先用旧本事试出极限，提升后立刻用同一个难题检验差别"
  ],
  [
    "炼器 炼制 锻造 打造 装备 制作图 图纸 合成 改装",
    "先拿有限材料做一次不完美的试用，实战暴露的问题决定下次怎么改"
  ],
  [
    "技能 天赋 词条 被动技 经验值 技能点 升级",
    "把新本事和旧限制放在同一场考验里，赢法不能只靠数值更大"
  ],
  [
    "拍卖 竞拍 竞价 摊主 交易行 交易所 商城 兑换",
    "让手头资源只够选一样，放弃的那样很快变得有用"
  ],
  [
    "秘境 副本 关卡 通关 试炼 闯关 挑战者",
    "把第一轮摸出的规律交给另一个人验证，第二轮改变限制条件"
  ],
  [
    "排名 排行榜 榜首 积分 战绩 比试 大比 淘汰 擂台",
    "位置变化带来一项具体权益，也让旧对手有了合作的理由"
  ],
  [
    "盟友 联盟 结盟 联手 组队 同盟 合作关系 分工",
    "各自出一件对方缺的东西，到分好处时再考验这次合作"
  ],
  [
    "线索 规则 禁忌 破绽 真相 伪装 身份暴露",
    "用一次代价可控的试探排除错误判断，答案要改变下一步选择"
  ],
  [
    "谈判 条件交换 交易条件 签订 签约 契约 字据 立据 承诺 约定",
    "把口头约定落到可以追索的条件上，下次强弱易位再兑现"
  ],
  [
    "补给 物资 燃料 储备 弹药 食物 饮用水 消耗品",
    "按剩下的东西算还能撑多久，下一趟必须有人决定带什么、舍什么"
  ]
].map(([terms, move]) => [terms.split(" "), move]);
// Prefer an edition's own editorial threads when specific words recur. The
// general change lenses above are a fallback, not evidence that an event happened.
function observations(threads) {
  const vocabulary = new Map();
  const choices = [
    ...threads.map(({ terms, move }) => [terms, move]),
    ...moves
  ];
  for (const [i, [terms]] of choices.entries())
    for (const term of terms) {
      if (!/^[\p{L}\p{N}]{2,16}$/u.test(term))
        throw Error("Unsafe search term");
      if (!vocabulary.has(term)) vocabulary.set(term, i);
    }
  const detect = new RegExp(
    [...vocabulary.keys()].sort((a, b) => b.length - a.length).join("|"),
    "gu"
  );
  return {
    choices,
    scan(text) {
      const hits = new Map();
      for (const match of text.matchAll(detect)) {
        const term = match[0],
          id = vocabulary.get(term);
        if (!hits.has(id)) hits.set(id, new Map());
        const words = hits.get(id);
        words.set(term, (words.get(term) ?? 0) + 1);
      }
      return hits;
    }
  };
}
// Topic changes use local two-character cohesion and existing earlier-window
// links. Ignore single occurrences and ubiquitous pairs; do not serialize tokens.
function vocabulary(text) {
  const counts = new Map();
  for (const part of text.match(/[\p{Script=Han}]{2,}/gu) ?? []) {
    for (let i = 1; i < part.length; i++) {
      const k = part.slice(i - 1, i + 1);
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
  }
  return [...counts]
    .filter(([, n]) => n > 1)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 90);
}
function boundaries(chapters, windows) {
  const freq = new Map();
  for (const c of chapters)
    for (const [word] of c.words) freq.set(word, (freq.get(word) ?? 0) + 1);
  const cross = new Map();
  for (const [n, , , prior, score] of windows) {
    if (prior < 0 || score < 6500) continue;
    const start = windows[prior][0];
    if (n - start > 5) continue;
    for (let i = start + 1; i <= n; i++) cross.set(i, (cross.get(i) ?? 0) + 1);
  }
  function vector(slice) {
    const v = new Map();
    for (const c of slice)
      for (const [k, count] of c.words) {
        const w =
          Math.log((1 + chapters.length) / (1 + freq.get(k))) *
          Math.sqrt(count);
        v.set(k, (v.get(k) ?? 0) + w);
      }
    return v;
  }
  const dot = (a, b) => {
    let t = 0;
    for (const [k, v] of a) t += v * (b.get(k) ?? 0);
    return t;
  };
  return chapters.map(({ n }, i) => {
    const a = vector(chapters.slice(Math.max(0, i - 3), i)),
      b = vector(chapters.slice(i, i + 3));
    const same = dot(a, b) / Math.max(1, Math.sqrt(dot(a, a) * dot(b, b)));
    return same + 0.025 * Math.min(8, cross.get(n) ?? 0);
  });
}
// Partition only between established milestones. A short gap remains whole;
// Keep milestone chapters as fixed endpoints. Inside a longer gap, avoid
// adding a soft boundary within a reviewed span. A span can itself extend
// beyond its anchor; it stays intact as a separate source reference.
function partition(weights, stop, protectedCuts) {
  const cuts = [];
  let start = 0;
  for (const end of stop) {
    while (end - start > 16) {
      let best = -1;
      for (let i = start + 5; i <= Math.min(start + 15, end - 4); i++) {
        if (protectedCuts.has(i)) continue;
        if (best < 0 || weights[i] < weights[best]) best = i;
      }
      if (best < 0) break;
      cuts.push(best);
      start = best;
    }
    cuts.push(end);
    start = end;
  }
  return cuts;
}
export function mapRuns(texts, positions, threads, path, windows) {
  const { scan, choices } = observations(threads);
  const chapters = positions.map((n) => ({
    n,
    words: vocabulary(texts[n]),
    hits: scan(texts[n])
  }));
  const prevalence = new Map();
  for (const { hits } of chapters)
    for (const id of hits.keys())
      prevalence.set(id, (prevalence.get(id) ?? 0) + 1);
  const cuts = new Set(),
    protectedCuts = new Set();
  for (const [key, row] of Object.entries(path)) {
    const end = positions.indexOf(Number(key)) + 1;
    if (!end) throw Error("Unknown milestone");
    if (!row.extra) cuts.add(end);
    if (
      row.span &&
      (!positions.includes(row.span[0]) ||
        !positions.includes(row.span[1]) ||
        row.span[0] > Number(key) ||
        row.span[1] < Number(key))
    )
      throw Error("Invalid reviewed span");
    if (row.span)
      for (
        let i = positions.indexOf(row.span[0]) + 1;
        i <= positions.indexOf(row.span[1]);
        i++
      )
        protectedCuts.add(i);
  }
  cuts.add(positions.length);
  const ends = partition(
    boundaries(chapters, windows),
    [...cuts].sort((a, b) => a - b),
    protectedCuts
  );
  const runs = [];
  let start = 0,
    previous = -1;
  for (const end of ends) {
    const part = chapters.slice(start, end);
    start = end;
    const byMove = new Map();
    for (const { n, hits } of part)
      for (const [id, words] of hits) {
        if (!byMove.has(id)) byMove.set(id, []);
        const [term, count] = [...words].sort((a, b) => b[1] - a[1])[0];
        byMove.get(id).push({ n, term, count });
      }
    const rank = [];
    for (const [id, rows] of byMove) {
      const spread = rows.length;
      const best = rows.sort((a, b) => b.count - a.count)[0];
      if (spread < 2 && best.count < 2) continue;
      // Discount permanent names and fixtures. Keep a specific new signal
      // visible even if the same people appear throughout the book.
      const weight = Math.min(
        1,
        Math.sqrt((0.13 * chapters.length) / prevalence.get(id))
      );
      const score =
        (Math.sqrt(spread) + Math.log2(1 + best.count) * 0.55) *
        weight *
        (id < threads.length ? 1.1 : 1) *
        (id === previous ? 0.67 : 1);
      rank.push({ id, best, score, spread });
    }
    const hints = rank
      .sort((a, b) => b.score - a.score)
      .slice(0, 2)
      .map(({ id, best }) => {
        if (!texts[best.n].includes(best.term))
          throw Error("Unverified signal");
        return [
          best.n,
          best.term,
          texts[best.n].split(best.term).length - 1,
          choices[id][1]
        ];
      });
    previous = rank[0]?.id ?? -1;
    runs.push([part[0].n, part.at(-1).n, hints]);
  }
  return runs;
}
