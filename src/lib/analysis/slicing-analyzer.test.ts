import { describe, expect, it } from "vitest";
import { renderPromptsMarkdown } from "./render-prompts";
import { renderReportMarkdown } from "./render-report";
import { analyzeSlicingData, median, percentile, trimmedMean } from "./slicing-analyzer";
import { buildAiSlicingStrategy } from "./strategy-builder";
import { classifyScene, extractEntities, isBgmAutoTag, isLiveSlicingVideo } from "./taxonomy";
import type { CreatorRecord, VideoRecord } from "./types";

function makeFixture(): { creators: CreatorRecord[]; videos: VideoRecord[] } {
  const creators: CreatorRecord[] = [
    {
      id: "c-self",
      mid: "476408549",
      name: "你似那璀璨星光",
      description: null,
      followerCount: 2000,
      videoCount: 400,
      likeCount: 100000,
    },
    {
      id: "c-peer",
      mid: "36564204",
      name: "北祀丨",
      description: "前辈1",
      followerCount: 4000,
      videoCount: 3000,
      likeCount: 120000,
    },
    {
      id: "c-big",
      mid: "1490966183",
      name: "电竞撸播人",
      description: "前辈2",
      followerCount: 12000,
      videoCount: 6000,
      likeCount: 500000,
    },
  ];

  const legacyVideos: VideoRecord[] = Array.from({ length: 6 }, (_, i) => ({
    id: `v-legacy-${i}`,
    bvid: `BVlegacy00${i}`,
    creatorId: "c-self",
    creatorMid: "476408549",
    creatorName: "你似那璀璨星光",
    creatorFollowers: 2000,
    title: `学会这些生活小技巧第${i + 1}期`,
    publishedAt: new Date(`2026-09-1${i}T04:00:00Z`),
    durationSeconds: 60,
    category: "生活 / 搞笑",
    categoryId: 138,
    categoryV2Id: 2207,
    tags: ["小技巧", "生活小妙招"],
    viewCount: i === 0 ? 500000 : 3000,
    danmakuCount: 5,
    replyCount: 10,
    favoriteCount: 20,
    coinCount: 5,
    shareCount: 10,
    likeCount: 100,
  }));

  const promoVideo: VideoRecord = {
    id: "v-promo-1",
    bvid: "BVpromo001",
    creatorId: "c-self",
    creatorMid: "476408549",
    creatorName: "你似那璀璨星光",
    creatorFollowers: 2000,
    title: "我开发了一个尖勾传媒能心传媒的主播直播数据分析网站",
    publishedAt: new Date("2026-11-10T04:00:00Z"),
    durationSeconds: 90,
    category: "生活 / 搞笑",
    categoryId: 138,
    categoryV2Id: 2207,
    tags: ["尖勾传媒", "能心"],
    viewCount: 8000,
    danmakuCount: 10,
    replyCount: 20,
    favoriteCount: 30,
    coinCount: 10,
    shareCount: 15,
    likeCount: 80,
  };

  const selfSlicingVideos: VideoRecord[] = [
    {
      id: "v-self-1",
      bvid: "BVself001",
      creatorId: "c-self",
      creatorMid: "476408549",
      creatorName: "你似那璀璨星光",
      creatorFollowers: 2000,
      title: "欣欣子子拿手机报广州名单：一共十四个人，粉丝问能不能“逮”她？",
      publishedAt: new Date("2026-11-27T11:00:00Z"),
      durationSeconds: 150,
      category: "生活 / 搞笑",
      categoryId: 138,
      categoryV2Id: 2207,
      tags: ["发现《测试曲》", "aj", "小青团-", "果子Zz1", "-Chris克里斯", "直播切片", "dangking"],
      viewCount: 800,
      danmakuCount: 2,
      replyCount: 1,
      favoriteCount: 5,
      coinCount: 1,
      shareCount: 1,
      likeCount: 10,
    },
    {
      id: "v-self-2",
      bvid: "BVself002",
      creatorId: "c-self",
      creatorMid: "476408549",
      creatorName: "你似那璀璨星光",
      creatorFollowers: 2000,
      title: "冷水鱼爸妈以为她在卖货，她却怕哥哥看到自己穿黑天使！",
      publishedAt: new Date("2026-11-27T12:00:00Z"),
      durationSeconds: 95,
      category: "生活 / 日常",
      categoryId: 21,
      categoryV2Id: 2207,
      tags: ["能心", "姿态", "冷水鱼", "尖勾传媒", "Mint万坤"],
      viewCount: 9200,
      danmakuCount: 12,
      replyCount: 18,
      favoriteCount: 40,
      coinCount: 5,
      shareCount: 8,
      likeCount: 90,
    },
    {
      id: "v-self-3",
      bvid: "BVself003",
      creatorId: "c-self",
      creatorMid: "476408549",
      creatorName: "你似那璀璨星光",
      creatorFollowers: 2000,
      title: "AJ香港夜游贴明星手印比大小：李子怡像张柏芝",
      publishedAt: new Date("2026-11-27T13:00:00Z"),
      durationSeconds: 50,
      category: "游戏 / 电子竞技",
      categoryId: 171,
      categoryV2Id: 2207,
      tags: ["AJ", "AmazingJ", "尖勾游戏", "李子怡", "香港旅游"],
      viewCount: 180,
      danmakuCount: 0,
      replyCount: 0,
      favoriteCount: 1,
      coinCount: 0,
      shareCount: 0,
      likeCount: 2,
    },
  ];

  const seniorVideos: VideoRecord[] = [
    {
      id: "v-peer-1",
      bvid: "BVpeer001",
      creatorId: "c-peer",
      creatorMid: "36564204",
      creatorName: "北祀丨",
      creatorFollowers: 4000,
      title: "欣欣看AJ广州团播名单就9个人报名（评论区置顶最新名单）",
      publishedAt: new Date("2026-11-27T00:00:00Z"), // CST 08:00
      durationSeconds: 45,
      category: "生活 / 日常",
      categoryId: 21,
      categoryV2Id: 2207,
      tags: [
        "发现《可不可以》",
        "娱乐观察局",
        "AJ",
        "姿态",
        "Letme",
        "DANKING",
        "苏弟",
        "kryst4l水晶哥",
        "童锦程798",
        "欣欣",
        "团播",
      ],
      viewCount: 11500,
      danmakuCount: 15,
      replyCount: 50,
      favoriteCount: 40,
      coinCount: 8,
      shareCount: 25,
      likeCount: 60,
    },
    {
      id: "v-big-1",
      bvid: "BVbig001",
      creatorId: "c-big",
      creatorMid: "1490966183",
      creatorName: "电竞撸播人",
      creatorFollowers: 12000,
      title: "AJ香港看350W房子在旺角16平！问亲姐愿不愿意住：还没我别墅厕所大",
      publishedAt: new Date("2026-11-28T12:00:00Z"), // CST 20:00
      durationSeconds: 340,
      category: "生活 / 日常",
      categoryId: 21,
      categoryV2Id: 2120,
      tags: ["LOL", "英雄联盟", "搞笑", "户外", "香港", "AJ", "AmazingJ", "看房"],
      viewCount: 62000,
      danmakuCount: 30,
      replyCount: 160,
      favoriteCount: 80,
      coinCount: 15,
      shareCount: 45,
      likeCount: 200,
    },
    {
      id: "v-big-2",
      bvid: "BVbig002",
      creatorId: "c-big",
      creatorMid: "1490966183",
      creatorName: "电竞撸播人",
      creatorFollowers: 12000,
      title: "Letme跟Sask爆了：我真不想忍你了，不要把一切甩锅给队友",
      publishedAt: new Date("2026-11-28T17:30:00Z"), // CST 01:30
      durationSeconds: 539,
      category: "生活 / 日常",
      categoryId: 21,
      categoryV2Id: 2070,
      tags: ["LOL", "英雄联盟", "电子竞技", "搞笑", "解说杯", "Letme", "Sask", "团播"],
      viewCount: 97000,
      danmakuCount: 40,
      replyCount: 210,
      favoriteCount: 90,
      coinCount: 20,
      shareCount: 60,
      likeCount: 300,
    },
  ];

  return {
    creators,
    videos: [...legacyVideos, promoVideo, ...selfSlicingVideos, ...seniorVideos],
  };
}

