import { getPriceHistory } from "@/lib/priceHistory";
import { measureDrivers } from "@/lib/marketDrivers";
import type { Purity } from "@/lib/types";

/**
 * /trend の「月ごとの買取相場」。
 *
 * グラフと同じ日次の記録(各社の公表価格の単純平均)を月で区切り、平均・最高・最安と、
 * 前の月の最後の記録からの変化を出す。変化の内訳は、取引所の金価格と為替の記録
 * (lib/marketDrivers.ts)を同じ月で足し合わせたもの。
 *
 * 買取価格の変化と取引所の金価格の変化は別の数字なので、混ぜて引き算しない。
 * 記録は2026年9月からしか無く、「毎年何月が高い」といった季節の話はできない。
 */

export interface MonthlyExtreme {
  value: number;
  date: string;
}

export interface MonthlyPrice {
  /** その月の記録の単純平均 */
  average: number;
  high: MonthlyExtreme;
  low: MonthlyExtreme;
  /** 前の月の最後の記録からの変化。記録を始めた月は、最初の記録からの変化 */
  change: number;
}

export interface MonthlyDriver {
  /** 数え始めと数え終わりの記録日 */
  from: string;
  to: string;
  /** 取引所の金価格(円/g)の変化と、その内訳 */
  changeJpy: number;
  fxPart: number;
  restPart: number;
}

export interface MonthlyTrend {
  /** YYYY-MM */
  month: string;
  /** その月で記録のある最初と最後の日 */
  from: string;
  to: string;
  /** 記録を始めた月。変化の起点が前の月末ではない */
  isFirst: boolean;
  /** 1日から末日までの記録がそろっていない月 */
  isPartial: boolean;
  /** その月に記録のある日数 */
  recordedDays: number;
  prices: Partial<Record<Purity, MonthlyPrice>>;
  driver: MonthlyDriver | null;
}

function lastDayOf(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}

/** 新しい月が先 */
export function measureMonthlyTrend(purities: Purity[]): MonthlyTrend[] {
  const entries = getPriceHistory().entries;
  const drivers = measureDrivers();
  const months = [...new Set(entries.map((e) => e.date.slice(0, 7)))].sort();

  return months
    .map((month, i): MonthlyTrend => {
      const own = entries.filter((e) => e.date.startsWith(month));
      const before = entries.filter((e) => e.date < own[0].date);
      const from = own[0].date;
      const to = own[own.length - 1].date;

      const prices: MonthlyTrend["prices"] = {};
      for (const p of purities) {
        const pts = own
          .map((e) => ({ date: e.date, value: e.prices[p] }))
          .filter((x): x is MonthlyExtreme => x.value !== undefined);
        if (pts.length === 0) continue;
        const base = before.findLast((e) => e.prices[p] !== undefined)?.prices[p] ?? pts[0].value;
        prices[p] = {
          average: Math.round(pts.reduce((s, x) => s + x.value, 0) / pts.length),
          high: pts.reduce((a, b) => (b.value > a.value ? b : a)),
          low: pts.reduce((a, b) => (b.value < a.value ? b : a)),
          change: pts[pts.length - 1].value - base,
        };
      }

      // 記録を始めた月は、買取価格の記録が始まった日より前の値動きを数えない
      const days = drivers.filter(
        (d) => d.date.startsWith(month) && (i > 0 || d.previousDate >= from),
      );
      const driver = days.length
        ? {
            from: days[0].previousDate,
            to: days[days.length - 1].date,
            changeJpy: days.reduce((s, d) => s + d.changeJpy, 0),
            fxPart: days.reduce((s, d) => s + d.fxPart, 0),
            restPart: days.reduce((s, d) => s + d.restPart, 0),
          }
        : null;

      return {
        month,
        from,
        to,
        isFirst: i === 0,
        isPartial: from !== `${month}-01` || to !== lastDayOf(month),
        recordedDays: own.length,
        prices,
        driver,
      };
    })
    .reverse();
}
