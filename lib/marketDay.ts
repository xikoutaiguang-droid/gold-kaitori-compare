import rawOutlook from "@/data/futuresOutlook.json";
import { getCompanies, getReferenceRate, PRICE_MAX_AGE_DAYS } from "@/lib/companies";
import { isUndatedPrice } from "@/lib/undatedPrices";

/**
 * 市場が動いていない日かどうか。
 *
 * 金の建値は市場の休みに更新されない(2026年12月5日からは土曜にも出るようになった)。その間、各社の価格は一様には動かない。
 * 2026年9月の4連休(9/19土〜9/22秋分の日)を実際に測ったところ、価格を追えている
 * 16社のうち9社は金曜の値のまま据え置き、3社は下げ(コメ兵 -281円/g、
 * ロデオドライブ -260円/g、ベストライフ -128円/g)、3社は上げていた。
 *
 * つまり市場が止まっている間の順位は、価格水準ではなく各社の値付け方針を映す。
 * 週明けの変動に備えて下げる店は、その分だけ下位に出る。並べて順位を出している
 * 以上、その条件下で見ていることは読む人に伝える必要がある。
 *
 * 判定には田中貴金属の建値の公表日を使う。当サイトが基準にしている価格そのもので、
 * 市場が開いた日にしか更新されないため、祝日カレンダーを持たずに済む。
 */
export interface MarketStatus {
  /** 建値が今日のものではない(=市場が動いていない)か */
  stale: boolean;
  /** 建値の公表日(YYYY-MM-DD) */
  referenceDate: string;
  /** 建値の日から何日経ったか */
  daysSince: number;
}

export function getMarketStatus(): MarketStatus | null {
  const ref = getReferenceRate();
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ref.updatedAt ?? "");
  if (!m) return null;

  const refDay = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const now = new Date();
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const daysSince = Math.round((today - refDay) / 86400000);

  return {
    // 建値は日本時間9:30ごろの公表なので、平日の早朝は前日の値のままになる。
    // それを「市場が止まっている」と言うと外れるので、2日以上空いたときだけ扱う。
    stale: daysSince >= 2,
    referenceDate: ref.updatedAt!,
    daysSince,
  };
}

/**
 * 公表日が古いままの社が多い日の断り書きに使う。
 *
 * 2026年12月28日〜30日、市場は開いていて建値も毎日出ていたのに、掲載社の約3分の1が
 * 12月25日の単価を出し続けていた。12月30日は建値が前日より下がったので、下がる前の
 * 単価の店が上位に見える。店のページは読めていて、それが店の出している単価なので
 * 順位からは外さない。ただし日付がそろっていないことは伝える。
 *
 * ふだんの週末(金曜の値が日曜まで残る)と月曜が祝日の週には出ないよう、4日以上前を古いとみなす。
 */
export interface LaggingPrices {
  /** 公表日が LAG_DAYS 日以上前の社数 */
  lagging: number;
  /** 価格を出していて、単価の日付を読み取れている社数 */
  priced: number;
  /** そのうち、いちばん多い公表日 */
  commonDate: string;
  /** commonDate から最新の記録までの、大阪取引所の金価格の変化率(%)。比べられなければ null */
  marketMovePct: number | null;
}

const LAG_DAYS = 4;
const LAG_SHARE = 0.25;

export function getLaggingPrices(): LaggingPrices | null {
  const now = new Date();
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const dated = getCompanies().filter(
    (c) => !isUndatedPrice(c.id) && c.priceData.updatedAt && Object.keys(c.priceData.prices).length > 0,
  );
  const old = dated
    .map((c) => c.priceData.updatedAt!)
    .filter((d) => (today - Date.parse(`${d}T00:00:00Z`)) / 86400000 >= LAG_DAYS);
  if (!old.length || old.length / dated.length < LAG_SHARE) return null;

  const counts = new Map<string, number>();
  for (const d of old) counts.set(d, (counts.get(d) ?? 0) + 1);
  const [commonDate] = [...counts].reduce((a, b) => (b[1] > a[1] ? b : a));

  const { entries } = rawOutlook as { entries: { date: string; spotPrice: number }[] };
  const before = entries.filter((e) => e.date <= commonDate).at(-1)?.spotPrice;
  const latest = entries.at(-1)?.spotPrice;
  return {
    lagging: old.length,
    priced: dated.length,
    commonDate,
    marketMovePct: before && latest ? Math.round(((latest - before) / before) * 1000) / 10 : null,
  };
}

/**
 * ページは読めているのに単価の日付が古すぎて、順位から外している店。
 *
 * 上の断り書き(getLaggingPrices)は外れていない店だけを数えるので、年末年始のあと
 * 一斉に10日を超えると、昨日まで上位にいた店が説明なしに消える。
 */
export function getHeldBackShops(): { names: string[]; maxAgeDays: number } | null {
  const names = getCompanies()
    .filter((c) => c.priceData.oldDateOnPage)
    .map((c) => c.name);
  return names.length ? { names, maxAgeDays: PRICE_MAX_AGE_DAYS } : null;
}
