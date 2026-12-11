import { getCompanies } from "@/lib/companies";
import { getCompanyPriceHistory } from "@/lib/companyHistory";
import type { Purity } from "@/lib/types";

/**
 * 「全国対応」の記事の「店が多い社ほど、高く買うのか」。
 *
 * 店舗数の多い大手なら高く買ってくれるだろう、少ない店や店の無い社は安いだろう、と
 * 考える人は多い。各社の公表価格を同じ日の全社の中央値と比べた記録を、
 * 公表している店舗数の順に並べれば、その思い込みが当たっているかを確かめられる。
 * 各社のサイトは自社の今日の価格しか出さないので、この並びは日次で記録している
 * こちら側にしか作れない。
 *
 * 比べ方:
 * - 直近 DAYS 日のうち、その純度の価格を MIN_COMPANIES 社以上が出した日だけ使う
 *   (土日は公表する社が減り、中央値の意味が変わるため)。
 * - 各社について、その日の中央値との差(%)を、その社が価格を出した日で平均する。
 * - MIN_DAYS 日に満たない社は外す(取得が止まっている社の1日だけの値で語らないため)。
 * - 店舗数は各社の公表値(companies.json)で、今の値を使う。
 *
 * 記事側に数字を書かない。価格も店舗数も毎日・毎回変わるため。
 */

const DAYS = 28;
const MIN_COMPANIES = 15;
const MIN_DAYS = 10;
export const STORE_PRICE_PURITIES: Purity[] = ["k24", "k18", "pt900"];

export interface StoreCountPriceRow {
  id: string;
  name: string;
  /** 公表している店舗数。公表していなければ null */
  storeCount: number | null;
  /** 対応地域に「全国」とあるか */
  nationwide: boolean;
  /** 純度ごとの、中央値との差の平均(%、小数1桁)。数えられなければ無い */
  vsMedian: Partial<Record<Purity, number>>;
  /** 純度ごとの数えた日数 */
  days: Partial<Record<Purity, number>>;
}

export interface StoreCountGroup {
  label: string;
  rows: StoreCountPriceRow[];
  /** K18の中央値比の最小・最大(%)。K18を出している社が無ければ null */
  k18Min: number | null;
  k18Max: number | null;
}

export interface StoreCountPriceMeasurement {
  from: string;
  to: string;
  /** 店舗数の多い順。未公表は最後 */
  rows: StoreCountPriceRow[];
  groups: StoreCountGroup[];
  /** K18で中央値比がいちばん高い社と低い社 */
  k18Best: StoreCountPriceRow | null;
  k18Worst: StoreCountPriceRow | null;
  /** 店舗数を公表している社のうち最多の社 */
  largest: StoreCountPriceRow | null;
  /** 純度ごとに、最多の社より中央値比が高い、店舗数が10以下の社(高い順) */
  smallerAboveLargest: Partial<Record<Purity, StoreCountPriceRow[]>>;
}

function shift(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function median(sorted: number[]): number {
  const n = sorted.length;
  return n % 2 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

const GROUPS: { label: string; test: (n: number | null) => boolean }[] = [
  { label: "100店舗以上", test: (n) => n !== null && n >= 100 },
  { label: "10〜99店舗", test: (n) => n !== null && n >= 10 && n < 100 },
  { label: "1〜9店舗", test: (n) => n !== null && n >= 1 && n < 10 },
  { label: "実店舗なし", test: (n) => n === 0 },
  { label: "店舗数を公表していない", test: (n) => n === null },
];

export function measureStoreCountPrices(): StoreCountPriceMeasurement | null {
  const { entries } = getCompanyPriceHistory();
  if (entries.length === 0) return null;

  const to = entries[entries.length - 1].date;
  const from = shift(to, -DAYS);
  const recent = entries.filter((e) => e.date > from);

  const sums = new Map<string, Partial<Record<Purity, { sum: number; days: number }>>>();
  let firstUsed: string | null = null;

  for (const purity of STORE_PRICE_PURITIES) {
    for (const e of recent) {
      const vals = Object.entries(e.companies)
        .map(([id, p]) => [id, p?.[purity]] as const)
        .filter((x): x is readonly [string, number] => typeof x[1] === "number" && x[1] > 0);
      if (vals.length < MIN_COMPANIES) continue;
      const m = median(vals.map((v) => v[1]).sort((a, b) => a - b));
      if (m <= 0) continue;
      if (firstUsed === null || e.date < firstUsed) firstUsed = e.date;
      for (const [id, v] of vals) {
        const own = sums.get(id) ?? {};
        const cur = own[purity] ?? { sum: 0, days: 0 };
        cur.sum += ((v - m) / m) * 100;
        cur.days++;
        own[purity] = cur;
        sums.set(id, own);
      }
    }
  }
  if (firstUsed === null) return null;

  const rows: StoreCountPriceRow[] = [];
  for (const c of getCompanies()) {
    const own = sums.get(c.id);
    if (!own) continue;
    const vsMedian: Partial<Record<Purity, number>> = {};
    const days: Partial<Record<Purity, number>> = {};
    for (const purity of STORE_PRICE_PURITIES) {
      const s = own[purity];
      if (!s || s.days < MIN_DAYS) continue;
      vsMedian[purity] = round1(s.sum / s.days);
      days[purity] = s.days;
    }
    if (Object.keys(vsMedian).length === 0) continue;
    rows.push({
      id: c.id,
      name: c.name,
      storeCount: c.storeCount ?? null,
      nationwide: (c.regions ?? []).includes("全国"),
      vsMedian,
      days,
    });
  }
  if (rows.length < 5) return null;

  rows.sort((a, b) => (b.storeCount ?? -1) - (a.storeCount ?? -1) || a.name.localeCompare(b.name, "ja"));

  const groups: StoreCountGroup[] = GROUPS.map((g) => {
    const gr = rows.filter((r) => g.test(r.storeCount));
    const k18 = gr.map((r) => r.vsMedian.k18).filter((v): v is number => typeof v === "number");
    return {
      label: g.label,
      rows: gr,
      k18Min: k18.length ? Math.min(...k18) : null,
      k18Max: k18.length ? Math.max(...k18) : null,
    };
  }).filter((g) => g.rows.length > 0);

  const withK18 = rows.filter((r) => typeof r.vsMedian.k18 === "number");
  const byK18 = [...withK18].sort((a, b) => (b.vsMedian.k18 as number) - (a.vsMedian.k18 as number));
  const largest = rows.find((r) => r.storeCount !== null) ?? null;
  const smallerAboveLargest: Partial<Record<Purity, StoreCountPriceRow[]>> = {};
  for (const purity of STORE_PRICE_PURITIES) {
    const base = largest?.vsMedian[purity];
    if (typeof base !== "number") continue;
    const above = rows
      .filter((r) => {
        const v = r.vsMedian[purity];
        return r.storeCount !== null && r.storeCount <= 10 && typeof v === "number" && v > base;
      })
      .sort((a, b) => (b.vsMedian[purity] as number) - (a.vsMedian[purity] as number));
    if (above.length > 0) smallerAboveLargest[purity] = above;
  }

  return {
    from: firstUsed,
    to,
    rows,
    groups,
    k18Best: byK18[0] ?? null,
    k18Worst: byK18[byK18.length - 1] ?? null,
    largest,
    smallerAboveLargest,
  };
}
