import { getCompanies } from "@/lib/companies";
import rawCompanies from "@/data/companies.json";
import { getAffiliateLinks, hasAffiliateLink } from "@/lib/outboundLink";
import type { Company, Purity } from "@/lib/types";

/**
 * 各社が公式サイトで案内している買取方法。
 *
 * 近くに店舗が無い人には、単価の順位だけでは足りない。「家まで来てくれるのか」
 * 「送れるのか」が分からないと、1位の店に売れるのかどうかも判断できない。
 * /nearby は半径30km以内に店舗が無いと「見つかりませんでした」で終わっていて、
 * その人が次に何をすればいいのかを何も示していなかった。ここはそのための材料。
 *
 * 記録の決まり:
 * ・公式サイトを読んで確認できたものだけを書く。他社の比較サイトは根拠にしない
 * ・確認できなかった方法は、欄を作らない。「非対応」とは書かない。
 *   当サイトが見たページに書かれていなかっただけで、別のページにある可能性は残る
 * ・読んだ日を残す。店の案内は書き換えられる
 * ・出張の対応エリアは、公式が全国と書いている社だけ「全国」と書く。
 *   書いていない社は空にする(全国だと決めつけない)
 */
export interface ServiceEvidence {
  /** 公式サイトの記載そのまま。ナビゲーションの項目名しか確認できなかった場合は省く */
  quote?: string;
}

export interface VisitEvidence extends ServiceEvidence {
  /** 公式が明記している対応エリア。書いていなければ省く */
  area?: string;
}

export interface ServiceRecord {
  companyId: string;
  /** 上の記載を読んだページ */
  sourceUrl: string;
  checkedAt: string;
  /** 持ち込み */
  storefront?: ServiceEvidence;
  /** 自宅まで来る */
  visit?: VisitEvidence;
  /** 送る */
  shipping?: ServiceEvidence;
}

/**
 * 2026-09-25〜26に各社の公式サイトを読んで確認したもの。その時点の掲載25社すべてを見ている。
 * あとから掲載を始めた社は、末尾に確認日つきで足していく。
 * 一部の社は方法の案内がナビゲーションの項目名だけで、説明文を引用できなかった。
 * その場合は quote を付けずに、確認したページのURLだけを残している。
 */
