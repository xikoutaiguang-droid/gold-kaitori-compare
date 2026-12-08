import { getCompanies } from "@/lib/companies";
import type { Purity } from "@/lib/types";

/**
 * 「金 買取 比較」で来た人の多くは、1点ではなく純度の違う品をいくつか持っている
 * (18金のネックレスとプラチナの指輪、など)。比較表は純度を1つ選んで並べるので、
 * 「24金で高い店は、18金やプラチナでも高いのか」は表を何度も切り替えないと分からない。
 *
 * ここでは今日の公表価格から、社ごとに純度別の順位を1つの表にまとめる。
 * 数字は本文に書かず、毎ビルド計算する(lib/spread.ts と同じ方針)。
 * 並びは価格の順位だけで決め、提携の有無は使わない。
 */
export const MATRIX_PURITIES: Purity[] = ["k24", "k18", "k14", "k10", "pt900"];

/** 上位とみなす順位。表で色を付け、本文で数える */
export const TOP_N = 3;

export interface MatrixRow {
  id: string;
  name: string;
  /** 純度ごとの順位(同値は上の順位にそろえる)。公表していない純度は無い */
  ranks: Partial<Record<Purity, number>>;
  /** 公表している純度の中で、いちばん良い順位といちばん悪い順位 */
  best: number;
  worst: number;
}

export interface PurityRankMatrix {
  rows: MatrixRow[];
  /** 純度ごとの、順位を付けた社数 */
  field: Partial<Record<Purity, number>>;
  /** 純度ごとの1位の社名(同値なら複数) */
  leaders: Partial<Record<Purity, string[]>>;
  /** 1位になった社の数(重複を除く) */
  distinctLeaders: number;
  /** 5つの純度すべてを公表し、すべてで上位TOP_Nに入った社 */
  allTop: string[];
  /** 5つの純度すべてを公表している社の数 */
  fullCoverage: number;
  /** 順位の開きがいちばん大きい社(同じ店でも純度で順位がどれだけ動くかの例) */
  widest: { name: string; bestPurity: Purity; best: number; worstPurity: Purity; worst: number } | null;
}

export function measurePurityRankMatrix(): PurityRankMatrix | null {
  const companies = getCompanies();
  const field: Partial<Record<Purity, number>> = {};
  const leaders: Partial<Record<Purity, string[]>> = {};
  const rankMap = new Map<string, Partial<Record<Purity, number>>>();

  for (const p of MATRIX_PURITIES) {
    const rows = companies
      .map((c) => ({ id: c.id, name: c.name, price: c.priceData.prices[p] }))
      .filter((r): r is { id: string; name: string; price: number } => r.price !== undefined)
      .sort((a, b) => b.price - a.price);
    // 社数が少ない純度は順位に意味が出ない
    if (rows.length < 5) return null;
    field[p] = rows.length;
    leaders[p] = rows.filter((r) => r.price === rows[0].price).map((r) => r.name);
    for (const r of rows) {
      const rank = rows.findIndex((x) => x.price === r.price) + 1;
      const m = rankMap.get(r.id) ?? {};
      m[p] = rank;
      rankMap.set(r.id, m);
    }
  }

  const rows: MatrixRow[] = companies
    .filter((c) => rankMap.has(c.id))
    .map((c) => {
      const ranks = rankMap.get(c.id)!;
      const values = MATRIX_PURITIES.map((p) => ranks[p]).filter((v): v is number => v !== undefined);
      return { id: c.id, name: c.name, ranks, best: Math.min(...values), worst: Math.max(...values) };
    })
    // K24の順位で並べ、K24を出していない社は後ろへ(その中はK18の順位)
    .sort((a, b) => {
      const ka = a.ranks.k24 ?? Infinity;
      const kb = b.ranks.k24 ?? Infinity;
      if (ka !== kb) return ka - kb;
      return (a.ranks.k18 ?? Infinity) - (b.ranks.k18 ?? Infinity);
    });

  const full = rows.filter((r) => MATRIX_PURITIES.every((p) => r.ranks[p] !== undefined));
  const allTop = full.filter((r) => MATRIX_PURITIES.every((p) => r.ranks[p]! <= TOP_N)).map((r) => r.name);

  let widest: PurityRankMatrix["widest"] = null;
  for (const r of rows) {
    const entries = MATRIX_PURITIES.filter((p) => r.ranks[p] !== undefined).map((p) => [p, r.ranks[p]!] as const);
    if (entries.length < 2) continue;
    const bestE = entries.reduce((a, b) => (b[1] < a[1] ? b : a));
    const worstE = entries.reduce((a, b) => (b[1] > a[1] ? b : a));
    const gap = worstE[1] - bestE[1];
    if (!widest || gap > widest.worst - widest.best) {
      widest = { name: r.name, bestPurity: bestE[0], best: bestE[1], worstPurity: worstE[0], worst: worstE[1] };
    }
  }

  const distinctLeaders = new Set(MATRIX_PURITIES.flatMap((p) => leaders[p] ?? [])).size;

  return { rows, field, leaders, distinctLeaders, allTop, fullCoverage: full.length, widest };
}
