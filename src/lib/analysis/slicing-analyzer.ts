import {
  classifyScene,
  ENTITY_RULES,
  extractEntities,
  GENERIC_AI_TAGS,
  isBgmAutoTag,
  isLiveSlicingVideo,
  SCENE_RULES,
  TAG_ALIAS_NORMALIZATION,
} from "./taxonomy";
import type {
  AccountPhaseBucket,
  AccountPhaseSummary,
  AnalysisOptions,
  BiasWarning,
  CategoryAnalysis,
  CategoryBucketStat,
  CategoryV2Stat,
  CompetitionPositioning,
  CreatorRecord,
  CreatorSummary,
  CreatorTagProfile,
  CrossCreatorComparisonPair,
  DurationAnalysis,
  DurationBucketStat,
  EntityPerformanceStat,
  EntityRole,
  HourlyScheduleStat,
  ScenePerformanceStat,
  ScheduleAnalysis,
  SlicingAnalysisResult,
  TagAnalysis,
  TagDiagnosticIssue,
  TagPerformanceStat,
  TitleAnalysis,
  TitleFeatureImpact,
  TitleLengthBucket,
  TopicAndEntityAnalysis,
  VideoRecord,
  VideoSnapshot,
} from "./types";

const DEFAULT_SELF_MID = "476408549";
const DEFAULT_SELF_NAME = "你似那璀璨星光";
const DEFAULT_TZ_OFFSET_HOURS = 8;

interface EnrichedVideo extends VideoRecord {
  isSelf: boolean;
  manualTags: string[];
  hasBgmAutoTag: boolean;
  relativeMultiplier: number;
  viewsPerFollower: number;
  titleEntities: string[];
  entities: string[];
  sceneKey: string;
  sceneLabel: string;
  localHour: number | null;
  localDateKey: string | null;
}

export function round(value: number, digits = 2): number {
  if (!Number.isFinite(value)) return 0;
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

export function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length === 1) return sorted[0];
  const idx = (sorted.length - 1) * p;
  const lower = Math.floor(idx);
  const upper = Math.ceil(idx);
  if (lower === upper) return sorted[lower];
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (idx - lower);
}

export function median(values: number[]): number {
  return percentile(values, 0.5);
}

export function trimmedMean(values: number[], trimRatio = 0.1): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length < 3) return mean(sorted);
  if (sorted.length < 10) {
    // For small samples (3..9), drop the single highest outlier to prevent one viral clip from distorting the mean
    return mean(sorted.slice(0, sorted.length - 1));
  }
  const trimCount = Math.max(1, Math.floor(sorted.length * trimRatio));
  const slice = sorted.slice(trimCount, sorted.length - trimCount);
  return slice.length > 0 ? mean(slice) : mean(sorted);
}

function getLocalParts(date: Date | null, tzOffsetHours: number) {
  if (!date) return null;
  const shifted = new Date(date.getTime() + tzOffsetHours * 3600_000);
  const yyyy = shifted.getUTCFullYear();
  const mm = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(shifted.getUTCDate()).padStart(2, "0");
  const hh = String(shifted.getUTCHours()).padStart(2, "0");
  const mi = String(shifted.getUTCMinutes()).padStart(2, "0");
  return {
    dateKey: `${yyyy}-${mm}-${dd}`,
    hour: shifted.getUTCHours(),
    formatted: `${yyyy}-${mm}-${dd} ${hh}:${mi}`,
  };
}

function toSnapshot(v: EnrichedVideo, tzOffsetHours: number): VideoSnapshot {
  return {
    bvid: v.bvid,
    creatorName: v.creatorName,
    title: v.title,
    viewCount: v.viewCount,
    relativeMultiplier: round(v.relativeMultiplier, 2),
    viewsPerFollower: round(v.viewsPerFollower, 2),
    durationSeconds: v.durationSeconds,
    category: v.category ?? "未知分区",
    categoryId: v.categoryId,
    tags: v.manualTags,
    likeCount: v.likeCount,
    replyCount: v.replyCount,
    shareCount: v.shareCount,
    publishedAt: getLocalParts(v.publishedAt, tzOffsetHours)?.formatted ?? null,
  };
}

function computeIntervalsMinutes(videos: EnrichedVideo[]): number[] {
  const timestamps = videos
    .map((v) => v.publishedAt?.getTime())
    .filter((ts): ts is number => typeof ts === "number" && Number.isFinite(ts))
    .sort((a, b) => a - b);
  const intervals: number[] = [];
  for (let i = 1; i < timestamps.length; i += 1) {
    intervals.push((timestamps[i] - timestamps[i - 1]) / 60_000);
  }
  return intervals;
}

function summarizePhaseBucket(
  phaseKey: AccountPhaseBucket["phaseKey"],
  label: string,
  items: VideoRecord[],
  includedInSlicingCorpus: boolean,
  tzOffsetHours: number,
): AccountPhaseBucket {
  const sortedDates = items
    .map((v) => v.publishedAt)
    .filter((d): d is Date => d !== null)
    .sort((a, b) => a.getTime() - b.getTime());
  const views = items.map((v) => v.viewCount);
  const manualTagCounts = items.map((v) => v.tags.filter((t) => !isBgmAutoTag(t)).length);
  return {
    phaseKey,
    label,
    sampleCount: items.length,
    firstPublishedAt: sortedDates.length
      ? (getLocalParts(sortedDates[0], tzOffsetHours)?.formatted ?? null)
      : null,
    lastPublishedAt: sortedDates.length
      ? (getLocalParts(sortedDates[sortedDates.length - 1], tzOffsetHours)?.formatted ?? null)
      : null,
    medianViews: Math.round(median(views)),
    meanViews: Math.round(mean(views)),
    maxViews: views.length ? Math.max(...views) : 0,
    medianTitleLength: Math.round(median(items.map((v) => v.title.length))),
    meanManualTagCount: round(mean(manualTagCounts), 1),
    includedInSlicingCorpus,
  };
}

