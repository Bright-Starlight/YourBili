export interface CreatorRecord {
  id: string;
  mid: string;
  name: string;
  description: string | null;
  followerCount: number;
  videoCount: number;
  likeCount: number;
}

export interface VideoRecord {
  id: string;
  bvid: string;
  creatorId: string;
  creatorMid: string;
  creatorName: string;
  creatorFollowers: number;
  title: string;
  publishedAt: Date | null;
  durationSeconds: number;
  category: string | null;
  categoryId: number | null;
  categoryV2Id: number | null;
  tags: string[];
  viewCount: number;
  danmakuCount: number;
  replyCount: number;
  favoriteCount: number;
  coinCount: number;
  shareCount: number;
  likeCount: number;
}

export interface AnalysisOptions {
  selfMid?: string;
  selfName?: string;
  timezoneOffsetHours?: number;
  /** "auto" detects the self account's live-slicing transition date; "all" disables filtering; ISO date string filters >= date. */
  selfSince?: string | Date;
}

export interface AccountPhaseBucket {
  phaseKey: "legacy_niche" | "tool_promo" | "live_slicing";
  label: string;
  sampleCount: number;
  firstPublishedAt: string | null;
  lastPublishedAt: string | null;
  medianViews: number;
  meanViews: number;
  maxViews: number;
  medianTitleLength: number;
  meanManualTagCount: number;
  includedInSlicingCorpus: boolean;
}

export interface AccountPhaseSummary {
  totalRawSelfVideos: number;
  filteredOutCount: number;
  slicingCutoffDate: string | null;
  isAccountTransitioning: boolean;
  phases: AccountPhaseBucket[];
  transitionNote: string;
}

export interface CreatorSummary {
  creatorId: string;
  mid: string;
  name: string;
  isSelf: boolean;
  followerCount: number;
  totalAccountVideos: number;
  sampleCount: number;
  timeSpanHours: number;
  activeDays: number;
  dailyAvgVideos: number;
  dailyMaxVideos: number;
  firstPublishedAt: string | null;
  lastPublishedAt: string | null;
  medianViews: number;
  meanViews: number;
  p75Views: number;
  p90Views: number;
  maxViews: number;
  minViews: number;
  viewsPerFollowerMedian: number;
  viewsPerFollowerMean: number;
  medianDurationSec: number;
  meanDurationSec: number;
  minDurationSec: number;
  maxDurationSec: number;
  medianTitleLength: number;
  meanTitleLength: number;
  medianTagCount: number;
  meanTagCount: number;
  medianManualTagCount: number;
  meanManualTagCount: number;
  bgmAutoTagCount: number;
  likeRatePct: number;
  replyRatePct: number;
  danmakuRatePct: number;
  favoriteRatePct: number;
  coinRatePct: number;
  shareRatePct: number;
  avgPublishIntervalMin: number | null;
  lateNightRatioPct: number;
}

export interface CategoryBucketStat {
  category: string;
  categoryId: number | null;
  sampleCount: number;
  sharePct: number;
  medianViews: number;
  meanViews: number;
  p90Views: number;
  maxViews: number;
  medianRelativeMultiplier: number;
  creators: Record<string, number>;
}

export interface CategoryV2Stat {
  categoryId: number | null;
  category: string;
  categoryV2Id: number | null;
  sampleCount: number;
  medianViews: number;
  meanViews: number;
  creators: Record<string, number>;
}

export interface CategoryAnalysis {
  selfPrimary: CategoryBucketStat[];
  seniorPrimary: CategoryBucketStat[];
  topV2Subcategories: CategoryV2Stat[];
  isPartitionMismatch: boolean;
  hasSelfNaturalAbProof: boolean;
  selfTid21Vs138LiftPct: number | null;
  recommendedTid: number;
  recommendedCategory: string;
}

export interface TagPerformanceStat {
  tag: string;
  count: number;
  coveragePct: number;
  creatorCount: number;
  creators: string[];
  medianViews: number;
  meanViews: number;
  medianRelativeMultiplier: number;
  lowConfidence: boolean;
}

export interface CreatorTagProfile {
  creatorName: string;
  isSelf: boolean;
  sampleCount: number;
  medianManualTagCount: number;
  meanManualTagCount: number;
  anchorTags: TagPerformanceStat[];
  topDynamicTags: TagPerformanceStat[];
  strategyPattern: string;
}

export interface TagDiagnosticIssue {
  issueType:
    | "case_or_spelling_mismatch"
    | "trailing_punctuation"
    | "generic_ai_tag"
    | "missing_core_tag";
  selfTag?: string;
  recommendedTags: string[];
  selfCount: number;
  seniorCount: number;
  seniorMedianViews: number;
  explanation: string;
}

export interface TagAnalysis {
  creatorProfiles: CreatorTagProfile[];
  seniorTopTags: TagPerformanceStat[];
  selfTopTags: TagPerformanceStat[];
  tagCountBuckets: Array<{
    label: string;
    group: "self" | "senior";
    sampleCount: number;
    medianViews: number;
    meanViews: number;
  }>;
  diagnostics: TagDiagnosticIssue[];
}

