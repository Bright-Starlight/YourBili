import { BILI_REQUEST_HEADERS } from "@/lib/constants";
import { getBiliRequestCookie } from "@/lib/bilibili/session";
import {
  fromUnixSeconds,
  normalizeBiliUrl,
  parseBiliNumber,
  parseDurationToSeconds,
} from "@/lib/bilibili/utils";
import { signWithLiveWbiKeys } from "@/lib/bilibili/wbi";

export class BiliApiError extends Error {
  constructor(
    message: string,
    public readonly code?: number | string,
    public readonly status?: number,
  ) {
    super(message);
    this.name = "BiliApiError";
  }
}

type BiliResponse<T> = {
  code: number;
  message?: string;
  msg?: string;
  data?: T;
};

type CreatorCardResponse = {
  card?: {
    mid?: string | number;
    name?: string;
    face?: string;
    sign?: string;
    friend?: number;
    fans?: number;
  };
  following?: boolean;
  archive_count?: number;
  article_count?: number;
  follower?: number;
  like_num?: number;
};

type ArcVideo = {
  aid?: string | number;
  bvid?: string;
  title?: string;
  pic?: string;
  created?: number;
  length?: string;
  play?: string | number;
  video_review?: string | number;
  comment?: string | number;
  typeid?: number;
  typename?: string;
};

type ArcSearchResponse = {
  list?: {
    vlist?: ArcVideo[];
  };
  page?: {
    count?: number;
    pn?: number;
    ps?: number;
  };
};

type VideoStatFields = {
  aid?: number | string;
  bvid?: string;
  view?: number | string;
  danmaku?: number | string;
  reply?: number | string;
  favorite?: number | string;
  coin?: number | string;
  share?: number | string;
  like?: number | string;
};

type VideoDetailResponse = {
  View?: {
    stat?: VideoStatFields;
    tid?: number;
    tname?: string;
    tid_v2?: number;
    tname_v2?: string;
  };
  Tags?: Array<{ tag_name?: string }>;
};

export type BiliCreatorProfile = {
  mid: string;
  name: string;
  avatarUrl: string | null;
  description: string | null;
  followingCount: number;
  followerCount: number;
  likeCount: number;
  viewCount: number;
  videoCount: number;
};

export type BiliVideoItem = {
  bvid: string;
  aid: string | null;
  title: string;
  coverUrl: string | null;
  publishedAt: Date | null;
  durationText: string | null;
  durationSeconds: number;
  category: string | null;
  categoryId?: number;
  categoryV2Id?: number;
  tags?: string[];
  viewCount: number;
  danmakuCount: number;
  replyCount: number;
  favoriteCount: number;
  coinCount: number;
  shareCount: number;
  likeCount: number;
};

export type BiliVideoStats = Pick<
  BiliVideoItem,
  "viewCount" | "danmakuCount" | "replyCount" | "favoriteCount" | "coinCount" | "shareCount" | "likeCount"
>;

async function fetchBiliJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      ...BILI_REQUEST_HEADERS,
      ...init?.headers,
    },
    cache: "no-store",
  });

  let payload: BiliResponse<T>;
  try {
    payload = (await response.json()) as BiliResponse<T>;
  } catch {
    throw new BiliApiError(`B 站接口返回非 JSON：HTTP ${response.status}`, "INVALID_JSON", response.status);
  }

  if (!response.ok || payload.code !== 0 || !payload.data) {
    const message = payload.message || payload.msg || `B 站接口失败：HTTP ${response.status}`;
    throw new BiliApiError(message, payload.code, response.status);
  }

  return payload.data;
}

const DEFAULT_PAGE_DELAY_MS = process.env.NODE_ENV === "test" ? 0 : 350;
const DEFAULT_DETAIL_DELAY_MS = process.env.NODE_ENV === "test" ? 0 : 80;
const sleep = (ms: number) => (ms > 0 ? new Promise((resolve) => setTimeout(resolve, ms)) : Promise.resolve());

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  mapper: (item: T, index: number) => Promise<R>,
  delayMs = 0,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;
  const workerCount = Math.min(Math.max(concurrency, 1), items.length);

  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (nextIndex < items.length) {
        const index = nextIndex;
        nextIndex += 1;
        if (delayMs > 0 && index >= workerCount) {
          await sleep(delayMs);
        }
        results[index] = await mapper(items[index], index);
      }
    }),
  );

  return results;
}

