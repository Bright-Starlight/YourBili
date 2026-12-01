export interface EntityRule {
  canonical: string;
  aliases: string[];
  canonicalTags: string[];
  titlePreferredName: string;
  group: "core_anchor" | "female_streamer" | "guild_or_ip";
}

export interface SceneRule {
  key: string;
  label: string;
  keywords: string[];
  priority: number;
}

export const BGM_AUTO_TAG_REGEX = /^发现《.+》$/;

export const ENTITY_RULES: EntityRule[] = [
  {
    canonical: "AJ",
    aliases: ["aj", "amazingj", "老扁", "董事长", "勾哥"],
    canonicalTags: ["AJ", "AmazingJ"],
    titlePreferredName: "AJ",
    group: "core_anchor",
  },
  {
    canonical: "姿态",
    aliases: ["姿态", "态神", "泰神", "态爷", "儿姿", "zz1tai", "zz1"],
    canonicalTags: ["姿态"],
    titlePreferredName: "姿态",
    group: "core_anchor",
  },
  {
    canonical: "水晶哥",
    aliases: ["水晶哥", "kryst4l水晶哥", "k神", "kryst4l"],
    canonicalTags: ["kryst4l水晶哥", "水晶哥"],
    titlePreferredName: "水晶哥",
    group: "core_anchor",
  },
  {
    canonical: "Letme",
    aliases: ["letme", "严君泽", "泽哥", "君泽"],
    canonicalTags: ["Letme"],
    titlePreferredName: "Letme",
    group: "core_anchor",
  },
  {
    canonical: "苏弟",
    aliases: ["苏弟", "苏哥", "苏神", "karsamzing"],
    canonicalTags: ["苏弟"],
    titlePreferredName: "苏弟",
    group: "core_anchor",
  },
  {
    canonical: "DANKING",
    aliases: ["danking", "dank1ng", "dangking", "蛋总", "蛋神"],
    canonicalTags: ["DANKING"],
    titlePreferredName: "DANKING",
    group: "core_anchor",
  },
  {
    canonical: "ZZR",
    aliases: ["zzr", "猪猪人"],
    canonicalTags: ["ZZR", "猪猪人"],
    titlePreferredName: "ZZR",
    group: "core_anchor",
  },
  {
    canonical: "Sask",
    aliases: ["sask"],
    canonicalTags: ["Sask"],
    titlePreferredName: "Sask",
    group: "core_anchor",
  },
  {
    canonical: "4AM小海",
    aliases: ["4am小海", "小海"],
    canonicalTags: ["4AM小海"],
    titlePreferredName: "小海",
    group: "core_anchor",
  },
  {
    canonical: "阿伟",
    aliases: ["阿伟", "avoidless"],
    canonicalTags: ["阿伟"],
    titlePreferredName: "阿伟",
    group: "core_anchor",
  },
  {
    canonical: "凯文",
    aliases: ["凯文", "凯文king"],
    canonicalTags: ["凯文"],
    titlePreferredName: "凯文",
    group: "core_anchor",
  },
  {
    canonical: "万坤",
    aliases: ["万坤", "mint万坤"],
    canonicalTags: ["万坤"],
    titlePreferredName: "万坤",
    group: "core_anchor",
  },
  {
    canonical: "克里斯",
    aliases: ["克里斯", "-chris克里斯", "chris克里斯"],
    canonicalTags: ["克里斯"],
    titlePreferredName: "克里斯",
    group: "core_anchor",
  },
  {
    canonical: "良子",
    aliases: ["良子"],
    canonicalTags: ["良子"],
    titlePreferredName: "良子",
    group: "female_streamer",
  },
  {
    canonical: "吴优",
    aliases: ["吴优"],
    canonicalTags: ["吴优"],
    titlePreferredName: "吴优",
    group: "female_streamer",
  },
  {
    canonical: "京京",
    aliases: ["京京"],
    canonicalTags: ["京京"],
    titlePreferredName: "京京",
    group: "female_streamer",
  },
  {
    canonical: "刘刘汪",
    aliases: ["刘刘汪", "llw"],
    canonicalTags: ["刘刘汪"],
    titlePreferredName: "刘刘汪",
    group: "female_streamer",
  },
  {
    canonical: "硕硕",
    aliases: ["硕硕"],
    canonicalTags: ["硕硕"],
    titlePreferredName: "硕硕",
    group: "female_streamer",
  },
  {
    canonical: "果子",
    aliases: ["果子", "果子zz1"],
    canonicalTags: ["果子"],
    titlePreferredName: "果子",
    group: "female_streamer",
  },
  {
    canonical: "顾顾",
    aliases: ["顾顾"],
    canonicalTags: ["顾顾"],
    titlePreferredName: "顾顾",
    group: "female_streamer",
  },
  {
    canonical: "樱子",
    aliases: ["樱子", "樱子eiko"],
    canonicalTags: ["樱子"],
    titlePreferredName: "樱子",
    group: "female_streamer",
  },
  {
    canonical: "月玥",
    aliases: ["月玥", "月月"],
    canonicalTags: ["月玥"],
    titlePreferredName: "月玥",
    group: "female_streamer",
  },
  {
    canonical: "一一",
    aliases: ["一一", "一神", "李子怡"],
    canonicalTags: ["一一"],
    titlePreferredName: "一一",
    group: "female_streamer",
  },
  {
    canonical: "小医仙",
    aliases: ["小医仙", "小小医仙"],
    canonicalTags: ["小医仙"],
    titlePreferredName: "小医仙",
    group: "female_streamer",
  },
  {
    canonical: "十一",
    aliases: ["十一"],
    canonicalTags: ["十一"],
    titlePreferredName: "十一",
    group: "female_streamer",
  },
  {
    canonical: "欧欧",
    aliases: ["欧欧"],
    canonicalTags: ["欧欧"],
    titlePreferredName: "欧欧",
    group: "female_streamer",
  },
  {
    canonical: "欣欣",
    aliases: ["欣欣", "欣欣子子"],
    canonicalTags: ["欣欣"],
    titlePreferredName: "欣欣",
    group: "female_streamer",
  },
  {
    canonical: "冷水鱼",
    aliases: ["冷水鱼"],
    canonicalTags: ["冷水鱼"],
    titlePreferredName: "冷水鱼",
    group: "female_streamer",
  },
  {
    canonical: "瑞秋儿",
    aliases: ["瑞秋儿", "瑞秋"],
    canonicalTags: ["瑞秋儿"],
    titlePreferredName: "瑞秋儿",
    group: "female_streamer",
  },
  {
    canonical: "小情",
    aliases: ["小情"],
    canonicalTags: ["小情"],
    titlePreferredName: "小情",
    group: "female_streamer",
  },
  {
    canonical: "小青团",
    aliases: ["小青团", "小青团-"],
    canonicalTags: ["小青团"],
    titlePreferredName: "小青团",
    group: "female_streamer",
  },
  {
    canonical: "鲤鱼炫",
    aliases: ["鲤鱼炫"],
    canonicalTags: ["鲤鱼炫"],
    titlePreferredName: "鲤鱼炫",
    group: "female_streamer",
  },
  {
    canonical: "鹌鹑蛋",
    aliases: ["鹌鹑蛋"],
    canonicalTags: ["鹌鹑蛋"],
    titlePreferredName: "鹌鹑蛋",
    group: "female_streamer",
  },
  {
    canonical: "仙人掌",
    aliases: ["仙人掌"],
    canonicalTags: ["仙人掌"],
    titlePreferredName: "仙人掌",
    group: "female_streamer",
  },
  {
    canonical: "柚柚",
    aliases: ["柚柚"],
    canonicalTags: ["柚柚"],
    titlePreferredName: "柚柚",
    group: "female_streamer",
  },
  {
    canonical: "小妍",
    aliases: ["小妍"],
    canonicalTags: ["小妍"],
    titlePreferredName: "小妍",
    group: "female_streamer",
  },
  {
    canonical: "锅盖",
    aliases: ["锅盖"],
    canonicalTags: ["锅盖"],
    titlePreferredName: "锅盖",
    group: "female_streamer",
  },
  {
    canonical: "双双",
    aliases: ["双双"],
    canonicalTags: ["双双"],
    titlePreferredName: "双双",
    group: "female_streamer",
  },
  {
    canonical: "悦桐",
    aliases: ["悦桐"],
    canonicalTags: ["悦桐"],
    titlePreferredName: "悦桐",
    group: "female_streamer",
  },
  {
    canonical: "毛毛",
    aliases: ["毛毛", "毛毛国王"],
    canonicalTags: ["毛毛"],
    titlePreferredName: "毛毛",
    group: "female_streamer",
  },
  {
    canonical: "闪闪",
    aliases: ["闪闪"],
    canonicalTags: ["闪闪"],
    titlePreferredName: "闪闪",
    group: "female_streamer",
  },
];

