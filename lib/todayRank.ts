import { formatPriceDay } from "@/lib/companies";
import type { Company, Purity } from "@/lib/types";

/**
 * ある社の今日の公表価格が、同じ純度を公表している掲載社の中で何位か。
 * 同じ値の社がいれば上の順位に揃える(高い社の数+1)。
 * 比較から外れている社(取得が止まっている社など)は getCompanies() の時点で入っていないので、null になる。
 */
export function todayRank(companies: Company[], id: string, purity: Purity) {
  const priced = companies.filter((c) => c.priceData.prices[purity] !== undefined);
  const self = priced.find((c) => c.id === id);
  const price = self?.priceData.prices[purity];
  if (!self || price === undefined) return null;
  const top = Math.max(...priced.map((c) => c.priceData.prices[purity] ?? 0));
  return {
    price,
    rank: priced.filter((c) => (c.priceData.prices[purity] ?? 0) > price).length + 1,
    total: priced.length,
    belowTop: top - price,
    date: formatPriceDay(self.priceData.updatedAt),
  };
}