export async function fetchCreatorProfile(mid: string): Promise<BiliCreatorProfile> {
  const url = new URL("https://api.bilibili.com/x/web-interface/card");
  url.searchParams.set("mid", mid);
  url.searchParams.set("photo", "true");

  const data = await fetchBiliJson<CreatorCardResponse>(url.toString());
  const card = data.card;
  if (!card?.mid || !card.name) {
    throw new BiliApiError("B 站用户名片响应缺少 UP 主信息", "INVALID_CARD");
  }

  return {
    mid: String(card.mid),
    name: card.name,
    avatarUrl: normalizeBiliUrl(card.face),
    description: card.sign || null,
    followingCount: parseBiliNumber(card.friend),
    followerCount: parseBiliNumber(card.fans ?? data.follower),
    likeCount: parseBiliNumber(data.like_num),
    viewCount: 0,
    videoCount: parseBiliNumber(data.archive_count),
  };
}

type BiliVideoDetail = Partial<BiliVideoStats> & {
  category?: string;
  categoryId?: number;
  categoryV2Id?: number;
  tags?: string[];
};

type BiliCategoryNode = {
  id: number;
  name: string;
  children?: BiliCategoryNode[];
};

let categoryCache: { cookie: string; expiresAt: number; paths: Promise<ReadonlyMap<number, string>> } | undefined;

export async function fetchCategoryPaths(cookie: string): Promise<ReadonlyMap<number, string>> {
  if (!/(?:^|;\s*)SESSDATA=[^;\s]+/.test(cookie)) return new Map();
  if (categoryCache?.cookie === cookie && categoryCache.expiresAt > Date.now()) {
    return categoryCache.paths;
  }

  const paths = fetchBiliJson<{ typelist: BiliCategoryNode[] }>(
    "https://member.bilibili.com/x/vupre/web/archive/pre",
    {
      headers: { cookie, referer: "https://member.bilibili.com/" },
      signal: AbortSignal.timeout(10_000),
    },
  ).then(({ typelist }) => {
    const result = new Map<number, string>();
    // 与 biliup 的 useTidNames 一样，从投稿预处理接口解析分区树。
    function visit(nodes: BiliCategoryNode[], parent?: string) {
      for (const node of nodes) {
        const path = parent ? `${parent} / ${node.name}` : node.name;
        result.set(node.id, path);
        visit(node.children ?? [], path);
      }
    }
    visit(typelist);
    console.debug("收到 B 站投稿分区树", { count: result.size });
    return result;
  });
  categoryCache = { cookie, expiresAt: Date.now() + 60 * 60 * 1000, paths };
  try {
    return await paths;
  } catch (error) {
    if (categoryCache?.paths === paths) categoryCache = undefined;
    throw error;
  }
}

export async function fetchVideoDetail(bvid: string, cookie?: string): Promise<BiliVideoDetail> {
  const url = new URL("https://api.bilibili.com/x/web-interface/view/detail");
  url.searchParams.set("bvid", bvid);

  const data = await fetchBiliJson<VideoDetailResponse>(url.toString(), {
    headers: {
      ...(cookie ? { cookie } : {}),
      referer: `https://www.bilibili.com/video/${bvid}`,
    },
  });
  const view = data.View;
  const stat = view?.stat;
  const tags = data.Tags?.flatMap(({ tag_name }) => {
    const name = tag_name?.trim();
    return name ? [name] : [];
  });

  return {
    category: view?.tname_v2?.trim() || view?.tname?.trim() || undefined,
    categoryId: view?.tid || undefined,
    categoryV2Id: view?.tid_v2 || undefined,
    tags: tags && [...new Set(tags)],
    ...(stat ? {
      viewCount: parseBiliNumber(stat.view),
      danmakuCount: parseBiliNumber(stat.danmaku),
      replyCount: parseBiliNumber(stat.reply),
      favoriteCount: parseBiliNumber(stat.favorite),
      coinCount: parseBiliNumber(stat.coin),
      shareCount: parseBiliNumber(stat.share),
      likeCount: parseBiliNumber(stat.like),
    } : {}),
  };
}

