import { getCompanyPriceHistory } from "@/lib/companyHistory";
import { TANAKA_SATURDAY_FROM } from "@/lib/weekendQuotes";
import { getCompanies } from "@/lib/companies";
import { isUndatedPrice } from "@/lib/undatedPrices";
import type { Purity } from "@/lib/types";

/**
 * 曜日ごとに、各社の価格がどれだけ動いたかを測る。
 *
 * 「土日に売ると損か」は読む人の素朴な疑問だが、答えを持っているのは
 * 各社の公式サイトではない。どの店も自社の今日の値しか載せないので、
 * 「日曜は誰も値を変えていない」ことは、毎日20社ぶんを記録している
 * こちら側でしか確かめられない。
 *
 * 文章に数字を直書きしない。記録が伸びれば中身も変わるので、
 * 見出しまで含めてここで測った値から組み立てる。
 */

const DOW = ["日", "月", "火", "水", "木", "金", "土"] as const;
export type DayLabel = (typeof DOW)[number];

/**
 * 曜日。
 *
 * new Date("2026-10-04T00:00:00+09:00").getDay() は使えない。getDay() は
 * 実行環境のタイムゾーンで曜日を返すので、UTCで動くVercelのビルドでは
 * 日本時間の日曜が土曜として数えられ、曜日が丸ごと1日ずれる。
 * (実際それで本番だけ「日曜は78%」= 月曜の値 になった。手元のJSTでは正しく出る。)
 * 記録の日付は「その店がその日に公表した」というカレンダー上の日付なので、
 * 時刻を持ち込まずに数える。
 */
function dayOf(iso: string): DayLabel {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return DOW[0];
  return DOW[new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay()];
}

/**
 * 平日に重なる「国民の祝日」と振替休日・国民の休日(国民の祝日に関する法律)。元日は下の年末年始に入れる。
 * 土日に重なる祝日は、もともと土日として数えているので入れない。
 * 2028年の分は、春分・秋分の日が官報で決まってから足す。
 */
const WEEKDAY_HOLIDAYS: Record<string, string> = {
  "2026-09-21": "敬老の日",
  "2026-09-22": "国民の休日",
  "2026-09-23": "秋分の日",
  "2026-10-12": "スポーツの日",
  "2026-11-03": "文化の日",
  "2026-11-23": "勤労感謝の日",
  "2027-01-11": "成人の日",
  "2027-02-11": "建国記念の日",
  "2027-02-23": "天皇誕生日",
  "2027-03-22": "振替休日",
  "2027-04-29": "昭和の日",
  "2027-05-03": "憲法記念日",
  "2027-05-04": "みどりの日",
  "2027-05-05": "こどもの日",
  "2027-07-19": "海の日",
  "2027-08-11": "山の日",
  "2027-09-20": "敬老の日",
  "2027-09-23": "秋分の日",
  "2027-10-11": "スポーツの日",
  "2027-11-03": "文化の日",
  "2027-11-23": "勤労感謝の日",
};

/**
 * 12月28日〜1月3日。平日・土日・祝日のどの集計にも混ぜない。
 *
 * はじめは12月31日からにしていた。2026年は12月28日(月)〜30日(水)が平日なのに、
 * その日付で単価を出した社が(日付を読み取れない社を除いて)8〜10社と、ふだんの平日の半分ほどしかなく、
 * 8社は12月25日(金)の値のままだった。平日に数えると平日の割合が低く出るので、
 * 仕事納めの28日から年末年始として分ける。
 */
function isYearEnd(iso: string): boolean {
  return /-(12-(28|29|30|31)|01-0[1-3])$/.test(iso);
}

/**
 * その日の日付で単価を出した社数。単価の日付を読み取れていない社は数えない。
 * それらの社の記録は取得日で付いているので、値を据え置いていても毎日1社ぶん増えてしまう。
 */
function publishers(companies: Record<string, unknown>): number {
  return Object.keys(companies).filter((id) => !isUndatedPrice(id)).length;
}

function addDays(iso: string, n: number): string {
  return new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}

