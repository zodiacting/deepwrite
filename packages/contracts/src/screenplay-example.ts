/** Original craft sample: reference only, never facts of the user's work. */
export const SCREENPLAY_DELIVERY_EXAMPLE = `【正文格式与信息密度示例】
以下是原创演示片段，只示范排版、行动—对白—反应的展开程度；不代表整集长度，不得把示例人物、事件或台词写入用户作品。

第一集
1-1 社区服务站门口 日 外
出场人物：沈宁，周成，保安

△穿着旧外套的沈宁【字幕：沈宁】抱着纸箱，弯腰钻过半开的卷帘门。
△纸箱碰上门沿，一摞缴费单散落在门内。
△戴工作牌的周成【字幕：周成】挡住门口，鞋尖压住一张缴费单。
周成（挡住门）：今天不收材料，明天再来。
沈宁：昨天你让我今天来。
△周成把门边“受理截止：今日十二点”的通知翻了个面。
△沈宁按住纸角，看向墙上的钟。
沈宁：还有七分钟。你收不收，先把这句话写在回执上。
周成（压低声音）：别让我难做。
沈宁：我爸在楼下等了三天。你让我明天来，我明天拿什么给他看？
△身穿制服的保安【字幕：保安】伸手要接纸箱。
△沈宁抱紧箱子，退到门外。
△沈宁把空白回执放在窗台上。
沈宁（看着周成）：我不堵门。你签完，我就走。
△周成的笔悬在纸上。
△周成瞥向屋里的摄像头，把通知翻回正面。
周成：材料留下。缺一张也办不了。
沈宁：你当面点。

1-2 服务站受理窗口 日 内
出场人物：沈宁，周成

△周成一页页翻材料。
△沈宁把缴费单捋平，按日期排在柜台上。
周成：还差担保人的签字。
沈宁：第三页。
△周成翻到第三页，手停住。
△沈宁顺着他的目光看向签名旁的红字：担保人资格已撤销。
沈宁（伸手）：谁改的？
△周成合上材料，按住封皮。
△笔从周成手边滚到柜台边。
周成：你先别给你爸打电话。
（本集完）
`;

/** UI locale does not select a different screenplay submission syntax. */
export const SCREENPLAY_DELIVERY_EXAMPLE_EN = `The following original Chinese excerpt demonstrates the required submission syntax. UI language does not change its headings, cast line, subtitles or ending. It is a craft sample, not facts of the user's work or a complete-episode length target.
${SCREENPLAY_DELIVERY_EXAMPLE}`;

/** Independent, rewritten scenes. The preview and the script agent use identical pages. */
export const STUDIO_SCENE_EXAMPLES = [
  {
    key: "probeExample",
    body: `第4集
场4-1 日 内 修表铺
人物：夏禾 老秦
△夏禾挽起袖口，把修好的表扣回老秦腕上。
老秦：跟你师父说一声，孟站长来取过表了。
△夏禾的指尖卡在表扣里。
夏禾OS：孟站长？爸出事那年，车站就撤了。
夏禾（笑着）：新站的站长也来咱们这儿修表啊？
老秦：什么新站，老货站那个。你小时候，他还抱过你呢。
△夏禾松开表扣，顺手把柜台上的取件簿翻了过来。
夏禾：秦叔，您指给我看看，哪个是他签的名？`
  },
  {
    key: "memoryExample",
    body: `第1集
场1-1 夜 内 戏院后台
人物：阿梨 师姐 母亲
△阿梨一身红戏服，举着剪刀，刀口贴上袖里的白线。
师姐：线头都露出来了，我帮你剪。
【闪回】△一双布满针眼的手把白线穿进红袖。
母亲VO：唱到哪儿忘了，就摸摸娘给你缝的结。
△小小的阿梨顺着白线摸到第一颗线结，抬起左手。
母亲VO：头一个，起袖。第二个呢？
△阿梨摸到第二颗，脚尖一转，裙摆兜了个圆。
【闪回结束，回到戏院后台】△剪刀合拢前，阿梨抽走了衣袖。
阿梨：师姐，帮我把这头系紧点。
音效：开场锣响。
△阿梨的拇指按住第一颗线结，抬起左手。`
  },
  {
    key: "subtextExample",
    body: `第3集
场3-1 晨 内 合租屋玄关
人物：陶青 许朗
△陶青拖着行李箱往外挪，箱轮磕在门槛上。
△许朗端着两杯豆浆从厨房出来。
陶青（笑）：这么早就给新室友买早饭啦？
许朗：楼下买一送一。
△许朗把插好吸管的那杯递过去。
陶青：省了，我赶车。
△陶青退了半步，右手背到身后，摸了两次才摸到门把。
许朗：钥匙呢？
陶青：搁鞋柜上了。以后不用给我留门了。
△门轻轻合上。
△许朗手里的纸杯瘪了下去，豆浆从吸管顶端冒了出来。`
  }
] as const;
