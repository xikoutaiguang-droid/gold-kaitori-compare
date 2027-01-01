import rawCompanies from "@/data/companies.json";
import rawReferenceRate from "@/data/referenceRate.json";
import rawOutlook from "@/data/futuresOutlook.json";
import type { Company, Purity, Region } from "@/lib/types";
import { isUndatedPrice } from "@/lib/undatedPrices";

export interface ReferenceRate {
  source: string;
  sourceUrl: string;
  prices: Partial<Record<Purity, number>>;
  updatedAt: string;
  notes: string;
}

export function getReferenceRate(): ReferenceRate {
  return rawReferenceRate as ReferenceRate;
}

export type ReliabilityTier = "high" | "medium" | "low";

export const RELIABILITY_LABELS: Record<ReliabilityTier, string> = {
  high: "十分なサンプル",
  medium: "参考程度",
  low: "サンプル少なめ・要注意",
};

/**
 * 口コミサンプルの統計的な厚みを大まかに3段階で判定する。
 * 個々のレビューが本物かどうか(やらせ等)を検証するものではなく、
 * あくまで「サンプル店舗数・レビュー総数がどれだけ集まっているか」の目安。
 * 単一店舗のサンプルはチェーン全体の代表値として弱いため、件数に関わらずlow扱いにする。
 */
export function reviewReliability(gr: NonNullable<Company["googleReview"]>): ReliabilityTier {
  if (gr.sampleSize <= 1) return "low";
  if (gr.totalReviewCount >= 1000) return "high";
  if (gr.totalReviewCount >= 100) return "medium";
  return "low";
}

/**
 * これより古い公表価格は、同じ日の横並び比較に使えないものとして扱う。
 *
 * 金価格は日々動くので、数日前の数字を今日の数字の隣に並べて順位を付けると、
 * その社を実態より高くも低くも見せてしまう。実際になんぼやの取得元JSONが
 * 10か月更新されておらず、約2,100円/g低い価格で17位に並べていた。
 *
 * 取得スクリプトの側にも「古ければ無効化すること」という警告はあったが、
 * 人が読んで対応する前提の警告は動かなかった。だからここで、
 * 誰が見ていなくても古い価格が比較に入らないようにする。
 */
export const PRICE_MAX_AGE_DAYS = 10;

function daysBetween(iso: string, today: Date): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const d = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const t = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  return Math.round((t - d) / 86400000);
}

/**
 * 当サイトがその社のページを最後に読めてから、これより日が経ち、かつ
 * その間に金相場が UNCONFIRMED_MARKET_MOVE_PCT 以上動いていたら、
 * PRICE_MAX_AGE_DAYS 以内でも比較から外す。
 *
 * きっかけ: ゴールドミセスは手元のPCでしか取得できず、その定期実行が
 * 2026-11-16 から止まった。11/20 に金が1日で約5%下がり(大阪取引所の限日先物
 * 19,062→18,043円/g)、11/23 には 11/16 時点から -8.1%。他社は下がった値を
 * 出しているのに、ゴールドミセスだけ下がる前の値のまま残り、K24・K18・Pt900 の
 * すべてで1位に見えていた(Pt900 は2位より約1,300円/g高い)。
 *
 * 公表日(updatedAt)ではなく取得日(fetchedAt)で見るのは、店が週末や連休に
 * 価格を更新しないのは「その価格で今も買っている」ことだから。今日ページを読めて
 * 公表日が3日前なら、それが店の今の価格。読めていないときだけ、今も同じかが分からない。
 *
 * 3日・3%の根拠: 記録している先物(2026-09-04〜、81日)で、3日あけの値動きは
 * 中央値1.6%、90%点4.0%。店どうしの上位の差はK18で1g数百円(1〜2%)なので、
 * 3%動けば順位が入れ替わりうる。週末に1回取れなかった程度では外れない。
 *
 * 2026-12-13 に 3% → 2% に下げた。買取大吉の取得が 12/08 から403で止まり、
 * 12/13 までに先物は -2.77%(19,420→18,883円/g)動いたが3%に届かず、12/08 の値のまま
 * K14・K10 で1位、K24・K18 で2位に並んでいた(それまで毎日同額だったおたからやは、
 * 同じ間に K24 21,118→20,649円と -2.2% 下げていた)。直近28日の記録で、1位と3位の差は
 * K24 が中央値0.58%・90%点1.79%、K18 が中央値0.53%・90%点1.98%。上位の並びを
 * 入れ替えるには2%で足りる。この判定は「3日を超えてページを読めていない社」にだけ
 * かかるので、取得できている社が週末に価格を据え置いても外れない。
 */
