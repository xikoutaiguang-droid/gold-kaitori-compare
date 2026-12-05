import historyData from "@/data/companyPriceHistory.json";
import type { Purity } from "@/lib/types";

/**
 * 「K18・K14・K10はK24の何%で買われているか」の比が、相場が動いても変わらないのかを
 * 社別の公表価格の記録から確かめる。
 *
 * 記事(/column/karat-and-price)は「精錬の費用が重さあたりで掛かるなら、純度が低いほど不利になる」
 * という推測を書いていた。重さあたり一定の額を差し引くなら、K24が下がった期間に低い純度の比は
 * 下がるはずなので、記録で確かめられる。
 */

type Prices = Partial<Record<Purity, number>>;
interface Entry {
  date: string;
  companies: Record<string, Prices>;
}
const ENTRIES = (historyData as { entries: Entry[] }).entries;

export const STABILITY_PURITIES: Purity[] = ["k18", "k14", "k10"];

/** この幅(ポイント)以内なら「比は変わっていない」とみなす。1円単位の端数で0.01pt前後は揺れる */
export const FIXED_TOLERANCE_PT = 0.2;
/** 記録がこの日数に満たない社は数えない */
const MIN_DAYS = 28;
/** 最新の記録がこの日数より古い社は数えない(取得が止まっている社) */
const MAX_STALE_DAYS = 7;

export type ChangeKind = "fixed" | "weekend" | "step" | "varies";

export interface PurityStability {
  purity: Purity;
  days: number;
  /** 比(%)の最小・最大・最新 */
  min: number;
  max: number;
  latest: number;
  kind: ChangeKind;
  /** kind = weekend: 土日と平日の比の中央値(%) */
  weekend?: number;
  weekday?: number;
  /** kind = step: 切り替わった日と前後の比(%) */
  steps?: { date: string; from: number; to: number }[];
}

export interface CompanyStability {
  id: string;
  firstDate: string;
  lastDate: string;
  byPurity: Partial<Record<Purity, PurityStability>>;
}

export interface KaratStability {
  firstDate: string;
  lastDate: string;
  /** 記録開始日・最新日のK24の中央値(円/g)と変化率(%) */
  k24First: number;
  k24Last: number;
  k24ChangePct: number;
  companies: CompanyStability[];
  /** 純度ごとに、数えた社数と比が変わっていない社数 */
  summary: Record<string, { counted: number; fixed: number; maxFixedRange: number; startMedian: number }>;
  /** 取得が止まっている・記録が短いため数えなかった社数 */
  excluded: number;
}

const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

const dayDiff = (a: string, b: string) =>
  Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

const isWeekend = (date: string) => {
  const d = new Date(`${date}T00:00:00Z`).getUTCDay();
  return d === 0 || d === 6;
};

function classify(series: { date: string; r: number }[]): Omit<PurityStability, "purity" | "days" | "min" | "max" | "latest"> {
  const rs = series.map((s) => s.r);
  if (Math.max(...rs) - Math.min(...rs) <= FIXED_TOLERANCE_PT) return { kind: "fixed" };

  // 土日の記録がすべて同じ比で、平日の中央値とはっきり違う
  const we = series.filter((s) => isWeekend(s.date)).map((s) => s.r);
  const wd = series.filter((s) => !isWeekend(s.date)).map((s) => s.r);
  if (we.length >= 4 && wd.length >= 4) {
    const weM = median(we);
    const wdM = median(wd);
    const weTight = Math.max(...we) - Math.min(...we) <= FIXED_TOLERANCE_PT;
    if (weTight && Math.abs(weM - wdM) > FIXED_TOLERANCE_PT * 2) {
      return { kind: "weekend", weekend: weM, weekday: wdM };
    }
  }

  // 一度(か二度)切り替わったあと、その比が続いている
  const steps: { date: string; from: number; to: number }[] = [];
  for (let i = 1; i < series.length; i++) {
    if (Math.abs(series[i].r - series[i - 1].r) > FIXED_TOLERANCE_PT) {
      steps.push({ date: series[i].date, from: series[i - 1].r, to: series[i].r });
    }
  }
  if (steps.length >= 1 && steps.length <= 2) {
    const lastStep = steps[steps.length - 1].date;
    const after = series.filter((s) => s.date >= lastStep).map((s) => s.r);
    const before = series.filter((s) => s.date < steps[0].date).map((s) => s.r);
    const tight = (xs: number[]) => xs.length > 0 && Math.max(...xs) - Math.min(...xs) <= FIXED_TOLERANCE_PT;
    if (after.length >= 14 && tight(after) && tight(before)) {
      // 二度切り替わって元に戻った(一時的な変更)ものは「日によって変わる」に入れる
      if (steps.length === 1) return { kind: "step", steps };
    }
  }
  return { kind: "varies" };
}