export interface TitleFeatureImpact {
  featureKey: string;
  label: string;
  seniorYesCount: number;
  seniorYesSharePct: number;
  seniorYesMedianViews: number;
  seniorNoMedianViews: number;
  seniorLiftPct: number;
  seniorYesRelMult: number;
  seniorNoRelMult: number;
  selfYesCount: number;
  selfYesSharePct: number;
  selfYesMedianViews: number;
  selfNoMedianViews: number;
}

export interface TitleLengthBucket {
  label: string;
  minLen: number;
  maxLen: number;
  seniorCount: number;
  seniorMedianViews: number;
  seniorMeanViews: number;
  seniorMedianRelMult: number;
  selfCount: number;
  selfMedianViews: number;
}

export interface CrossCreatorComparisonPair {
  topicLabel: string;
  sharedKeywords: string[];
  selfVideo: {
    bvid: string;
    creatorName: string;
    title: string;
    viewCount: number;
    durationSeconds: number;
    category: string;
    tags: string[];
  };
  seniorVideo: {
    bvid: string;
    creatorName: string;
    title: string;
    viewCount: number;
    durationSeconds: number;
    category: string;
    tags: string[];
  };
  viewRatio: number;
}

export interface VideoSnapshot {
  bvid: string;
  creatorName: string;
  title: string;
  viewCount: number;
  relativeMultiplier: number;
  viewsPerFollower: number;
  durationSeconds: number;
  category: string;
  categoryId: number | null;
  tags: string[];
  likeCount: number;
  replyCount: number;
  shareCount: number;
  publishedAt: string | null;
}

export interface TitleAnalysis {
  lengthBuckets: TitleLengthBucket[];
  featureImpacts: TitleFeatureImpact[];
  selfTopExamples: VideoSnapshot[];
  selfBottomExamples: VideoSnapshot[];
  seniorTopExamples: VideoSnapshot[];
  seniorPeerTopExamples: VideoSnapshot[];
  crossCreatorPairs: CrossCreatorComparisonPair[];
}

export type EntityRole =
  | "core_pillar"
  | "frequent_standalone"
  | "frequent_co_star"
  | "blue_ocean_dark_horse"
  | "event_driven";

export interface EntityPerformanceStat {
  entity: string;
  canonicalTags: string[];
  seniorCount: number;
  seniorCreatorCount: number;
  seniorTotalViews: number;
  seniorMeanViews: number;
  seniorTrimmedMeanViews: number;
  seniorMedianViews: number;
  seniorP90Views: number;
  seniorMedianRelMult: number;
  seniorShrunkNormRel: number;
  coAnchorPct: number;
  multiEntityPct: number;
  soloCount: number;
  soloTrimmedMeanViews: number;
  selfCount: number;
  selfMedianViews: number;
  selfRelativeMultiplier: number;
  role: EntityRole;
  selectionNote: string;
  lowConfidence: boolean;
}

export interface ScenePerformanceStat {
  sceneKey: string;
  sceneLabel: string;
  seniorCount: number;
  seniorSharePct: number;
  seniorMedianViews: number;
  seniorMeanViews: number;
  seniorMedianRelMult: number;
  selfCount: number;
  selfSharePct: number;
  selfMedianViews: number;
}

export interface CompetitionBucket {
  label: string;
  sampleCount: number;
  medianViews: number;
  meanViews: number;
  maxViews: number;
  exampleTitles: string[];
}

export interface CompetitionPositioning {
  selfHeadOnMainAnchor: CompetitionBucket;
  selfGuildEcosystemDifferentiated: CompetitionBucket;
  closestPeerName: string | null;
  closestPeerViewsPerFollower: number;
  bigSeniorsAvgViewsPerFollower: number;
  summary: string;
}

export interface TopicAndEntityAnalysis {
  entities: EntityPerformanceStat[];
  scenes: ScenePerformanceStat[];
  competition: CompetitionPositioning;
}

export interface DurationBucketStat {
  label: string;
  minSec: number;
  maxSec: number;
  seniorCount: number;
  seniorSharePct: number;
  seniorMedianViews: number;
  seniorMeanViews: number;
  seniorMedianRelMult: number;
  selfCount: number;
  selfSharePct: number;
  selfMedianViews: number;
}

export interface DurationAnalysis {
  buckets: DurationBucketStat[];
  seniorOver180Count: number;
  seniorOver180SharePct: number;
  seniorOver180MedianViews: number;
  seniorUnder180MedianViews: number;
  selfOver180Count: number;
}

export interface HourlyScheduleStat {
  hour: number;
  seniorCount: number;
  seniorMedianViews: number;
  seniorMeanViews: number;
  selfCount: number;
  selfMedianViews: number;
}

