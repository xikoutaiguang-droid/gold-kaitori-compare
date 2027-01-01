import type { Metadata } from "next";
import { getPriceHistory } from "@/lib/priceHistory";
import { getFuturesOutlook, getLatestOutlookEntry, resolveOutlookHistory } from "@/lib/futuresOutlook";
import PersonalTrend from "@/components/PersonalTrend";
import FuturesOutlook from "@/components/FuturesOutlook";
import Link from "next/link";
import { measureTimingVsShop } from "@/lib/timingVsShop";
import RelatedColumns from "@/components/RelatedColumns";
import JsonLd from "@/components/JsonLd";
import { priceDatasetJsonLd } from "@/lib/structuredData";
import { measureTrendSummary, TREND_PURITIES } from "@/lib/trendSummary";
import { measureMonthlyTrend } from "@/lib/monthlyTrend";
import { DROP_THRESHOLD, measureAfterDrop } from "@/lib/afterDrop";
import { formatPriceDay } from "@/lib/companies";
import { PURITY_LABELS } from "@/lib/types";

export const metadata: Metadata = {
  title: "金は今が売り時？買取相場の推移で確認する",
  description:
    `金・貴金属の買取相場の推移を、当サイトが${getPriceHistory().recordingStartedAt.slice(0, 4)}年${Number(getPriceHistory().recordingStartedAt.slice(5, 7))}月から毎日記録している各社の公表買取価格の平均で示します。K24・K18・プラチナの最高値と最安値の日付、月ごとの平均と為替の影響、大きく下がった日のあと価格が戻ったか、売るタイミングを考えるための材料をまとめています。投資助言ではありません。`,
  alternates: { canonical: "/trend" },
};

const factors = [
  {
    title: "国際的な金価格(ドル建て)の動き",
    body: "金は世界共通のドル建て価格(トロイオンス単位)で取引されており、これが国内の買取価格の土台になります。",
  },
  {
    title: "為替レート(円安・円高)",
    body: "国際価格が同じでも、円安が進むと円換算の国内価格は上がりやすく、円高になると下がりやすい傾向があります。",
  },
  {
    title: "買取店ごとの手数料・マージン差",
    body: "同じ相場でも各社の買取価格には差があります。売るタイミングだけでなく、どの店に売るかも金額に影響します。",
  },
];

const faq = [
  {
    q: "グラフの価格はどこの会社の値段ですか？",
    a: "特定1社の価格ではなく、当サイトが把握している複数社の公表買取価格(K24/K18/Pt850/シルバー)を単純平均した、市場全体の目安です。",
  },
  {
    q: "「売り時」を教えてくれますか？",
    a: "いいえ。当サイトは投資助言を行うものではなく、将来の価格を予測するものでもありません。あくまで過去の推移を確認する材料として提供しています。売却の判断はご自身の状況(急ぎで現金化したいか、長期保有できるか等)に基づいて行ってください。",
  },
  {
    q: "いつからの記録ですか？",
    a: `当サイトの日次記録は${getPriceHistory().recordingStartedAt}に始めたもので、それより前に遡ったデータは持っていません(最新は${getPriceHistory().entries.at(-1)?.date ?? "-"}、${getPriceHistory().entries.length}日分)。同じブラウザで2日以上ご覧いただくと、グラフで「あなたが見始めてから」の期間も選べます。`,
  },
  {
    q: "「予想」はどうやって出しているのですか？",
    a: "当サイト独自の予想は行っていません。大阪取引所が公表している金先物(取引所で日々売買されている将来受渡の契約価格)の清算値段をそのまま引用しています。多くの市場参加者の売買によって決まる価格のため、一つの目安として参考になりますが、その通りになることを保証するものではありません。",
  },
];

