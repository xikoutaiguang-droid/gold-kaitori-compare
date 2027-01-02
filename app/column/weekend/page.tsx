import type { Metadata } from "next";
import { formatRecordDay } from "@/lib/recordDay";
import Link from "next/link";
import { measureWeekend, measureYearEndByShop, type HolidayStat } from "@/lib/weekendPrices";
import JsonLd from "@/components/JsonLd";
import { articleJsonLd, columnBreadcrumb } from "@/lib/structuredData";
import OtherColumns from "@/components/OtherColumns";
import ColumnHero from "@/components/ColumnHero";

import {
  BENCHMARK_QUOTES,
  SHIPPING_DAY_QUOTE,
  TANAKA_SATURDAY_FROM,
  type WeekendQuote,
} from "@/lib/weekendQuotes";

const PATH = "/column/weekend";
const TITLE = "金は土日・祝日・年末年始に売ると損？ 買取価格が動く日の記録";

/**
 * 引用は lib/weekendQuotes.ts に置いてある。
 * 以前はこのページに直接書いていて、日次の照合の対象外だった。
 * 確認日も価格の最終記録日を流用していたので、誰も読み直していない日が
 * 「確認した日」として出ていた。読んだ日を書く。
 */
function Quote({ entry }: { entry: WeekendQuote }) {
  return (
    <blockquote className="mb-3 rounded-xl border border-border bg-surface p-4 text-sm leading-relaxed">
      <p>「{entry.quote}」</p>
      <footer className="mt-2 text-xs text-muted">
        出典:{" "}
        <a
          href={entry.sourceUrl}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="underline underline-offset-2"
        >
          {entry.label}
        </a>
        （当サイトが{entry.checkedAt}に確認）
      </footer>
    </blockquote>
  );
}

// 説明文の数字は測った結果から作る。記録が伸びれば日曜の割合も変わるので、
// 「日曜は動かない」と決め打ちで書かない。
export function generateMetadata(): Metadata {
  const m = measureWeekend("k24");
  if (!m) {
    return {
      title: TITLE,
      description:
        "土日に各社の買取価格がどう動くかを、毎日記録している価格から測ります。",
      alternates: { canonical: PATH },
    };
  }
  const sun = m.sundayChangedPct;
  return {
    title: TITLE,
    description:
      `掲載社の公表買取価格を${m.days}日間記録し、曜日ごとに測りました。` +
      `前日と違う値を出した社の割合は、平日が${m.weekdayChangedPct}%、土曜が${m.saturdayChangedPct}%、` +
      `日曜が${sun}%` +
      (m.holidayChangedPct !== null ? `、祝日が${m.holidayChangedPct}%` : "") +
      `です。土日や祝日に表示されている単価がいつのものか、週明けにどれだけ動くかをまとめています。`,
    alternates: { canonical: PATH },
  };
}

// getDay() は実行環境のタイムゾーン依存で、UTCのビルドだと曜日が1日ずれる。
// カレンダー上の日付として数える(lib/weekendPrices.ts の dayOf と同じ理由)。
function jaDate(iso: string): string {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!d) return iso;
  const w = ["日", "月", "火", "水", "木", "金", "土"][
    new Date(Date.UTC(Number(d[1]), Number(d[2]) - 1, Number(d[3]))).getUTCDay()
  ];
  return `${formatRecordDay(iso)}(${w})`;
}