export const UNCONFIRMED_MAX_DAYS = 3;
export const UNCONFIRMED_MARKET_MOVE_PCT = 2;

/** 先物の記録のうち、その日以前でいちばん新しい日の値 */
function spotOnOrBefore(date: string): number | null {
  const entries = (rawOutlook as { entries: { date: string; spotPrice: number }[] }).entries;
  let found: number | null = null;
  for (const e of entries) {
    if (e.date <= date && typeof e.spotPrice === "number") found = e.spotPrice;
  }
  return found;
}

/** 取得日。日本時間の日付で見る(先物の記録日も日本時間) */
function fetchedDayJst(fetchedAt: string | undefined): string | null {
  if (!fetchedAt) return null;
  const t = new Date(fetchedAt);
  if (Number.isNaN(t.getTime())) return null;
  return new Date(t.getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10);
}

/** 取得が止まってから金相場がどれだけ動いたか(%)。比べられなければ null */
function marketMoveSinceFetch(fetchedAt: string | undefined, today: Date): { days: number; pct: number } | null {
  const fetchedDay = fetchedDayJst(fetchedAt);
  if (!fetchedDay) return null;
  const days = daysBetween(fetchedDay, today);
  if (days === null || days <= UNCONFIRMED_MAX_DAYS) return null;
  const entries = (rawOutlook as { entries: { date: string; spotPrice: number }[] }).entries;
  const latest = entries[entries.length - 1];
  const before = spotOnOrBefore(fetchedDay);
  if (!latest || !before) return null;
  return { days, pct: ((latest.spotPrice - before) / before) * 100 };
}

/**
 * これ未満のレビュー件数では、平均を出さない。
 *
 * 2026年10月14日に鑑定空間(横浜の1店舗)を掲載したとき、Googleの口コミが
 * 1件だけで、その1件が★1だった。収集スクリプトはそのまま「平均1.0」として
 * 書き込む。件数が少ないことを注記で添えても、画面には★1が出る。
 *
 * 1件の平均は平均ではない。実在する店に当サイトの判断で★1を掲げることになり、
 * それは当たっているかもしれないし外れているかもしれない。分からないものを
 * 分からないまま出さないという扱いは、価格のほうで既にやっている(PRICE_MAX_AGE_DAYS)。
 * 口コミにも同じ線を引く。
 *
 * 件数そのものは data/companies.json に残す。取り直す手間を増やさないためと、
 * あとで線を引き直せるようにするため。消すのは表示だけ。
 */
export const MIN_REVIEWS_TO_SHOW = 10;

export function getCompanies(): Company[] {
  const today = new Date();
  return (rawCompanies as Company[]).map((raw) => {
    // 口コミが薄すぎる社は、平均を持たせない。件数で判断し、星は出さない
    const c =
      raw.googleReview && raw.googleReview.totalReviewCount < MIN_REVIEWS_TO_SHOW
        ? { ...raw, googleReview: undefined }
        : raw;
    if (!c.priceData.updatedAt) return c;
    const age = daysBetween(c.priceData.updatedAt, today);
    if (age !== null && age <= PRICE_MAX_AGE_DAYS) {
      const move = marketMoveSinceFetch(c.priceData.fetchedAt, today);
      if (!move || Math.abs(move.pct) < UNCONFIRMED_MARKET_MOVE_PCT) return c;
      return {
        ...c,
        priceData: {
          ...c.priceData,
          prices: {},
          staleDays: age,
          unconfirmed: { days: move.days, marketMovePct: Math.round(move.pct * 10) / 10 },
        },
      };
    }
    if (age === null) return c;
    // 価格そのものは捨てるが、更新日と経過日数は残す。
    // 「公表していない」のではなく「取得できている値が古い」ことを
    // ページ側で正しく説明できるようにするため。
    // ページを最近も読めているなら、古いのは店が出している単価の日付のほう。
    // 2026〜27年の年末年始は8社が12月25日の単価のままで、1月5日にそろって10日を超える。
    // それを「当サイトが取得できていない」と書くと事実と違う。
    const fetchedDay = fetchedDayJst(c.priceData.fetchedAt);
    const sinceFetch = fetchedDay ? daysBetween(fetchedDay, today) : null;
    const oldDateOnPage = sinceFetch !== null && sinceFetch <= UNCONFIRMED_MAX_DAYS;
    return { ...c, priceData: { ...c.priceData, prices: {}, staleDays: age, oldDateOnPage } };
  });
}

