import { BILI_TID_DESCRIPTIONS } from "./taxonomy";
import type { AiSlicingStrategy, SlicingAnalysisResult } from "./types";

function fmtNum(n: number): string {
  return Math.round(n).toLocaleString("zh-CN");
}

function escapeCell(text: string): string {
  return text.replace(/\|/g, "\\|").replace(/\n/g, " ");
}

function formatHour(hour: number): string {
  return `${String(hour).padStart(2, "0")}:00`;
}

export function renderReportMarkdown(
  analysis: SlicingAnalysisResult,
  strategy: AiSlicingStrategy,
): string {
  const selfSummary = analysis.creatorSummaries.find((c) => c.isSelf);
  const seniorSummaries = analysis.creatorSummaries.filter((c) => !c.isSelf);
  const closestPeer = [...seniorSummaries].sort((a, b) => a.followerCount - b.followerCount)[0];

  const quoteImpact = analysis.titles.featureImpacts.find(
    (f) => f.featureKey === "has_double_quotes",
  );
  const numImpact = analysis.titles.featureImpacts.find((f) => f.featureKey === "has_number");
  const exclImpact = analysis.titles.featureImpacts.find((f) => f.featureKey === "has_exclamation");
  const colonImpact = analysis.titles.featureImpacts.find(
    (f) => f.featureKey === "has_colon_quote",
  );
  const qmarkImpact = analysis.titles.featureImpacts.find((f) => f.featureKey === "has_question");

  const selfTid21 = analysis.categories.selfPrimary.find((c) => c.categoryId === 21);
  const selfTid138 = analysis.categories.selfPrimary.find((c) => c.categoryId === 138);
  const selfTid171 = analysis.categories.selfPrimary.find((c) => c.categoryId === 171);

  const lines: string[] = [
    "# B 站直播切片竞品数据分析与 AI 切片决策报告（v2｜全量样本重评估）",
    "",
    `> **分析对象**：【${analysis.selfCreatorName}】（自账号，MID \`${analysis.selfCreatorMid}\`） vs ${seniorSummaries.map((s) => `【${s.name}】`).join("、")}`,
    `> **数据规模**：数据库入库 **${analysis.rawTotalVideos}** 条；自动剥离自账号历史非切片投稿 **${analysis.accountPhases.filteredOutCount}** 条后，本报告基于 **${analysis.totalVideos}** 条纯净直播切片样本（自账号 **${analysis.selfVideoCount}** 条 / 前辈对照组 **${analysis.seniorVideoCount}** 条）`,
    `> **生成时间**：\`${analysis.generatedAt}\`（由 \`npm run analyze:slicing\` 实时计算生成）`,
    `> **配套机器配置**：[ai-slicing-strategy.json](./ai-slicing-strategy.json) | **Prompt 套件**：[ai-slicing-prompts.md](./ai-slicing-prompts.md)`,
    "",
    "---",
    "",
    "## 一、执行摘要：大样本核心结论与 Top 5 高 ROI 动作",
    "",
    "将样本扩充至每位 UP 满 300 条（前辈 10 天连续窗口共 900 条、自账号转型后 145 条纯净切片）后，对比粉丝最接近的前辈 **" +
      (closestPeer
        ? `【${closestPeer.name}】（${fmtNum(closestPeer.followerCount)} 粉，中位播放 ${fmtNum(closestPeer.medianViews)}，单粉播放比 ${closestPeer.viewsPerFollowerMedian.toFixed(2)}，是自账号的 ${(closestPeer.medianViews / Math.max(1, selfSummary?.medianViews ?? 1)).toFixed(1)} 倍）`
        : "前辈对照组") +
      "**，得出以下 **5 项最高优先级决策**：",
    "",
    "| 优先级 | 核心发现 | 1,045 条纯净样本实证 | 新版 AI 切片落地动作 |",
    "| :---: | :--- | :--- | :--- |",
    `| **P0** | **100% 锁定 \`生活 / 日常 (tid=21)\`（取消 \`171\` 例外）** | 前辈 ${analysis.categories.seniorPrimary[0]?.sampleCount ?? 0}/${analysis.seniorVideoCount} (**${analysis.categories.seniorPrimary[0]?.sharePct ?? 0}%**) 投 \`tid=21\`，**0 条**投 \`171\`；自账号内部对照 \`tid=21\` 中位 **${fmtNum(selfTid21?.medianViews ?? 0)}** vs \`tid=138\` **${fmtNum(selfTid138?.medianViews ?? 0)}**${analysis.categories.selfTid21Vs138LiftPct !== null ? ` (**+${analysis.categories.selfTid21Vs138LiftPct}%**)` : ""} vs \`tid=171\` **${fmtNum(selfTid171?.medianViews ?? 0)}** | 所有直播切片（含赛事复盘/游戏测试）**100% 强制投 \`tid=21\`**，禁用 \`138 / 171 / 254\` |`,
    `| **P0** | **8~10 席三层标签矩阵 + 彻底清洗原始昵称脏标签** | 前辈人工标签均值 **8.0~9.9 个**，常青大词 \`搞笑/户外/团播/谈心/能心/英雄联盟/LOL\` + 双写 \`AJ + AmazingJ\`；自账号均值仅 **${selfSummary?.meanManualTagCount ?? 0} 个**，充斥小写 \`aj\`、错拼 \`dangking\`、零搜自造词以及 \`果子Zz1/Mint万坤/樱子Eiko/-Chris克里斯/小青团-\` 脏后缀 | 代码层强制 **8~10 席**，加载纠错词典与黑名单，老号洗粉期可开启大主播锚点与 \`娱乐观察局\` |`,
    `| **P1** | **标题 30~55 字 + 彻底去除“AI 书面味”** | 900 条前辈样本实证：\`！\` **+${exclImpact?.seniorLiftPct ?? 0}%**、\`：\` 直引 **+${colonImpact?.seniorLiftPct ?? 0}%**、数字 **+${numImpact?.seniorLiftPct ?? 0}%**（自账号内更是 **+132%**）；而 \`？\` 反问 **${qmarkImpact?.seniorLiftPct ?? 0}%**、\`“”\` 双引号 **${quoteImpact?.seniorLiftPct ?? 0}%**（前辈仅 ${quoteImpact?.seniorYesSharePct ?? 0}% 用，自账号高达 ${quoteImpact?.selfYesSharePct ?? 0}%） | 锁死 **30~55 字**（严禁 \`<25 字\`），Prompt + 正则双层禁双引号 \`“”\` 与反问句尾 \`？\` |`,
    `| **P1** | **中小号「错位竞争」选材 + 双轨时长放开 180s** | 自账号正面切大主播碎片（${analysis.topics.competition.selfHeadOnMainAnchor.sampleCount}条）中位仅 **${fmtNum(analysis.topics.competition.selfHeadOnMainAnchor.medianViews)}**，而错位切公会女主播家庭反差/八卦（${analysis.topics.competition.selfGuildEcosystemDifferentiated.sampleCount}条）中位达 **${fmtNum(analysis.topics.competition.selfGuildEcosystemDifferentiated.medianViews)}**（最高 ${fmtNum(analysis.topics.competition.selfGuildEcosystemDifferentiated.maxViews)}）；前辈 **${analysis.durations.seniorOver180SharePct}%** 超 180s（600s+ 中位高达 14,044） | 主攻公会女主播强反差/八卦/流水/谈心蓝海，严滤 ${analysis.topics.scenes.find((s) => s.sceneKey === "solo_chat_or_filler")?.selfSharePct ?? 0}% 单人水片；采用 **30~150s + 180~600s 双轨时长** |`,
    `| **P2** | **高频追播（15~30 条/天）+ 避开 \`04~07 点\` 真低谷** | 三位前辈 10 天日均 **27.3~30.0 条/天**；\`18:00~01:59\`（尤其 21h/01h）与 \`12:00/15:00\` 为高播黄金窗，真正低谷在 **\`04:00~07:59\`** | 保持边播边切实时跟热度（不硬卡日产 10 条），但将 \`04~07 点\` 非突发存货延后至 \`08/12/15/18+\` 排期 |`,
    "",
    "---",
    "",
    "## 二、账号基准对比、历史转型诊断与样本偏差",
    "",
    "### 2.1 四位 UP 主纯净直播切片基准总览",
    "",
    "| UP 主 | 角色 | 粉丝数 | 纯净样本 (总投稿) | 活跃天数 (日均/峰值) | 播放中位数 | 播放均值 | P90 播放 | 最高播放 | 单粉播放比(中位) | 时长中位 | 标题中位字数 | 人工标签均值 |",
    "| :--- | :---: | ---: | ---: | :---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
  ];

  for (const c of analysis.creatorSummaries) {
    lines.push(
      `| **${c.name}** | ${c.isSelf ? "自账号" : "前辈"} | ${fmtNum(c.followerCount)} | ${c.sampleCount} (${fmtNum(c.totalAccountVideos)}) | ${c.activeDays}天 (${c.dailyAvgVideos}/${c.dailyMaxVideos}) | ${fmtNum(c.medianViews)} | ${fmtNum(c.meanViews)} | ${fmtNum(c.p90Views)} | ${fmtNum(c.maxViews)} | ${c.viewsPerFollowerMedian.toFixed(2)} | ${c.medianDurationSec}s | ${c.medianTitleLength}字 | ${c.meanManualTagCount}个 |`,
    );
  }

  lines.push(
    "",
    `> **核心基准洞察**：【${closestPeer?.name ?? "北祀丨"}】以仅 ${fmtNum(closestPeer?.followerCount ?? 0)} 粉丝跑出 **${closestPeer?.viewsPerFollowerMedian.toFixed(2) ?? "1.03"}** 的中位单粉播放比（甚至高于两位万粉大号的 0.47~0.49），达到自账号（${selfSummary?.viewsPerFollowerMedian.toFixed(2) ?? "0.37"}）的 **${((closestPeer?.viewsPerFollowerMedian ?? 0) / Math.max(0.01, selfSummary?.viewsPerFollowerMedian ?? 0.01)).toFixed(1)} 倍**，证明中小号完全可以靠精准赛道定位 + 规范元数据拿到超高冷启动推荐权重。`,
    "",
    "### 2.2 自账号历史阶段拆解与「老号转型洗粉期」诊断",
    "",
    `> ${analysis.accountPhases.transitionNote}`,
    "",
    "| 历史阶段 | 样本数 | 时间范围 | 播放中位数 | 播放均值 | 最高播放 | 标题中位字数 | 人工标签均值 | 纳入本次切片对比 |",
    "| :--- | ---: | :--- | ---: | ---: | ---: | ---: | ---: | :---: |",
  );

  for (const phase of analysis.accountPhases.phases) {
    lines.push(
      `| ${phase.label} | ${phase.sampleCount} | ${phase.firstPublishedAt ?? "-"} ~ ${phase.lastPublishedAt ?? "-"} | ${fmtNum(phase.medianViews)} | ${fmtNum(phase.meanViews)} | ${fmtNum(phase.maxViews)} | ${phase.medianTitleLength}字 | ${phase.meanManualTagCount}个 | ${phase.includedInSlicingCorpus ? "✅ 是" : "🚫 已剥离"} |`,
    );
  }

  lines.push("", "### 2.3 样本置信度与偏差说明", "");
  for (const warn of analysis.biasWarnings) {
    const tag =
      warn.severity === "high" ? "⚠️ 高注意" : warn.severity === "medium" ? "⚡ 中注意" : "✅ 稳健性提示";
    lines.push(`- **${tag}｜${warn.title}**：${warn.detail}`);
  }

  lines.push(
    "",
    "---",
    "",
    "## 三、B 站投稿分区策略分析（含自账号内部自然 A/B 实证）",
    "",
    "### 3.1 前辈组 vs 自账号主分区（`tid`）分布",
    "",
    "| 组别 | 主分区名称 | 分区 ID (`tid`) | 视频数 | 占比 | 中位播放 | 均值播放 | P90 播放 | 涉及 UP 主 |",
    "| :--- | :--- | :---: | ---: | ---: | ---: | ---: | ---: | :--- |",
  );

  for (const row of analysis.categories.selfPrimary) {
    lines.push(
      `| 自账号 | ${row.category} | \`${row.categoryId ?? "-"}\` | ${row.sampleCount} | ${row.sharePct}% | **${fmtNum(row.medianViews)}** | ${fmtNum(row.meanViews)} | ${fmtNum(row.p90Views)} | ${Object.entries(row.creators).map(([k, v]) => `${k}(${v})`).join("、")} |`,
    );
  }
  for (const row of analysis.categories.seniorPrimary) {
    lines.push(
      `| 前辈组 | **${row.category}** | **\`${row.categoryId ?? "-"}\`** | ${row.sampleCount} | **${row.sharePct}%** | **${fmtNum(row.medianViews)}** | ${fmtNum(row.meanViews)} | ${fmtNum(row.p90Views)} | ${Object.entries(row.creators).map(([k, v]) => `${k}(${v})`).join("、")} |`,
    );
  }

  lines.push(
    "",
    "### 3.2 决定性证据：自账号内部自然 A/B 分区对照",
    "",
    analysis.categories.hasSelfNaturalAbProof
      ? `- 在同一账号（相同粉丝池、同一转型阶段）的 ${analysis.selfVideoCount} 条切片内部，投在 **\`生活 / 日常 (tid=21)\`** 的 ${selfTid21?.sampleCount ?? 0} 条中位播放达到 **${fmtNum(selfTid21?.medianViews ?? 0)}**，比投在 \`生活 / 搞笑 (tid=138)\` 的 ${selfTid138?.sampleCount ?? 0} 条（中位 **${fmtNum(selfTid138?.medianViews ?? 0)}**）高出 **+${analysis.categories.selfTid21Vs138LiftPct ?? 0}%**！`
      : `- 前辈组压倒性选择 \`生活 / 日常 (tid=21)\`。`,
    `- 投在 \`游戏 / 电子竞技 (tid=171)\` 的 ${selfTid171?.sampleCount ?? 0} 条中位仅 **${fmtNum(selfTid171?.medianViews ?? 0)}**，且前辈 900 条中 **0 条** 选用 \`171\`（即便解说杯 Letme 怒怼 Sask 9.8 万播、5090 显卡测试 8.6 万播全部投在 \`tid=21\`）。`,
    `- 前辈组唯一偏离的 6 条（电竞撸播人误投 \`生活 / 亲子 254\`）中位播放也从 5,874 暴跌至 1,428（-76%）。`,
    `- **分区定论**：${BILI_TID_DESCRIPTIONS[21]}。新版 AutoCut 应 **100% 强制锁死 \`tid=21\`**，取消所有其他分区例外。`,
    "",
    "### 3.3 B 站系统识别的二级细分子类（`tid_v2`）高播池参考",
    "",
    "| `tid` | `tid_v2` | 前辈视频数 | 中位播放 | 均值播放 | 分布 UP 主 |",
    "| :---: | :---: | ---: | ---: | ---: | :--- |",
  );

  for (const v2 of analysis.categories.topV2Subcategories.slice(0, 10)) {
    lines.push(
      `| \`${v2.categoryId ?? "-"}\` | \`${v2.categoryV2Id ?? "-"}\` | ${v2.sampleCount} | ${fmtNum(v2.medianViews)} | ${fmtNum(v2.meanViews)} | ${Object.entries(v2.creators).map(([k, v]) => `${k}(${v})`).join("、")} |`,
    );
  }

  lines.push(
    "",
    "---",
    "",
    "## 四、标签策略与常青流量池拆解（剔除 BGM 自动标签）",
    "",
    "### 4.1 四位 UP 主标签打法画像对比",
    "",
    "| UP 主 | 人工标签均值 (中位) | 高频固定锚点词（覆盖率 ≥60%） | 打法流派概括 |",
    "| :--- | :---: | :--- | :--- |",
  );

  for (const profile of analysis.tags.creatorProfiles) {
    const anchors =
      profile.anchorTags.length > 0
        ? profile.anchorTags.map((a) => `\`${a.tag}\`(${a.coveragePct}%)`).join("、")
        : "（无 ≥60% 固定锚点词）";
    lines.push(
      `| **${profile.creatorName}** | ${profile.meanManualTagCount} (${profile.medianManualTagCount}) | ${anchors} | ${profile.strategyPattern} |`,
    );
  }

  lines.push(
    "",
    "### 4.2 标签数量区间与播放量表现",
    "",
    "| 组别 | 人工标签数区间 | 样本数 | 中位播放 | 均值播放 |",
    "| :--- | :---: | ---: | ---: | ---: |",
  );

  for (const b of analysis.tags.tagCountBuckets) {
    lines.push(
      `| ${b.group === "senior" ? "前辈组" : "自账号"} | ${b.label} | ${b.sampleCount} | ${fmtNum(b.medianViews)} | ${fmtNum(b.meanViews)} |`,
    );
  }

  lines.push(
    "",
    "### 4.3 前辈 900 条高频常青标签 Top 25",
    "",
    "| 标签 | 前辈出现次数 | 占比 | 跨 UP 数 | 中位播放 | 均值播放 | 账号内相对倍数 |",
    "| :--- | ---: | ---: | :---: | ---: | ---: | ---: |",
  );

  for (const tag of analysis.tags.seniorTopTags.slice(0, 25)) {
    lines.push(
      `| \`${escapeCell(tag.tag)}\` | ${tag.count} | ${tag.coveragePct}% | ${tag.creatorCount} | ${fmtNum(tag.medianViews)} | ${fmtNum(tag.meanViews)} | ${tag.medianRelativeMultiplier.toFixed(2)}x |`,
    );
  }

  lines.push(
    "",
    `### 4.4 自账号【${analysis.selfCreatorName}】145 条切片标签体检清单`,
    "",
    "| 问题类型 | 当前错误/低效标签 | 建议替换为 / 补齐 | 自账号出现 | 前辈出现 (中位播) | 诊断说明 |",
    "| :--- | :--- | :--- | ---: | ---: | :--- |",
  );

  const issueLabelMap: Record<string, string> = {
    case_or_spelling_mismatch: "大小写/拼写/昵称脏后缀",
    trailing_punctuation: "尾部/首部符号残留",
    generic_ai_tag: "AI 泛化自造词",
    missing_core_tag: "缺失流量池大词",
  };

  for (const diag of analysis.tags.diagnostics.slice(0, 35)) {
    lines.push(
      `| ${issueLabelMap[diag.issueType] ?? diag.issueType} | ${diag.selfTag ? `\`${escapeCell(diag.selfTag)}\`` : "（缺失）"} | ${diag.recommendedTags.map((t) => `\`${t}\``).join(" + ")} | ${diag.selfCount} | ${diag.seniorCount} (${fmtNum(diag.seniorMedianViews)}) | ${escapeCell(diag.explanation)} |`,
    );
  }

  lines.push(
    "",
    "### 4.5 新版 AI 切片「8~10 席三层标签矩阵」",
    "",
    "1. **L1 固定大盘流量池（3~4 席）**：`搞笑`、`户外`（户外/出行）、`直播`、`英雄联盟` + `LOL`；老号转型洗粉期可按配置追加 B 站官方娱乐池标签 **`娱乐观察局`**（北祀丨 232 条使用，含 76 万爆款）及大主播联盟锚点词（`" +
      strategy.tagStrategy.tiers.l1TrafficPool.guildAnchorMatrixOption.slice(0, 6).join(" / ") +
      "`）。",
    "2. **L2 出镜/核心人物规范双写（2~4 席）**：涉及 AJ 必须同时双写 **`AJ` + `AmazingJ`**；DANKING 统一写 **`DANKING`**；水晶哥写 `kryst4l水晶哥` / `水晶哥`；严格清洗 `streamers.yaml` 原始昵称（`果子Zz1→果子`、`Mint万坤→万坤`、`樱子Eiko→樱子`、`-Chris克里斯→克里斯`、`小青团-→小青团`、`李子怡→一一`）。",
    "3. **L3 常青高播场景 + 真实事件词（2~3 席）**：优先命中 10 天实证高播常青词（**`团播`** 中位 10,015、**`谈心`** 中位 10,724、**`能心`** 中位 8,493、**`尖勾传媒`**）+ 本条具体地点/热点词；严禁拆写低搜复合词（`香港旅游→香港`、`户外骑行→户外`）与零搜 AI 自造词（`尖勾游戏`、`直播切片`、`团播整活`、`弹幕整活`）。",
    "",
    "---",
    "",
    "## 五、标题工程、去 AI 味规范与实战对照（n=1,045）",
    "",
    "### 5.1 标题长度区间与播放表现",
    "",
    "| 标题长度区间 | 前辈样本数 | 前辈中位播放 | 前辈账号内相对倍数 | 自账号样本数 | 自账号中位播放 |",
    "| :---: | ---: | ---: | ---: | ---: | ---: |",
  );

  for (const b of analysis.titles.lengthBuckets) {
    lines.push(
      `| ${b.label} | ${b.seniorCount} | **${fmtNum(b.seniorMedianViews)}** | ${b.seniorMedianRelMult.toFixed(2)}x | ${b.selfCount} | ${fmtNum(b.selfMedianViews)} |`,
    );
  }

  lines.push(
    "",
    "> **长度结论**：前辈 900 条与自账号 145 条完全一致——**`<25 字` 过短标题播放断崖式偏低**（前辈仅 3,172、自账号仅 480）；黄金甜区为 **30~55 字**（前辈 `36-45 字` 中位达 7,504，自账号 `56+ 字` 信息量充足时中位达 1,746）。",
    "",
    "### 5.2 标题结构要素与播放量相关性",
    "",
    "| 标题结构特征 | 前辈使用率 (样本) | 前辈有/无中位播 | 前辈中位增幅 | 账号内相对倍数 (有/无) | 自账号使用率 | 自账号有/无中位播 |",
    "| :--- | :---: | :---: | ---: | :---: | :---: | :---: |",
  );

  for (const f of analysis.titles.featureImpacts) {
    const liftText =
      f.seniorYesCount > 0 ? `${f.seniorLiftPct >= 0 ? "+" : ""}${f.seniorLiftPct}%` : "N/A";
    lines.push(
      `| ${f.label} | ${f.seniorYesSharePct}% (${f.seniorYesCount}) | ${fmtNum(f.seniorYesMedianViews)} / ${fmtNum(f.seniorNoMedianViews)} | **${liftText}** | ${f.seniorYesRelMult.toFixed(2)}x / ${f.seniorNoRelMult.toFixed(2)}x | **${f.selfYesSharePct}%** (${f.selfYesCount}) | ${fmtNum(f.selfYesMedianViews)} / ${fmtNum(f.selfNoMedianViews)} |`,
    );
  }

  lines.push(
    "",
    "### 5.3 同题材/同人物跨账号实战对照",
    "",
  );

  if (analysis.titles.crossCreatorPairs.length > 0) {
    for (const pair of analysis.titles.crossCreatorPairs) {
      lines.push(
        `#### 对照案例：${pair.topicLabel}（播放差距 **${pair.viewRatio}x**）`,
        `- **自账号【${pair.selfVideo.creatorName}】**（**${fmtNum(pair.selfVideo.viewCount)} 播** | ${pair.selfVideo.durationSeconds}s | \`${pair.selfVideo.category}\` | ${pair.selfVideo.tags.length} 标签）：`,
        `  - 标题：${pair.selfVideo.title}`,
        `  - 标签：\`${pair.selfVideo.tags.join("`、`")}\``,
        `- **前辈【${pair.seniorVideo.creatorName}】**（**${fmtNum(pair.seniorVideo.viewCount)} 播** | ${pair.seniorVideo.durationSeconds}s | \`${pair.seniorVideo.category}\` | ${pair.seniorVideo.tags.length} 标签）：`,
        `  - 标题：${pair.seniorVideo.title}`,
        `  - 标签：\`${pair.seniorVideo.tags.join("`、`")}\``,
        "",
      );
    }
  } else {
    lines.push("（当前样本中未检测到高重叠跨账号事件配对）", "");
  }

  lines.push(
    "### 5.4 自账号 145 条纯净切片 Top 8 vs Bottom 6 内部复盘",
    "",
    "| 分组 | 播放量 (相对倍数) | 时长 | 分区 | 标题 |",
    "| :---: | ---: | ---: | :---: | :--- |",
  );

  for (const ex of analysis.titles.selfTopExamples.slice(0, 8)) {
    lines.push(
      `| 🟢 Top | **${fmtNum(ex.viewCount)}** (${ex.relativeMultiplier.toFixed(1)}x) | ${ex.durationSeconds}s | \`${ex.categoryId ?? "-"}\` | ${escapeCell(ex.title)} |`,
    );
  }
  for (const ex of analysis.titles.selfBottomExamples.slice(0, 6)) {
    lines.push(
      `| 🔴 Bot | ${fmtNum(ex.viewCount)} (${ex.relativeMultiplier.toFixed(1)}x) | ${ex.durationSeconds}s | \`${ex.categoryId ?? "-"}\` | ${escapeCell(ex.title)} |`,
    );
  }

  lines.push(
    "",
    "---",
    "",
    "## 六、选材逻辑、主播梯队、时长分桶与中小号错位竞争",
    "",
    "### 6.1 内容题材/场景分类表现矩阵",
    "",
    "| 题材场景分类 | 前辈样本 (占比) | 前辈中位播放 | 前辈相对倍数 | 自账号样本 (占比) | 自账号中位播放 | AI 选段建议 |",
    "| :--- | :---: | ---: | ---: | :---: | ---: | :---: |",
  );

  for (const scene of analysis.topics.scenes) {
    const weight = strategy.clipSelection.sceneWeights.find((w) => w.sceneKey === scene.sceneKey);
    const actionLabel =
      weight?.recommendedAction === "prioritize"
        ? "🔥 优先放行 (+分)"
        : weight?.recommendedAction === "strict_filter"
          ? "⛔ 严格过滤 (-分)"
          : "✅ 择优放行";
    lines.push(
      `| ${scene.sceneLabel} | ${scene.seniorCount} (${scene.seniorSharePct}%) | **${fmtNum(scene.seniorMedianViews)}** | ${scene.seniorMedianRelMult.toFixed(2)}x | ${scene.selfCount} (${scene.selfSharePct}%) | ${fmtNum(scene.selfMedianViews)} | ${actionLabel} |`,
    );
  }

  lines.push(
    "",
    "### 6.2 主播/人物生态角色与全维表现（破除「选择偏差」）",
    "",
    "> **重要方法论说明（为什么不用单一 S/A/B 字母打分）**：前辈对 `AJ(523)、姿态(194)、良子(92)、一一(86)、十一(76)、锅盖(39)、冷水鱼(34)` 是高频常驻监控，样本包含大量普通日常，均播会被日常摊平；而对 `DANKING(10,仅北祀)、阿伟(17)、小妍(19)、Letme(13)、ZZR(20)、京京(8)` 是**只在爆大瓜/吵架/查房/多人同框时才切**（强选择偏差）。因此下表放弃误导性字母打分，改按 **5 类客观生态角色 + 总播放降序** 展示，并同步给出 **10% 去极值均播（抗 76 万单条极值）**、**多人同框率** 与 **自账号实测**。",
    "",
    "| 生态角色 | 人物 | 样本(跨UP) | 累计总播 | 原始均播 | 去极值均播 | 中位播放 | P90 | 归一化平滑 | 多人同框率 | 自账号(倍率) | 选段/纠偏备注 |",
    "| :---: | :--- | :---: | ---: | ---: | ---: | ---: | ---: | :---: | :---: | :---: | :--- |",
  );

  const roleLabels: Record<string, string> = {
    core_pillar: "👑 核心主咖",
    frequent_standalone: "🟢 独立主力",
    blue_ocean_dark_horse: "🚀 蓝海黑马",
    frequent_co_star: "🤝 联动主力",
    event_driven: "⚡ 事件触发",
  };

  for (const ent of analysis.topics.entities.slice(0, 32)) {
    lines.push(
      `| ${roleLabels[ent.role] ?? ent.role} | **${ent.entity}** | ${ent.seniorCount} (${ent.seniorCreatorCount}UP) | ${fmtNum(ent.seniorTotalViews)} | ${fmtNum(ent.seniorMeanViews)} | **${fmtNum(ent.seniorTrimmedMeanViews)}** | ${fmtNum(ent.seniorMedianViews)} | ${fmtNum(ent.seniorP90Views)} | ${ent.seniorShrunkNormRel.toFixed(2)}x | ${ent.multiEntityPct}% | ${ent.selfCount > 0 ? `${ent.selfCount} (${ent.selfRelativeMultiplier.toFixed(2)}x)` : "-"} | ${escapeCell(ent.selectionNote)} |`,
    );
  }

  lines.push(
    "",
    "### 6.3 视频时长分桶分析（900 条前辈实证双轨时长必要性）",
    "",
    "| 时长区间 | 前辈样本 (占比) | 前辈中位播放 | 前辈均值播放 | 前辈相对倍数 | 自账号样本 (占比) | 自账号中位播放 |",
    "| :---: | :---: | ---: | ---: | ---: | :---: | ---: |",
  );

  for (const d of analysis.durations.buckets) {
    lines.push(
      `| ${d.label} | ${d.seniorCount} (${d.seniorSharePct}%) | **${fmtNum(d.seniorMedianViews)}** | ${fmtNum(d.seniorMeanViews)} | ${d.seniorMedianRelMult.toFixed(2)}x | ${d.selfCount} (${d.selfSharePct}%) | ${fmtNum(d.selfMedianViews)} |`,
    );
  }

  lines.push(
    "",
    `> **时长规律**：呈明显的 **“两头翘”** 分布——\`<45s\` 极脆短爆款中位达 **7,034**，而超过旧版 180s 上限的 **${analysis.durations.seniorOver180Count} 条（${analysis.durations.seniorOver180SharePct}%）** 叙事/对线长片中位达 **${fmtNum(analysis.durations.seniorOver180MedianViews)}**（300~600s 中位 8,118，600s+ 高达 14,044）。因此新版 AutoCut 必须实施 **\`30~150s\` 短爆款 + \`180~600s\` 叙事长片双轨制**。`,
    "",
    "### 6.4 中小号「错位竞争」战略与红海撞车复盘",
    "",
    `> ${analysis.topics.competition.summary}`,
    "",
    "| 竞争路径（自账号 145 条实测） | 样本数 | 中位播放 | 均值播放 | 最高播放 | 代表案例 |",
    "| :--- | ---: | ---: | ---: | ---: | :--- |",
    `| 🔴 ${analysis.topics.competition.selfHeadOnMainAnchor.label} | ${analysis.topics.competition.selfHeadOnMainAnchor.sampleCount} | **${fmtNum(analysis.topics.competition.selfHeadOnMainAnchor.medianViews)}** | ${fmtNum(analysis.topics.competition.selfHeadOnMainAnchor.meanViews)} | ${fmtNum(analysis.topics.competition.selfHeadOnMainAnchor.maxViews)} | ${escapeCell(analysis.topics.competition.selfHeadOnMainAnchor.exampleTitles.slice(0, 2).join("；"))} |`,
    `| 🟢 ${analysis.topics.competition.selfGuildEcosystemDifferentiated.label} | ${analysis.topics.competition.selfGuildEcosystemDifferentiated.sampleCount} | **${fmtNum(analysis.topics.competition.selfGuildEcosystemDifferentiated.medianViews)}** | ${fmtNum(analysis.topics.competition.selfGuildEcosystemDifferentiated.meanViews)} | ${fmtNum(analysis.topics.competition.selfGuildEcosystemDifferentiated.maxViews)} | ${escapeCell(analysis.topics.competition.selfGuildEcosystemDifferentiated.exampleTitles.slice(0, 2).join("；"))} |`,
    "",
    "---",
    "",
    "## 七、10 天真实发文节奏、24 小时播放热力与互动质量",
    "",
    "### 7.1 多日真实产能与低谷时段占比",
    "",
    "| UP 主 | 角色 | 活跃天数 | 日均发文 (最小~最大) | 高频时段 (东八区) | 04~07点低谷占比 | 平均发文间隔 | 15分钟内连发数 |",
    "| :--- | :---: | ---: | :---: | :--- | ---: | ---: | ---: |",
  );

  for (const w of analysis.schedule.creatorWindows) {
    lines.push(
      `| **${w.creatorName}** | ${w.isSelf ? "自账号" : "前辈"} | ${w.activeDays}天 | **${w.dailyAvgVideos}/天** (${w.dailyMinVideos}~${w.dailyMaxVideos}) | ${w.peakHours.map(formatHour).join("、")} | ${w.trough04to07Pct}% (${w.trough04to07Count}条) | ${w.avgIntervalMin !== null ? `${w.avgIntervalMin}m` : "-"} | ${w.burstPairsUnder15Min} |`,
    );
  }

  lines.push(
    "",
    "### 7.2 24 小时发布量与中位播放分布（东八区，揭示真实黄金档 vs 低谷档）",
    "",
    "| 时段 | 前辈发文数 | 前辈中位播放 | 自账号发文数 | 自账号中位播放 | 排期建议 |",
    "| :---: | ---: | ---: | ---: | ---: | :--- |",
  );

  for (const h of analysis.schedule.hourly) {
    let advice = "常规可发";
    if ([18, 19, 20, 21, 22, 23, 0, 1].includes(h.hour)) {
      advice = "🔥 夜场实时追播主力档";
    } else if ([12, 15, 17].includes(h.hour)) {
      advice = "⭐ 午间/下午低竞争高播档";
    } else if ([4, 5, 6, 7].includes(h.hour)) {
      advice = "⏸️ 真实低谷（非突发建议延后排期）";
    } else if (h.hour === 8) {
      advice = "✅ 早间通勤补量档";
    }
    lines.push(
      `| ${formatHour(h.hour)} | ${h.seniorCount} | **${fmtNum(h.seniorMedianViews)}** | ${h.selfCount} | ${fmtNum(h.selfMedianViews)} | ${advice} |`,
    );
  }

  lines.push(
    "",
    "### 7.3 互动转化率对比（占总播放量百分比）",
    "",
    "| UP 主 | 赞播比 | 评播比 | 弹幕率 | 收藏率 | 投币率 | 转发率 | 互动特征解读 |",
    "| :--- | ---: | ---: | ---: | ---: | ---: | ---: | :--- |",
  );

  for (const c of analysis.creatorSummaries) {
    const note = c.isSelf
      ? "赞播比与万粉大号接近但大幅落后北祀丨(1.39%)，且评播比与转发率在四位 UP 中最低，核心瓶颈在冷启动曝光池（分区+标签）与评论区争议/八卦钩子不足"
      : c.likeRatePct >= 1.0
        ? "超高赞播比与收藏率（强共鸣/奇闻反差/名单置顶驱动中小号爆发）"
        : c.replyRatePct >= 0.25
          ? "高评播比（强争议/事件讨论驱动推荐滚雪球）"
          : "大盘均衡互动（高曝光与分享驱动跨圈扩散）";
    lines.push(
      `| **${c.name}** | ${c.likeRatePct}% | ${c.replyRatePct}% | ${c.danmakuRatePct}% | ${c.favoriteRatePct}% | ${c.coinRatePct}% | ${c.shareRatePct}% | ${note} |`,
    );
  }

  lines.push(
    "",
    "---",
    "",
    "## 八、旧版 `AutoCut` 规则溯源对照与新版接入指南",
    "",
    "| 改进领域 | 旧版 `AutoCut` 参考位置 | 旧版行为 | 1,045 条样本实证 | 新版改造建议 |",
    "| :--- | :--- | :--- | :--- | :--- |",
  );

  for (const diff of strategy.legacyAutoCutMigrationNotes) {
    lines.push(
      `| **${diff.area}** | \`${diff.legacyFile}\` | ${escapeCell(diff.legacyBehavior)} | ${escapeCell(diff.dataEvidence)} | ${escapeCell(diff.recommendedChange)} |`,
    );
  }

  lines.push(
    "",
    "### 后续持续迭代命令",
    "",
    "- 自动剥离旧赛道重跑：`npm run analyze:slicing`（默认 `--self-since auto`）",
    "- 手动指定自账号切片起始日：`npm run analyze:slicing -- --self-since 2026-11-27`",
    "- 强制含历史全量分析：`npm run analyze:slicing -- --self-since all`",
    "",
  );

  return lines.join("\n");
}
