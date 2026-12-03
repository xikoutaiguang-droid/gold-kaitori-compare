import { getCompanyPriceHistory } from "@/lib/companyHistory";
import type { Purity } from "@/lib/types";

/**
 * 純度別ページの「この28日、上位3社に入り続けた店はあるか」。
 *
 * 1位は毎日のように入れ替わる(/compare・/column/timing-vs-shop で数えている)。
 * ただ、入れ替わっている顔ぶれが毎回ちがう店なのか、決まった数社の中での入れ替わりなのかで、
 * 売る人がやることは変わる。後者なら「上位の常連に何社か聞く」で足りる。
 * 当サイトは各社の公表価格を毎日記録しているので、それを数えられる。
 *
 * 断定の仕方に注意すること:
 *   ・記録は各社が価格を公表した日にしか増えない。分母は「その社の記録がある日」で、
 *     公表していない日(取得できなかった日を含む)は数えない。社ごとに分母が違う。
 *   ・土日など公表する社が少ない日は、順位の意味が変わるので MIN_FIELD 社未満の日は数えない。
 *   ・同じ価格の社は同じ順位にする(3位と同額なら上位3社に入ったと数える)。
 *   ・公表価格は品物を見る前の参考値。実際の査定額の順位とは別(ページ側でもそう書く)。
 */

const DAYS = 28;
const TOP_N = 3;
const MIN_FIELD = 10;
/** これ未満の日数しか数えられない純度では節ごと出さない */
const MIN_DAYS = 10;

export interface RegularRow {
  id: string;
  /** その社の記録があり、数えた日数 */
  days: number;
  /** 上位3社に入った日数 */
  topDays: number;
  /** 1位だった日数 */
  firstDays: number;
  /** その社の最後の記録日 */
  lastDate: string;
}

export interface PurityRegulars {
  purity: Purity;
  from: string;
  to: string;
  /** 数えた日数(MIN_FIELD社以上が公表していた日) */
  days: number;
  /** 1日あたりの社数の最小・最大 */
  fieldMin: number;
  fieldMax: number;
  /** 一度でも上位3社に入った社。入った割合の高い順 */
  rows: RegularRow[];
}

function shift(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function measurePurityRegulars(purity: Purity): PurityRegulars | null {
  const { entries } = getCompanyPriceHistory();
  if (entries.length === 0) return null;
  const to = entries[entries.length - 1].date;
  const since = shift(to, -DAYS);

  const present = new Map<string, number>();
  const top = new Map<string, number>();
  const first = new Map<string, number>();
  const last = new Map<string, string>();
  let days = 0;
  let fieldMin = Infinity;
  let fieldMax = 0;
  let from = "";

  for (const entry of entries) {
    if (entry.date <= since) continue;
    const field = Object.entries(entry.companies)
      .map(([id, prices]) => [id, prices?.[purity]] as const)
      .filter((r): r is readonly [string, number] => typeof r[1] === "number" && r[1] > 0)
      .sort((a, b) => b[1] - a[1]);
    if (field.length < MIN_FIELD) continue;

    days += 1;
    if (!from) from = entry.date;
    fieldMin = Math.min(fieldMin, field.length);
    fieldMax = Math.max(fieldMax, field.length);

    const cut = field[TOP_N - 1][1];
    const best = field[0][1];
    for (const [id, price] of field) {
      present.set(id, (present.get(id) ?? 0) + 1);
      last.set(id, entry.date);
      if (price >= cut) top.set(id, (top.get(id) ?? 0) + 1);
      if (price === best) first.set(id, (first.get(id) ?? 0) + 1);
    }
  }

  if (days < MIN_DAYS) return null;

  const rows: RegularRow[] = [...top.entries()]
    .map(([id, topDays]) => ({
      id,
      days: present.get(id) ?? 0,
      topDays,
      firstDays: first.get(id) ?? 0,
      lastDate: last.get(id) ?? "",
    }))
    .sort((a, b) => b.topDays / b.days - a.topDays / a.days || b.topDays - a.topDays);

  return { purity, from, to, days, fieldMin, fieldMax, rows };
}

/**
 * 「常連」= 数えた日の半分以上に記録があり、その半分以上で上位3社に入り、
 * 最後の記録が直近 STALE_DAYS 日以内の社。取得が止まった社(記録の日数が少ない社)を
 * 割合だけで常連に見せないため。
 */
const STALE_DAYS = 3;
export function isRegular(row: RegularRow, result: PurityRegulars): boolean {
  return (
    row.days * 2 >= result.days &&
    row.topDays * 2 >= row.days &&
    row.lastDate >= shift(result.to, -STALE_DAYS)
  );
}