export const TAG_ALIAS_NORMALIZATION: Record<string, string[]> = {
  aj: ["AJ", "AmazingJ"],
  amazingj: ["AJ", "AmazingJ"],
  dangking: ["DANKING"],
  dank1ng: ["DANKING"],
  danking: ["DANKING"],
  蛋神: ["DANKING"],
  "小青团-": ["小青团"],
  "果子zz1": ["果子"],
  "mint万坤": ["万坤"],
  "樱子eiko": ["樱子"],
  "-chris克里斯": ["克里斯"],
  "chris克里斯": ["克里斯"],
  欣欣子子: ["欣欣"],
  小小医仙: ["小医仙"],
  李子怡: ["一一"],
  态神: ["姿态"],
  泰神: ["姿态"],
  勾哥: ["AJ", "AmazingJ"],
  苏哥: ["苏弟"],
  苏神: ["苏弟"],
  letme: ["Letme"],
  sask: ["Sask"],
  dlss5: ["DLSS5"],
  lol: ["LOL", "英雄联盟"],
  香港旅游: ["香港", "户外"],
  户外骑行: ["户外"],
  街头直播: ["户外", "直播"],
};

export const GENERIC_AI_TAGS = new Set<string>([
  "直播切片",
  "游戏切片",
  "团播整活",
  "弹幕整活",
  "弹幕反杀",
  "弹幕互动",
  "弹幕互怼",
  "弹幕拆台",
  "弹幕质疑",
  "弹幕拱火",
  "粉丝互动",
  "主播互动",
  "直播互动",
  "直播日常",
  "直播聊天",
  "直播整活",
  "线下互动",
  "海边夜聊",
  "主播近况",
  "工作生活",
  "抽象整梗",
  "直播名场面",
  "吃瓜闲聊",
  "情感锐评",
  "团播聊天",
  "直播回忆",
  "恋爱旧账",
  "家庭话题",
  "家长干涉",
  "尖勾游戏",
]);