export async function fetchCreatorVideos(mid: string, limit = 30): Promise<BiliVideoItem[]> {
  const cookie = await getBiliRequestCookie();
  const target = Math.min(Math.max(limit, 1), 300);
  const pageSize = Math.min(target, 50);
  const entries = new Map<string, ArcVideo>();

  for (let page = 1; entries.size < target; page += 1) {
    if (page > 1 && DEFAULT_PAGE_DELAY_MS > 0) {
      await sleep(DEFAULT_PAGE_DELAY_MS);
    }

    const signedParams = await signWithLiveWbiKeys({
      mid,
      pn: page,
      ps: pageSize,
      tid: 0,
      keyword: "",
      order: "pubdate",
      platform: "web",
    });

    const url = new URL("https://api.bilibili.com/x/space/wbi/arc/search");
    for (const [key, value] of Object.entries(signedParams)) {
      url.searchParams.set(key, value);
    }

    console.debug("请求 UP 主视频列表", { mid, page, pageSize });
    const data = await fetchBiliJson<ArcSearchResponse>(url.toString(), {
      headers: {
        cookie,
        referer: `https://space.bilibili.com/${mid}/video`,
      },
    });
    const list = data.list?.vlist ?? [];
    const previousCount = entries.size;
    for (const item of list) {
      if (item.bvid && item.title && !entries.has(item.bvid)) {
        entries.set(item.bvid, item);
      }
    }
    console.debug("收到 UP 主视频列表", { mid, page, received: list.length, collected: entries.size });

    const actualPageSize = data.page?.ps || pageSize;
    const total = data.page?.count;
    if (
      list.length === 0 ||
      (total !== undefined ? page * actualPageSize >= total : list.length < actualPageSize) ||
      entries.size === previousCount
    ) {
      break;
    }
  }

  const videos = Array.from(entries.values())
    .slice(0, target)
    .map((item) => ({
      bvid: item.bvid!,
      aid: item.aid ? String(item.aid) : null,
      title: item.title ?? "",
      coverUrl: normalizeBiliUrl(item.pic),
      publishedAt: fromUnixSeconds(item.created),
      durationText: item.length ?? null,
      durationSeconds: parseDurationToSeconds(item.length),
      category: item.typename?.trim() || null,
      categoryId: item.typeid || undefined,
      viewCount: parseBiliNumber(item.play),
      danmakuCount: parseBiliNumber(item.video_review),
      replyCount: parseBiliNumber(item.comment),
      favoriteCount: 0,
      coinCount: 0,
      shareCount: 0,
      likeCount: 0,
    }));

  const enriched = await mapWithConcurrency(
    videos,
    3,
    async (video): Promise<BiliVideoItem> => {
      try {
        const detail = await fetchVideoDetail(video.bvid, cookie);
        return {
          ...video,
          ...detail,
          category: detail.category ?? video.category,
          categoryId: detail.categoryId ?? video.categoryId,
        };
      } catch (error) {
        console.debug("视频详情采集失败", {
          bvid: video.bvid,
          code: error instanceof BiliApiError ? error.code : undefined,
          status: error instanceof BiliApiError ? error.status : undefined,
        });
        return video;
      }
    },
    DEFAULT_DETAIL_DELAY_MS,
  );

  if (!enriched.some((video) => !video.category && video.categoryId)) return enriched;

  try {
    const categories = await fetchCategoryPaths(cookie);
    return enriched.map((video) => ({
      ...video,
      category: video.category ?? categories.get(video.categoryId ?? 0) ?? null,
    }));
  } catch (error) {
    console.debug("获取 B 站投稿分区树失败", {
      code: error instanceof BiliApiError ? error.code : undefined,
      status: error instanceof BiliApiError ? error.status : undefined,
    });
    return enriched;
  }
}

export function isRiskControlError(error: unknown): boolean {
  return (
    error instanceof BiliApiError &&
    (String(error.code) === "-412" || String(error.code) === "-352" || error.status === 412)
  );
}