describe("slicing-analyzer v2", () => {
  it("computes median, percentiles, and outlier-resistant trimmedMean accurately", () => {
    expect(median([])).toBe(0);
    expect(median([10])).toBe(10);
    expect(median([10, 30, 20])).toBe(20);
    expect(median([10, 20, 30, 40])).toBe(25);
    expect(percentile([10, 20, 30, 40, 50], 0.9)).toBeCloseTo(46, 5);
    // Single 760k outlier in small sample (n=5) should be dropped
    expect(trimmedMean([2000, 3000, 4000, 5000, 760000])).toBe(3500);
    // Larger sample trims both tails by 10%
    expect(
      trimmedMean([100, 2000, 3000, 4000, 5000, 6000, 7000, 8000, 9000, 760000]),
    ).toBe(5500);
  });

  it("detects BGM tags, live-slicing videos, expanded entities, and scenes", () => {
    expect(isBgmAutoTag("发现《富士山下》")).toBe(true);
    expect(isBgmAutoTag("英雄联盟")).toBe(false);

    expect(isLiveSlicingVideo("学会这些生活小技巧", ["小技巧"])).toBe(false);
    expect(isLiveSlicingVideo("我开发了一个尖勾传媒数据网站", ["尖勾传媒"])).toBe(false);
    expect(isLiveSlicingVideo("冷水鱼聊团播", ["尖勾传媒"])).toBe(true);

    expect(extractEntities("AJ和良子看房，果子Zz1聊万坤", ["dangking", "-Chris克里斯"])).toEqual(
      expect.arrayContaining(["AJ", "良子", "果子", "万坤", "DANKING", "克里斯"]),
    );

    expect(classifyScene("Letme跟Sask解说杯甩锅复盘", ["电子竞技"]).key).toBe(
      "cross_domain_tech_or_esports",
    );
    expect(classifyScene("冷水鱼爸妈以为她在卖货", ["尖勾传媒"]).key).toBe(
      "outdoor_conflict_or_lifestyle",
    );
    expect(classifyScene("顾顾发现星辰哥退群吃瓜", ["能心"]).key).toBe("guild_gossip_and_rankings");
  });

  it("auto-filters legacy non-slicing self videos, detects tag leaks, and locks tid=21", () => {
    const { creators, videos } = makeFixture();
    const analysis = analyzeSlicingData(creators, videos);

    // 6 legacy + 1 tool promo should be filtered out, leaving 3 self live slices + 3 senior slices = 6
    expect(analysis.rawTotalVideos).toBe(13);
    expect(analysis.accountPhases.filteredOutCount).toBe(7);
    expect(analysis.accountPhases.slicingCutoffDate).toBe("2026-11-27");
    expect(analysis.accountPhases.isAccountTransitioning).toBe(false); // <10 legacy in small fixture
    expect(analysis.selfVideoCount).toBe(3);
    expect(analysis.seniorVideoCount).toBe(3);

    // Partition stats lock tid=21
    expect(analysis.categories.recommendedTid).toBe(21);
    expect(analysis.categories.selfPrimary.find((c) => c.categoryId === 21)?.medianViews).toBe(
      9200,
    );

    // Tag diagnostics should catch all expanded nickname & spelling leaks
    const diagTags = analysis.tags.diagnostics.map((d) => d.selfTag).filter(Boolean);
    expect(diagTags).toEqual(
      expect.arrayContaining([
        "aj",
        "dangking",
        "小青团-",
        "果子Zz1",
        "Mint万坤",
        "-Chris克里斯",
        "李子怡",
        "香港旅游",
        "直播切片",
      ]),
    );

    // Competition positioning separates head-on AJ clip (180) vs guild female streamer clip (9200)
    expect(analysis.topics.competition.selfHeadOnMainAnchor.sampleCount).toBe(1);
    expect(analysis.topics.competition.selfGuildEcosystemDifferentiated.sampleCount).toBe(2);

    // Strategy v2.1 assertions (5-role anti-selection-bias model)
    const strategy = buildAiSlicingStrategy(analysis);
    expect(strategy.schemaVersion).toBe("2.1.0");
    expect(strategy.publishDefaults.defaultTid).toBe(21);
    expect(strategy.publishDefaults.exceptionRules).toHaveLength(0);
    expect(strategy.publishDefaults.avoidTids).toEqual([138, 171, 254]);
    expect(strategy.publishSchedule.avoidHours).toEqual([4, 5, 6, 7]);
    expect(strategy.publishSchedule.pacing.targetDailyRange).toEqual([15, 30]);
    expect(strategy.clipSelection.entityRoles.eventDrivenOnly.entities.length).toBeGreaterThan(0);

    const report = renderReportMarkdown(analysis, strategy);
    expect(report).toContain("老号转型洗粉期");
    expect(report).toContain("自然 A/B 分区对照");
    expect(report).toContain("错位竞争");
    expect(report).toContain("破除「选择偏差」");

    const prompts = renderPromptsMarkdown(analysis, strategy);
    expect(prompts).toContain("100% 强制固定");
    expect(prompts).toContain("果子Zz1→果子");
    expect(prompts).toContain("事件冲突与关系反差 > 主播名气");
  });
});