export const SCENE_RULES: SceneRule[] = [
  {
    key: "cross_domain_tech_or_esports",
    label: "跨界科技/热门游戏/赛事对线复盘",
    keywords: [
      "5090",
      "dlss5",
      "显卡",
      "燕云十六声",
      "黑神话",
      "瓦罗兰特",
      "我的世界",
      "解说杯",
      "复盘",
      "玛尔扎哈",
      "sask",
      "年度团队赛",
      "solo",
      "甩锅",
      "管泽元",
      "ming",
    ],
    priority: 1,
  },
  {
    key: "outdoor_conflict_or_lifestyle",
    label: "户外冲突/看房/偶遇/家庭与现实强反差",
    keywords: [
      "香港",
      "看房",
      "买房",
      "打车",
      "司机",
      "吵架",
      "户外",
      "街边",
      "偶遇",
      "查岗",
      "亲姐",
      "姐姐",
      "爸妈",
      "妈妈",
      "家长",
      "哥哥",
      "生理性厌恶",
      "三轮",
      "太平山",
      "相亲",
      "别墅",
      "出境",
      "酒店",
      "求婚",
      "保时捷",
      "酒精湿巾",
      "巴掌",
      "女朋友",
    ],
    priority: 2,
  },
  {
    key: "guild_gossip_and_rankings",
    label: "公会八卦/流水榜单/团播名单/谈心爆料",
    keywords: [
      "名单",
      "流水",
      "排名",
      "主播群",
      "公会",
      "回扣",
      "发工资",
      "请假",
      "团播",
      "谈心",
      "退群",
      "后台",
      "亏",
      "新电脑",
      "广州",
      "筛选",
      "分手",
      "集梦",
      "牛牛传媒",
      "大湾区",
      "落榜",
      "落选",
    ],
    priority: 3,
  },
  {
    key: "multi_person_interaction",
    label: "多人连麦/查房/双视角/打电话互动",
    keywords: [
      "连麦",
      "pk",
      "查房",
      "打电话",
      "电话",
      "双视角",
      "上麦",
      "换装",
      "霸凌",
      "破防",
      "处刑",
      "怒怼",
      "爆了",
    ],
    priority: 4,
  },
  {
    key: "solo_chat_or_filler",
    label: "单人室内闲聊/日常碎碎念",
    keywords: [],
    priority: 99,
  },
];