let cache: KaratStability | null | undefined;

export function measureKaratStability(): KaratStability | null {
  if (cache !== undefined) return cache;
  cache = compute();
  return cache;
}

function compute(): KaratStability | null {
  if (ENTRIES.length < MIN_DAYS) return null;
  const lastDate = ENTRIES[ENTRIES.length - 1].date;

  // K24の中央値: 10社以上が公表した最初の日と最後の日
  const k24Days = ENTRIES.map((e) => ({
    date: e.date,
    v: Object.values(e.companies)
      .map((p) => p.k24)
      .filter((x): x is number => typeof x === "number" && x > 0),
  })).filter((d) => d.v.length >= 10);
  if (k24Days.length < 2) return null;
  const k24First = median(k24Days[0].v);
  const k24Last = median(k24Days[k24Days.length - 1].v);

  const ids = new Set<string>();
  for (const e of ENTRIES) for (const id of Object.keys(e.companies)) ids.add(id);

  const companies: CompanyStability[] = [];
  let excluded = 0;
  for (const id of ids) {
    const byPurity: Partial<Record<Purity, PurityStability>> = {};
    let firstDate = "";
    let last = "";
    for (const purity of STABILITY_PURITIES) {
      const series = ENTRIES.flatMap((e) => {
        const p = e.companies[id];
        const v = p?.[purity];
        const base = p?.k24;
        return typeof v === "number" && typeof base === "number" && base > 0 ? [{ date: e.date, r: (v / base) * 100 }] : [];
      });
      if (series.length < MIN_DAYS) continue;
      if (dayDiff(series[series.length - 1].date, lastDate) > MAX_STALE_DAYS) continue;
      const rs = series.map((s) => s.r);
      byPurity[purity] = {
        purity,
        days: series.length,
        min: Math.min(...rs),
        max: Math.max(...rs),
        latest: rs[rs.length - 1],
        ...classify(series),
      };
      if (!firstDate || series[0].date < firstDate) firstDate = series[0].date;
      if (series[series.length - 1].date > last) last = series[series.length - 1].date;
    }
    if (Object.keys(byPurity).length) companies.push({ id, firstDate, lastDate: last, byPurity });
    else excluded++;
  }
  if (companies.length < 5) return null;

  const summary: KaratStability["summary"] = {};
  for (const purity of STABILITY_PURITIES) {
    const rows = companies.map((c) => c.byPurity[purity]).filter((r): r is PurityStability => !!r);
    const fixed = rows.filter((r) => r.kind === "fixed");
    // 記録開始時点の比の中央値(各社の最初の記録)。「重さあたり一定額を引くなら、今いくつになるはずか」の計算に使う
    const starts = companies
      .filter((c) => c.byPurity[purity])
      .map((c) => {
        for (const e of ENTRIES) {
          const p = e.companies[c.id];
          const v = p?.[purity];
          if (typeof v === "number" && typeof p?.k24 === "number" && p.k24 > 0) return (v / p.k24) * 100;
        }
        return null;
      })
      .filter((x): x is number => x !== null);
    summary[purity] = {
      counted: rows.length,
      fixed: fixed.length,
      maxFixedRange: fixed.length ? Math.max(...fixed.map((r) => r.max - r.min)) : 0,
      startMedian: starts.length ? median(starts) : 0,
    };
  }

  // K10の最新の比が高い順(K10が無い社は後ろ)
  companies.sort((a, b) => (b.byPurity.k10?.latest ?? -1) - (a.byPurity.k10?.latest ?? -1) || a.id.localeCompare(b.id));

  return {
    firstDate: k24Days[0].date,
    lastDate: k24Days[k24Days.length - 1].date,
    k24First,
    k24Last,
    k24ChangePct: ((k24Last - k24First) / k24First) * 100,
    companies,
    summary,
    excluded,
  };
}