/**
 * 当サイトが価格を取りに行った日時を、日本時間の「9月22日 15:01 取得」形式にする。
 *
 * 1日に複数回価格を動かす店があるので(コメ兵は田中貴金属の建値公表後と14時ごろの2回)、
 * 日付だけでは朝の値か午後の値かが分からない。当サイトの取得は10:00と15:00の2回。
 */
export function formatFetchedAt(iso: string | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  // JST固定。読む人の端末の時計に合わせると、同じ価格が別の時刻に見えてしまう。
  const jst = new Date(d.getTime() + 9 * 3600 * 1000);
  const mm = jst.getUTCMonth() + 1;
  const dd = jst.getUTCDate();
  const hh = String(jst.getUTCHours()).padStart(2, "0");
  const mi = String(jst.getUTCMinutes()).padStart(2, "0");
  return `${mm}月${dd}日 ${hh}:${mi}`;
}

/** 「2026-09-25」を「9月25日」にする。表示用 */
export function formatPriceDay(iso: string | undefined | null): string | null {
  if (!iso) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${Number(m[2])}月${Number(m[3])}日` : iso;
}

export interface PriceDateSummary {
  /** 公表日ごとの社数。新しい日が先。日付を読み取れていない社(undated)は入れない */
  byDate: { date: string; count: number }[];
  /** 単価の日付を読み取れておらず、取得日しか分からない社数 */
  undated: number;
  /** いちばん新しい公表日 */
  latest: string | null;
  /** 当サイトが最後に価格を取りに行った時刻(ISO) */
  fetchedAt: string | null;
  /** 価格を出せている社数 */
  priced: number;
}

/**
 * 表示している価格が「いつのものか」をまとめる。
 *
 * トップページは各社の価格を並べておきながら、日付をどこにも出していなかった。
 * 「本日の買取価格ランキング」とだけ書いていたが、各社の公表日は揃わないし、
 * 当サイトの取得は1日3回なので、今日の日付が入っているとは限らない。
 * /about には「ページ内に更新日を必ず表示している」と書いてあり、そこも守れていなかった。
 *
 * 日付は各社が価格を公表した日(updatedAt)で、当サイトが取りに行った時刻(fetchedAt)とは
 * 別物。前者が「いつの価格か」、後者が「いつ確認したか」なので、両方出す。
 */
export function priceDateSummary(companies: Company[] = getCompanies()): PriceDateSummary {
  const priced = companies.filter((c) => Object.keys(c.priceData.prices).length > 0);

  const counts = new Map<string, number>();
  for (const c of priced) {
    const d = c.priceData.updatedAt;
    if (!d || isUndatedPrice(c.id)) continue;
    counts.set(d, (counts.get(d) ?? 0) + 1);
  }
  const byDate = [...counts.entries()]
    .map(([date, count]) => ({ date, count }))
    .sort((a, b) => (a.date < b.date ? 1 : -1));

  const fetchedAt = priced
    .map((c) => c.priceData.fetchedAt)
    .filter((v): v is string => Boolean(v))
    .sort()
    .pop();

  return {
    byDate,
    undated: priced.filter((c) => isUndatedPrice(c.id)).length,
    latest: byDate[0]?.date ?? null,
    fetchedAt: fetchedAt ?? null,
    priced: priced.length,
  };
}

/** 鮮度の判定を通していない元データ。古さそのものを点検したいとき用 */
export function getCompaniesUnfiltered(): Company[] {
  return rawCompanies as Company[];
}

export function getCompaniesWithPurity(purity: Purity): Company[] {
  return getCompanies().filter((c) => c.priceData.prices[purity] !== undefined);
}

export function filterByRegion(companies: Company[], region: Region | "全国"): Company[] {
  if (region === "全国") return companies;
  return companies.filter((c) => c.regions.includes("全国") || c.regions.includes(region));
}

export const ALL_REGIONS: Region[] = [
  "全国",
  "北海道",
  "東北",
  "関東",
  "中部",
  "東海",
  "近畿",
  "中国",
  "四国",
  "九州・沖縄",
];

export type CriteriaId = "major" | "highPrice" | "trusted" | "hospitality";

export const DIAGNOSIS_CRITERIA: { id: CriteriaId; label: string; description: string }[] = [
  {
    id: "major",
    label: "大手に任せたい",
    description: "店舗数が多く、知名度の高い大手チェーンを優先します。",
  },
  {
    id: "highPrice",
    label: "とにかく高価買取",
    description: "選択した純度の買取参考価格が高い会社を優先します。",
  },
  {
    id: "trusted",
    label: "安心した買取ができる店",
    description: "運営規模・上場や資本提携の有無など公開情報から算出した信頼度スコアで優先します。",
  },
  {
    id: "hospitality",
    label: "接客・会話も楽しみたい",
    description:
      "代表的な店舗のGoogle口コミ評価(サンプリング値)が高い会社を優先します。全店舗の集計ではない参考値です。",
  },
];

/**
 * 選択された基準ごとに順位(1位=最良)を算出し、選択基準の平均順位が小さい順(=総合的に良い順)に並べる。
 * 単純な平均順位方式を採用しているのは、基準ごとの単位が異なる(店舗数/円/スコア)ため、
 * 加重和よりも「どの基準でも上位に来る会社が総合的に評価される」方式の方が説明しやすいため。
 */
/**
 * 各基準での「値」。取れていない場合は null を返し、0 を代入しない。
 *
 * 以前は `storeCount ?? 0` と書いていたため、店舗数を公表していない会社が
 * 「0店舗」として最下位に並んでいた。掲載しているmajor区分10社のうち6社が
 * 非公表なので、コメ兵やなんぼやのような大手が「大手に任せたい」で消えていた。
 * 口コミ(`avgRating ?? 0`)も同じで、未取得の5社が★0.0の店として扱われていた。
 * 公表していないことは、実在する最低値より悪い評価にはならない。
 */
function valueFor(criterion: CriteriaId, purity: Purity, pool: Company[]): (c: Company) => number | null {
  switch (criterion) {
    case "major": {
      // 規模の問いに答えるのは tier(major/midsize/boutique)で、店舗数はその中の目安。
      // 非公表の社は、同じ tier で公表している社の中央値とみなす。
      // プール全体の中位に置くと tier をまたいでしまい、大手が中堅より下に出る。
      const medianByTier = new Map<Company["tier"], number>();
      for (const tier of ["major", "midsize", "boutique"] as const) {
        const known = pool
          .filter((c) => c.tier === tier && c.storeCount !== null)
          .map((c) => c.storeCount as number)
          .sort((x, y) => x - y);
        if (known.length) medianByTier.set(tier, known[(known.length - 1) >> 1]);
      }
      return (c) => {
        const count = c.storeCount ?? medianByTier.get(c.tier) ?? null;
        return count === null ? null : TIER_BASE[c.tier] + count;
      };
    }
    case "highPrice":
      return (c) => c.priceData.prices[purity] ?? null;
    case "trusted":
      return (c) => c.trustScore;
    case "hospitality":
      return (c) => c.googleReview?.avgRating ?? null;
    default:
      return () => null;
  }
}

/** tier の順序を数値にしたもの。同じ tier 内で店舗数が効くよう十分に離す */
const TIER_BASE: Record<Company["tier"], number> = {
  major: 2_000_000,
  midsize: 1_000_000,
  boutique: 0,
};

/**
 * 値の大きい順に1位から並べる。値が無い社は最下位にせず、
 * 値がある社の中央の順位に置く。有利にも不利にもしないための扱い。
 */
function rankWithUnknowns(
  pool: Company[],
  value: (c: Company) => number | null,
): Map<string, number> {
  const known = pool
    .map((c) => ({ c, v: value(c) }))
    .filter((x): x is { c: Company; v: number } => x.v !== null && Number.isFinite(x.v))
    .sort((a, b) => b.v - a.v);

  const ranks = new Map<string, number>();
  known.forEach((x, i) => ranks.set(x.c.id, i + 1));

  const medianRank = known.length ? (known.length + 1) / 2 : 1;
  for (const c of pool) if (!ranks.has(c.id)) ranks.set(c.id, medianRank);
  return ranks;
}

export function diagnose(
  companies: Company[],
  criteria: CriteriaId[],
  purity: Purity
): { company: Company; avgRank: number }[] {
  const priced = companies.filter((c) => c.priceData.prices[purity] !== undefined);
  const pool = priced.length > 0 ? priced : companies;

  if (criteria.length === 0) {
    return pool.map((company) => ({ company, avgRank: 0 }));
  }

  const ranks = new Map<string, number[]>();
  for (const c of pool) ranks.set(c.id, []);

  for (const criterion of criteria) {
    const value = valueFor(criterion, purity, pool);
    const ranked = rankWithUnknowns(pool, value);
    for (const [id, rank] of ranked) ranks.get(id)!.push(rank);
  }

  return pool
    .map((company) => {
      const r = ranks.get(company.id)!;
      const avgRank = r.reduce((sum, v) => sum + v, 0) / r.length;
      return { company, avgRank };
    })
    .sort((a, b) => a.avgRank - b.avgRank);
}
