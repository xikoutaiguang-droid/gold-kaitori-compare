import { getCompanies } from "@/lib/companies";
import { FEE_DEDUCTIONS } from "@/lib/feeDeductions";
import { MATRIX_PURITIES } from "@/lib/purityRankMatrix";
import type { Purity } from "@/lib/types";

/**
 * 遺品整理・生前整理で出てくる貴金属は、たいてい純度が混ざっている
 * (18金のネックレス、プラチナの指輪、24金の小さな記念品、など)。
 * 純度ごとに1位の店は違うので(比較ページの純度別の順位表)、
 * 「全部を1社にまとめて出すと、純度ごとに1位の店へ分けた場合よりどれだけ下がるか」が問いになる。
 *
 * 品物の内訳(何gずつか)は人によって違い、こちらで決められない。そこで内訳に依存しない数字を出す:
 * ある店の単価が、どの純度でも「その純度の最高値の (1−x)」以上なら、
 * どんな組み合わせで持ち込んでも、合計は「純度ごとに1位の店へ分けた合計」の (1−x) 以上になる。
 * この x(純度ごとの差のうち最大のもの)を、5つの純度すべてを公表している社ごとに出す。
 *
 * 今日の公表価格(getCompanies: 古い価格・相場が動いた後の未確認の価格は除外済み)から毎ビルド計算する。
 * 並びは x の小さい順だけで決め、提携の有無は使わない。
 */

export interface BundleRow {
  id: string;
  name: string;
  /** 純度ごとの、その純度の最高値より何%低いか(0なら1位) */
  gaps: Record<Purity, number>;
  /** gaps の最大。どんな内訳でも、分けて売った合計よりこれ以上は下がらない */
  worst: number;
  worstPurity: Purity;
  /** 品物1点ごとに差し引きがある(点数が多い遺品整理では効く) */
  perItemFee: string | null;
}

export interface BundleSale {
  rows: BundleRow[];
  /** 純度ごとの最高値と、その社名(同値なら複数) */
  best: Record<Purity, { price: number; names: string[] }>;
  /** 比べた社の数(5純度すべてを公表) */
  count: number;
  /** 価格の公表日の範囲 */
  dateFrom: string;
  dateTo: string;
}

export function measureBundleSale(): BundleSale | null {
  const companies = getCompanies();

  const best = {} as BundleSale["best"];
  for (const p of MATRIX_PURITIES) {
    const priced = companies
      .map((c) => ({ name: c.name, price: c.priceData.prices[p] }))
      .filter((r): r is { name: string; price: number } => r.price !== undefined);
    if (priced.length < 5) return null;
    const top = Math.max(...priced.map((r) => r.price));
    best[p] = { price: top, names: priced.filter((r) => r.price === top).map((r) => r.name) };
  }

  const full = companies.filter((c) => MATRIX_PURITIES.every((p) => c.priceData.prices[p] !== undefined));
  if (full.length < 5) return null;

  const rows: BundleRow[] = full
    .map((c) => {
      const gaps = {} as Record<Purity, number>;
      for (const p of MATRIX_PURITIES) {
        gaps[p] = ((best[p].price - c.priceData.prices[p]!) / best[p].price) * 100;
      }
      const worstPurity = MATRIX_PURITIES.reduce((a, b) => (gaps[b] > gaps[a] ? b : a));
      const rule = FEE_DEDUCTIONS.find((r) => r.companyId === c.id && r.per === "item" && r.scope === "all");
      return {
        id: c.id,
        name: c.name,
        gaps,
        worst: gaps[worstPurity],
        worstPurity,
        perItemFee: rule ? rule.label : null,
      };
    })
    .sort((a, b) => a.worst - b.worst || a.name.localeCompare(b.name, "ja"));

  const dates = full.map((c) => c.priceData.updatedAt).filter((d): d is string => !!d).sort();

  return { rows, best, count: rows.length, dateFrom: dates[0], dateTo: dates[dates.length - 1] };
}