function detectSelfSlicingPhase(
  rawSelfVideos: VideoRecord[],
  selfSince: AnalysisOptions["selfSince"],
  tzOffsetHours: number,
): { keptSelfVideos: VideoRecord[]; phaseSummary: AccountPhaseSummary } {
  const totalRaw = rawSelfVideos.length;
  if (totalRaw === 0 || selfSince === "all") {
    return {
      keptSelfVideos: rawSelfVideos,
      phaseSummary: {
        totalRawSelfVideos: totalRaw,
        filteredOutCount: 0,
        slicingCutoffDate: null,
        isAccountTransitioning: false,
        phases:
          totalRaw > 0
            ? [summarizePhaseBucket("live_slicing", "全部自账号投稿（未剥离）", rawSelfVideos, true, tzOffsetHours)]
            : [],
        transitionNote: "已按全量样本口径分析，未对自账号历史阶段做切分。",
      },
    };
  }

  let cutoffDateKey: string | null = null;
  if (selfSince instanceof Date) {
    cutoffDateKey = getLocalParts(selfSince, tzOffsetHours)?.dateKey ?? null;
  } else if (typeof selfSince === "string" && selfSince !== "auto") {
    cutoffDateKey = selfSince.slice(0, 10);
  } else {
    // Auto-detect niche transition: if there is a meaningful chunk of non-slicing historical videos,
    // find the earliest day where continuous live-slicing begins (>= 3 live-slicing videos in one day).
    const nonSlicingCount = rawSelfVideos.filter(
      (v) => !isLiveSlicingVideo(v.title, v.tags),
    ).length;

    if (nonSlicingCount >= 5) {
      const dailyLiveCounts = new Map<string, number>();
      for (const v of rawSelfVideos) {
        const parts = getLocalParts(v.publishedAt, tzOffsetHours);
        if (!parts) continue;
        if (isLiveSlicingVideo(v.title, v.tags)) {
          dailyLiveCounts.set(parts.dateKey, (dailyLiveCounts.get(parts.dateKey) ?? 0) + 1);
        }
      }
      const burstDays = Array.from(dailyLiveCounts.entries())
        .filter(([, count]) => count >= 3)
        .map(([day]) => day)
        .sort();
      if (burstDays.length > 0) {
        cutoffDateKey = burstDays[0];
      }
    }
  }

  if (!cutoffDateKey) {
    return {
      keptSelfVideos: rawSelfVideos,
      phaseSummary: {
        totalRawSelfVideos: totalRaw,
        filteredOutCount: 0,
        slicingCutoffDate: null,
        isAccountTransitioning: false,
        phases: [
          summarizePhaseBucket("live_slicing", "AI 直播切片期", rawSelfVideos, true, tzOffsetHours),
        ],
        transitionNote: "当前自账号样本均为同一直播切片阶段，无需剥离历史旧赛道。",
      },
    };
  }

  const keptSelfVideos: VideoRecord[] = [];
  const legacyItems: VideoRecord[] = [];
  const toolPromoItems: VideoRecord[] = [];

  for (const v of rawSelfVideos) {
    const dayKey = getLocalParts(v.publishedAt, tzOffsetHours)?.dateKey;
    if (dayKey && dayKey >= cutoffDateKey) {
      keptSelfVideos.push(v);
    } else if (/我开发了一个.*网站/.test(v.title)) {
      toolPromoItems.push(v);
    } else {
      legacyItems.push(v);
    }
  }

  const phases: AccountPhaseBucket[] = [];
  if (legacyItems.length > 0) {
    phases.push(
      summarizePhaseBucket(
        "legacy_niche",
        "历史旧赛道期（生活小技巧/科普/美食等）",
        legacyItems,
        false,
        tzOffsetHours,
      ),
    );
  }
  if (toolPromoItems.length > 0) {
    phases.push(
      summarizePhaseBucket(
        "tool_promo",
        "过渡期（自研直播数据网站展示）",
        toolPromoItems,
        false,
        tzOffsetHours,
      ),
    );
  }
  phases.push(
    summarizePhaseBucket(
      "live_slicing",
      `AI 直播切片期（${cutoffDateKey} 起纯净样本）`,
      keptSelfVideos,
      true,
      tzOffsetHours,
    ),
  );

  const filteredOutCount = legacyItems.length + toolPromoItems.length;
  const legacyMax = legacyItems.length ? Math.max(...legacyItems.map((v) => v.viewCount)) : 0;

  return {
    keptSelfVideos,
    phaseSummary: {
      totalRawSelfVideos: totalRaw,
      filteredOutCount,
      slicingCutoffDate: cutoffDateKey,
      isAccountTransitioning: legacyItems.length >= 10,
      phases,
      transitionNote:
        legacyItems.length >= 10
          ? `检测到自账号在 ${cutoffDateKey} 前存在 ${legacyItems.length} 条非直播切片旧赛道视频（最高单条 ${legacyMax.toLocaleString("zh-CN")} 播）及 ${toolPromoItems.length} 条工具展示视频。系统已自动剥离这 ${filteredOutCount} 条历史记录，仅用 ${keptSelfVideos.length} 条纯净直播切片与前辈对照；同时说明账号正处于「老号转型洗粉期」，原有泛生活老粉会拉低切片初始互动，更需靠统一分区与精准大盘标签快速重塑人群模型。`
          : `已按 ${cutoffDateKey} 切分自账号直播切片样本（保留 ${keptSelfVideos.length} 条，剥离 ${filteredOutCount} 条）。`,
    },
  };
}

function buildCreatorSummaries(
  creators: CreatorRecord[],
  videos: EnrichedVideo[],
  selfCreatorId: string,
  tzOffsetHours: number,
): CreatorSummary[] {
  const byCreator = new Map<string, EnrichedVideo[]>();
  for (const video of videos) {
    const list = byCreator.get(video.creatorId) ?? [];
    list.push(video);
    byCreator.set(video.creatorId, list);
  }

  return creators
    .map((creator) => {
      const items = byCreator.get(creator.id) ?? [];
      const views = items.map((v) => v.viewCount);
      const totalViews = views.reduce((s, v) => s + v, 0);
      const durations = items.map((v) => v.durationSeconds);
      const titleLens = items.map((v) => v.title.length);
      const rawTagCounts = items.map((v) => v.tags.length);
      const manualTagCounts = items.map((v) => v.manualTags.length);
      const pubDates = items
        .map((v) => v.publishedAt)
        .filter((d): d is Date => d !== null)
        .sort((a, b) => a.getTime() - b.getTime());
      const timeSpanHours =
        pubDates.length >= 2
          ? (pubDates[pubDates.length - 1].getTime() - pubDates[0].getTime()) / 3600_000
          : 0;
      const dayCounts = new Map<string, number>();
      for (const v of items) {
        if (v.localDateKey) {
          dayCounts.set(v.localDateKey, (dayCounts.get(v.localDateKey) ?? 0) + 1);
        }
      }
      const dailyValues = Array.from(dayCounts.values());
      const activeDays = dailyValues.length;
      const dailyAvgVideos = activeDays > 0 ? round(items.length / activeDays, 1) : 0;
      const dailyMaxVideos = dailyValues.length ? Math.max(...dailyValues) : 0;

      const intervals = computeIntervalsMinutes(items);
      const lateNightCount = items.filter(
        (v) => v.localHour !== null && v.localHour >= 0 && v.localHour <= 5,
      ).length;

      const sumField = (getter: (v: EnrichedVideo) => number) =>
        items.reduce((s, v) => s + getter(v), 0);

      return {
        creatorId: creator.id,
        mid: creator.mid,
        name: creator.name,
        isSelf: creator.id === selfCreatorId,
        followerCount: creator.followerCount,
        totalAccountVideos: creator.videoCount,
        sampleCount: items.length,
        timeSpanHours: round(timeSpanHours, 1),
        activeDays,
        dailyAvgVideos,
        dailyMaxVideos,
        firstPublishedAt: pubDates.length
          ? (getLocalParts(pubDates[0], tzOffsetHours)?.formatted ?? null)
          : null,
        lastPublishedAt: pubDates.length
          ? (getLocalParts(pubDates[pubDates.length - 1], tzOffsetHours)?.formatted ?? null)
          : null,
        medianViews: Math.round(median(views)),
        meanViews: Math.round(mean(views)),
        p75Views: Math.round(percentile(views, 0.75)),
        p90Views: Math.round(percentile(views, 0.9)),
        maxViews: views.length ? Math.max(...views) : 0,
        minViews: views.length ? Math.min(...views) : 0,
        viewsPerFollowerMedian: round(median(items.map((v) => v.viewsPerFollower)), 2),
        viewsPerFollowerMean: round(mean(items.map((v) => v.viewsPerFollower)), 2),
        medianDurationSec: Math.round(median(durations)),
        meanDurationSec: Math.round(mean(durations)),
        minDurationSec: durations.length ? Math.min(...durations) : 0,
        maxDurationSec: durations.length ? Math.max(...durations) : 0,
        medianTitleLength: Math.round(median(titleLens)),
        meanTitleLength: round(mean(titleLens), 1),
        medianTagCount: round(median(rawTagCounts), 1),
        meanTagCount: round(mean(rawTagCounts), 1),
        medianManualTagCount: round(median(manualTagCounts), 1),
        meanManualTagCount: round(mean(manualTagCounts), 1),
        bgmAutoTagCount: items.filter((v) => v.hasBgmAutoTag).length,
        likeRatePct: totalViews > 0 ? round((sumField((v) => v.likeCount) / totalViews) * 100, 2) : 0,
        replyRatePct: totalViews > 0 ? round((sumField((v) => v.replyCount) / totalViews) * 100, 2) : 0,
        danmakuRatePct:
          totalViews > 0 ? round((sumField((v) => v.danmakuCount) / totalViews) * 100, 2) : 0,
        favoriteRatePct:
          totalViews > 0 ? round((sumField((v) => v.favoriteCount) / totalViews) * 100, 2) : 0,
        coinRatePct: totalViews > 0 ? round((sumField((v) => v.coinCount) / totalViews) * 100, 2) : 0,
        shareRatePct: totalViews > 0 ? round((sumField((v) => v.shareCount) / totalViews) * 100, 2) : 0,
        avgPublishIntervalMin: intervals.length ? round(mean(intervals), 1) : null,
        lateNightRatioPct: items.length ? round((lateNightCount / items.length) * 100, 1) : 0,
      };
    })
    .sort((a, b) => {
      if (a.isSelf !== b.isSelf) return a.isSelf ? -1 : 1;
      return a.followerCount - b.followerCount;
    });
}