export interface ScheduleAnalysis {
  hourly: HourlyScheduleStat[];
  creatorWindows: Array<{
    creatorName: string;
    isSelf: boolean;
    activeDays: number;
    dailyAvgVideos: number;
    dailyMinVideos: number;
    dailyMaxVideos: number;
    peakHours: number[];
    trough04to07Count: number;
    trough04to07Pct: number;
    avgIntervalMin: number | null;
    medianIntervalMin: number | null;
    burstPairsUnder15Min: number;
  }>;
  recommendedPeakHours: number[];
  avoidHours: number[];
}

export interface BiasWarning {
  severity: "high" | "medium" | "info";
  title: string;
  detail: string;
}

export interface SlicingAnalysisResult {
  generatedAt: string;
  selfCreatorName: string;
  selfCreatorMid: string;
  totalCreators: number;
  rawTotalVideos: number;
  totalVideos: number;
  selfVideoCount: number;
  seniorVideoCount: number;
  accountPhases: AccountPhaseSummary;
  creatorSummaries: CreatorSummary[];
  categories: CategoryAnalysis;
  tags: TagAnalysis;
  titles: TitleAnalysis;
  topics: TopicAndEntityAnalysis;
  durations: DurationAnalysis;
  schedule: ScheduleAnalysis;
  biasWarnings: BiasWarning[];
}

export interface LegacyAutoCutDiff {
  area: string;
  legacyFile: string;
  legacyBehavior: string;
  dataEvidence: string;
  recommendedChange: string;
}

export interface AiSlicingStrategy {
  schemaVersion: string;
  generatedAt: string;
  sourceDataset: {
    selfCreator: string;
    selfMid: string;
    seniorCreators: string[];
    rawTotalVideos: number;
    cleanSlicingTotalVideos: number;
    selfVideos: number;
    selfLegacyFilteredOut: number;
    seniorVideos: number;
    selfSlicingSince: string | null;
  };
  publishDefaults: {
    defaultTid: number;
    defaultCategory: string;
    avoidTids: number[];
    rationale: string;
    exceptionRules: Array<{
      condition: string;
      tid: number;
      category: string;
    }>;
  };
  positioningStrategy: {
    accountStage: string;
    corePlaybook: string;
    blueOceanFocus: string[];
    redOceanCaution: string[];
  };
  tagStrategy: {
    targetCount: {
      min: number;
      max: number;
      optimal: number;
    };
    excludeAutoBgmPattern: string;
    tiers: {
      l1TrafficPool: {
        description: string;
        quota: [number, number];
        alwaysRecommended: string[];
        lolEcosystemTags: string[];
        biliActivityTagOption: string[];
        guildAnchorMatrixOption: string[];
      };
      l2CanonicalEntities: {
        description: string;
        quota: [number, number];
        dualWritePairs: Record<string, string[]>;
      };
      l3EventAndScene: {
        description: string;
        quota: [number, number];
        highPerformingExamples: string[];
      };
    };
    aliasNormalizationMap: Record<string, string[]>;
    blockedGenericTags: string[];
  };
  titleStrategy: {
    lengthTarget: {
      minChars: number;
      maxChars: number;
      hardLimitChars: number;
    };
    canonicalNameStyle: Record<string, string>;
    highConversionFormulas: Array<{
      name: string;
      pattern: string;
      example: string;
    }>;
    doRules: string[];
    dontRules: string[];
  };
  clipSelection: {
    durationTracks: {
      shortHighlight: {
        minSec: number;
        maxSec: number;
        optimalSec: [number, number];
        useCases: string[];
      };
      narrativeStory: {
        minSec: number;
        maxSec: number;
        optimalSec: [number, number];
        useCases: string[];
      };
    };
    minScoreThreshold: {
      shortHighlight: number;
      narrativeStory: number;
    };
    entityRoles: {
      corePillars: {
        rule: string;
        entities: string[];
      };
      frequentStandalone: {
        rule: string;
        entities: string[];
      };
      frequentCoStars: {
        rule: string;
        entities: string[];
      };
      blueOceanDarkHorses: {
        rule: string;
        entities: string[];
      };
      eventDrivenOnly: {
        rule: string;
        entities: string[];
      };
    };
    sceneWeights: Array<{
      sceneKey: string;
      sceneLabel: string;
      recommendedAction: "prioritize" | "standard" | "strict_filter";
      scoreAdjustment: number;
      evidenceSeniorMedianViews: number;
      evidenceSelfMedianViews: number;
    }>;
  };
  publishSchedule: {
    timezone: string;
    recommendedWindows: Array<{
      label: string;
      hours: number[];
      purpose: string;
    }>;
    avoidHours: number[];
    pacing: {
      targetDailyRange: [number, number];
      minIntervalMinutes: number;
      allowLiveBurstFollow: boolean;
      guidance: string;
    };
  };
  legacyAutoCutMigrationNotes: LegacyAutoCutDiff[];
  dataSnapshot: {
    selfMedianViews: number;
    seniorMedianViews: number;
    closestPeerName: string | null;
    closestPeerMedianViews: number | null;
    selfViewsPerFollowerMedian: number;
    seniorViewsPerFollowerMedian: number;
  };
}