export interface HolidayStat {
  date: string;
  name: string;
  /** その日の日付で価格を公表した社数 */
  publishing: number;
  /** 前日と違う値を出した社数 / 前日と比べられた社数。前日の記録が無ければ null */
  moved: number | null;
  comparable: number;
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  const a = [...values].sort((x, y) => x - y);
  return a[(a.length - 1) >> 1];
}

function mean(values: number[]): number | null {
  if (!values.length) return null;
  return values.reduce((x, y) => x + y, 0) / values.length;
}

export interface DayStat {
  day: DayLabel;
  /** その曜日を何日ぶん記録しているか */
  samples: number;
  /** その日の日付で価格を公表した社数の平均(単価の日付を読み取れていない社は数えない) */
  publishing: number;
  /**
   * 前日と1円でも違う値を出した社の割合(%)。
   * 日付が飛んでいる区間は数えない(前日と比べられないため)。
   */
  changedPct: number | null;
  /** changedPct を出せた日数 */
  changedSamples: number;
}

export interface WeekendMeasurement {
  purity: Purity;
  /** 記録している日数 */
  days: number;
  firstDate: string;
  lastDate: string;
  byDay: DayStat[];
  /** 日曜に値を変えた社の割合(%)。0 なら「日曜はどこも動かない」 */
  sundayChangedPct: number | null;
  /** 平日(月〜金。祝日と12/28〜1/3を除く)で値を変えた社の割合(%)の平均 */
  weekdayChangedPct: number | null;
  /** 土曜に値を変えた社の割合(%) */
  saturdayChangedPct: number | null;
  /**
   * 田中貴金属が土曜にも価格を出すようになった前と後で、土曜に値を変えた社の割合(%)。
   * どちらかが3回に満たなければ null
   */
  saturdayBeforeAfter: { beforePct: number; beforeDays: number; afterPct: number; afterDays: number } | null;
  /** 平日(祝日と12/28〜1/3を除く)に、その日の日付で価格を公表した社数の平均 */
  weekdayPublishing: number | null;
  /** 記録のある 12/28〜1/3(日付の昇順)。曜日・祝日の集計には入れず、ここだけで出す */
  yearEnds: HolidayStat[];
  /** 年末年始のうち土日を除いた日に、その日の日付で単価を出した社数の平均 */
  yearEndPublishing: number | null;
  /** 記録期間に入っている、平日に重なった祝日(日付の昇順) */
  holidays: HolidayStat[];
  /** 祝日に公表した社数の平均 */
  holidayPublishing: number | null;
  /** 祝日に値を変えた社の割合(%)。日ごとの割合の平均(曜日の数え方と同じ) */
  holidayChangedPct: number | null;
  /** 金曜から休み明けの最初の平日(ふつうは月曜)までの、掲載社の中央値の変化率(%) */
  weekendGaps: { from: string; to: string; pct: number; companies: number }[];
  /** weekendGaps のうち、動きがいちばん大きかったもの */
  largestGap: { from: string; to: string; pct: number; companies: number } | null;
}