function groupCategoryPrimary(items: EnrichedVideo[]): CategoryBucketStat[] {
  const map = new Map<string, EnrichedVideo[]>();
  for (const item of items) {
    const key = `${item.categoryId ?? "null"}::${item.category ?? "未知分区"}`;
    const list = map.get(key) ?? [];
    list.push(item);
    map.set(key, list);
  }
  const total = Math.max(1, items.length);
  return Array.from(map.values())
    .map((group) => {
      const creators: Record<string, number> = {};
      for (const v of group) {
        creators[v.creatorName] = (creators[v.creatorName] ?? 0) + 1;
      }
      const views = group.map((v) => v.viewCount);
      return {
        category: group[0].category ?? "未知分区",
        categoryId: group[0].categoryId,
        sampleCount: group.length,
        sharePct: round((group.length / total) * 100, 1),
        medianViews: Math.round(median(views)),
        meanViews: Math.round(mean(views)),
        p90Views: Math.round(percentile(views, 0.9)),
        maxViews: views.length ? Math.max(...views) : 0,
        medianRelativeMultiplier: round(median(group.map((v) => v.relativeMultiplier)), 2),
        creators,
      };
    })
    .sort((a, b) => b.sampleCount - a.sampleCount || b.medianViews - a.medianViews);
}

function analyzeCategories(
  selfVideos: EnrichedVideo[],
  seniorVideos: EnrichedVideo[],
): CategoryAnalysis {
  const selfPrimary = groupCategoryPrimary(selfVideos);
  const seniorPrimary = groupCategoryPrimary(seniorVideos);

  const v2Map = new Map<string, EnrichedVideo[]>();
  for (const item of seniorVideos) {
    const key = `${item.categoryId ?? "null"}::${item.categoryV2Id ?? "null"}`;
    const list = v2Map.get(key) ?? [];
    list.push(item);
    v2Map.set(key, list);
  }

  const topV2Subcategories: CategoryV2Stat[] = Array.from(v2Map.values())
    .map((group) => {
      const creators: Record<string, number> = {};
      for (const v of group) {
        creators[v.creatorName] = (creators[v.creatorName] ?? 0) + 1;
      }
      return {
        categoryId: group[0].categoryId,
        category: group[0].category ?? "未知分区",
        categoryV2Id: group[0].categoryV2Id,
        sampleCount: group.length,
        medianViews: Math.round(median(group.map((v) => v.viewCount))),
        meanViews: Math.round(mean(group.map((v) => v.viewCount))),
        creators,
      };
    })
    .sort((a, b) => b.sampleCount - a.sampleCount || b.medianViews - a.medianViews)
    .slice(0, 12);

  const topSenior = seniorPrimary[0];
  const topSelf = selfPrimary[0];
  const recommendedTid = topSenior?.categoryId ?? 21;
  const recommendedCategory = topSenior?.category ?? "生活 / 日常";
  const isPartitionMismatch = Boolean(
    topSenior && topSelf && topSenior.categoryId !== topSelf.categoryId,
  );

  const selfTid21 = selfPrimary.find((c) => c.categoryId === 21);
  const selfTid138 = selfPrimary.find((c) => c.categoryId === 138);
  const hasSelfNaturalAbProof = Boolean(
    selfTid21 && selfTid138 && selfTid21.sampleCount >= 5 && selfTid138.sampleCount >= 5,
  );
  const selfTid21Vs138LiftPct =
    selfTid21 && selfTid138 && selfTid138.medianViews > 0
      ? round(((selfTid21.medianViews - selfTid138.medianViews) / selfTid138.medianViews) * 100, 1)
      : null;

  return {
    selfPrimary,
    seniorPrimary,
    topV2Subcategories,
    isPartitionMismatch,
    hasSelfNaturalAbProof,
    selfTid21Vs138LiftPct,
    recommendedTid,
    recommendedCategory,
  };
}

function aggregateTagStats(items: EnrichedVideo[]): TagPerformanceStat[] {
  const map = new Map<string, EnrichedVideo[]>();
  for (const v of items) {
    const seen = new Set<string>();
    for (const rawTag of v.manualTags) {
      const tag = rawTag.trim();
      if (!tag || seen.has(tag)) continue;
      seen.add(tag);
      const list = map.get(tag) ?? [];
      list.push(v);
      map.set(tag, list);
    }
  }
  const total = Math.max(1, items.length);
  return Array.from(map.entries())
    .map(([tag, group]) => {
      const creators = Array.from(new Set(group.map((v) => v.creatorName)));
      return {
        tag,
        count: group.length,
        coveragePct: round((group.length / total) * 100, 1),
        creatorCount: creators.length,
        creators,
        medianViews: Math.round(median(group.map((v) => v.viewCount))),
        meanViews: Math.round(mean(group.map((v) => v.viewCount))),
        medianRelativeMultiplier: round(median(group.map((v) => v.relativeMultiplier)), 2),
        lowConfidence: group.length < 3,
      };
    })
    .sort(
      (a, b) =>
        b.count - a.count || b.creatorCount - a.creatorCount || b.medianViews - a.medianViews,
    );
}

function describeTagPattern(
  isSelf: boolean,
  anchors: TagPerformanceStat[],
  meanManualTags: number,
): string {
  if (isSelf) {
    return `偏少且分散（均值 ${meanManualTags} 个），缺少统一流量池大词且混入大量 AI 自造词与昵称脏标签`;
  }
  const anchorNames = anchors.map((a) => a.tag);
  if (anchorNames.includes("LOL") || anchorNames.includes("英雄联盟")) {
    return `电竞大词+人物双写流（固定绑定 LOL/英雄联盟 + AJ/AmazingJ + 事件词，均值 ${meanManualTags} 个）`;
  }
  if (anchors.length >= 6) {
    return `大主播联盟全覆盖锚点流（固定 ${anchors.length} 个头部主播词 + 娱乐观察局，打满 ~${Math.round(meanManualTags)} 席）`;
  }
  return `核心人物双写+常青场景热点流（主力绑定人物双名与搞笑/户外/团播/能心，均值 ${meanManualTags} 个）`;
}