export const SERVICE_RECORDS: ServiceRecord[] = [
  {
    companyId: "otakaraya",
    sourceUrl: "https://www.otakaraya.jp/",
    checkedAt: "2026-09-25",
    storefront: { quote: "お近くの店舗を探す" },
    visit: { quote: "プロの査定員がご自宅までお伺いいたします。" },
  },
  {
    companyId: "nanboya",
    sourceUrl: "https://nanboya.com/",
    checkedAt: "2026-09-25",
    storefront: { quote: "全国140店舗以上！" },
    visit: { quote: "最短当日訪問！玄関先で大量査定も承ります" },
    shipping: { quote: "梱包材・査定・キャンセルすべて無料です" },
  },
  {
    companyId: "komehyo",
    sourceUrl: "https://komehyo.jp/kaitori/gold/souba/",
    checkedAt: "2026-09-25",
    storefront: { quote: "1分で予約完了来店予約" },
    visit: { quote: "品物が多い方に出張買取" },
    shipping: { quote: "お時間がない方に宅配買取" },
  },
  {
    companyId: "kaitori-daikichi",
    sourceUrl: "https://www.kaitori-daikichi.jp/",
    checkedAt: "2026-09-25",
    storefront: {},
    visit: { quote: "査定無料 / 出張費無料 / 日本全国OK", area: "全国" },
  },
  {
    companyId: "e-daikoku",
    sourceUrl: "https://kaitori.e-daikoku.com/",
    checkedAt: "2026-09-25",
    storefront: { quote: "来店買取予約" },
    visit: { quote: "自宅へ査定員がお伺い出張買取" },
    shipping: {
      quote: "宅配キット・往復送料・査定料・振込手数料・キャンセル料すべて0円",
    },
  },
  {
    companyId: "jewel-cafe",
    sourceUrl: "https://www.jewel-cafe.jp/",
    checkedAt: "2026-09-25",
    storefront: {},
    visit: { quote: "ご自宅でらくらく出張買取" },
    shipping: { quote: "詰めて送るだけ！宅配買取" },
  },
  {
    companyId: "kaitori-elite",
    sourceUrl: "https://kaitori-off.net/",
    checkedAt: "2026-09-25",
    storefront: {},
    shipping: {},
  },
  {
    companyId: "kingram",
    sourceUrl: "https://kingram.jp/",
    checkedAt: "2026-09-25",
    storefront: {},
    visit: {
      quote: "お近くの店舗からご自宅にお伺い！家にいながら査定を受けられます。",
    },
    shipping: {
      quote: "宅配便にてお品物をお送りいただければ査定金額をお伝えいたします。",
    },
  },
  {
    companyId: "best-life",
    sourceUrl: "https://e-kaitori.jp/",
    checkedAt: "2026-09-25",
    storefront: {},
    visit: { quote: "出張による買取" },
    shipping: { quote: "宅配による買取" },
  },
  {
    companyId: "brand-revalue",
    sourceUrl: "https://brandrevalue.com/",
    checkedAt: "2026-09-25",
    storefront: { quote: "その場で査定、即現金払いが可能 店頭買取" },
    visit: {
      quote: "家で待つだけでらくらく高価買取 出張買取 日本全国対応！大量売却も大歓迎",
      area: "全国",
    },
    shipping: {
      quote: "品物を送るだけでかんたん高価買取 宅配買取 高額品も配送保険付きで安心",
    },
  },
  {
    companyId: "gem-sigma",
    sourceUrl: "https://gem-sigma.com/",
    checkedAt: "2026-09-25",
    storefront: {
      quote: "店頭買取は、プライバシーに配慮した個室査定ブースをご用意",
    },
    visit: { quote: "出張・宅配買取は全国どこでも対応可能です", area: "全国" },
    shipping: { quote: "出張・宅配買取は全国どこでも対応可能です" },
  },
  {
    companyId: "galleryrare",
    sourceUrl: "https://galleryrare.jp/",
    checkedAt: "2026-09-25",
    storefront: {
      quote: "常駐のバイヤーがその場ですぐ査定、すぐ買取・お支払。",
    },
    shipping: {
      quote: "近くに店舗がない方におすすめです。ネットからのお申込みで宅配買取に必要なキットを無料送付。",
    },
  },
  {
    companyId: "manekiya",
    sourceUrl: "https://manekiya.com/",
    checkedAt: "2026-09-25",
    storefront: {},
    visit: {},
    shipping: {},
  },
  {
    companyId: "takayama78",
    sourceUrl: "https://takayama78.co.jp/",
    checkedAt: "2026-09-25",
    storefront: { quote: "買取には店舗買取と出張買取の２種類があります。" },
    visit: { quote: "買取には店舗買取と出張買取の２種類があります。" },
  },
  {
    companyId: "goldmrs",
    sourceUrl: "https://goldmrs.jp/",
    checkedAt: "2026-09-25",
    storefront: {
      quote: "直接お品物を店頭にご持参頂ければ、その場で査定額をご提示致します。",
    },
    visit: {},
    shipping: {
      quote: "当社でお買取り対象の取扱商品すべて、宅配・郵送でもお取り扱いしております。",
    },
  },
  {
    companyId: "nexus13",
    sourceUrl: "https://www.nexus13.co.jp/",
    checkedAt: "2026-10-03",
    storefront: {
      // 原文は『』。当サイトは「要約ではなく原文のまま」と書いているので、
      // 括弧の種類も原文に合わせる(2026-10-04に照合して気づいた)。
      quote: "『その場で査定・その場で現金お支払い』の店頭買取を是非ご利用ください。",
    },
    shipping: {},
  },
  {
    companyId: "ginzaya",
    sourceUrl: "https://ginzaya.co.jp/",
    checkedAt: "2026-09-25",
    storefront: { quote: "お店ですぐにお支払い 店頭買取" },
    visit: { quote: "ご自宅まで買取にお伺いします 出張買取" },
  },
  {
    companyId: "okuraya",
    sourceUrl: "https://okuraya.jp/",
    checkedAt: "2026-09-25",
    // 店頭「5分～10分程度で…」と出張「お客様のご自宅に伺って買取いたします。」の2つの引用は、
    // 2026-12-30の照合でこのページに見つからず外した。方法の記録は checkedAt に読んだときのもの。
    // いまも出張に来るかは確かめられていないので、公式サイトを開ける環境で読み直すこと。
    storefront: {},
    visit: {},
  },
  {
    companyId: "brandoff",
    sourceUrl: "https://kaitori.brandoff.co.jp/",
    // 出張の説明文が書き換わっていた(2026-10-04に照合)。
    // 店頭と宅配の文はそのまま残っている。
    checkedAt: "2026-10-04",
    storefront: { quote: "お近くの店舗に持ち込むだけ" },
    visit: { quote: "お品物が多い時などに便利です" },
    shipping: { quote: "ご自宅から箱に詰めて送るだけ" },
  },
  {
    companyId: "fukuchan",
    sourceUrl: "https://fuku-chan.info/gold/",
    checkedAt: "2026-09-25",
    storefront: {},
    visit: { quote: "1点からでもお伺いします！手数料は全て無料" },
    shipping: { quote: "詰めて送るだけ！宅配キットも福ちゃんがご用意します" },
  },
  {
    companyId: "shichifuku",
    sourceUrl: "https://shichifuku-kaitori.com/",
    checkedAt: "2026-09-25",
    visit: { quote: "完全無料の出張買取で不用品を現金に！", area: "東京23区" },
  },
  {
    companyId: "urucoco",
    sourceUrl: "https://ultra-b.jp/",
    checkedAt: "2026-09-25",
    storefront: {},
    visit: { quote: "全国出張買取対応", area: "全国" },
    shipping: { quote: "品物送るだけ!高額品も配送保険付きで安心！" },
  },
  {
    companyId: "rodeodrive",
    sourceUrl: "https://kaitori.rodeodrive.co.jp/gold/",
    checkedAt: "2026-09-25",
    storefront: {},
    visit: { quote: "手間なく安全に売りたい方へ" },
    shipping: { quote: "ご自宅にいながら品物を売りたい方へ" },
  },
  {
    companyId: "refasta",
    sourceUrl: "https://kinkaimasu.jp/",
    checkedAt: "2026-09-25",
    storefront: {},
    visit: {},
    shipping: { quote: "選べる2つの無料宅配買取" },
  },
  {
    companyId: "netoff",
    sourceUrl: "https://www.netoff.co.jp/brand/jewelry/gold/",
    checkedAt: "2026-09-25",
    shipping: {
      quote: "希望日時に、ご自宅へ宅配業者が無料で集荷に伺います。コンビニへの持込もOK！",
    },
  },
  // ここから下は2026-10-14に掲載を始めた3社。同じ日に各社の公式サイトを読んだ。
  //
  // この表に無い社は、買取方法の一覧(/nearby・/compare・トップなど)から丸ごと
  // 外れる。価格だけ入れても「店舗に行かずに売れる社」には出てこないので、
  // 社を足したらここも足すこと。3社とも、載せた時点では出ていなかった。
  {
    companyId: "goldplaza",
    sourceUrl: "https://goldplaza.jp/gold",
    checkedAt: "2026-10-14",
    storefront: { quote: "店舗で「査定・買取」" },
    // 出張買取の案内は見つからなかったので欄を作らない。「非対応」とは書かない。
    shipping: { quote: "ご自宅にいながら簡単「査定・買取」" },
  },
  {
    companyId: "brandcom",
    sourceUrl: "https://brandcom.co.jp/",
    checkedAt: "2026-10-14",
    storefront: { quote: "査定額にご満足頂きましたらその場で現金化致します！" },
    shipping: { quote: "発送に必要なキットなど無料でご利用いただけます。" },
  },
  {
    // 福岡・熊本の質屋チェーン。出張買取の案内は見つからなかったので欄を作らない。
    companyId: "takayama-kk",
    sourceUrl: "https://takayama78.jp/buys",
    checkedAt: "2026-10-14",
    storefront: { quote: "お店で直接買取査定 (福岡・熊本)" },
    shipping: { quote: "宅配キット 店舗に行けない忙しい あなたのために" },
  },
  {
    companyId: "sanoya",
    sourceUrl: "https://www.sanoya.co.jp/gold/",
    checkedAt: "2026-10-14",
    storefront: {
      quote: "お客様に「さのや」へご来店して頂き、目の前で査定をさせて頂きます。",
    },
    // 出張の対応エリアは書かれていないので area を付けない。
    // 宅配は「全国完全無料」と明記しているが、area は出張の欄にしかないので入れない。
    visit: {
      quote: "お客様のご自宅まで「さのや」買取専門スタッフがお伺いし、買取させて頂きます。",
    },
    shipping: {
      quote: "送料無料の宅配キットにお品物を入れ返送していただき、到着次第査定させて頂きます。",
    },
  },
];

