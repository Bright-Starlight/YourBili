import { ENTITY_RULES, GENERIC_AI_TAGS, TAG_ALIAS_NORMALIZATION } from "./taxonomy";
import type { AiSlicingStrategy, LegacyAutoCutDiff, SlicingAnalysisResult } from "./types";

export function buildAiSlicingStrategy(analysis: SlicingAnalysisResult): AiSlicingStrategy {
  const selfSummary = analysis.creatorSummaries.find((c) => c.isSelf);
  const seniorSummaries = analysis.creatorSummaries.filter((c) => !c.isSelf);
  const closestPeer =
    [...seniorSummaries].sort((a, b) => a.followerCount - b.followerCount)[0] ?? null;

  const seniorMedianViews =
    seniorSummaries.length > 0
      ? Math.round(
          seniorSummaries.reduce((sum, s) => sum + s.medianViews, 0) / seniorSummaries.length,
        )
      : 0;
  const seniorVpfMedian =
    seniorSummaries.length > 0
      ? Math.round(
          (seniorSummaries.reduce((sum, s) => sum + s.viewsPerFollowerMedian, 0) /
            seniorSummaries.length) *
            100,
        ) / 100
      : 0;

  const entitiesByRole = (role: string) =>
    analysis.topics.entities.filter((e) => e.role === role).map((e) => e.entity);

  const entityRoles = {
    corePillars: {
      rule: "全生态核心流量主咖（高总播+跨3UP）：出现重大冲突、热点反应或爆笑反转必切，但中小号避开其平淡日常碎片以防被万粉大号同质化截流",
      entities: entitiesByRole("core_pillar"),
    },
    frequentStandalone: {
      rule: "高频常驻独立主力（中小号错位深耕第一阵地）：常驻高优先级录播；出现家庭反差、八卦流水、真实破防或多人连麦优先放行，依然严滤单人打游戏/无冲突碎碎念",
      entities: entitiesByRole("frequent_standalone"),
    },
    frequentCoStars: {
      rule: "高频联动放大器（≥70%与核心主咖同框）：在团播、户外或与主咖互动/谈心/复盘时极易出爆款；单人无互动日常严控门槛",
      entities: entitiesByRole("frequent_co_star"),
    },
    blueOceanDarkHorses: {
      rule: "前辈少覆盖但双端均超基数的蓝海黑马：竞争度极低，中小号可优先抢占首发心智",
      entities: entitiesByRole("blue_ocean_dark_horse"),
    },
    eventDrivenOnly: {
      rule: "低频事件触发型（高均播系选择偏差——前辈只在爆大瓜/吵架/查房/多人同框时才切）：选段只看事件冲突与多人互动强度，严禁因历史均播高而无脑切其平淡日常",
      entities: entitiesByRole("event_driven"),
    },
  };

  const dualWritePairs: Record<string, string[]> = {};
  const canonicalNameStyle: Record<string, string> = {};
  for (const rule of ENTITY_RULES) {
    canonicalNameStyle[rule.canonical] = rule.titlePreferredName;
    if (rule.canonicalTags.length > 1) {
      dualWritePairs[rule.canonical] = rule.canonicalTags;
    }
  }

  const guildAnchorProfile = analysis.tags.creatorProfiles.find(
    (p) => !p.isSelf && p.anchorTags.length >= 6,
  );
  const guildAnchorMatrixOption = guildAnchorProfile
    ? guildAnchorProfile.anchorTags
        .map((t) => t.tag)
        .filter((t) => t !== "娱乐观察局")
    : ["kryst4l水晶哥", "苏弟", "童锦程798", "姿态", "AJ", "Letme", "DANKING", "集梦会长阿布"];

  const biliActivityTagOption = analysis.tags.seniorTopTags
    .filter((t) => ["娱乐观察局"].includes(t.tag))
    .map((t) => t.tag);

  const l1AndL2TagSet = new Set<string>([
    "搞笑",
    "直播",
    "英雄联盟",
    "LOL",
    "电子竞技",
    "娱乐观察局",
    ...guildAnchorMatrixOption,
    ...ENTITY_RULES.flatMap((r) => [r.canonical, ...r.canonicalTags]),
  ]);

  const highPerformingEventTags = analysis.tags.seniorTopTags
    .filter((t) => !l1AndL2TagSet.has(t.tag) && t.count >= 10)
    .slice(0, 12)
    .map((t) => t.tag);

  const sceneWeights = analysis.topics.scenes.map((scene) => {
    let recommendedAction: "prioritize" | "standard" | "strict_filter" = "standard";
    let scoreAdjustment = 0;
    if (
      scene.sceneKey === "cross_domain_tech_or_esports" ||
      scene.sceneKey === "outdoor_conflict_or_lifestyle" ||
      scene.sceneKey === "guild_gossip_and_rankings"
    ) {
      recommendedAction = "prioritize";
      scoreAdjustment = scene.sceneKey === "cross_domain_tech_or_esports" ? 1.0 : 0.8;
    } else if (scene.sceneKey === "solo_chat_or_filler") {
      recommendedAction = "strict_filter";
      scoreAdjustment = -1.2;
    } else {
      recommendedAction = "standard";
      scoreAdjustment = 0.3;
    }
    return {
      sceneKey: scene.sceneKey,
      sceneLabel: scene.sceneLabel,
      recommendedAction,
      scoreAdjustment,
      evidenceSeniorMedianViews: scene.seniorMedianViews,
      evidenceSelfMedianViews: scene.selfMedianViews,
    };
  });

  const seniorTopCategory = analysis.categories.seniorPrimary[0];
  const selfTid21 = analysis.categories.selfPrimary.find((c) => c.categoryId === 21);
  const selfTid138 = analysis.categories.selfPrimary.find((c) => c.categoryId === 138);
  const selfTid171 = analysis.categories.selfPrimary.find((c) => c.categoryId === 171);

  const quoteFeature = analysis.titles.featureImpacts.find(
    (f) => f.featureKey === "has_double_quotes",
  );
  const qmarkFeature = analysis.titles.featureImpacts.find((f) => f.featureKey === "has_question");
  const soloScene = analysis.topics.scenes.find((s) => s.sceneKey === "solo_chat_or_filler");

  const legacyAutoCutMigrationNotes: LegacyAutoCutDiff[] = [
    {
      area: "B 站投稿分区决策缺失（100% 强制 tid=21）",
      legacyFile:
        "AutoCut/src/autocut/analyzer/llm_client.py (L25) & docs/phase-4-bilibili-sender-bridge.md",
      legacyBehavior:
        "LLM 只输出情绪分类 category（如“搞笑破防”），未输出 B 站分区 tid，导致下游默认投入 生活/搞笑 (tid=138) 或偶尔误投 游戏/电子竞技 (tid=171)。",
      dataEvidence: `前辈 ${seniorTopCategory?.sampleCount ?? 0}/${analysis.seniorVideoCount} 条 (${seniorTopCategory?.sharePct ?? 0}%) 投 ${analysis.categories.recommendedCategory} (tid=${analysis.categories.recommendedTid})，0 条投 171；自账号内部自然对照中 tid=21 (${selfTid21?.sampleCount ?? 0}条, 中位 ${selfTid21?.medianViews ?? 0}) 显著高于 tid=138 (${selfTid138?.sampleCount ?? 0}条, 中位 ${selfTid138?.medianViews ?? 0}) 及 tid=171 (${selfTid171?.sampleCount ?? 0}条, 中位 ${selfTid171?.medianViews ?? 0})。`,
      recommendedChange:
        '在 ClipCandidate Schema 中固定输出 bili_tid=21、bili_category="生活 / 日常"，彻底禁用 tid=138/171/254。',
    },
    {
      area: "强制小写 aj 与原始虎牙昵称泄漏破坏搜索命中",
      legacyFile:
        "AutoCut/src/autocut/analyzer/llm_client.py (L31, L37) & src/autocut/config.py (L308-315) & config/streamers.yaml",
      legacyBehavior:
        "Prompt 强制把 AmazingJ 写成小写 aj；同时下游直接把 streamers.yaml 中的原始昵称（小青团-、果子Zz1、Mint万坤、樱子Eiko、-Chris克里斯）带入标签。",
      dataEvidence: `前辈 900 条中 AJ 覆盖 ${analysis.tags.seniorTopTags.find((t) => t.tag === "AJ")?.count ?? 0} 次（100% 大写）、AmazingJ 覆盖 ${analysis.tags.seniorTopTags.find((t) => t.tag === "AmazingJ")?.count ?? 0} 次；自账号 145 条中大量出现小写 aj、错拼 dangking 以及 5 类直播间原始后缀脏标签。`,
      recommendedChange:
        '废弃小写 aj 规则，标题统一写大写 AJ；后处理代码层强制加载 aliasNormalizationMap 清洗全部昵称后缀并自动双写 ["AJ", "AmazingJ"]。',
    },
    {
      area: "180 秒硬上限截断完整叙事与对线爆款",
      legacyFile:
        "AutoCut/src/autocut/analyzer/llm_client.py (L22) & src/autocut/analyzer/refiner.py (L70)",
      legacyBehavior:
        "Prompt 与 refine_clips() 硬编码 15 <= end - start <= 180 秒，超过 3 分钟的精彩片段被直接丢弃。",
      dataEvidence: `前辈 900 条中有 ${analysis.durations.seniorOver180Count} 条 (${analysis.durations.seniorOver180SharePct}%) 超 180s，且 300-600s 中位播 8,118、600s+ 中位高达 14,044（如 Letme 跟 Sask 爆了 539s 斩获 9.8 万播）。`,
      recommendedChange:
        "升级为双轨时长：短高能轨 35~150s（覆盖 <45s 极速爽片与常规爆点），完整叙事/对线/看房长片轨放宽至 180~600s。",
    },
    {
      area: "标签槽位不足且缺少常青大词与黑名单过滤",
      legacyFile: "AutoCut/src/autocut/analyzer/llm_client.py (L27)",
      legacyBehavior:
        "Prompt 未约束标签数量与层级，也未拦截“尖勾游戏/直播切片/团播整活/弹幕整活”等零搜 AI 自造词。",
      dataEvidence: `前辈人工标签均值 8.0~9.9 个，稳定命中 搞笑/户外/团播/谈心/能心/英雄联盟/LOL/娱乐观察局；自账号 145 条均值仅 ${selfSummary?.meanManualTagCount ?? 0} 个，大量槽位被零搜自造词浪费。`,
      recommendedChange:
        "强制 8~10 席三层标签配额 + blockedGenericTags 黑名单过滤 + 中小号可选开启大主播联盟锚点矩阵与 B 站活动标签。",
    },
    {
      area: "标题“AI 书面味”严重（双引号/反问句/过短）且缺少错位选材权重",
      legacyFile: "AutoCut/src/autocut/analyzer/llm_client.py (L18-32)",
      legacyBehavior:
        "未禁止“...”双引号与反问句尾，未限制过短标题（<25字），且对所有主播/题材采用同一套无差别打分。",
      dataEvidence: `900 条前辈样本中双引号使用率仅 ${quoteFeature?.seniorYesSharePct ?? 0.3}%（含引号降播 ${quoteFeature?.seniorLiftPct ?? -58.6}%），反问句仅 ${qmarkFeature?.seniorYesSharePct ?? 2.7}%（降播 ${qmarkFeature?.seniorLiftPct ?? -56.8}%），<25字中位仅 3,172；自账号却有 ${quoteFeature?.selfYesSharePct ?? 19.3}% 双引号、${qmarkFeature?.selfYesSharePct ?? 22.8}% 反问句，且单人闲聊占比高达 ${soloScene?.selfSharePct ?? 0}%。`,
      recommendedChange:
        "Prompt 强约束 30~55 字、禁双引号与反问句尾；选段打分接入题材加减分与中小号错位优先策略（重公会女主播反差/爆料、过滤单人水片）。",
    },
  ];

  const topSeniorExamples = analysis.titles.seniorTopExamples;
  const topPeerExamples = analysis.titles.seniorPeerTopExamples;

  return {
    schemaVersion: "2.1.0",
    generatedAt: analysis.generatedAt,
    sourceDataset: {
      selfCreator: analysis.selfCreatorName,
      selfMid: analysis.selfCreatorMid,
      seniorCreators: seniorSummaries.map((s) => s.name),
      rawTotalVideos: analysis.rawTotalVideos,
      cleanSlicingTotalVideos: analysis.totalVideos,
      selfVideos: analysis.selfVideoCount,
      selfLegacyFilteredOut: analysis.accountPhases.filteredOutCount,
      seniorVideos: analysis.seniorVideoCount,
      selfSlicingSince: analysis.accountPhases.slicingCutoffDate,
    },
    publishDefaults: {
      defaultTid: analysis.categories.recommendedTid,
      defaultCategory: analysis.categories.recommendedCategory,
      avoidTids: [138, 171, 254],
      rationale:
        "900 条前辈样本中 894 条 (99.3%) 投递在「生活 / 日常 (tid=21)」，0 条投「游戏 / 电子竞技 (tid=171)」；且自账号 145 条切片内部自然对照已直接验证 tid=21 中位播放远超 tid=138 与 tid=171。本赛道所有直播切片（含游戏复盘/解说杯/显卡测试）应 100% 统一投 tid=21。",
      exceptionRules: [],
    },
    positioningStrategy: {
      accountStage: analysis.accountPhases.isAccountTransitioning
        ? "老号转型洗粉期（历史沉淀生活小技巧老粉，正切入虎牙 LOL/公会直播切片赛道）"
        : "中小切片号成长期（2,000~5,000 粉）",
      corePlaybook:
        "对标单粉播放比最高的前辈【北祀丨】打法：主攻万粉大号覆盖不足的「公会女主播强反差/家庭隐私/流水榜单/团播名单/谈心八卦」蓝海池，借 8~10 席规范大盘标签矩阵向泛电竞人群精准洗粉；仅在头部大主播出现重大突发爆点且具备极速首发优势时才正面切大主播主直播间。",
      blueOceanFocus: [
        "公会女主播强现实/家庭反差（爸妈以为在卖货、查岗、隐私尴尬名场面）",
        "公会八卦与具体数字内幕（团播名单、流水排名、退群、发工资、亏损核算、换新电脑）",
        "多人谈心/连麦/双视角/怒怼对线（真实情绪起伏 + 强人物关系）",
        "街头户外突发偶遇或真实路人交互（非剧本感强反差）",
      ],
      redOceanCaution: [
        "避免在 AJ/姿态常规户外或闲聊碎片上晚于万粉大号（电竞撸播人/风月221）数小时补发同源画面",
        "坚决过滤无冲突、无大主播钩子的单人室内碎碎念与纯打单机游戏失败片段",
      ],
    },
    tagStrategy: {
      targetCount: {
        min: 8,
        max: 10,
        optimal: 9,
      },
      excludeAutoBgmPattern: "^发现《.+》$",
      tiers: {
        l1TrafficPool: {
          description: "固定大盘流量池大词，占 3~4 席，负责在老号转型期把切片稳定推入泛电竞娱乐人群",
          quota: [3, 4],
          alwaysRecommended: ["搞笑", "直播", "户外"],
          lolEcosystemTags: ["英雄联盟", "LOL", "电子竞技"],
          biliActivityTagOption:
            biliActivityTagOption.length > 0 ? biliActivityTagOption : ["娱乐观察局"],
          guildAnchorMatrixOption,
        },
        l2CanonicalEntities: {
          description: "出镜及核心提及主播规范名，占 2~4 席；核心大主播强制双写中英文/常用别名",
          quota: [2, 4],
          dualWritePairs,
        },
        l3EventAndScene: {
          description:
            "常青强转化题材词（团播/谈心/能心/尖勾传媒）+ 本条视频真实事件词，占 2~3 席（时效地名如香港仅在相关时使用）",
          quota: [2, 3],
          highPerformingExamples: highPerformingEventTags,
        },
      },
      aliasNormalizationMap: TAG_ALIAS_NORMALIZATION,
      blockedGenericTags: Array.from(GENERIC_AI_TAGS),
    },
    titleStrategy: {
      lengthTarget: {
        minChars: 30,
        maxChars: 55,
        hardLimitChars: 80,
      },
      canonicalNameStyle,
      highConversionFormulas: [
        {
          name: "具体数字 + 反差/直引金句型（900条实证：数字+15.1%，冒号直引+21.4%）",
          pattern: "[大主播/人物] + [强场景+具体数字]，[反转结果/情绪反应]：[口语直引金句]",
          example:
            topSeniorExamples.find((e) => /\d/.test(e.title) && /[：:]/.test(e.title))?.title ??
            "AJ香港看350W的房子在旺角16平。AJ问亲姐：350W你愿意住这么小的现在随便买，还没我郑州别墅的一个厕所大",
        },
        {
          name: "情绪冲突/尴尬反差直述型（900条实证：感叹号+60.7%，适合爆款生活/对线）",
          pattern: "[人物A]对[人物B]做了[反差/尴尬/怒怼动作]，[直接后果或情绪爆发]！",
          example:
            topSeniorExamples.find((e) => e.title.includes("！"))?.title ??
            "AJ29岁终于有女朋友了！AJ现场求婚良子，良子答应当AJ的女朋友",
        },
        {
          name: "公会爆料 + 括号补充干货型（中小号高转化，对标北祀丨 11.5k+ 爆款）",
          pattern: "[主播]透露/看[大主播/公会核心事件+数字]，[悬念或反差结果]（括号补充亮点/细节）",
          example:
            topPeerExamples.find((e) => /[（(]/.test(e.title))?.title ??
            "欣欣看AJ广州团播名单就9个人报名（评论区置顶最新名单）",
        },
      ],
      doRules: [
        "标题控制在 30~55 字黄金信息密度区间，严格避免 <25 字的模糊短标题（900条前辈样本 <25 字中位播暴跌近半）",
        "优先写出真实具体数字（金额、人数、排名、显卡型号、亏赚额度），自账号内含数字标题中位播放提升超 1 倍",
        "人物原话金句使用中文冒号（：）直接承接（900条前辈样本提播 +21.4%），不要加双引号包裹",
        "情绪强烈或有惊人反转时适度使用感叹号（！，前辈样本提播 +60.7%），信息类八卦可用括号（）提示评论区干货",
        "人物称呼严格统一为 B 站大盘简称（AJ、姿态、水晶哥、Letme、苏弟、DANKING、一一、欣欣、小青团、果子、万坤、樱子、克里斯）",
      ],
      dontRules: [
        "严禁在标题中使用中文双引号（“”）或「」包梗词（前辈 900 条仅 3 条使用且降播 58.6%）",
        "严禁使用反问句问号（？）结尾（前辈 900 条含问号降播 56.8%，是自账号最常见的 AI 味减分项）",
        "严禁使用小写 aj、错拼 dangking 或 streamers.yaml 原始后缀（小青团-、果子Zz1、Mint万坤、樱子Eiko、-Chris克里斯）",
        "不要把转写内容平铺成新闻摘要或提前泄底（如“镜头里根本没人动手”），必须保留冲突或喜剧反转张力",
      ],
    },
    clipSelection: {
      durationTracks: {
        shortHighlight: {
          minSec: 30,
          maxSec: 150,
          optimalSec: [40, 120],
          useCases: [
            "极速单点反转/尴尬名场面/金句（<45s 前辈中位播高达 7,034，节奏越脆越好）",
            "科技/热点视频即时反应（如 5090 DLSS5 画面震撼）",
            "公会名单/聊天记录单条爆点爆料与家庭反差",
          ],
        },
        narrativeStory: {
          minSec: 180,
          maxSec: 600,
          optimalSec: [240, 540],
          useCases: [
            "真实吵架/对线/情绪爆发全过程（如 Letme 怒怼 Sask 539s 斩获 9.8 万播）",
            "户外完整事件（看房、求婚整活、打车冲突、查岗）",
            "多人连麦/双视角/完整流水榜单核算与赛事复盘",
          ],
        },
      },
      minScoreThreshold: {
        shortHighlight: 7.8,
        narrativeStory: 8.3,
      },
      entityRoles,
      sceneWeights,
    },
    publishSchedule: {
      timezone: "Asia/Shanghai",
      recommendedWindows: [
        {
          label: "晚间至午夜实时追播档（主力黄金窗）",
          hours: [18, 19, 20, 21, 22, 23, 0, 1],
          purpose:
            "900 条前辈实证核心放量档（21h 中位 9,772、01h 中位 8,212、22h 中位 7,825、19h 中位 7,346），适合边播边切第一时间抢占夜场热度",
        },
        {
          label: "午间/下午低竞争高播档",
          hours: [12, 15, 17],
          purpose:
            "12h（前辈中位 21,698 / 自账号中位 2,058）与 15h（自账号中位 2,587）竞争小、爆发力强，适合消化精选高分存货",
        },
        {
          label: "早间补量档",
          hours: [8],
          purpose: "08h 通勤刷视频窗口（前辈中位 7,448），可承接凌晨 4~7 点暂缓排期的优质切片",
        },
      ],
      avoidHours: analysis.schedule.avoidHours,
      pacing: {
        targetDailyRange: [15, 30],
        minIntervalMinutes: 15,
        allowLiveBurstFollow: true,
        guidance:
          "10 天全量数据证明三位前辈日均均达 27~30 条/天，高频边播边切是本赛道常态；重点不是硬砍产量到 10 条，而是砍掉 30% 单人低质水片、避开 04:00~07:59 真实低谷时段（暂存至 08:00/12:00/18:00+ 定时发），在 18:00~01:59 实时追热点。",
      },
    },
    legacyAutoCutMigrationNotes,
    dataSnapshot: {
      selfMedianViews: selfSummary?.medianViews ?? 0,
      seniorMedianViews,
      closestPeerName: closestPeer?.name ?? null,
      closestPeerMedianViews: closestPeer?.medianViews ?? null,
      selfViewsPerFollowerMedian: selfSummary?.viewsPerFollowerMedian ?? 0,
      seniorViewsPerFollowerMedian: seniorVpfMedian,
    },
  };
}