export function measureWeekend(purity: Purity = "k24"): WeekendMeasurement | null {
  const { entries } = getCompanyPriceHistory();
  if (entries.length < 7) return null;

  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  const byDate = new Map(sorted.map((e) => [e.date, e.companies]));
  const dates = sorted.map((e) => e.date);

  // 曜日ごとの「公表した社数」と「前日と違う値を出した社の割合」
  const publishing: Record<string, number[]> = {};
  const changed: Record<string, number[]> = {};
  // 祝日と年末年始を除いた平日だけの分。曜日ごとの表は祝日も含めた実際の曜日で数える
  const plainPublishing: number[] = [];
  const plainChanged: number[] = [];
  const satBefore: number[] = [];
  const satAfter: number[] = [];
  const holidays: HolidayStat[] = [];
  const yearEnds: HolidayStat[] = [];

  for (let i = 0; i < dates.length; i++) {
    const date = dates[i];
    const day = dayOf(date);
    const today = byDate.get(date) ?? {};
    const yearEnd = isYearEnd(date);
    if (!yearEnd) (publishing[day] = publishing[day] ?? []).push(publishers(today));

    const holidayName = yearEnd ? "年末年始" : WEEKDAY_HOLIDAYS[date];
    const isPlainWeekday = !holidayName && day !== "土" && day !== "日";
    if (isPlainWeekday) plainPublishing.push(publishers(today));
    const holiday: HolidayStat | null = holidayName
      ? { date, name: holidayName, publishing: publishers(today), moved: null, comparable: 0 }
      : null;
    if (holiday) (yearEnd ? yearEnds : holidays).push(holiday);

    if (i === 0) continue;
    const prevDate = dates[i - 1];
    const gapDays = (Date.parse(`${date}T00:00:00Z`) - Date.parse(`${prevDate}T00:00:00Z`)) / 86_400_000;
    if (gapDays !== 1) continue; // 記録が飛んだ区間は「前日比」にならない

    const prev = byDate.get(prevDate) ?? {};
    let moved = 0;
    let comparable = 0;
    for (const id of Object.keys(today)) {
      const now = today[id]?.[purity];
      const before = prev[id]?.[purity];
      if (typeof now !== "number" || typeof before !== "number") continue;
      comparable++;
      if (now !== before) moved++;
    }
    if (comparable > 0) {
      const share = (moved / comparable) * 100;
      if (!yearEnd) (changed[day] = changed[day] ?? []).push(share);
      if (isPlainWeekday) plainChanged.push(share);
      if (day === "土" && !yearEnd) (date < TANAKA_SATURDAY_FROM ? satBefore : satAfter).push(share);
      if (holiday) {
        holiday.moved = moved;
        holiday.comparable = comparable;
      }
    }
  }

  const byDay: DayStat[] = DOW.map((day) => ({
    day,
    samples: publishing[day]?.length ?? 0,
    publishing: Math.round((mean(publishing[day] ?? []) ?? 0) * 10) / 10,
    changedPct: changed[day]?.length ? Math.round(mean(changed[day])!) : null,
    changedSamples: changed[day]?.length ?? 0,
  })).filter((d) => d.samples > 0);

  const holidayShares = holidays
    .filter((h) => h.moved !== null)
    .map((h) => ((h.moved as number) / h.comparable) * 100);

  // 金曜 → 休み明けの最初の平日。市場が閉まっている間に動いたぶんが、週明けにまとめて出る。
  const weekendGaps: WeekendMeasurement["weekendGaps"] = [];
  const isWeekend = (iso: string) => dayOf(iso) === "土" || dayOf(iso) === "日";
  for (const friday of dates) {
    if (dayOf(friday) !== "金") continue;
    // 金曜が12/28〜1/3に入る年は、その金曜の値も止まっているので、年内最後の平日から比べる
    let from = friday;
    if (isYearEnd(from)) while (isYearEnd(from) || isWeekend(from)) from = addDays(from, -1);
    // 月曜が祝日の週や年末年始は、月曜の値も止まったままなので、休み明けの最初の平日まで進める
    let to = addDays(friday, 3);
    while (WEEKDAY_HOLIDAYS[to] || isYearEnd(to) || isWeekend(to)) to = addDays(to, 1);
    if (!byDate.has(to)) continue;
    const a = byDate.get(from) ?? {};
    const b = byDate.get(to) ?? {};
    const pcts: number[] = [];
    for (const id of Object.keys(b)) {
      const before = a[id]?.[purity];
      const now = b[id]?.[purity];
      if (typeof before !== "number" || before <= 0 || typeof now !== "number") continue;
      pcts.push(((now - before) / before) * 100);
    }
    const m = median(pcts);
    if (m === null) continue;
    weekendGaps.push({ from, to, pct: Math.round(m * 100) / 100, companies: pcts.length });
  }

  const largestGap =
    weekendGaps.length === 0
      ? null
      : weekendGaps.reduce((best, g) => (Math.abs(g.pct) > Math.abs(best.pct) ? g : best));

  const round = (v: number | null) => (v === null ? null : Math.round(v));
  const round1 = (v: number | null) => (v === null ? null : Math.round(v * 10) / 10);

  return {
    purity,
    days: dates.length,
    firstDate: dates[0],
    lastDate: dates[dates.length - 1],
    byDay,
    sundayChangedPct: round(mean(changed["日"] ?? [])),
    weekdayChangedPct: round(mean(plainChanged)),
    weekdayPublishing: round1(mean(plainPublishing)),
    holidays,
    yearEnds,
    yearEndPublishing: round1(
      mean(yearEnds.filter((h) => !isWeekend(h.date)).map((h) => h.publishing)),
    ),
    holidayPublishing: round1(mean(holidays.map((h) => h.publishing))),
    holidayChangedPct: round(mean(holidayShares)),
    saturdayChangedPct: round(mean(changed["土"] ?? [])),
    saturdayBeforeAfter:
      satBefore.length < 3 || satAfter.length < 3
        ? null
        : {
            beforePct: Math.round(mean(satBefore)!),
            beforeDays: satBefore.length,
            afterPct: Math.round(mean(satAfter)!),
            afterDays: satAfter.length,
          },
    weekendGaps,
    largestGap,
  };
}