export type ServiceId = "storefront" | "visit" | "shipping";

export const SERVICE_LABEL: Record<ServiceId, string> = {
  storefront: "店頭",
  visit: "出張",
  shipping: "宅配",
};

export function serviceRecord(companyId: string): ServiceRecord | undefined {
  return SERVICE_RECORDS.find((r) => r.companyId === companyId);
}

export interface RemoteOption {
  id: string;
  name: string;
  /** 指定純度の公表単価。公表していない、または古くて使えない場合は null */
  price: number | null;
  /** price が null の理由。公表していないのと、取れた値が古いのと、店のページの日付が古いのとは別のこと */
  priceNote: "unpublished" | "stale" | "oldDate" | null;
  /** price の公表日(YYYY-MM-DD)。checkedAt(方法を確認した日)とは別の日付 */
  priceDate: string | null;
  visit?: VisitEvidence;
  shipping?: ServiceEvidence;
  sourceUrl: string;
  /** 出張・宅配の対応と引用を、公式サイトで読んだ日。価格の日付ではない */
  checkedAt: string;
  /** この状況(近くに店舗が無い)で押すべきリンク */
  ctaUrl: string;
  ctaLabel: string;
  /** そのリンクが申し込む方法。どちらとも言えない場合は null */
  ctaService: ServiceId | null;
  isAffiliate: boolean;
  /** 実店舗を持たない、または店舗が少なく出張・宅配が主軸である社 */
  storeCount: number | null;
}

