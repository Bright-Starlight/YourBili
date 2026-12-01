import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { prisma } from "../src/lib/db";
import { renderPromptsMarkdown } from "../src/lib/analysis/render-prompts";
import { renderReportMarkdown } from "../src/lib/analysis/render-report";
import { analyzeSlicingData } from "../src/lib/analysis/slicing-analyzer";
import { buildAiSlicingStrategy } from "../src/lib/analysis/strategy-builder";
import type { CreatorRecord, VideoRecord } from "../src/lib/analysis/types";

function parseArgs(argv: string[]) {
  let selfMid = "476408549";
  let selfName = "你似那璀璨星光";
  let outDir = "docs/analysis";
  let selfSince = "auto";

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--self-mid" && argv[i + 1]) {
      selfMid = argv[i + 1];
      i += 1;
    } else if (arg === "--self-name" && argv[i + 1]) {
      selfName = argv[i + 1];
      i += 1;
    } else if (arg === "--out-dir" && argv[i + 1]) {
      outDir = argv[i + 1];
      i += 1;
    } else if (arg === "--self-since" && argv[i + 1]) {
      selfSince = argv[i + 1];
      i += 1;
    }
  }

  return { selfMid, selfName, outDir, selfSince };
}

function parseJsonTags(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
  }
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter(
          (item): item is string => typeof item === "string" && item.trim().length > 0,
        );
      }
    } catch {
      return [];
    }
  }
  return [];
}

async function main() {
  const { selfMid, selfName, outDir, selfSince } = parseArgs(process.argv.slice(2));
  const resolvedOutDir = path.resolve(process.cwd(), outDir);

  const [dbCreators, dbContents] = await Promise.all([
    prisma.upCreator.findMany({
      orderBy: { followerCount: "asc" },
    }),
    prisma.contentItem.findMany({
      include: {
        creator: {
          select: {
            id: true,
            mid: true,
            name: true,
            followerCount: true,
          },
        },
      },
      orderBy: { publishedAt: "desc" },
    }),
  ]);

  const creators: CreatorRecord[] = dbCreators.map((c) => ({
    id: c.id,
    mid: c.mid,
    name: c.name,
    description: c.description,
    followerCount: c.followerCount,
    videoCount: c.videoCount,
    likeCount: c.likeCount,
  }));

  const videos: VideoRecord[] = dbContents.map((item) => ({
    id: item.id,
    bvid: item.bvid,
    creatorId: item.creatorId,
    creatorMid: item.creator.mid,
    creatorName: item.creator.name,
    creatorFollowers: item.creator.followerCount,
    title: item.title,
    publishedAt: item.publishedAt,
    durationSeconds: item.durationSeconds,
    category: item.category,
    categoryId: item.categoryId,
    categoryV2Id: item.categoryV2Id,
    tags: parseJsonTags(item.tags),
    viewCount: item.viewCount,
    danmakuCount: item.danmakuCount,
    replyCount: item.replyCount,
    favoriteCount: item.favoriteCount,
    coinCount: item.coinCount,
    shareCount: item.shareCount,
    likeCount: item.likeCount,
  }));

  const analysis = analyzeSlicingData(creators, videos, { selfMid, selfName, selfSince });
  const strategy = buildAiSlicingStrategy(analysis);
  const reportMd = renderReportMarkdown(analysis, strategy);
  const promptsMd = renderPromptsMarkdown(analysis, strategy);

  await mkdir(resolvedOutDir, { recursive: true });

  const reportPath = path.join(resolvedOutDir, "ai-slicing-report.md");
  const strategyPath = path.join(resolvedOutDir, "ai-slicing-strategy.json");
  const promptsPath = path.join(resolvedOutDir, "ai-slicing-prompts.md");

  await Promise.all([
    writeFile(reportPath, reportMd, "utf-8"),
    writeFile(strategyPath, `${JSON.stringify(strategy, null, 2)}\n`, "utf-8"),
    writeFile(promptsPath, promptsMd, "utf-8"),
  ]);

  console.log("✅ AI 切片数据分析（v2）完成！");
  console.log(
    `📊 原始入库：${analysis.rawTotalVideos} 条 | 已剥离自账号非切片历史：${analysis.accountPhases.filteredOutCount} 条（起始日：${analysis.accountPhases.slicingCutoffDate ?? "全量"}）`,
  );
  console.log(
    `🧪 纯净直播切片样本：${analysis.totalVideos} 条（自账号 ${analysis.selfCreatorName}：${analysis.selfVideoCount} 条，前辈组：${analysis.seniorVideoCount} 条）`,
  );
  console.log(
    `🎯 推荐默认分区：${strategy.publishDefaults.defaultCategory} (tid=${strategy.publishDefaults.defaultTid})`,
  );
  console.log(`📝 深度报告：${reportPath}`);
  console.log(`⚙️ 策略 JSON：${strategyPath}`);
  console.log(`🤖 Prompt 套件：${promptsPath}`);
}

main()
  .catch((error) => {
    console.error("❌ 分析执行失败:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