export interface YearEndShop {
  id: string;
  name: string;
  /** 12/28〜1/3のうち、その日の日付で単価を出した日(昇順) */
  dates: string[];
  /** 12/28より前の、いちばん新しい単価の日付 */
  before: string | null;
}

export interface YearEndByShop {
  /** 記録のある最初と最後の日 */
  from: string;
  to: string;
  /** 単価の日付が進んだ日が多い順。同じなら新しい日付まで出した店が先 */
  shops: YearEndShop[];
  /** 日付を読み取れていない店。値が前日の記録から変わった日 */
  undated: { name: string; changedOn: string[] }[];
  /** 期間中に当サイトが読めない日があり、数えていない店 */
  unread: string[];
}

/**
 * 年末年始に当サイトが店のページを読めない日があった社(年は12月の年)。
 * 読めなかっただけの店を「単価を更新していない」と書かないため、店ごとの一覧から外す。
 * 2026年: ゴールドミセスは12/24を最後に取得が止まっている。買取大吉は403で読めない日が多い。
 */
const YEAR_END_UNREAD: Record<string, string[]> = {
  "2026": ["goldmrs", "kaitori-daikichi"],
};

/** いちばん新しい年末年始について、どの店の単価の日付がいつ進んだか */
export function measureYearEndByShop(): YearEndByShop | null {
  const entries = [...getCompanyPriceHistory().entries].sort((a, b) => a.date.localeCompare(b.date));
  const season = (iso: string) =>
    iso.slice(5, 7) === "01" ? String(Number(iso.slice(0, 4)) - 1) : iso.slice(0, 4);
  const last = entries.filter((e) => isYearEnd(e.date)).at(-1);
  if (!last) return null;
  const year = season(last.date);
  const inSeason = entries.filter((e) => isYearEnd(e.date) && season(e.date) === year);
  const from = inSeason[0].date;
  const earlier = entries.filter((e) => e.date < from);
  const unreadIds = YEAR_END_UNREAD[year] ?? [];

  const shops: YearEndShop[] = [];
  const undated: YearEndByShop["undated"] = [];
  const unread: string[] = [];
  for (const c of getCompanies()) {
    const lastBefore = earlier.filter((e) => e.companies[c.id]).at(-1);
    const own = inSeason.filter((e) => e.companies[c.id]);
    if (!lastBefore && !own.length) continue;
    if (unreadIds.includes(c.id)) {
      unread.push(c.name);
    } else if (isUndatedPrice(c.id)) {
      const changedOn: string[] = [];
      let prev = lastBefore?.companies[c.id];
      for (const e of own) {
        const now = e.companies[c.id]!;
        // 片方にしか無い純度は、読み取りの抜けかもしれないので変化に数えない
        if (prev && (Object.keys(now) as Purity[]).some((p) => prev![p] !== undefined && prev![p] !== now[p])) {
          changedOn.push(e.date);
        }
        prev = now;
      }
      undated.push({ name: c.name, changedOn });
    } else {
      shops.push({ id: c.id, name: c.name, dates: own.map((e) => e.date), before: lastBefore?.date ?? null });
    }
  }
  shops.sort(
    (a, b) =>
      b.dates.length - a.dates.length ||
      (b.dates.at(-1) ?? b.before ?? "").localeCompare(a.dates.at(-1) ?? a.before ?? "") ||
      a.name.localeCompare(b.name, "ja"),
  );
  return { from, to: last.date, shops, undated, unread };
}