/**
 * 指定した方法に対応している社を、公表単価の高い順に返す。
 *
 * 並べる根拠は単価だけで、報酬の有無は順番に入れない。
 * 単価を公表していない社は最後に置く。0円とみなして最下位にするのとは違い、
 * 「分からないから順位に入れられない」ことを表示側で書けるようにする。
 *
 * @param services 受け付ける方法。先に書いたものから順にリンクを探す
 */
export function buyersFor(services: ServiceId[], purity: Purity = "k24"): RemoteOption[] {
  const live = getCompanies();
  const all = rawCompanies as Company[];

  const rows: RemoteOption[] = SERVICE_RECORDS.flatMap((rec) => {
    if (!services.some((sv) => rec[sv])) return [];
    const base = all.find((c) => c.id === rec.companyId);
    if (!base) return [];
    const current = live.find((c) => c.id === rec.companyId);
    const price = current?.priceData.prices[purity] ?? null;

    const row: RemoteOption = {
      id: base.id,
      name: base.name,
      price,
      priceNote: price !== null ? null : current?.priceData.oldDateOnPage ? "oldDate" : current?.priceData.staleDays ? "stale" : "unpublished",
      priceDate: price !== null ? (current?.priceData.updatedAt ?? null) : null,
      visit: rec.visit,
      shipping: rec.shipping,
      sourceUrl: rec.sourceUrl,
      checkedAt: rec.checkedAt,
      storeCount: base.storeCount,
      isAffiliate: hasAffiliateLink(base),
      ...remoteCta(base, rec, services),
    };
    return [row];
  });

  return rows.sort((a, b) => {
    if (a.price === null && b.price === null) return 0;
    if (a.price === null) return 1;
    if (b.price === null) return -1;
    return b.price - a.price;
  });
}