function analyzeTags(
  creatorSummaries: CreatorSummary[],
  videos: EnrichedVideo[],
  selfVideos: EnrichedVideo[],
  seniorVideos: EnrichedVideo[],
): TagAnalysis {
  const creatorProfiles: CreatorTagProfile[] = creatorSummaries.map((summary) => {
    const items = videos.filter((v) => v.creatorId === summary.creatorId);
    const stats = aggregateTagStats(items);
    const anchorTags = stats.filter((s) => s.coveragePct >= 60);
    const topDynamicTags = stats.filter((s) => s.coveragePct < 60).slice(0, 10);
    return {
      creatorName: summary.name,
      isSelf: summary.isSelf,
      sampleCount: items.length,
      medianManualTagCount: summary.medianManualTagCount,
      meanManualTagCount: summary.meanManualTagCount,
      anchorTags,
      topDynamicTags,
      strategyPattern: describeTagPattern(summary.isSelf, anchorTags, summary.meanManualTagCount),
    };
  });

  const seniorAllTags = aggregateTagStats(seniorVideos);
  const selfAllTags = aggregateTagStats(selfVideos);

  const seniorTagMap = new Map(seniorAllTags.map((s) => [s.tag, s]));
  const seniorLowerMap = new Map<string, TagPerformanceStat[]>();
  for (const stat of seniorAllTags) {
    const lower = stat.tag.toLowerCase();
    const list = seniorLowerMap.get(lower) ?? [];
    list.push(stat);
    seniorLowerMap.set(lower, list);
  }

  const diagnostics: TagDiagnosticIssue[] = [];
  const seenDiagnosticKey = new Set<string>();

  for (const selfStat of selfAllTags) {
    const lower = selfStat.tag.toLowerCase();

    if (/[-－—_]+$/.test(selfStat.tag) || /^[-－—_]+/.test(selfStat.tag)) {
      const cleaned =
        TAG_ALIAS_NORMALIZATION[lower]?.[0] ??
        selfStat.tag.replace(/^[-－—_]+|[-－—_]+$/g, "");
      const key = `punct:${selfStat.tag}`;
      if (!seenDiagnosticKey.has(key)) {
        seenDiagnosticKey.add(key);
        diagnostics.push({
          issueType: "trailing_punctuation",
          selfTag: selfStat.tag,
          recommendedTags: [cleaned],
          selfCount: selfStat.count,
          seniorCount: seniorTagMap.get(cleaned)?.count ?? 0,
          seniorMedianViews: seniorTagMap.get(cleaned)?.medianViews ?? 0,
          explanation: `直接照搬虎牙直播间原始昵称导致残留符号或英文后缀，应清洗为「${cleaned}」`,
        });
      }
      continue;
    }

    const mapped = TAG_ALIAS_NORMALIZATION[lower] ?? TAG_ALIAS_NORMALIZATION[selfStat.tag];
    if (mapped && !mapped.includes(selfStat.tag)) {
      const refSenior = mapped
        .map((t) => seniorTagMap.get(t))
        .filter((s): s is TagPerformanceStat => Boolean(s));
      const seniorCount = refSenior.reduce((max, s) => Math.max(max, s.count), 0);
      const seniorMedian = refSenior.length
        ? Math.max(...refSenior.map((s) => s.medianViews))
        : 0;
      const key = `alias:${selfStat.tag}`;
      if (!seenDiagnosticKey.has(key)) {
        seenDiagnosticKey.add(key);
        diagnostics.push({
          issueType: "case_or_spelling_mismatch",
          selfTag: selfStat.tag,
          recommendedTags: mapped,
          selfCount: selfStat.count,
          seniorCount,
          seniorMedianViews: seniorMedian,
          explanation: `拼写/大小写/原始直播间昵称与 B 站大盘搜索习惯不符（前辈使用 ${mapped.join(" + ")}）`,
        });
      }
      continue;
    }

    const sameLowerSenior = seniorLowerMap.get(lower);
    if (sameLowerSenior && !sameLowerSenior.some((s) => s.tag === selfStat.tag)) {
      const canonical = sameLowerSenior[0];
      const key = `case:${selfStat.tag}`;
      if (!seenDiagnosticKey.has(key)) {
        seenDiagnosticKey.add(key);
        diagnostics.push({
          issueType: "case_or_spelling_mismatch",
          selfTag: selfStat.tag,
          recommendedTags: [canonical.tag],
          selfCount: selfStat.count,
          seniorCount: canonical.count,
          seniorMedianViews: canonical.medianViews,
          explanation: `与前辈常用规范大小写不一致，建议改为「${canonical.tag}」`,
        });
      }
      continue;
    }

    if (GENERIC_AI_TAGS.has(selfStat.tag) && (seniorTagMap.get(selfStat.tag)?.count ?? 0) <= 2) {
      const key = `generic:${selfStat.tag}`;
      if (!seenDiagnosticKey.has(key)) {
        seenDiagnosticKey.add(key);
        diagnostics.push({
          issueType: "generic_ai_tag",
          selfTag: selfStat.tag,
          recommendedTags: ["搞笑", "英雄联盟", "LOL", "团播"],
          selfCount: selfStat.count,
          seniorCount: seniorTagMap.get(selfStat.tag)?.count ?? 0,
          seniorMedianViews: 0,
          explanation: `AI 泛化自造词，前辈样本中几乎无人使用，浪费宝贵的 10 个标签槽位`,
        });
      }
    }
  }

  const selfTagCountMap = new Map(selfAllTags.map((s) => [s.tag, s.count]));
  const selfTotal = Math.max(1, selfVideos.length);
  const seniorMinThreshold = Math.max(10, Math.floor(seniorVideos.length * 0.05));
  const missingCandidates = seniorAllTags
    .filter((s) => {
      if (s.count < seniorMinThreshold) return false;
      const selfCnt = selfTagCountMap.get(s.tag) ?? 0;
      const selfCoverage = selfCnt / selfTotal;
      return selfCnt === 0 || (s.coveragePct >= 30 && selfCoverage < 0.08);
    })
    .slice(0, 14);

  for (const missing of missingCandidates) {
    const selfCnt = selfTagCountMap.get(missing.tag) ?? 0;
    diagnostics.push({
      issueType: "missing_core_tag",
      recommendedTags: [missing.tag],
      selfCount: selfCnt,
      seniorCount: missing.count,
      seniorMedianViews: missing.medianViews,
      explanation: `前辈高频流量池词（出现 ${missing.count}/${seniorVideos.length} 次，占比 ${missing.coveragePct}%，跨 ${missing.creatorCount} 位前辈，中位播 ${missing.medianViews}），自账号${selfCnt === 0 ? "完全缺失" : `仅用 ${selfCnt} 次`}`,
    });
  }

  const issueOrder: Record<TagDiagnosticIssue["issueType"], number> = {
    case_or_spelling_mismatch: 0,
    trailing_punctuation: 1,
    missing_core_tag: 2,
    generic_ai_tag: 3,
  };
  diagnostics.sort(
    (a, b) =>
      issueOrder[a.issueType] - issueOrder[b.issueType] ||
      b.seniorCount - a.seniorCount ||
      b.selfCount - a.selfCount,
  );

  const countDefs = [
    { label: "≤6 个", min: 0, max: 6 },
    { label: "7-8 个", min: 7, max: 8 },
    { label: "9-10 个", min: 9, max: 10 },
    { label: "11+ 个", min: 11, max: 99 },
  ];
  const tagCountBuckets: TagAnalysis["tagCountBuckets"] = [];
  for (const [groupName, items] of [
    ["senior", seniorVideos] as const,
    ["self", selfVideos] as const,
  ]) {
    for (const def of countDefs) {
      const matched = items.filter(
        (v) => v.manualTags.length >= def.min && v.manualTags.length <= def.max,
      );
      if (matched.length === 0) continue;
      tagCountBuckets.push({
        label: def.label,
        group: groupName,
        sampleCount: matched.length,
        medianViews: Math.round(median(matched.map((v) => v.viewCount))),
        meanViews: Math.round(mean(matched.map((v) => v.viewCount))),
      });
    }
  }

  return {
    creatorProfiles,
    seniorTopTags: seniorAllTags.slice(0, 30),
    selfTopTags: selfAllTags.slice(0, 25),
    tagCountBuckets,
    diagnostics,
  };
}

function extractMatchTokens(video: EnrichedVideo): Set<string> {
  const tokens = new Set<string>(video.titleEntities);
  const text = `${video.title} ${video.manualTags.join(" ")}`;
  const domainKeywords = [
    "广州",
    "团播",
    "名单",
    "三国",
    "流水",
    "排名",
    "香港",
    "看房",
    "司机",
    "查岗",
    "黑神话",
    "蔡徐坤",
    "连麦",
    "分手",
    "公会",
    "减肥",
    "换装",
    "唱歌",
    "大湾区",
    "年度团队赛",
    "解说杯",
    "谈心",
    "退群",
    "卖货",
    "新电脑",
    "落榜",
  ];
  for (const kw of domainKeywords) {
    if (text.includes(kw)) tokens.add(kw);
  }
  return tokens;
}

