/**
 * 単価の日付を店のページから読み取れていない社。
 *
 * scripts/scrape/sources の該当スクリプトは updatedAt に取得日(todayJst)を入れている。
 * 値が何日も変わっていなくても日付だけ毎日進むので、「公表日」「更新日」と書くと事実と違う。
 * 2026年12月31日、ベストライフの24金は12月25日の日付のキングラムと同じ19,926円なのに
 * 「更新日: 2026-12-31」と出ていた。
 *
 * スクリプトが日付を読むようになった社は、ここから外す。
 * (画面側の部品からも読むので、社別の履歴など重いデータはここで読み込まない)
 */
export const UNDATED_PRICE_IDS: readonly string[] = ["kaitori-elite", "best-life", "brand-revalue"];

export function isUndatedPrice(companyId: string): boolean {
  return UNDATED_PRICE_IDS.includes(companyId);
}
