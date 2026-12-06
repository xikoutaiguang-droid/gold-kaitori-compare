import { filterByRegion, getCompanies } from "@/lib/companies";
import type { Company, Purity, Region } from "@/lib/types";

/**
 * 地域ページの「この地域で、店を選ぶとどれだけ違うか」。
 *
 * 地域ページは導入文と絞り込んだ表だけで、表を読み解く材料が無かった。
 * 「金 買取 価格 京都」のような検索で来た人が知りたいのは、その地域で
 * 売れる店の中で、どこで売るかによって金額がどれだけ動くかである。
 * 数字は本文に書かず、毎ビルド各社の公表価格から測り直す。
 *
 * 対象は getCompanies() の値(鮮度判定で外れた社は prices が空なので自然に外れる)を
 * filterByRegion で絞ったもの。表(CompanyTable)の地域絞り込みと同じ規則にそろえている。
 */

export const REGION_SPREAD_PURITIES: Purity[] = ["k24", "k18", "k10", "pt900"];

/** 何gの品で差を言い換えるか。指輪・ネックレスでよくある重さ */
export const REGION_SPREAD_GRAMS = 10;

export interface RegionSpreadRow {
  purity: Purity;
  count: number;
  high: { name: string; price: number };
  median: number;
  low: { name: string; price: number };
  /** 最高と最安の差(円/g) */
  range: number;
  /** 中央値の店と最高値の店の差(円/g) */
  upside: number;
}

/** 「全国」ではなくこの地域を名指しで対応地域にしている社の、地域内での順位 */
export interface RegionalShopRow {
  id: string;
  name: string;
  /** 純度ごとの公表価格と、この地域で売れる店の中での順位(同値は上の順位にそろえる) */
  cells: Partial<Record<Purity, { price: number; rank: number; count: number }>>;
}

export interface RegionSpread {
  rows: RegionSpreadRow[];
  regionalShops: RegionalShopRow[];
  /** 並べた価格の公表日の範囲 */
  dateFrom: string | null;
  dateTo: string | null;
  /** 対応地域を各社の公式サイトで確認した日の範囲(handCheckedAt.regions) */
  regionsCheckedFrom: string | null;
  regionsCheckedTo: string | null;
}

function priced(companies: Company[], purity: Purity) {
  return companies
    .map((c) => ({ name: c.name, price: c.priceData.prices[purity] }))
    .filter((r): r is { name: string; price: number } => r.price !== undefined)
    .sort((a, b) => b.price - a.price);
}

export function measureRegionSpread(region: Region): RegionSpread {
  const inRegion = filterByRegion(getCompanies(), region);

  const rows: RegionSpreadRow[] = [];
  for (const purity of REGION_SPREAD_PURITIES) {
    const list = priced(inRegion, purity);
    // 3社未満では「店を選ぶと」という話にならない
    if (list.length < 3) continue;
    const n = list.length;
    const median =
      n % 2 === 1 ? list[(n - 1) / 2].price : Math.round((list[n / 2 - 1].price + list[n / 2].price) / 2);
    rows.push({
      purity,
      count: n,
      high: list[0],
      median,
      low: list[n - 1],
      range: list[0].price - list[n - 1].price,
      upside: list[0].price - median,
    });
  }

  const lists = new Map(REGION_SPREAD_PURITIES.map((p) => [p, priced(inRegion, p)]));
  const regionalShops: RegionalShopRow[] = inRegion
    .filter((c) => !c.regions.includes("全国") && c.regions.includes(region))
    .map((c) => {
      const cells: RegionalShopRow["cells"] = {};
      for (const p of REGION_SPREAD_PURITIES) {
        const price = c.priceData.prices[p];
        const list = lists.get(p) ?? [];
        if (price === undefined || list.length < 3) continue;
        cells[p] = { price, rank: list.filter((r) => r.price > price).length + 1, count: list.length };
      }
      return { id: c.id, name: c.name, cells };
    })
    .filter((r) => Object.keys(r.cells).length > 0)
    // K18の順位で並べる(K18が無い社は後ろ)。価格だけで決め、提携の有無は見ない
    .sort((a, b) => (a.cells.k18?.rank ?? 999) - (b.cells.k18?.rank ?? 999));

  const pricedCompanies = inRegion.filter((c) => Object.keys(c.priceData.prices).length > 0);

  const dates = pricedCompanies
    .map((c) => c.priceData.updatedAt)
    .filter((d): d is string => Boolean(d))
    .sort();
  const checked = pricedCompanies
    // handCheckedAt は data/companies.json にあり、scripts/check-hand-data.mjs が点検している(型には載せていない)
    .map((c) => (c as Company & { handCheckedAt?: { regions?: string } }).handCheckedAt?.regions)
    .filter((d): d is string => Boolean(d))
    .sort();

  return {
    rows,
    regionalShops,
    dateFrom: dates[0] ?? null,
    dateTo: dates[dates.length - 1] ?? null,
    regionsCheckedFrom: checked[0] ?? null,
    regionsCheckedTo: checked[checked.length - 1] ?? null,
  };
}
