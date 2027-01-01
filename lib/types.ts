export type Purity =
  | "k24"
  | "k22"
  | "k21_6"
  | "k20"
  | "k18"
  | "k14"
  | "k10"
  | "k9"
  | "pt1000"
  | "pt950"
  | "pt900"
  | "pt850"
  | "ag";

export const PURITY_LABELS: Record<Purity, string> = {
  k24: "K24(純金)",
  k22: "K22",
  k21_6: "K21.6",
  k20: "K20",
  k18: "K18",
  k14: "K14",
  k10: "K10",
  k9: "K9",
  pt1000: "Pt1000",
  pt950: "Pt950",
  pt900: "Pt900",
  pt850: "Pt850",
  ag: "シルバー",
};

export const GOLD_PURITIES: Purity[] = ["k24", "k22", "k21_6", "k20", "k18", "k14", "k10", "k9"];
export const PLATINUM_PURITIES: Purity[] = ["pt1000", "pt950", "pt900", "pt850"];
export const SILVER_PURITIES: Purity[] = ["ag"];

export type Region =
  | "全国"
  | "北海道"
  | "東北"
  | "関東"
  | "中部"
  | "東海"
  | "近畿"
  | "中国"
  | "四国"
  | "九州・沖縄";

export type Tier = "major" | "midsize" | "boutique";

export interface PriceSet {
  /** 円/g、未取得の純度はキー自体を省略 */
  prices: Partial<Record<Purity, number>>;
  /** 価格の更新日(YYYY-MM-DD)。各社の公表日、または取得日。取得できていない場合はnull */
  updatedAt: string | null;
  /**
   * 当サイトが実際に取得した日時(ISO)。1日に複数回価格を動かす店があるため、
   * 日付だけでは朝の値か午後の値かが分からない。それを示すために持つ。
   */
  fetchedAt?: string;
  /**
   * 公表価格が古すぎて同日比較に使えないと判断された場合の経過日数。
   * getCompanies() が付ける派生値で、元データには入っていない。
   * これが付いている社は prices が空になり、順位・中央値の計算から外れる。
   */
  staleDays?: number;
  /**
   * 公表日は新しくても、当サイトがその社のページを何日も読めておらず、
   * その間に金相場が大きく動いたために比較から外した場合の内訳。getCompanies() が付ける。
   */
  unconfirmed?: { days: number; marketMovePct: number };
  /**
   * staleDays が付いた社のうち、当サイトは最近もページを読めていて、そこに出ている単価の
   * 日付のほうが古い場合に true。「取得できていない」と書くと事実と違うので分ける。
   * getCompanies() が付ける。
   */
  oldDateOnPage?: boolean;
}

export interface Company {
  id: string;
  name: string;
  officialUrl: string;
  /**
   * アフィリエイトプログラム経由の追跡リンク。承認済みでこれが設定されている場合、
   * 公式サイトへの遷移リンクとして officialUrl の代わりに使う。
   * 同じ会社で複数の申込み導線(宅配買取/店頭予約 等)がある場合は複数件入れられる。
   */
  /**
   * 申し込み導線。primary が付いた1件を、リンクを1つしか置けない場所の代表として使う。
   * 印が無ければ先頭を代表にする。
   */
  affiliateLinks?: { label: string; url: string; primary?: boolean }[];
  priceSourceUrl: string;
  tier: Tier;
  storeCount: number | null;
  regions: Region[];
  /** 1-5。店舗数・上場有無・資本提携・運営年数など公開情報からの目安。安全性を保証するものではない */
  trustScore: number;
  trustNotes: string;
  /**
   * 名前が紛らわしい別会社の掲載ID。
   *
   * 福岡には「高山質店」が2つある(筑紫野市の有限会社と、福岡市の株式会社タカヤマ)。
   * 検索から来た人は、自分がどちらを見ているのか分からないまま単価を読む。
   * 名前を変えるだけでは、間違ったほうに着いた人がもう一方へ行けない。
   */
  confusableWith?: string;
  priceData: PriceSet;
  scrapeMethod: "html" | "json" | "js-embed" | "manual" | "pending";
  notes?: string;
  /** 掲載価格と実際の店舗査定額が乖離しうる事情がある場合の注釈(フランチャイズ加盟店ごとの独自相場など)。UIに表示する。 */
  /** 価格の前提に関する要点。1行で読めること */
  priceCaveat?: string;
  /** その根拠。折りたたんで置き、読みたい人だけ開く */
  priceCaveatDetail?: string;
  /** Google Places APIでサンプリングした店舗の口コミ集計値。全店舗の完全集計ではないので参考値として扱うこと。 */
  googleReview?: {
    avgRating: number;
    /** サンプリングした店舗のレビュー件数合計(平均を出す際の重み付けに使用) */
    totalReviewCount: number;
    /** サンプリングした店舗数 */
    sampleSize: number;
    sampledAt: string;
    /** サンプリングした店舗名の一覧(透明性のため保持) */
    sampledStores: string[];
    /** サンプルの信頼度に関する注記(名称不一致など、確認が必要な事情がある場合) */
    note?: string;
  };
}