const md = (iso: string) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`;
const pct = (v: number | null) => (v === null ? "—" : `${v}%`);
const signed = (v: number) => `${v > 0 ? "+" : ""}${v.toFixed(2)}%`;

/** 祝日・年末年始の1日ごとの記録 */
function HolidayList({ items }: { items: HolidayStat[] }) {
  return (
    <ul className="mb-3 border-y border-border divide-y divide-border/60">
      {items.map((h) => (
        <li key={h.date} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2.5 text-sm">
          <span className="grow">
            {jaDate(h.date)} {h.name}
          </span>
          <span className="shrink-0 tabular-nums">{h.publishing}社が公表</span>
          <span className="w-full text-right text-xs tabular-nums text-muted">
            {h.moved === null
              ? "前日の記録が無く、比べられません"
              : `前日と比べられた${h.comparable}社中、値を変えたのは${h.moved}社`}
          </span>
        </li>
      ))}
    </ul>
  );
}

export default function WeekendPage() {
  const m = measureWeekend("k24");

  if (!m) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-10">
        <p className="text-sm text-muted">
          曜日ごとに比べられるだけの記録がまだ足りないため、この記事を一時的に出していません。各社の価格を毎日記録しているので、日数がたまり次第また出します。
        </p>
      </div>
    );
  }

  const meta = generateMetadata();
  const yearEnd = measureYearEndByShop();
  const still = yearEnd?.shops.filter((s) => s.dates.length === 0) ?? [];
  const weekdayDays = m.byDay.filter((d) => !"土日".includes(d.day));
  const maxPublishing = Math.max(...m.byDay.map((d) => d.publishing));

  return (
    <div className="mx-auto max-w-2xl px-4 py-6 sm:py-10">
      <JsonLd data={[articleJsonLd(PATH, meta), columnBreadcrumb(PATH, meta)]} />

      <p className="mb-2 text-sm font-medium text-accent-strong">
        <Link href="/column" className="hover:underline">
          コラム
        </Link>
      </p>

      <h1 className="font-serif-jp mb-3 text-2xl font-semibold leading-snug sm:text-3xl">
        {TITLE}
      </h1>

      <ColumnHero href="/column/weekend" />

      <p className="mb-8 text-base leading-relaxed">
        土日や祝日に売ると損をするのか、という疑問があります。各社の公式サイトを見ても、そこに出ているのは今日の数字だけなので答えは出ません。掲載社の価格を{m.days}日ぶん記録してあるので、曜日ごとに測りました。
      </p>

      {/* ---- 0. 先に答え ---- */}
      <section className="mb-10 rounded-2xl border border-accent/30 bg-accent-soft/40 p-4 sm:p-5">
        <h2 className="font-serif-jp mb-2 text-base font-semibold">先に答え：休みの日に売ると損か</h2>
        <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm leading-relaxed">
          <li>
            休みの日だから必ず損、ということはありません。日曜と祝日は、多くの店が<strong>前の営業日の単価のまま</strong>です。前日と違う24金の単価を出した社は、平日の{pct(m.weekdayChangedPct)}に対して、土曜{pct(m.saturdayChangedPct)}、日曜{pct(m.sundayChangedPct)}
            {m.holidayChangedPct !== null && `、祝日${pct(m.holidayChangedPct)}`}でした。
          </li>
          <li>
            休みのあいだに動いた相場は、休み明けの単価にまとめて出ます。上がることも下がることもあり、どちらになるかは前もって分かりません。
          </li>
          <li>
            {m.yearEnds.length > 0 && m.yearEndPublishing !== null && m.weekdayPublishing !== null ? (
              <>
                年末年始(12月28日〜1月3日)は、土日を除いた日でも、その日の日付で単価を出した社が平均<strong>{m.yearEndPublishing.toFixed(1)}社</strong>でした。ふだんの平日は{m.weekdayPublishing.toFixed(1)}社です。店が開いているかと、出ている単価が何日のものかを先に確かめてください。
              </>
            ) : (
              "年末年始は、店が開いているかと、出ている単価が何日のものかを先に確かめてください。"
            )}
          </li>
        </ul>
        {m.holidays.length > 0 && (
          <p className="mt-3 text-sm">
            <a href="#holidays" className="font-medium text-accent-strong hover:underline">
              祝日の記録と、年末年始に売るときに確かめることを見る ↓
            </a>
          </p>
        )}
      </section>

      {/* ---- 1. 日曜 ---- */}
      <section className="mb-10">
        <h2 className="font-serif-jp mb-3 text-lg font-semibold">日曜は、値段が止まっています</h2>
        <div className="mb-4 rounded-xl border border-accent/30 bg-accent-soft/40 p-4">
          <p className="text-sm text-muted">前日と1円でも違う値を出した社の割合</p>
          <dl className="mt-2 flex flex-wrap items-baseline gap-x-6 gap-y-2">
            {[
              { k: "平日(祝日を除く)", v: m.weekdayChangedPct },
              { k: "土曜", v: m.saturdayChangedPct },
              { k: "日曜", v: m.sundayChangedPct },
            ].map((row) => (
              <div key={row.k} className="flex items-baseline gap-2">
                <dt className="text-sm text-muted">{row.k}</dt>
                <dd className="text-2xl font-bold tabular-nums text-accent-strong">{pct(row.v)}</dd>
              </div>
            ))}
          </dl>
        </div>
        <p className="mb-3 text-base leading-relaxed">
          {m.sundayChangedPct === 0 ? (
            <>
              日曜は<strong>0%</strong>でした。記録している{m.byDay.find((d) => d.day === "日")?.changedSamples}回の日曜のすべてで、価格を公表している社のどこも、土曜から1円も動かしていません。「日曜に様子を見る」ことに意味はない、ということです。
            </>
          ) : (
            <>
              日曜に値を変える社は{pct(m.sundayChangedPct)}しかありませんでした。平日の
              {pct(m.weekdayChangedPct)}と比べると、日曜はほぼ止まっているとみてよさそうです。
            </>
          )}
        </p>
        <p className="text-base leading-relaxed">
          一方で<strong>土曜は{pct(m.saturdayChangedPct)}</strong>の社が金曜と違う値を出しています。土日をひとまとめに「動かない」と考えると、土曜のぶんを取りこぼします。
        </p>
      </section>

      {/* ---- 2. なぜ止まるのか(一次情報) ---- */}
      <section className="mb-10">
        <h2 className="font-serif-jp mb-3 text-lg font-semibold">日曜が止まるのは、基準の価格が土曜のままだからです</h2>
        <p className="mb-3 text-base leading-relaxed">
          各社が単価を決めるときの目安になっている田中貴金属の地金価格が、日曜には新しくなりません。同社のページにこう書かれています。
        </p>
        {BENCHMARK_QUOTES.map((q) => (
          <Quote key={q.sourceId} entry={q} />
        ))}
        <p className="text-base leading-relaxed">
          つまり日曜に見えている数字は、土曜までに出た基準のまま置かれているものです。各社が公表している社数そのものも、土日は減ります。
        </p>
        <h3 className="mb-2 mt-6 text-base font-semibold">土曜の扱いは、2026年12月に変わりました</h3>
        <p className="mb-3 text-base leading-relaxed">
          11月までは、土曜に取りに行っても、同社の価格は金曜までの日付のままでした。当サイトの記録で土曜の日付の価格が出てきたのは{jaDate(TANAKA_SATURDAY_FROM)}からです。同じころ、「前日比は、土日・祝日を除く前営業日」と比べるという注記も、上の文に替わっています。
        </p>
        {m.saturdayBeforeAfter && (
          <p className="mb-3 text-base leading-relaxed">
            では、買取店も土曜に動くようになったのか。金曜と違う24金の単価を出した社は、変わる前の土曜{m.saturdayBeforeAfter.beforeDays}回で平均{pct(m.saturdayBeforeAfter.beforePct)}、変わった後の{m.saturdayBeforeAfter.afterDays}回で平均<strong>{pct(m.saturdayBeforeAfter.afterPct)}</strong>です。
            {Math.abs(m.saturdayBeforeAfter.afterPct - m.saturdayBeforeAfter.beforePct) < 10
              ? "いまのところ、はっきりした違いは出ていません。"
              : m.saturdayBeforeAfter.afterPct > m.saturdayBeforeAfter.beforePct
                ? "いまのところ、変わった後のほうが動く店が多くなっています。"
                : "いまのところ、変わった後のほうが動く店は少なくなっています。"}
            {m.saturdayBeforeAfter.afterDays < 10 && "変わった後の回数がまだ少ないので、傾向と言えるのは先になります。"}
          </p>
        )}
        <p className="text-base leading-relaxed">
          土曜に売るなら、店の単価が土曜の日付か、金曜のままかを見てください。基準が動いていても、店の単価に入っているとはかぎりません。
        </p>
      </section>

      {/* ---- 3. 曜日ごとの表 ---- */}
      <section className="mb-10">
        <h2 className="font-serif-jp mb-3 text-lg font-semibold">曜日ごとの記録</h2>
        <ul className="border-y border-border divide-y divide-border/60">
          {m.byDay.map((d) => {
            const quiet = d.day === "日" || d.day === "土";
            return (
              <li key={d.day} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2.5">
                <span className={`w-8 shrink-0 text-sm ${quiet ? "font-semibold text-accent-strong" : ""}`}>
                  {d.day}
                </span>
                <span className="flex grow items-center gap-2">
                  <span
                    className="h-2 rounded-full bg-accent/60"
                    style={{ width: `${Math.round((d.publishing / maxPublishing) * 100)}%` }}
                  />
                </span>
                <span className="shrink-0 text-right text-sm tabular-nums">
                  {d.publishing.toFixed(1)}
                  <span className="ml-0.5 text-xs text-muted">社が公表</span>
                </span>
                <span className="w-full text-right text-xs tabular-nums text-muted sm:w-28">
                  値を変えた社 {pct(d.changedPct)}
                </span>
              </li>
            );
          })}
        </ul>
        <p className="mt-2 text-xs leading-relaxed text-muted">
          「公表」は、その日の日付で価格を出していた社の平均です。店のページから単価の日付を読み取れていない社は数えていません。平日は
          {Math.min(...weekdayDays.map((d) => d.publishing)).toFixed(1)}〜
          {Math.max(...weekdayDays.map((d) => d.publishing)).toFixed(1)}社、土曜は{m.byDay.find((d) => d.day === "土")?.publishing.toFixed(1)}社、日曜は{m.byDay.find((d) => d.day === "日")?.publishing.toFixed(1)}社でした。出していない社は、前の営業日の値がそのまま置かれています。
        </p>
      </section>

      {/* ---- 4. 週明け ---- */}
      {m.weekendGaps.length > 0 && (
        <section className="mb-10">
          <h2 className="font-serif-jp mb-3 text-lg font-semibold">動かなかったぶんは、休み明けにまとめて出ます</h2>
          <p className="mb-3 text-base leading-relaxed">
            値が止まっていても、世界の金相場は動いています。金曜から休み明けの最初の平日(ふつうは月曜、月曜が祝日ならその次の平日)までに、掲載社の24金の単価がどれだけ変わったかを記録から拾いました。
            {m.yearEnds.length > 0 && "金曜が12月28日〜1月3日に入る年は、年内最後の平日から比べています。"}
          </p>
          <ul className="mb-3 border-y border-border divide-y divide-border/60">
            {m.weekendGaps.map((g) => (
              <li key={g.from} className="flex flex-wrap items-baseline gap-x-3 py-2.5 text-sm">
                <span className="grow">
                  {jaDate(g.from)} → {g.from.slice(0, 4) === g.to.slice(0, 4) ? jaDate(g.to).replace(/^\d{4}年/, "") : jaDate(g.to)}
                </span>
                <span
                  className={`shrink-0 font-semibold tabular-nums ${
                    g.pct > 0 ? "text-emerald-700 dark:text-emerald-400" : "text-foreground/80"
                  }`}
                >
                  {signed(g.pct)}
                </span>
                <span className="w-full text-right text-xs text-muted sm:w-20">{g.companies}社の中央値</span>
              </li>
            ))}
          </ul>
          {m.largestGap && Math.abs(m.largestGap.pct) > 0 && (
            <p className="text-base leading-relaxed">
              いちばん大きかったのは{jaDate(m.largestGap.from)}から{jaDate(m.largestGap.to)}の
              <strong className="mx-1 tabular-nums">{signed(m.largestGap.pct)}</strong>です。休みのぶんが週明けに一度に乗るので、平日1日ぶんより大きく動くことがあります。
            </p>
          )}
        </section>
      )}

      {/* ---- 祝日と年末年始 ---- */}
      {m.holidays.length > 0 && (
        <section id="holidays" className="mb-10 scroll-mt-20">
          <h2 className="font-serif-jp mb-3 text-lg font-semibold">祝日と年末年始に売るとき</h2>
          <p className="mb-3 text-base leading-relaxed">
            記録している期間に、平日に重なった祝日が{m.holidays.length}日ありました。その日の日付で単価を出した社は平均{m.holidayPublishing?.toFixed(1)}社で、祝日を除く平日の{m.weekdayPublishing?.toFixed(1)}社より
            {(m.holidayPublishing ?? 0) < (m.weekdayPublishing ?? 0) ? "少なくなっています" : "少なくはありませんでした"}。
          </p>
          <HolidayList items={m.holidays} />
          <p className="mb-3 text-base leading-relaxed">
            当サイトが各社の価格を記録し始めたのは{m.firstDate.slice(0, 4)}年{Number(m.firstDate.slice(5, 7))}月です。{m.yearEnds.length > 0
              ? "下は、年末年始(12月28日〜1月3日)の記録です。曜日や祝日の割合には混ぜていません。"
              : "年末年始の記録は、たまり次第ここに足します。それまでは、上の祝日の動きを手がかりにしてください。"}
          </p>
          {m.yearEnds.length > 0 && <HolidayList items={m.yearEnds} />}
          <p className="mb-3 text-xs leading-relaxed text-muted">
            比べた社数が公表した社数より多い日があるのは、単価の日付を読み取れていない店(買取エリートなど)を、公表した社数には入れず、金額が変わったかどうかだけ見ているためです。
          </p>
          {yearEnd && (
            <div id="year-end-shops" className="mb-4 scroll-mt-20">
              <h3 className="mb-2 mt-6 text-base font-semibold">年末年始に、どの店の単価の日付が進んだか</h3>
              <p className="mb-3 text-base leading-relaxed">
                {jaDate(yearEnd.from)}から{jaDate(yearEnd.to)}までの記録を、店ごとに並べました。単価の日付を読み取れている{yearEnd.shops.length}社のうち、この間に一度も日付が進まなかった店は<strong>{still.length}社</strong>です。
              </p>
              <ul className="mb-3 border-y border-border divide-y divide-border/60">
                {yearEnd.shops.map((s) => (
                  <li key={s.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2.5 text-sm">
                    <Link href={`/company/${s.id}`} className="grow underline-offset-2 hover:underline">
                      {s.name}
                    </Link>
                    <span className="text-right text-xs tabular-nums text-muted">
                      {s.dates.length > 0
                        ? s.dates.map(md).join("・")
                        : `進まず${s.before ? `(${md(s.before)}の単価のまま)` : ""}`}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mb-3 text-xs leading-relaxed text-muted">
                日付は、その日の日付で単価を出していた日です。日付が進んでも、金額が前日と同じことはあります。店が開いているかどうかを示すものではありません。
                {yearEnd.undated.length > 0 &&
                  `${yearEnd.undated.map((u) => u.name).join("・")}は、店のページから単価の日付を読み取れていないため、金額が変わった日で見ています(${yearEnd.undated
                    .map((u) => `${u.name}は${u.changedOn.length ? u.changedOn.map(md).join("・") : "変化なし"}`)
                    .join("、")})。`}
                {yearEnd.unread.length > 0 &&
                  `${yearEnd.unread.join("・")}は、当サイトが読めない日があったので入れていません。`}
              </p>
            </div>
          )}
          {m.yearEnds.length > 0 && (
            <p className="mb-3 text-base leading-relaxed">
              単価が前の日付のままでも、店がその値段で買っていることはあります。ただ、そのあいだに相場が動いていると、休み明けにまとめて変わることがあります。古い日付の単価を見て出かけると、店で聞く金額と違うことがあります。通信の都合で当サイトが読めなかった社も、この社数には入っていません。
            </p>
          )}
          <p className="mb-3 text-base leading-relaxed">
            年末年始に売るなら、次の3つを先に確かめると行き違いが減ります。
          </p>
          <ul className="mb-3 flex list-disc flex-col gap-1.5 pl-5 text-base leading-relaxed">
            <li>
              <strong>店が開いているか。</strong>年末年始の休みは店ごとに違い、同じ会社でも店舗で違うことがあります。公式サイトのお知らせか電話で確かめてください。
            </li>
            <li>
              <strong>出ている単価が何日のものか。</strong>公表日が年内の日付のままなら、査定の日にその単価が使われるかを店に聞いてください。
            </li>
            <li>
              <strong>宅配なら、いつ届いて、いつの単価で査定されるか。</strong>店が休みのあいだに届くと、査定は休み明けになることがあります。
            </li>
          </ul>
          <p className="text-base leading-relaxed">
            今日の単価とその公表日は、
            <Link href="/price/k18" className="underline underline-offset-2 hover:text-accent">
              18金
            </Link>
            や
            <Link href="/price/k24" className="underline underline-offset-2 hover:text-accent">
              24金
            </Link>
            のページに社ごとに並べています。
          </p>
        </section>
      )}

      {/* ---- 5. 送る場合 ---- */}
      <section className="mb-10">
        <h2 className="font-serif-jp mb-3 text-lg font-semibold">送って売る場合は、着いた日の値段になることがあります</h2>
        <p className="mb-3 text-base leading-relaxed">
          店頭に持ち込むなら、その場の金額を見てから決められます。宅配買取は、申し込んだ日ではなく品物が届いた日の価格で査定すると書いている社があります。
        </p>
        <Quote entry={SHIPPING_DAY_QUOTE} />
        <p className="mb-3 text-base leading-relaxed">
          金曜の夕方に出すと、着くのは週明けになります。そのあいだに上の表のぶんだけ動いていることがある、ということです。どの日の価格を使うかは店によって違うので、送る前にその社の記載を確かめてください。返送料や少額のときの差し引きは
          <Link href="/column/mail-in-purchase" className="underline underline-offset-2 hover:text-accent">
            宅配買取の記事
          </Link>
          にまとめています。
        </p>
        <p className="text-base leading-relaxed">
          なお、どの曜日に売るかより、どの店に売るかのほうが金額を動かすことが多いです。これも記録から測っていて、
          <Link href="/column/timing-vs-shop" className="underline underline-offset-2 hover:text-accent">
            売る日と売る店、どちらが金額を動かすのか
          </Link>
          で比べています。今日の各社の順位は
          <Link href="/compare" className="underline underline-offset-2 hover:text-accent">
            相場比較
          </Link>
          で見られます。
        </p>
      </section>

      <section className="mb-10 rounded-xl border border-border bg-surface p-4">
        <h2 className="font-serif-jp mb-2 text-base font-semibold">この記録について</h2>
        <p className="text-xs leading-relaxed text-muted">
          各社が公式サイトで公表している買取参考価格を、当サイトが毎日くりかえし取得して記録したものです。期間は{jaDate(m.firstDate)}から{jaDate(m.lastDate)}までの{m.days}日ぶんで、日付はその社が価格を公表した日です(日付を読み取れていない社だけは、当サイトが取得した日)。「値を変えた社の割合」は、前日と当日の両方で価格を取れた社だけで数えています。記録が飛んだ区間は前日比にならないため除いています。{m.yearEnds.length > 0 && "12月28日〜1月3日は、曜日ごとの数にも祝日の数にも入れていません。"}買取店の公式サイトは自社の当日の価格しか載せないので、曜日ごとの比較は記録している側でしか作れません。数字はページを作るたびに最新の記録から計算し直しています。
        </p>
      </section>

      <OtherColumns current={PATH} />
    </div>
  );
}