export default function TrendPage() {
  const history = getPriceHistory();
  const outlook = getFuturesOutlook();
  const latestOutlook = getLatestOutlookEntry(outlook);
  const resolvedOutlook = resolveOutlookHistory(outlook);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faq.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };

  const timing = measureTimingVsShop("k24");
  const summary = measureTrendSummary();
  // 月が替わった直後は平均も最高も最安も同じ数字になり、表にする意味が無い。5日ぶんたまってから出す
  const monthly = measureMonthlyTrend(TREND_PURITIES).filter((m) => m.recordedDays >= 5);
  const afterDrop = measureAfterDrop("k24");
  const afterDropK18 = measureAfterDrop("k18");
  // 記録が年をまたぐと「9月4日」だけでは何年か分からない。最新の記録と違う年にだけ付ける
  const latestYear = history.entries.at(-1)?.date.slice(0, 4);
  const day = (d: string) =>
    `${d.slice(0, 4) === latestYear ? "" : `${d.slice(0, 4)}年`}${formatPriceDay(d) ?? d}`;
  const monthName = (m: string) => `${m.slice(0, 4)}年${Number(m.slice(5, 7))}月`;
  const sign = (v: number) => (v > 0 ? "+" : v < 0 ? "−" : "±");
  const yen = (v: number) => Math.abs(Math.round(v)).toLocaleString("ja-JP");

  return (
    <div className="mx-auto max-w-2xl px-4 py-6 sm:py-10">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <JsonLd
        data={priceDatasetJsonLd({
          route: "/trend",
          startDate: history.recordingStartedAt,
          endDate: history.entries.at(-1)?.date ?? null,
          distributionPath: "/data/prices.json",
        })}
      />
      <h1 className="font-serif-jp mb-2 text-xl font-semibold sm:text-2xl">金は今が売り時？</h1>
      <p className="mb-6 text-base text-muted">
        買取相場は日々変動します。まずは当サイトが毎日記録している各社平均の推移を確認してみましょう。
        ※投資助言ではありません。将来の価格を保証・予測するものではない点にご注意ください。
      </p>

      <PersonalTrend history={history} />

      {/* 検索から来た人の「金の買取相場はどう動いているか」に、HTMLの文字で答える。
          グラフはクライアント部品なので、数字は表でも出しておく。 */}
      {summary && (
        <section className="mt-10">
          <h2 className="font-serif-jp mb-3 text-lg font-semibold">
            {summary.startDate.slice(0, 4)}年{formatPriceDay(summary.startDate)}から、買取相場はどう動いたか
          </h2>
          <p className="mb-4 text-sm leading-relaxed text-foreground/80">
            当サイトが毎日記録している各社の公表買取価格の平均で、{day(summary.startDate)}から{day(summary.endDate)}までの{summary.days}日間を見ると、
            {summary.purities
              .map(
                (s) =>
                  `${PURITY_LABELS[s.purity]}は1gあたり${s.first.value.toLocaleString("ja-JP")}円から${s.last.value.toLocaleString("ja-JP")}円へ${sign(s.change)}${yen(s.change)}円(${sign(s.change)}${Math.abs(s.changePct * 100).toFixed(1)}%)`,
              )
              .join("、")}
            でした。
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted">
                  <th className="py-2 font-medium">1gあたり</th>
                  <th className="py-2 text-right font-medium">期間中の最高</th>
                  <th className="py-2 text-right font-medium">期間中の最安</th>
                  <th className="py-2 text-right font-medium">最新</th>
                </tr>
              </thead>
              <tbody>
                {summary.purities.map((s) => (
                  <tr key={s.purity} className="border-b border-border/60">
                    <td className="py-2">{PURITY_LABELS[s.purity]}</td>
                    <td className="py-2 text-right tabular-nums">
                      {s.high.value.toLocaleString("ja-JP")}円
                      <span className="block text-xs text-muted">{day(s.high.date)}</span>
                    </td>
                    <td className="py-2 text-right tabular-nums">
                      {s.low.value.toLocaleString("ja-JP")}円
                      <span className="block text-xs text-muted">{day(s.low.date)}</span>
                    </td>
                    <td className="py-2 text-right tabular-nums font-semibold">
                      {s.last.value.toLocaleString("ja-JP")}円
                      <span className="block text-xs font-normal text-muted">{day(s.last.date)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h3 id="monthly" className="mb-2 mt-8 scroll-mt-20 text-base font-semibold">
            月ごとの買取相場と、動いた理由
          </h3>
          <p className="mb-4 text-sm leading-relaxed text-foreground/80">
            同じ記録を月で区切りました。値動きの内訳は、取引所の金価格を為替で説明できる分とそれ以外に分けたものです。
          </p>
          <div className="flex flex-col gap-4">
            {monthly.map((m) => (
              <div key={m.month} className="rounded-2xl border border-border bg-surface p-4">
                <h4 className="mb-2 flex flex-wrap items-baseline gap-x-2 text-base font-semibold">
                  {monthName(m.month)}
                  {m.isPartial && (
                    <span className="text-xs font-normal text-muted">
                      {Number(m.from.slice(8))}日〜{Number(m.to.slice(8))}日の記録
                    </span>
                  )}
                </h4>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs text-muted">
                      <th className="py-1.5 text-left font-medium">1gあたり</th>
                      <th className="py-1.5 text-right font-medium">月の平均</th>
                      <th className="py-1.5 text-right font-medium">最安〜最高</th>
                      <th className="py-1.5 pl-2 text-right font-medium">{m.isFirst ? "記録開始から" : "前月末から"}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {TREND_PURITIES.map((p) => {
                      const v = m.prices[p];
                      if (!v) return null;
                      return (
                        <tr key={p} className="border-b border-border/60 last:border-b-0">
                          <td className="py-1.5">{PURITY_LABELS[p]}</td>
                          <td className="py-1.5 text-right font-semibold tabular-nums">
                            {v.average.toLocaleString("ja-JP")}円
                          </td>
                          <td className="py-1.5 text-right text-xs tabular-nums text-muted">
                            {v.low.value.toLocaleString("ja-JP")}〜
                            <span className="inline-block">{v.high.value.toLocaleString("ja-JP")}円</span>
                          </td>
                          <td className="whitespace-nowrap py-1.5 pl-2 text-right tabular-nums">
                            {sign(v.change)}
                            {yen(v.change)}円
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {m.driver && (
                  <p className="mt-3 text-xs leading-relaxed text-foreground/80">
                    取引所の金価格は{day(m.driver.from)}から{day(m.driver.to)}までで{sign(m.driver.changeJpy)}
                    {yen(m.driver.changeJpy)}円/g。うち為替で説明できる分が{sign(m.driver.fxPart)}
                    {yen(m.driver.fxPart)}円、それ以外(金そのものの値段など)が{sign(m.driver.restPart)}
                    {yen(m.driver.restPart)}円でした。
                  </p>
                )}
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs leading-relaxed text-muted">
            取引所の金価格は大阪取引所の金先物(スポット相当)の清算値段で、各社の買取価格とは別の数字です。為替は欧州中央銀行の公表値から計算したドル円を使っています。計算の式と1日ごとの内訳は
            <Link href="/drivers" className="underline underline-offset-2 hover:text-accent">
              値動きの理由のページ
            </Link>
            にあります。平均をとる社の顔ぶれが日によって少し違うため、変化の額にはその入れ替わりの分も含まれます。記録は{monthName(history.recordingStartedAt.slice(0, 7))}からなので、「毎年何月が高い」といった季節の傾向は、この表からは分かりません。
          </p>

          <h3 className="mb-2 mt-8 text-base font-semibold">1週間ごとの値(各社平均・1gあたり)</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted">
                  <th className="py-2 font-medium">日付</th>
                  {summary.purities.map((s) => (
                    <th key={s.purity} className="py-2 text-right font-medium">
                      {PURITY_LABELS[s.purity]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {summary.weekly.map((w) => (
                  <tr key={w.date} className="border-b border-border/60">
                    <td className="whitespace-nowrap py-1.5">{day(w.date)}</td>
                    {summary.purities.map((s) => (
                      <td key={s.purity} className="py-1.5 text-right tabular-nums">
                        {w.prices[s.purity] !== undefined ? `${w.prices[s.purity]!.toLocaleString("ja-JP")}円` : "—"}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-muted">
            どれも特定の1社の価格ではなく、その日に価格を公表していた掲載社の単純平均です。平均をとる社の数は日によって少し違います。実際に売るときの金額は店ごとに違い、同じ日でも店による差のほうが大きいことがあります(下の「待つのと、店を選び直すのと」)。純度ごとの今日の各社の価格は
            <Link href="/price/k24" className="underline underline-offset-2 hover:text-accent">
              K24
            </Link>
            ・
            <Link href="/price/k18" className="underline underline-offset-2 hover:text-accent">
              K18
            </Link>
            のページで比べられます。
          </p>
        </section>
      )}

      {/* 相場が下がった日に「戻るまで待つべきか」を調べに来た人への、記録での答え。
          大きく下がった日を全部並べ、良かった例だけを選ばない。 */}
      {afterDrop && (
        <section id="after-drop" className="mt-12 scroll-mt-20 border-t border-border pt-8">
          <h2 className="font-serif-jp mb-3 text-lg font-semibold">大きく下がったあと、価格は戻ったか</h2>
          <p className="mb-4 text-sm leading-relaxed text-foreground/80">
            {day(history.recordingStartedAt)}からの記録で、K24の各社平均が前日より{(DROP_THRESHOLD * 100).toFixed(1)}%以上下がった日は{afterDrop.drops.length}回ありました。14日後の値まで分かっている{afterDrop.resolved}回のうち、
            <strong>
              下がった日より高くなっていたのは{afterDrop.higher}回、下がる前の値まで戻っていたのは{afterDrop.recovered}回
            </strong>
            です。
            {afterDropK18 &&
              `K18を同じ数え方で見ると、${afterDropK18.resolved}回のうち、高くなっていたのが${afterDropK18.higher}回、下がる前まで戻っていたのが${afterDropK18.recovered}回でした。`}
          </p>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-muted">
                <th className="py-2 text-left font-medium">下がった日</th>
                <th className="py-2 text-right font-medium">K24の平均</th>
                <th className="py-2 text-right font-medium">7日後</th>
                <th className="py-2 text-right font-medium">14日後</th>
              </tr>
            </thead>
            <tbody>
              {afterDrop.drops.slice(0, 12).map((d) => (
                <tr key={d.date} className="border-b border-border/60">
                  <td className="py-2">{day(d.date)}</td>
                  <td className="py-2 text-right tabular-nums">
                    {d.price.toLocaleString("ja-JP")}円
                    <span className="block text-xs text-muted">
                      前日比 −{Math.abs(d.changePct * 100).toFixed(1)}%
                    </span>
                  </td>
                  {[d.after7, d.after14].map((v, i) => (
                    <td key={i} className="py-2 text-right tabular-nums">
                      {v === null ? "—" : `${sign(v - d.price)}${yen(v - d.price)}円`}
                      {i === 1 && v !== null && v >= d.before && (
                        <span className="block text-xs text-muted">下がる前まで戻った</span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-xs leading-relaxed text-muted">
            7日後・14日後は、下がった日の値との1gあたりの差です。「—」はまだその日が来ていないか、記録が無いものです。
            {afterDrop.drops.length > 12 && "表は新しい順に12回分です。"}
            回数が少なく、近い日どうしは待つ期間が重なっています。この期間の相場の向きにも左右されるので、次に下がったときに戻るかどうかを示すものではありません。
          </p>
        </section>
      )}

      {/* 「待つべきか」を考えに来た人には、待って得られる額と、
          今日店を選び直して得られる額を並べたものが直接の答えになる。 */}
      {timing && (
        <section className="mt-12 border-t border-border pt-8">
          <h2 className="font-serif-jp mb-3 text-lg font-semibold">待つのと、店を選び直すのと</h2>
          <p className="mb-4 text-sm leading-relaxed text-foreground/80">
            当サイトが{timing.days}日ぶん記録した{timing.panelSize}社の価格で測ると、相場が{timing.days}日かけて動いた幅は{timing.medianRange.toLocaleString("ja-JP")}円/g、一方で同じ日の店による差はまん中で{timing.gapMedian.toLocaleString("ja-JP")}円/gありました。待って得られるかもしれない額より、今日どこに持ち込むかのほうが
            {timing.gapMedian > timing.medianRange ? "大きく効いています" : "確実に効きます"}。
          </p>
          <Link
            href="/column/timing-vs-shop"
            className="inline-flex min-h-11 items-center rounded-lg border border-border bg-surface px-4 text-sm font-medium transition hover:border-accent/40 hover:bg-accent-soft/30"
          >
            測り方と各社の値動きを見る
          </Link>
        </section>
      )}

      <section className="mt-12 border-t border-border pt-8">
        <h2 className="font-serif-jp mb-4 text-lg font-semibold">市場の先行き予想と、実際の答え合わせ</h2>
        <p className="mb-4 text-sm leading-relaxed text-muted">
          金の先物市場(大阪取引所)には、将来のある時点で受け渡す価格があらかじめ取引されています。この価格は市場参加者が織り込んでいる「予想」の目安になります。当サイトはその予想と、実際にその日が来たときの価格を記録し、答え合わせできるようにしています。
        </p>
        <FuturesOutlook latest={latestOutlook} resolved={resolvedOutlook} />
      </section>

      <section className="mt-12 border-t border-border pt-8">
        <h2 className="font-serif-jp mb-4 text-lg font-semibold">価格に影響する主な要因</h2>
        <div className="flex flex-col gap-5">
          {factors.map((f) => (
            <div key={f.title}>
              <p className="font-medium">{f.title}</p>
              <p className="mt-1 text-sm text-muted">{f.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-12 border-t border-border pt-8">
        <h2 className="font-serif-jp mb-4 text-lg font-semibold">よくある質問</h2>
        <dl className="flex flex-col gap-5">
          {faq.map((f) => (
            <div key={f.q}>
              <dt className="font-medium">{f.q}</dt>
              <dd className="mt-1 text-sm text-muted">{f.a}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mt-12 border-t border-border pt-8">
        <h2 className="font-serif-jp mb-3 text-lg font-semibold">その値動きは、何で起きたのか</h2>
        <p className="mb-3 text-sm leading-relaxed text-muted">
          円建ての金価格は「ドル建ての金価格 × ドル円」で決まります。上のグラフが動いた日に、為替が動いたのか金そのものが動いたのかを、毎日の記録から分けて出しています。
        </p>
        <p className="text-sm">
          <Link href="/drivers" className="text-accent-strong hover:underline">
            値動きの理由を見る →
          </Link>
        </p>
      </section>

      <section className="mt-12 border-t border-border pt-8">
        <h2 className="font-serif-jp mb-3 text-lg font-semibold">このデータを使う</h2>
        <p className="text-sm leading-relaxed text-muted">
          グラフに使っている日次の記録と、各社の当日の価格は
          <a href="/data/prices.json" className="underline underline-offset-2">
            /data/prices.json
          </a>
          から、そのまま読める形で取得できます。各社の出典URLと公表日も入っています。引用の際は出典として当サイトと、各レコードの更新日を併せて示してください。
        </p>
      </section>

      <RelatedColumns context="trend" />
    </div>
  );
}