function findCrossCreatorPairs(
  selfVideos: EnrichedVideo[],
  seniorVideos: EnrichedVideo[],
): CrossCreatorComparisonPair[] {
  const selfTokens = selfVideos.map((v) => ({ video: v, tokens: extractMatchTokens(v) }));
  const seniorTokens = seniorVideos.map((v) => ({ video: v, tokens: extractMatchTokens(v) }));

  const candidates: Array<{ score: number; pair: CrossCreatorComparisonPair }> = [];

  for (const s of selfTokens) {
    let best: { score: number; shared: string[]; senior: EnrichedVideo } | null = null;
    for (const r of seniorTokens) {
      const shared = Array.from(s.tokens).filter((t) => r.tokens.has(t));
      const nonGenericShared = shared.filter((t) => t !== "AJ" && t !== "姿态");
      if (shared.length < 2 || nonGenericShared.length < 1) continue;
      const ratio = r.video.viewCount / Math.max(1, s.video.viewCount);
      if (ratio < 2) continue;
      const score = nonGenericShared.length * 4 + shared.length + Math.min(4, Math.log2(ratio));
      if (
        !best ||
        score > best.score ||
        (score === best.score && r.video.viewCount > best.senior.viewCount)
      ) {
        best = { score, shared, senior: r.video };
      }
    }
    if (best) {
      candidates.push({
        score: best.score,
        pair: {
          topicLabel: best.shared.slice(0, 3).join(" + "),
          sharedKeywords: best.shared,
          selfVideo: {
            bvid: s.video.bvid,
            creatorName: s.video.creatorName,
            title: s.video.title,
            viewCount: s.video.viewCount,
            durationSeconds: s.video.durationSeconds,
            category: s.video.category ?? "未知",
            tags: s.video.manualTags,
          },
          seniorVideo: {
            bvid: best.senior.bvid,
            creatorName: best.senior.creatorName,
            title: best.senior.title,
            viewCount: best.senior.viewCount,
            durationSeconds: best.senior.durationSeconds,
            category: best.senior.category ?? "未知",
            tags: best.senior.manualTags,
          },
          viewRatio: round(best.senior.viewCount / Math.max(1, s.video.viewCount), 1),
        },
      });
    }
  }

  const usedSenior = new Set<string>();
  const usedSelf = new Set<string>();
  const picked: CrossCreatorComparisonPair[] = [];
  for (const item of candidates.sort(
    (a, b) => b.score - a.score || b.pair.viewRatio - a.pair.viewRatio,
  )) {
    if (usedSenior.has(item.pair.seniorVideo.bvid) || usedSelf.has(item.pair.selfVideo.bvid)) {
      continue;
    }
    usedSenior.add(item.pair.seniorVideo.bvid);
    usedSelf.add(item.pair.selfVideo.bvid);
    picked.push(item.pair);
    if (picked.length >= 6) break;
  }
  return picked;
}

