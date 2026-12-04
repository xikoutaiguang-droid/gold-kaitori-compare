import { getPriceHistory } from "@/lib/priceHistory";
import type { Purity } from "@/lib/types";

/**
 * /trend の「記録を始めてから、買取相場はどう動いたか」。
 *
 * priceHistory.json(各社の公表価格の単純平均を日次で記録したもの)だけから、
 * 記録開始日と最新日の差、期間中の最高・最安とその日付、1週間おきの値を出す。
 * 予想や解釈は入れない。平均をとる社の数は一定ではない(notes に書いてある)ので、
 * ページでもその旨を添える。
 */

export const TREND_PURITIES: Purity[] = ["k24", "k18", "pt850"];

export interface TrendExtreme {
  value: number;
  date: string;
}

export interface TrendPuritySummary {
  purity: Purity;
  first: TrendExtreme;
  last: TrendExtreme;
  high: TrendExtreme;
  low: TrendExtreme;
  change: number;
  changePct: number;
}

export interface TrendSummary {
  startDate: string;
  endDate: string;
  days: number;
  purities: TrendPuritySummary[];
  /** 最新日から7日おきにさかのぼった値(新しい順)。記録の無い日は飛ばさず、その日以前の直近の記録を使う */
  weekly: { date: string; prices: Partial<Record<Purity, number>> }[];
}

export function measureTrendSummary(maxWeeks = 13): TrendSummary | null {
  const entries = getPriceHistory().entries;
  if (entries.length < 2) return null;
  const startDate = entries[0].date;
  const endDate = entries[entries.length - 1].date;

  const purities: TrendPuritySummary[] = [];
  for (const p of TREND_PURITIES) {
    const pts = entries
      .map((e) => ({ date: e.date, value: e.prices[p] }))
      .filter((x): x is TrendExtreme => x.value !== undefined);
    if (pts.length < 2) continue;
    const first = pts[0];
    const last = pts[pts.length - 1];
    // 同じ値が複数日あれば、最高は早い日、最安も早い日を採る
    const high = pts.reduce((a, b) => (b.value > a.value ? b : a));
    const low = pts.reduce((a, b) => (b.value < a.value ? b : a));
    purities.push({
      purity: p,
      first,
      last,
      high,
      low,
      change: last.value - first.value,
      changePct: (last.value - first.value) / first.value,
    });
  }
  if (purities.length === 0) return null;

  const dayMs = 86_400_000;
  const toMs = (d: string) => Date.parse(`${d}T00:00:00Z`);
  const weekly: TrendSummary["weekly"] = [];
  for (let w = 0; w <= maxWeeks; w++) {
    const target = toMs(endDate) - w * 7 * dayMs;
    if (target < toMs(startDate)) break;
    // その日以前の直近の記録(3日以内)。無ければその週は載せない
    const hit = [...entries].reverse().find((e) => toMs(e.date) <= target && target - toMs(e.date) <= 3 * dayMs);
    if (hit && !weekly.some((x) => x.date === hit.date)) weekly.push({ date: hit.date, prices: hit.prices });
  }

  return {
    startDate,
    endDate,
    days: Math.round((toMs(endDate) - toMs(startDate)) / dayMs),
    purities,
    weekly,
  };
}