export const BILI_TID_DESCRIPTIONS: Record<number, string> = {
  21: "生活 / 日常（B站泛直播切片与娱乐日常绝对主力池，99.3% 前辈选择且自账号内部实证领先）",
  138: "生活 / 搞笑（强审搞笑垂类池，非纯短剧/强梗易被限流，自账号中位播放落后 tid=21 达 45%）",
  171: "游戏 / 电子竞技（硬核纯对局垂类池，直播口播/八卦切片在自账号仅 215 中位播，前辈 0 条采用）",
  254: "生活 / 亲子（前辈误投该分区后播放中位数暴跌 76%）",
};

export function isBgmAutoTag(tag: string): boolean {
  return BGM_AUTO_TAG_REGEX.test(tag.trim());
}

export function extractEntities(title: string, tags: string[] = []): string[] {
  const haystack = `${title} ${tags.join(" ")}`.toLowerCase();
  const matched: string[] = [];
  for (const rule of ENTITY_RULES) {
    const hit = rule.aliases.some((alias) => {
      const lower = alias.toLowerCase();
      if (/^[a-z0-9]+$/i.test(lower)) {
        const boundary = new RegExp(`(^|[^a-z0-9])${lower}([^a-z0-9]|$)`, "i");
        return boundary.test(haystack);
      }
      return haystack.includes(lower);
    });
    if (hit) {
      matched.push(rule.canonical);
    }
  }
  return matched;
}

export function classifyScene(title: string, tags: string[]): { key: string; label: string } {
  const titleLower = title.toLowerCase();

  for (const rule of SCENE_RULES) {
    if (rule.keywords.length === 0) continue;
    if (rule.key === "multi_person_interaction") continue;
    if (rule.keywords.some((kw) => titleLower.includes(kw.toLowerCase()))) {
      return { key: rule.key, label: rule.label };
    }
  }

  const interactionRule = SCENE_RULES.find((r) => r.key === "multi_person_interaction");
  if (
    interactionRule &&
    interactionRule.keywords.some((kw) => titleLower.includes(kw.toLowerCase()))
  ) {
    return { key: interactionRule.key, label: interactionRule.label };
  }

  const tagsLower = tags.join(" ").toLowerCase();
  for (const rule of SCENE_RULES) {
    if (rule.keywords.length === 0) continue;
    if (rule.keywords.some((kw) => tagsLower.includes(kw.toLowerCase()))) {
      return { key: rule.key, label: rule.label };
    }
  }

  const fallback = SCENE_RULES[SCENE_RULES.length - 1];
  return { key: fallback.key, label: fallback.label };
}

export function isLiveSlicingVideo(title: string, tags: string[]): boolean {
  if (/我开发了一个.*网站/.test(title)) return false;
  if (extractEntities(title, tags).length > 0) return true;
  const text = `${title} ${tags.join(" ")}`;
  return /(尖勾|能心|团播|直播切片|弹幕|连麦|牛牛传媒|集梦|解说杯|虎牙)/.test(text);
}
