/**
 * 年末年始(12月28日〜1月3日)の扱い。
 *
 * この7日間は、平日でも単価の日付を進めない店が多い(2026年は日付を読み取れる18社のうち8社が
 * 12月25日のまま1月に入った。数え方は lib/weekendPrices.ts)。「直近3日に記録がある社だけ」のような条件を
 * 暦の日数で数えると、ページは読めていて順位にも載っている店が、集計からだけ消える。
 * そこで、記録の古さを数えるときは、この期間の日を日数に入れない。
 *
 * 範囲を12月31日からでなく28日(仕事納め)からにしているのは、2026年の12月28日(月)〜30日(水)に
 * その日付で単価を出した社が8〜10社と、ふだんの平日の半分ほどしかなかったため。
 */
export function isYearEnd(iso: string): boolean {
  return /-(12-(28|29|30|31)|01-0[1-3])$/.test(iso);
}

function shiftDay(iso: string, n: number): string {
  return new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}

/** date から days 日さかのぼった日。12/28〜1/3は日数に数えない */
export function daysBackSkippingYearEnd(date: string, days: number): string {
  let d = date;
  for (let left = days; left > 0; ) {
    d = shiftDay(d, -1);
    if (!isYearEnd(d)) left--;
  }
  return d;
}