/** 店舗に行かなくても売れる社(出張または宅配)。/nearby で店舗が見つからなかった人向け */
export function remoteBuyers(purity: Purity = "k24"): RemoteOption[] {
  return buyersFor(["shipping", "visit"], purity);
}

/** 宅配買取に対応していると確認できた社 */
export function shippingBuyers(purity: Purity = "k24"): RemoteOption[] {
  return buyersFor(["shipping"], purity);
}

/** 出張買取に対応していると確認できた社 */
export function visitBuyers(purity: Purity = "k24"): RemoteOption[] {
  return buyersFor(["visit"], purity);
}

/** 方法ごとの対応社数。記事の本文に数を書くため */
export function serviceCounts(): Record<ServiceId, number> {
  return {
    storefront: SERVICE_RECORDS.filter((r) => r.storefront).length,
    visit: SERVICE_RECORDS.filter((r) => r.visit).length,
    shipping: SERVICE_RECORDS.filter((r) => r.shipping).length,
  };
}

/** その方法でしか売れない社(他の方法を確認できていない社) */
export function onlyVia(service: ServiceId): string[] {
  const others = (["storefront", "visit", "shipping"] as ServiceId[]).filter((s) => s !== service);
  return SERVICE_RECORDS.filter((r) => r[service] && others.every((s) => !r[s])).map((r) => r.companyId);
}

/**
 * その場面で押すべきリンクを選ぶ。
 *
 * 代表リンクをそのまま使うと行き先がずれる。コメ兵の代表リンクは「店頭買取予約」で、
 * 店舗が近くに無いと分かった直後の人に来店予約を出すことになる。
 * だから、その場面で扱っている方法(services の順)に対応するリンクを先に探す。
 */
const CTA_KEYWORD: Record<ServiceId, string> = {
  storefront: "店頭",
  visit: "出張",
  shipping: "宅配",
};

const CTA_LABEL: Record<ServiceId, string> = {
  storefront: "来店予約をする",
  visit: "出張買取を申し込む",
  shipping: "宅配買取を申し込む",
};

function remoteCta(
  company: Company,
  rec: ServiceRecord,
  services: ServiceId[],
): { ctaUrl: string; ctaLabel: string; ctaService: ServiceId | null } {
  const links = getAffiliateLinks(company);
  const wanted = services
    .filter((sv) => rec[sv])
    .map((sv) => ({ service: sv, keyword: CTA_KEYWORD[sv], label: CTA_LABEL[sv] }));

  for (const w of wanted) {
    const hit = links.find((l) => l.label.includes(w.keyword));
    if (hit) return { ctaUrl: hit.url, ctaLabel: w.label, ctaService: w.service };
  }
  // 方法別のリンクが無い社。リンク自体があるならそれを使い、無ければ公式サイトへ送る。
  // 「公式サイトで」と書いておいて広告リンクを踏ませない。
  const fallback = links.find((l) => l.primary) ?? links[0];
  if (fallback) return { ctaUrl: fallback.url, ctaLabel: fallback.label, ctaService: null };
  return {
    ctaUrl: company.officialUrl,
    ctaLabel: "公式サイトで買取方法を見る",
    ctaService: null,
  };
}