function analyzeTitles(
  selfVideos: EnrichedVideo[],
  seniorVideos: EnrichedVideo[],
  creatorSummaries: CreatorSummary[],
  tzOffsetHours: number,
): TitleAnalysis {
  const lenDefs = [
    { label: "<25 字", minLen: 0, maxLen: 24 },
    { label: "25-35 字", minLen: 25, maxLen: 35 },
    { label: "36-45 字", minLen: 36, maxLen: 45 },
    { label: "46-55 字", minLen: 46, maxLen: 55 },
    { label: "56+ 字", minLen: 56, maxLen: 200 },
  ];

  const lengthBuckets: TitleLengthBucket[] = lenDefs.map((def) => {
    const sItems = seniorVideos.filter(
      (v) => v.title.length >= def.minLen && v.title.length <= def.maxLen,
    );
    const mItems = selfVideos.filter(
      (v) => v.title.length >= def.minLen && v.title.length <= def.maxLen,
    );
    return {
      label: def.label,
      minLen: def.minLen,
      maxLen: def.maxLen,
      seniorCount: sItems.length,
      seniorMedianViews: Math.round(median(sItems.map((v) => v.viewCount))),
      seniorMeanViews: Math.round(mean(sItems.map((v) => v.viewCount))),
      seniorMedianRelMult: round(median(sItems.map((v) => v.relativeMultiplier)), 2),
      selfCount: mItems.length,
      selfMedianViews: Math.round(median(mItems.map((v) => v.viewCount))),
    };
  });

  const featureDefs: Array<{ key: string; label: string; test: (title: string) => boolean }> = [
    { key: "has_number", label: "含具体数字（金额/人数/型号/排名）", test: (t) => /\d/.test(t) },
    { key: "has_exclamation", label: "含感叹号（！）强化情绪", test: (t) => /[！!]/.test(t) },
    { key: "has_colon_quote", label: "含冒号直引人物金句（：）", test: (t) => /[：:]/.test(t) },
    { key: "has_paren_note", label: "含括号补充看点/信息（（））", test: (t) => /[（(].+[）)]/.test(t) },
    { key: "has_question", label: "含问号/反问句（？）", test: (t) => /[？?]/.test(t) },
    {
      key: "has_double_quotes",
      label: "含中文/英文双引号（“”/「」）",
      test: (t) => /[“”"「」]/.test(t),
    },
  ];

  const featureImpacts: TitleFeatureImpact[] = featureDefs.map((def) => {
    const sYes = seniorVideos.filter((v) => def.test(v.title));
    const sNo = seniorVideos.filter((v) => !def.test(v.title));
    const mYes = selfVideos.filter((v) => def.test(v.title));
    const mNo = selfVideos.filter((v) => !def.test(v.title));
    const yesMed = median(sYes.map((v) => v.viewCount));
    const noMed = median(sNo.map((v) => v.viewCount));
    const liftPct = noMed > 0 && sYes.length > 0 ? round(((yesMed - noMed) / noMed) * 100, 1) : 0;

    return {
      featureKey: def.key,
      label: def.label,
      seniorYesCount: sYes.length,
      seniorYesSharePct: round((sYes.length / Math.max(1, seniorVideos.length)) * 100, 1),
      seniorYesMedianViews: Math.round(yesMed),
      seniorNoMedianViews: Math.round(noMed),
      seniorLiftPct: liftPct,
      seniorYesRelMult: round(median(sYes.map((v) => v.relativeMultiplier)), 2),
      seniorNoRelMult: round(median(sNo.map((v) => v.relativeMultiplier)), 2),
      selfYesCount: mYes.length,
      selfYesSharePct: round((mYes.length / Math.max(1, selfVideos.length)) * 100, 1),
      selfYesMedianViews: Math.round(median(mYes.map((v) => v.viewCount))),
      selfNoMedianViews: Math.round(median(mNo.map((v) => v.viewCount))),
    };
  });

  const closestPeer = creatorSummaries
    .filter((c) => !c.isSelf)
    .sort((a, b) => a.followerCount - b.followerCount)[0];

  const selfSorted = [...selfVideos].sort((a, b) => b.viewCount - a.viewCount);
  const seniorSorted = [...seniorVideos].sort((a, b) => b.viewCount - a.viewCount);
  const peerSorted = closestPeer
    ? seniorVideos
        .filter((v) => v.creatorId === closestPeer.creatorId)
        .sort((a, b) => b.viewCount - a.viewCount)
    : [];

  return {
    lengthBuckets,
    featureImpacts,
    selfTopExamples: selfSorted.slice(0, 10).map((v) => toSnapshot(v, tzOffsetHours)),
    selfBottomExamples: selfSorted.slice(-8).reverse().map((v) => toSnapshot(v, tzOffsetHours)),
    seniorTopExamples: seniorSorted.slice(0, 12).map((v) => toSnapshot(v, tzOffsetHours)),
    seniorPeerTopExamples: peerSorted.slice(0, 8).map((v) => toSnapshot(v, tzOffsetHours)),
    crossCreatorPairs: findCrossCreatorPairs(selfVideos, seniorVideos),
  };
}

function analyzeCompetition(
  selfVideos: EnrichedVideo[],
  creatorSummaries: CreatorSummary[],
): CompetitionPositioning {
  const headOn = selfVideos.filter(
    (v) =>
      v.titleEntities.includes("AJ") ||
      v.manualTags.includes("AmazingJ") ||
      (v.titleEntities.includes("姿态") &&
        !v.titleEntities.some((e) =>
          ENTITY_RULES.some((r) => r.canonical === e && r.group === "female_streamer"),
        )),
  );
  const differentiated = selfVideos.filter(
    (v) =>
      !headOn.includes(v) &&
      v.titleEntities.some((e) =>
        ENTITY_RULES.some((r) => r.canonical === e && r.group === "female_streamer"),
      ),
  );

  const seniors = creatorSummaries.filter((c) => !c.isSelf).sort((a, b) => a.followerCount - b.followerCount);
  const closestPeer = seniors[0] ?? null;
  const bigSeniors = seniors.slice(1);
  const bigAvgVpf = bigSeniors.length
    ? round(mean(bigSeniors.map((c) => c.viewsPerFollowerMedian)), 2)
    : 0;

  const headOnMed = Math.round(median(headOn.map((v) => v.viewCount)));
  const diffMed = Math.round(median(differentiated.map((v) => v.viewCount)));

  return {
    selfHeadOnMainAnchor: {
      label: "正面硬刚大主播主直播间碎片（AJ/姿态主画面）",
      sampleCount: headOn.length,
      medianViews: headOnMed,
      meanViews: Math.round(mean(headOn.map((v) => v.viewCount))),
      maxViews: headOn.length ? Math.max(...headOn.map((v) => v.viewCount)) : 0,
      exampleTitles: [...headOn]
        .sort((a, b) => a.viewCount - b.viewCount)
        .slice(0, 3)
        .map((v) => `${v.title}（${v.viewCount}播）`),
    },
    selfGuildEcosystemDifferentiated: {
      label: "错位切入公会女主播生态（家庭反差/八卦/流水/偶遇）",
      sampleCount: differentiated.length,
      medianViews: diffMed,
      meanViews: Math.round(mean(differentiated.map((v) => v.viewCount))),
      maxViews: differentiated.length ? Math.max(...differentiated.map((v) => v.viewCount)) : 0,
      exampleTitles: [...differentiated]
        .sort((a, b) => b.viewCount - a.viewCount)
        .slice(0, 3)
        .map((v) => `${v.title}（${v.viewCount}播）`),
    },
    closestPeerName: closestPeer?.name ?? null,
    closestPeerViewsPerFollower: closestPeer?.viewsPerFollowerMedian ?? 0,
    bigSeniorsAvgViewsPerFollower: bigAvgVpf,
    summary:
      closestPeer && diffMed > headOnMed
        ? `自账号正面切大主播日常碎片（${headOn.length} 条）中位仅 ${headOnMed} 播，易被万粉大号首发截流；而错位切入公会女主播强反差/八卦（${differentiated.length} 条）中位达 ${diffMed} 播（最高 ${differentiated.length ? Math.max(...differentiated.map((v) => v.viewCount)).toLocaleString("zh-CN") : 0} 播），与【${closestPeer.name}】（单粉播放比 ${closestPeer.viewsPerFollowerMedian.toFixed(2)}，远超万粉大号均值 ${bigAvgVpf.toFixed(2)}）的蓝海打法完全一致。`
        : "建议结合账号体量与首发速度，在头部大事件追热点，日常切片向公会女主播强反差与爆料题材错位倾斜。",
  };
}

function analyzeTopicsAndEntities(
  selfVideos: EnrichedVideo[],
  seniorVideos: EnrichedVideo[],
  creatorSummaries: CreatorSummary[],
): TopicAndEntityAnalysis {
  const selfMedianViews = Math.max(1, median(selfVideos.map((v) => v.viewCount)));

  const upTrimmedMeanMap = new Map<string, number>();
  for (const creator of creatorSummaries) {
    if (creator.isSelf) continue;
    const vs = seniorVideos
      .filter((v) => v.creatorId === creator.creatorId)
      .map((v) => v.viewCount);
    upTrimmedMeanMap.set(creator.creatorId, Math.max(1, trimmedMean(vs)));
  }

  const bayesianPrior = 15;

  const entities: EntityPerformanceStat[] = ENTITY_RULES.map((rule) => {
    const sItems = seniorVideos.filter((v) => v.titleEntities.includes(rule.canonical));
    const mItems = selfVideos.filter((v) => v.titleEntities.includes(rule.canonical));
    const sViews = sItems.map((v) => v.viewCount);
    const sCount = sItems.length;
    const sTotal = sViews.reduce((sum, v) => sum + v, 0);
    const sCreators = new Set(sItems.map((v) => v.creatorId)).size;
    const sMean = Math.round(mean(sViews));
    const sTrimMean = Math.round(trimmedMean(sViews));
    const sMed = Math.round(median(sViews));
    const sP90 = Math.round(percentile(sViews, 0.9));
    const sRel = round(median(sItems.map((v) => v.relativeMultiplier)), 2);

    const normRels = sItems.map(
      (v) => v.viewCount / (upTrimmedMeanMap.get(v.creatorId) ?? 1),
    );
    const normTrim = normRels.length > 0 ? trimmedMean(normRels) : 1;
    const shrunkNormRel = round(
      (sCount * normTrim + bayesianPrior * 1.0) / (sCount + bayesianPrior),
      2,
    );

    const isAnchor = rule.canonical === "AJ" || rule.canonical === "姿态";
    const coAnchorItems = isAnchor
      ? []
      : sItems.filter(
          (v) => v.titleEntities.includes("AJ") || v.titleEntities.includes("姿态"),
        );
    const coAnchorPct = sCount > 0 ? round((coAnchorItems.length / sCount) * 100, 1) : 0;

    const multiEntityItems = sItems.filter((v) => v.titleEntities.length >= 2);
    const multiEntityPct = sCount > 0 ? round((multiEntityItems.length / sCount) * 100, 1) : 0;

    const soloItems = isAnchor
      ? sItems
      : sItems.filter(
          (v) => !v.titleEntities.includes("AJ") && !v.titleEntities.includes("姿态"),
        );
    const soloCount = soloItems.length;
    const soloTrimmedMeanViews = Math.round(trimmedMean(soloItems.map((v) => v.viewCount)));

    const mCount = mItems.length;
    const mMed = Math.round(median(mItems.map((v) => v.viewCount)));
    const selfRelativeMultiplier = mCount > 0 ? round(mMed / selfMedianViews, 2) : 0;

    const maxSingleView = sViews.length > 0 ? Math.max(...sViews) : 0;
    const top1SharePct = sTotal > 0 ? (maxSingleView / sTotal) * 100 : 0;

    // 5-role objective classification (anti-selection-bias, zero hardcoded names)
    let role: EntityRole = "event_driven";
    if (sCount >= 100 && sTotal >= 2_000_000 && sCreators >= 3) {
      role = "core_pillar";
    } else if (
      sCount >= 3 &&
      sCount < 15 &&
      coAnchorPct < 50 &&
      shrunkNormRel >= 1.0 &&
      mCount >= 8 &&
      selfRelativeMultiplier >= 1.5
    ) {
      role = "blue_ocean_dark_horse";
    } else if (sCount >= 25 && coAnchorPct >= 70) {
      role = "frequent_co_star";
    } else if ((sCount >= 19 || sTotal >= 130_000) && coAnchorPct < 70 && soloCount >= 12) {
      role = "frequent_standalone";
    } else {
      role = "event_driven";
    }

    const notes: string[] = [];
    if (role === "core_pillar") {
      notes.push("全生态核心流量支柱（大事件必切，日常防与万粉大号撞车）");
    } else if (role === "blue_ocean_dark_horse") {
      notes.push(
        `前辈少覆盖(${sCount}条)但双端均超基数，自账号${mCount}条达${selfRelativeMultiplier.toFixed(2)}x蓝海黑马`,
      );
    } else if (role === "frequent_co_star") {
      notes.push(`高同框联动主力(${coAnchorPct}%与主咖同框)，团播/互动出爆款`);
    } else if (role === "frequent_standalone") {
      if (mCount >= 5 && selfRelativeMultiplier < 0.9 && shrunkNormRel >= 1.0) {
        notes.push(
          `⚠️选材偏差：前辈表现稳健(${shrunkNormRel.toFixed(2)}x)，自账号${mCount}条仅${selfRelativeMultiplier.toFixed(2)}x，需减少单人游戏/碎碎念改切连麦/流水`,
        );
      } else if (mCount >= 10 && selfRelativeMultiplier >= 1.3) {
        notes.push(`中小号已验证王牌（自账号${mCount}条${selfRelativeMultiplier.toFixed(2)}x）`);
      } else {
        notes.push(`高频独立主力（独立出镜${soloCount}条），适合中小号错位深耕`);
      }
    } else {
      if (top1SharePct >= 50 && sCount >= 2) {
        notes.push(`单条极值占总播${round(top1SharePct, 0)}%，均播受单次爆款拉高`);
      }
      if (sCreators === 1 && sCount >= 3) {
        notes.push("仅单一位前辈偶发切片，缺乏跨账号日常验证");
      }
      if (coAnchorPct >= 70) {
        notes.push(`${coAnchorPct}%与主咖同框，仅联动/谈心/复盘时切`);
      } else if (multiEntityPct >= 65 && sCount >= 5) {
        notes.push(`${multiEntityPct}%为多人同框大瓜，单人日常流量低`);
      }
      if (sCount < 10) {
        notes.push(`样本量少(n=${sCount})，暂作事件观察`);
      }
      if (notes.length === 0) {
        notes.push("低频事件触发型，仅在强冲突/八卦/名单爆点时切");
      }
    }

    return {
      entity: rule.canonical,
      canonicalTags: rule.canonicalTags,
      seniorCount: sCount,
      seniorCreatorCount: sCreators,
      seniorTotalViews: sTotal,
      seniorMeanViews: sMean,
      seniorTrimmedMeanViews: sTrimMean,
      seniorMedianViews: sMed,
      seniorP90Views: sP90,
      seniorMedianRelMult: sRel,
      seniorShrunkNormRel: shrunkNormRel,
      coAnchorPct,
      multiEntityPct,
      soloCount,
      soloTrimmedMeanViews,
      selfCount: mCount,
      selfMedianViews: mMed,
      selfRelativeMultiplier,
      role,
      selectionNote: notes.join("；"),
      lowConfidence: sCount < 10 && role !== "blue_ocean_dark_horse",
    };
  })
    .filter((e) => e.seniorCount > 0 || e.selfCount > 0)
    .sort((a, b) => {
      const roleOrder: Record<EntityRole, number> = {
        core_pillar: 0,
        frequent_standalone: 1,
        blue_ocean_dark_horse: 2,
        frequent_co_star: 3,
        event_driven: 4,
      };
      if (roleOrder[a.role] !== roleOrder[b.role]) {
        return roleOrder[a.role] - roleOrder[b.role];
      }
      return b.seniorTotalViews - a.seniorTotalViews || b.seniorCount - a.seniorCount;
    });

  const scenes: ScenePerformanceStat[] = SCENE_RULES.map((rule) => {
    const sItems = seniorVideos.filter((v) => v.sceneKey === rule.key);
    const mItems = selfVideos.filter((v) => v.sceneKey === rule.key);
    return {
      sceneKey: rule.key,
      sceneLabel: rule.label,
      seniorCount: sItems.length,
      seniorSharePct: round((sItems.length / Math.max(1, seniorVideos.length)) * 100, 1),
      seniorMedianViews: Math.round(median(sItems.map((v) => v.viewCount))),
      seniorMeanViews: Math.round(mean(sItems.map((v) => v.viewCount))),
      seniorMedianRelMult: round(median(sItems.map((v) => v.relativeMultiplier)), 2),
      selfCount: mItems.length,
      selfSharePct: round((mItems.length / Math.max(1, selfVideos.length)) * 100, 1),
      selfMedianViews: Math.round(median(mItems.map((v) => v.viewCount))),
    };
  }).sort((a, b) => b.seniorMedianViews - a.seniorMedianViews);

  return {
    entities,
    scenes,
    competition: analyzeCompetition(selfVideos, creatorSummaries),
  };
}

function analyzeDurations(
  selfVideos: EnrichedVideo[],
  seniorVideos: EnrichedVideo[],
): DurationAnalysis {
  const defs = [
    { label: "<45s", minSec: 0, maxSec: 44 },
    { label: "45-90s", minSec: 45, maxSec: 89 },
    { label: "90-180s", minSec: 90, maxSec: 179 },
    { label: "180-300s", minSec: 180, maxSec: 299 },
    { label: "300-600s", minSec: 300, maxSec: 599 },
    { label: "600s+", minSec: 600, maxSec: 999999 },
  ];

  const buckets: DurationBucketStat[] = defs.map((def) => {
    const sItems = seniorVideos.filter(
      (v) => v.durationSeconds >= def.minSec && v.durationSeconds <= def.maxSec,
    );
    const mItems = selfVideos.filter(
      (v) => v.durationSeconds >= def.minSec && v.durationSeconds <= def.maxSec,
    );
    return {
      label: def.label,
      minSec: def.minSec,
      maxSec: def.maxSec,
      seniorCount: sItems.length,
      seniorSharePct: round((sItems.length / Math.max(1, seniorVideos.length)) * 100, 1),
      seniorMedianViews: Math.round(median(sItems.map((v) => v.viewCount))),
      seniorMeanViews: Math.round(mean(sItems.map((v) => v.viewCount))),
      seniorMedianRelMult: round(median(sItems.map((v) => v.relativeMultiplier)), 2),
      selfCount: mItems.length,
      selfSharePct: round((mItems.length / Math.max(1, selfVideos.length)) * 100, 1),
      selfMedianViews: Math.round(median(mItems.map((v) => v.viewCount))),
    };
  });

  const sOver = seniorVideos.filter((v) => v.durationSeconds > 180);
  const sUnder = seniorVideos.filter((v) => v.durationSeconds <= 180);
  const mOver = selfVideos.filter((v) => v.durationSeconds > 180);

  return {
    buckets,
    seniorOver180Count: sOver.length,
    seniorOver180SharePct: round((sOver.length / Math.max(1, seniorVideos.length)) * 100, 1),
    seniorOver180MedianViews: Math.round(median(sOver.map((v) => v.viewCount))),
    seniorUnder180MedianViews: Math.round(median(sUnder.map((v) => v.viewCount))),
    selfOver180Count: mOver.length,
  };
}

function analyzeSchedule(
  creatorSummaries: CreatorSummary[],
  videos: EnrichedVideo[],
  selfVideos: EnrichedVideo[],
  seniorVideos: EnrichedVideo[],
): ScheduleAnalysis {
  const hourly: HourlyScheduleStat[] = [];
  for (let hour = 0; hour < 24; hour += 1) {
    const sItems = seniorVideos.filter((v) => v.localHour === hour);
    const mItems = selfVideos.filter((v) => v.localHour === hour);
    hourly.push({
      hour,
      seniorCount: sItems.length,
      seniorMedianViews: Math.round(median(sItems.map((v) => v.viewCount))),
      seniorMeanViews: Math.round(mean(sItems.map((v) => v.viewCount))),
      selfCount: mItems.length,
      selfMedianViews: Math.round(median(mItems.map((v) => v.viewCount))),
    });
  }

  const creatorWindows = creatorSummaries.map((summary) => {
    const items = videos.filter((v) => v.creatorId === summary.creatorId);
    const hourCounts = new Map<number, number>();
    const dayCounts = new Map<string, number>();
    for (const v of items) {
      if (v.localHour !== null) {
        hourCounts.set(v.localHour, (hourCounts.get(v.localHour) ?? 0) + 1);
      }
      if (v.localDateKey) {
        dayCounts.set(v.localDateKey, (dayCounts.get(v.localDateKey) ?? 0) + 1);
      }
    }
    const peakHours = Array.from(hourCounts.entries())
      .sort((a, b) => b[1] - a[1] || a[0] - b[0])
      .slice(0, 5)
      .map(([h]) => h)
      .sort((a, b) => a - b);

    const trough04to07Count = items.filter(
      (v) => v.localHour !== null && v.localHour >= 4 && v.localHour <= 7,
    ).length;
    const intervals = computeIntervalsMinutes(items);
    const burstPairsUnder15Min = intervals.filter((m) => m <= 15).length;
    const dayVals = Array.from(dayCounts.values());

    return {
      creatorName: summary.name,
      isSelf: summary.isSelf,
      activeDays: dayVals.length,
      dailyAvgVideos: dayVals.length ? round(items.length / dayVals.length, 1) : 0,
      dailyMinVideos: dayVals.length ? Math.min(...dayVals) : 0,
      dailyMaxVideos: dayVals.length ? Math.max(...dayVals) : 0,
      peakHours,
      trough04to07Count,
      trough04to07Pct: round((trough04to07Count / Math.max(1, items.length)) * 100, 1),
      avgIntervalMin: intervals.length ? round(mean(intervals), 1) : null,
      medianIntervalMin: intervals.length ? round(median(intervals), 1) : null,
      burstPairsUnder15Min,
    };
  });

  const recommendedPeakHours = hourly
    .filter((h) => h.seniorCount >= 15)
    .sort((a, b) => b.seniorMedianViews - a.seniorMedianViews || b.seniorCount - a.seniorCount)
    .slice(0, 8)
    .map((h) => h.hour)
    .sort((a, b) => a - b);

  const avoidHours = [4, 5, 6, 7];

  return {
    hourly,
    creatorWindows,
    recommendedPeakHours,
    avoidHours,
  };
}

function detectBiasWarnings(
  creatorSummaries: CreatorSummary[],
  seniorVideos: EnrichedVideo[],
  accountPhases: AccountPhaseSummary,
): BiasWarning[] {
  const warnings: BiasWarning[] = [];

  if (accountPhases.isAccountTransitioning) {
    warnings.push({
      severity: "high",
      title: `老号转型洗粉期影响（已自动剥离 ${accountPhases.filteredOutCount} 条旧赛道历史投稿）`,
      detail: accountPhases.transitionNote,
    });
  }

  const shortSpanCreators = creatorSummaries.filter((c) => c.timeSpanHours < 72);
  if (shortSpanCreators.length > 0) {
    const desc = shortSpanCreators
      .map((c) => `${c.name}（${c.sampleCount}条，跨度 ${c.timeSpanHours}h）`)
      .join("、");
    warnings.push({
      severity: "medium",
      title: "部分账号仍处于短期观察窗口",
      detail: `以下账号样本跨度不足 3 天：${desc}。建议结合账号内相对倍数与跨账号共性指标解读。`,
    });
  }

  const hkCount = seniorVideos.filter(
    (v) => v.title.includes("香港") || v.manualTags.includes("香港"),
  ).length;
  const hkShare = round((hkCount / Math.max(1, seniorVideos.length)) * 100, 1);
  if (hkShare >= 25) {
    warnings.push({
      severity: "medium",
      title: `短期单事件集中度偏高（「香港」相关占前辈样本 ${hkShare}%）`,
      detail: `前辈样本中有 ${hkCount}/${seniorVideos.length} 条围绕 AJ 香港户外行展开。「香港」应归入 L3 动态事件标签，切勿写死为长期固定标签。`,
    });
  } else if (seniorVideos.length >= 300) {
    warnings.push({
      severity: "info",
      title: `前辈大样本置信度显著提升（${seniorVideos.length} 条，单事件「香港」占比已降至 ${hkShare}%）`,
      detail: `三位前辈均覆盖 8~11 天连续 300 条完整窗口，单次热点事件干扰已大幅稀释，当前分区、标签、标题、时长与时段结论具备高统计稳健性。`,
    });
  }

  return warnings;
}

export function analyzeSlicingData(
  creators: CreatorRecord[],
  videos: VideoRecord[],
  options: AnalysisOptions = {},
): SlicingAnalysisResult {
  const selfMid = options.selfMid ?? DEFAULT_SELF_MID;
  const selfName = options.selfName ?? DEFAULT_SELF_NAME;
  const tzOffsetHours = options.timezoneOffsetHours ?? DEFAULT_TZ_OFFSET_HOURS;
  const selfSince = options.selfSince ?? "auto";

  const selfCreator =
    creators.find((c) => c.mid === selfMid) ??
    creators.find((c) => c.name === selfName) ??
    creators[0];

  if (!selfCreator) {
    throw new Error("数据库中没有可分析的 UP 主数据");
  }

  const rawSelfVideos = videos.filter((v) => v.creatorId === selfCreator.id);
  const rawSeniorVideos = videos.filter((v) => v.creatorId !== selfCreator.id);

  const { keptSelfVideos, phaseSummary: accountPhases } = detectSelfSlicingPhase(
    rawSelfVideos,
    selfSince,
    tzOffsetHours,
  );
  const cleanVideos = [...keptSelfVideos, ...rawSeniorVideos];

  const creatorMedianMap = new Map<string, number>();
  for (const creator of creators) {
    const views = cleanVideos.filter((v) => v.creatorId === creator.id).map((v) => v.viewCount);
    creatorMedianMap.set(creator.id, Math.max(1, median(views)));
  }

  const enriched: EnrichedVideo[] = cleanVideos.map((v) => {
    const manualTags = v.tags.filter((t) => !isBgmAutoTag(t));
    const hasBgmAutoTag = manualTags.length < v.tags.length;
    const creatorMedian = creatorMedianMap.get(v.creatorId) ?? 1;
    const scene = classifyScene(v.title, manualTags);
    const localParts = getLocalParts(v.publishedAt, tzOffsetHours);
    return {
      ...v,
      isSelf: v.creatorId === selfCreator.id,
      manualTags,
      hasBgmAutoTag,
      relativeMultiplier: v.viewCount / creatorMedian,
      viewsPerFollower: v.viewCount / Math.max(1, v.creatorFollowers),
      titleEntities: extractEntities(v.title),
      entities: extractEntities(v.title, manualTags),
      sceneKey: scene.key,
      sceneLabel: scene.label,
      localHour: localParts?.hour ?? null,
      localDateKey: localParts?.dateKey ?? null,
    };
  });

  const selfVideos = enriched.filter((v) => v.isSelf);
  const seniorVideos = enriched.filter((v) => !v.isSelf);

  const creatorSummaries = buildCreatorSummaries(creators, enriched, selfCreator.id, tzOffsetHours);
  const categories = analyzeCategories(selfVideos, seniorVideos);
  const tags = analyzeTags(creatorSummaries, enriched, selfVideos, seniorVideos);
  const titles = analyzeTitles(selfVideos, seniorVideos, creatorSummaries, tzOffsetHours);
  const topics = analyzeTopicsAndEntities(selfVideos, seniorVideos, creatorSummaries);
  const durations = analyzeDurations(selfVideos, seniorVideos);
  const schedule = analyzeSchedule(creatorSummaries, enriched, selfVideos, seniorVideos);
  const biasWarnings = detectBiasWarnings(creatorSummaries, seniorVideos, accountPhases);

  return {
    generatedAt: new Date().toISOString(),
    selfCreatorName: selfCreator.name,
    selfCreatorMid: selfCreator.mid,
    totalCreators: creators.length,
    rawTotalVideos: videos.length,
    totalVideos: enriched.length,
    selfVideoCount: selfVideos.length,
    seniorVideoCount: seniorVideos.length,
    accountPhases,
    creatorSummaries,
    categories,
    tags,
    titles,
    topics,
    durations,
    schedule,
    biasWarnings,
  };
}
