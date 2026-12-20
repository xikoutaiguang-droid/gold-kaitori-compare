import type { Metadata } from "next";
import Link from "next/link";
import JsonLd from "@/components/JsonLd";
import { articleJsonLd, columnBreadcrumb } from "@/lib/structuredData";
import OtherColumns from "@/components/OtherColumns";
import ColumnHero from "@/components/ColumnHero";
import RankingCard from "@/components/RankingCard";
import { measureTimingVsShop } from "@/lib/timingVsShop";
import { measureSpread } from "@/lib/spread";
import { measureQuoteCounts, QUOTE_COUNTS } from "@/lib/quoteCount";
import { measureSamePrice } from "@/lib/samePrice";
import { FEE_DEDUCTIONS, deductionFor } from "@/lib/feeDeductions";
import { getCompanies } from "@/lib/companies";
import {
  CONDITION_QUOTES,
  PREP_CHECKED_AT,
  PRODUCT_VALUE_QUOTES,
  type PrepQuote,
} from "@/lib/sellPrep";
import { PURITY_LABELS } from "@/lib/types";

const PATH = "/column/multiple-quotes";

/**
 * この記事は、以前は出典も計算も無い助言の箇条書きだった。
 * 「品物をきれいにしておく」のように、各社が「効かない」と書いていることを
 * 当サイトが「やったほうがいい」と書いていた項目もあった。
 *
 * いまは、相見積もりの効き目を毎日の記録から測り、
 * 効かないことは各社の記載を引いて効かないと書く。
 * 数字はここに持たない(相場が動けば翌日に嘘になる)。
 */

/** 計算の例に使う重さ。この数字自体に根拠はなく、桁を見せるためだけのもの */
const EXAMPLE_GRAMS = 10;
/** 差し引きの重さを見せるための例。少額のときほど効くことを示す */
const SMALL_LOT_YEN = 20000;

function Quote({ entry }: { entry: PrepQuote }) {
  return (
    <blockquote className="mb-3 rounded-xl border border-border bg-surface p-4 text-sm leading-relaxed">
      <p>「{entry.quote}」</p>
      <footer className="mt-2 text-xs text-muted">
        出典:{" "}
        <a
          href={entry.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-2"
        >
          {entry.label}
        </a>
        （{PREP_CHECKED_AT}に確認）
      </footer>
    </blockquote>
  );
}

export const metadata: Metadata = {
  title: "金買取の相見積もり、何社に聞けば足りる？ 店の差と売る前の5つの準備",
  description:
    "金買取の相見積もりは、1社から2社に増やすのがいちばん効きます。" +
    "同じ日の同じ品物でも、店によって1gあたりの金額は違います。その差を毎日の記録から測り、" +
    "相見積もりにどれだけの意味があるか、何社に聞けば最高値に近づくか、毎日同じ単価を出していて比べても意味の薄い店の組はどこかを数字で出しました。" +
    "磨いても単価が上がらないことなど、やっても効かない準備も各社の記載から区別しています。",
  alternates: { canonical: PATH },
};

const yen = (n: number) => Math.round(n).toLocaleString("ja-JP");
const jaDate = (iso: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${Number(m[2])}月${Number(m[3])}日` : iso;
};

export default function MultipleQuotesColumnPage() {
  const k18 = measureSpread("k18");
  const t = measureTimingVsShop("k18");
  const qc = measureQuoteCounts();
  const qcK18 = qc?.rows.find((r) => r.purity === "k18");
  // 1社→2社で縮む幅と、2社→3社で縮む幅。「2社目がいちばん効く」と書けるかを測った値で決める
  const gain12 = qcK18 ? qcK18.shortfall[0] - qcK18.shortfall[1] : 0;
  const gain23 = qcK18 ? qcK18.shortfall[1] - qcK18.shortfall[2] : 0;

  // 少額だと引かれる割合が大きい、という話に使う実例。
  // 店頭でも効く差し引きだけを採る(宅配だけの負担金は条件が違う)。
  const companies = getCompanies();
  const same = measureSamePrice("k18");
  const nameOf = (id: string) => companies.find((c) => c.id === id)?.name ?? id;
  // 下の「公表価格が高い順の5社」(RankingCard と同じ並べ方)に、同じ値を出す組が2社以上入っているか
  const top5 = companies
    .filter((c) => c.priceData.prices.k18 !== undefined)
    .sort((a, b) => (b.priceData.prices.k18 ?? 0) - (a.priceData.prices.k18 ?? 0))
    .slice(0, 5)
    .map((c) => c.id);
  const samePriceInTop5 = (same?.groups ?? [])
    .map((g) => g.ids.filter((id) => top5.includes(id)))
    .filter((ids) => ids.length >= 2);
  const smallLot = FEE_DEDUCTIONS.map((rule) => {
    const d = deductionFor(rule.companyId, SMALL_LOT_YEN, "storefront");
    const name = companies.find((c) => c.id === rule.companyId)?.name;
    if (!d || d.none || !d.amount || !name) return null;
    return { name, amount: d.amount };
  })
    .filter((x): x is { name: string; amount: number } => x !== null)
    .sort((a, b) => b.amount - a.amount);

  return (
    <div className="mx-auto max-w-2xl px-4 py-6 sm:py-10">
      <JsonLd data={[articleJsonLd(PATH, metadata), columnBreadcrumb(PATH, metadata)]} />
      <p className="mb-2 text-sm font-medium text-accent-strong">
        <Link href="/column" className="hover:underline">
          コラム
        </Link>
      </p>
      <h1 className="font-serif-jp mb-3 text-xl font-semibold leading-snug sm:text-2xl">
        金買取の相見積もり、何社に聞けば足りる？ 店の差と売る前の5つの準備
      </h1>

      <ColumnHero href={PATH} />

      {/* ---- 0. 先に答え(「金 買取 見積もり」「相見積もり」で来た人向け) ---- */}
      {k18 && qcK18 && (
        <section className="mb-10 rounded-2xl border border-accent/30 bg-accent-soft/40 p-4 sm:p-5">
          <h2 className="font-serif-jp mb-2 text-base font-semibold">先に答え：金買取の見積もりは、何社に取ればよいか</h2>
          <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm leading-relaxed">
            <li>
              同じ日でも、{PURITY_LABELS.k18}の公表価格は{k18.count}社で1gあたり最大{yen(k18.range)}円違います。
              {EXAMPLE_GRAMS}gなら{yen(k18.range * EXAMPLE_GRAMS)}円、上下1社ずつを外しても
              {yen(k18.trimmedRange * EXAMPLE_GRAMS)}円です。
            </li>
            <li>
              価格を知らずに選んだ店に聞いたとき、その日の最高値との差は、{PURITY_LABELS.k18}を{EXAMPLE_GRAMS}gで見ると、1社だけなら平均{yen(qcK18.shortfall[0] * EXAMPLE_GRAMS)}円、2社なら
              {yen(qcK18.shortfall[1] * EXAMPLE_GRAMS)}円、3社なら{yen(qcK18.shortfall[2] * EXAMPLE_GRAMS)}
              円でした（{qcK18.days}日の記録から計算）。
              {gain12 > gain23
                ? "縮み方がいちばん大きいのは、1社から2社に増やしたときです。"
                : "この期間は、3社目まで聞く意味がはっきりありました。"}
            </li>
            <li>
              今日の公表価格で高い側の2〜3社に絞ってから、実際に品物を見せて手取りで比べてください。公表価格は品物を見る前の参考値です。
            </li>
            <li>磨いても単価は上がりません。準備で効くのは、どの店に持っていくかです。</li>
          </ul>
          <p className="mt-3 flex flex-col gap-1 text-sm">
            <a href="#how-many" className="font-medium text-accent-strong hover:underline">
              何社に聞けばどこまで近づくか（純度別の表） ↓
            </a>
            <a href="#steps" className="font-medium text-accent-strong hover:underline">
              今日、{PURITY_LABELS.k18}を高く買う順の5社と、見積もりの手順を見る ↓
            </a>
          </p>
        </section>
      )}

      <p className="mb-4 text-base leading-relaxed">
        売る前にできることは、思っているより少ないです。磨いても、持っていく時間を選んでも、金額はほとんど変わりません。
      </p>
      <p className="mb-8 text-base leading-relaxed">
        はっきり効くのは<strong>どの店に持っていくか</strong>
        だけで、それを知る方法が相見積もりです。どれくらい効くのかを、毎日の記録から測りました。
      </p>

      {/* ---- 1. 同じ日でも店で違う ---- */}
      <section className="mb-10">
        <h2 className="font-serif-jp mb-3 text-lg font-semibold">
          同じ日・同じ純度で、ここまで違います
        </h2>
        {k18 ? (
          <>
            <p className="mb-3 text-base leading-relaxed">
              {PURITY_LABELS.k18}を公表している{k18.count}社の、同じ日の1gあたりの金額です。
            </p>
            <div className="mb-3 overflow-hidden rounded-xl border border-border">
              <table className="w-full table-fixed text-xs sm:text-sm">
                <tbody>
                  <tr className="border-b border-border">
                    <td className="px-3 py-2">いちばん高い店</td>
                    <td className="px-3 py-2 text-right tabular-nums">{yen(k18.high.price)}円/g</td>
                  </tr>
                  <tr className="border-b border-border">
                    <td className="px-3 py-2">まん中</td>
                    <td className="px-3 py-2 text-right tabular-nums">{yen(k18.median)}円/g</td>
                  </tr>
                  <tr className="border-b border-border">
                    <td className="px-3 py-2">いちばん安い店</td>
                    <td className="px-3 py-2 text-right tabular-nums">{yen(k18.low.price)}円/g</td>
                  </tr>
                  <tr className="bg-accent-soft/40">
                    <td className="px-3 py-2 font-medium">差</td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums">
                      {yen(k18.range)}円/g
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="mb-3 text-base leading-relaxed">
              {EXAMPLE_GRAMS}gなら<strong>{yen(k18.range * EXAMPLE_GRAMS)}円</strong>の違いです。
            </p>
            <p className="mb-3 text-base leading-relaxed">
              この幅は端の2社で大きくなっています。上下1社ずつを外すと1gあたり
              {yen(k18.trimmedRange)}円まで縮みます。それでも{EXAMPLE_GRAMS}gで
              {yen(k18.trimmedRange * EXAMPLE_GRAMS)}
              円の違いが残るので、安いほうの1社を避ければ済む、という話ではありません。
            </p>
            <p className="text-base leading-relaxed">
              1軒目で出た金額が、この幅のどこにあるのかは、そこだけを見ていても分かりません。
            </p>
          </>
        ) : (
          <p className="text-base leading-relaxed">
            いまは各社の価格が揃っていないため、差の計算を表示していません。
          </p>
        )}
      </section>

      {/* ---- 1.5 何社に聞けばよいか ---- */}
      {qc && qcK18 && (
        <section id="how-many" className="mb-10 scroll-mt-20">
          <h2 className="font-serif-jp mb-3 text-lg font-semibold">
            何社に見積もりを取れば、いちばん高い店に近づくか
          </h2>
          <p className="mb-3 text-base leading-relaxed">
            では、何社に聞けば足りるのか。{jaDate(qc.from)}から{jaDate(qc.to)}
            までの毎日の公表価格で計算しました。その日に価格を出していた全社（
            {PURITY_LABELS.k18}で{qcK18.minCompanies}〜{qcK18.maxCompanies}
            社）の中から、店を決めずに偶然選んだ何社かに聞いたとして、そのうちの最高値が、その日いちばん高い店より平均でいくら低くなるかです。
          </p>
          <div className="mb-3 overflow-hidden rounded-xl border border-border">
            <table className="w-full table-fixed text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-border bg-surface text-left">
                  <th className="px-2 py-2 font-medium">社数</th>
                  {qc.rows.map((r) => (
                    <th key={r.purity} className="px-2 py-2 text-right font-medium">
                      {r.purity === "k24" ? "K24" : PURITY_LABELS[r.purity]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {QUOTE_COUNTS.map((n, i) => (
                  <tr key={n} className="border-b border-border last:border-0">
                    <td className="px-2 py-2">{n}社</td>
                    {qc.rows.map((r) => (
                      <td key={r.purity} className="px-2 py-2 text-right tabular-nums">
                        −{yen(r.shortfall[i])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mb-3 text-xs leading-relaxed text-muted">
            単位は円/g。その日の最高値との差の平均です。15社以上が価格を出していた日だけを数えています（
            {PURITY_LABELS.k18}は{qcK18.days}日）。
          </p>
          <p className="mb-3 text-base leading-relaxed">
            {PURITY_LABELS.k18}を{EXAMPLE_GRAMS}gで見ると、1社だけなら最高値の店より平均
            {yen(qcK18.shortfall[0] * EXAMPLE_GRAMS)}円低く、2社に聞けば
            {yen(qcK18.shortfall[1] * EXAMPLE_GRAMS)}円、3社で
            {yen(qcK18.shortfall[2] * EXAMPLE_GRAMS)}円、5社で
            {yen(qcK18.shortfall[3] * EXAMPLE_GRAMS)}円まで縮みます。
          </p>
          <p className="mb-3 text-base leading-relaxed">
            {gain12 > gain23 ? (
              <>
                縮み方がいちばん大きいのは、<strong>1社から2社に増やしたとき</strong>
                です（1gあたり{yen(gain12)}円。2社から3社では{yen(gain23)}
                円）。
                {gain12 * 2 > qcK18.shortfall[0]
                  ? "1軒で決めずにもう1軒に聞くだけで、差の半分以上が埋まります。"
                  : "1軒で決めずにもう1軒に聞くのが、いちばん効きます。"}
                そこから先は、聞く手間に対して縮む幅が小さくなります。
              </>
            ) : (
              <>
                1社から2社では1gあたり{yen(gain12)}円、2社から3社では{yen(gain23)}
                円縮みました。この期間は、3社目まで聞く意味がはっきりあります。
              </>
            )}
          </p>
          <p className="text-base leading-relaxed">
            ここでの「偶然選んだ」は、店の価格を知らずに選んだ場合です。<Link href="/compare" className="underline underline-offset-2">
              買取価格の比較
            </Link>
            で今日の公表価格を見てから選べば、聞く前に高い側の店に絞れます。ただし公表価格は品物を見る前の参考値で、実際の査定額は状態や店の基準によります。だから最後は、絞った2社以上に実際に見せて決めてください。
          </p>
        </section>
      )}

      {/* ---- 1.6 同じ値を出す店 ---- */}
      {same && same.groups.length > 0 && (
        <section className="mb-10">
          <h2 className="font-serif-jp mb-3 text-lg font-semibold">
            毎日同じ単価を出している店どうしでは、比べたことになりません
          </h2>
          <p className="mb-3 text-base leading-relaxed">
            相見積もりが効くのは、店によって値が違うからです。ところが毎日の記録を並べると、
            {PURITY_LABELS.k18}の公表価格が1円単位までほぼ毎日同じ店の組がありました（
            {jaDate(same.from)}から{jaDate(same.to)}まで。同じ日付で両社の値がそろった日だけを比べています）。
          </p>
          <div className="mb-3 overflow-hidden rounded-xl border border-border">
            <table className="w-full table-fixed text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-border bg-surface text-left">
                  <th className="px-3 py-2 font-medium">同じ値が出ていた2社</th>
                  <th className="w-28 px-3 py-2 text-right font-medium">同額の日</th>
                </tr>
              </thead>
              <tbody>
                {same.groups.flatMap((g) =>
                  g.pairs.map((p) => (
                    <tr key={`${p.a}-${p.b}`} className="border-b border-border last:border-0">
                      <td className="px-3 py-2">
                        {nameOf(p.a)}・{nameOf(p.b)}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {p.sharedDays}日中{p.equalDays}日
                      </td>
                    </tr>
                  )),
                )}
              </tbody>
            </table>
          </div>
          <p className="mb-3 text-xs leading-relaxed text-muted">
            両社がそろった日が7日以上あり、その8割以上の日で同額だった組だけを載せています。たまたま1日だけ同じになった組は含めていません。
          </p>
          <p className="mb-3 text-base leading-relaxed">
            {same.groups
              .map((g) => g.ids.map(nameOf).join("・"))
              .join("、")}
            は、公表価格の上では同じ店に聞くのと変わりません。同じ組の2社に聞くつもりなら、1社をこの組の外の店に替えたほうが、比べる意味があります。上の「何社に聞けば近づくか」の表は、こうした組も別の店として数えているので、組の中で選んだ場合は表より縮みません。
          </p>
          <p className="text-base leading-relaxed">
            なぜ同じ値になっているのか（運営会社の関係や、価格の出どころが共通かどうか）は、当サイトでは確かめていません。また、同じなのは品物を見る前の公表価格で、現物を見たあとの査定額まで同じとはかぎりません。
          </p>
        </section>
      )}

      {/* ---- 2. 1位は固定ではない ---- */}
      {t && (
        <section className="mb-10">
          <h2 className="font-serif-jp mb-3 text-lg font-semibold">
            「ここがいちばん高い」は、覚えておけません
          </h2>
          <p className="mb-3 text-base leading-relaxed">
            一度調べて終わりにできるなら、相見積もりは要りません。{jaDate(t.from)}から
            {jaDate(t.to)}までの{t.days}日間で、{PURITY_LABELS.k18}
            の順位を数えました。期間を通して毎日そろっている{t.panelSize}
            社だけで比べています（途中から記録が始まった社を混ぜると、順位が上がったのか記録が増えただけなのか分からなくなるためです）。1位になったのは
            {t.leaders.length}社でした。
          </p>
          <div className="mb-3 overflow-hidden rounded-xl border border-border">
            <table className="w-full table-fixed text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-border bg-surface text-left">
                  <th className="px-3 py-2 font-medium">1位になった社</th>
                  <th className="px-3 py-2 text-right font-medium">日数</th>
                </tr>
              </thead>
              <tbody>
                {t.leaders.map((l) => (
                  <tr key={l.name} className="border-b border-border last:border-0">
                    <td className="px-3 py-2">{l.name}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{l.days}日</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-base leading-relaxed">
            {t.leaders.length > 1
              ? `顔ぶれは${t.leaderChanges}回入れ替わりました。先月いちばん高かった店が、今日もいちばん高いとはかぎりません。`
              : `この期間は入れ替わりませんでしたが、1社だけを見て決める理由にはなりません。各社とも毎日値を動かしています。`}
          </p>
        </section>
      )}

      {/* ---- 3. 日より店 ---- */}
      {t && (
        <section className="mb-10">
          <h2 className="font-serif-jp mb-3 text-lg font-semibold">
            売る日を選ぶより、売る店を選ぶほうが効きます
          </h2>
          <p className="mb-3 text-base leading-relaxed">
            「相場が上がるまで待つ」という考え方があります。同じ{t.days}日間で、2つを比べました。
          </p>
          <div className="mb-3 overflow-hidden rounded-xl border border-border">
            <table className="w-full table-fixed text-xs sm:text-sm">
              <tbody>
                <tr className="border-b border-border">
                  <td className="px-3 py-2">同じ日に、店を変えたときの差（中央値）</td>
                  <td className="px-3 py-2 text-right font-semibold tabular-nums">
                    {yen(t.gapMedian)}円/g
                  </td>
                </tr>
                <tr>
                  <td className="px-3 py-2">期間中に、まん中の値が動いた幅</td>
                  <td className="px-3 py-2 text-right tabular-nums">{yen(t.medianRange)}円/g</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="mb-3 text-base leading-relaxed">
            {t.gapMedian >= t.medianRange ? (
              <>
                店を変えたときの差のほうが大きくなっています。
                <strong>待つより、その日に何社か当たるほうが確かです</strong>。
              </>
            ) : (
              <>
                この期間は、相場そのものの動きのほうが大きくなりました。ただし、いつどちらに動くかは事前には分かりません。店の差のほうは、今日その場で確かめられます。
              </>
            )}
          </p>
          <p className="text-base leading-relaxed">
            日と店のどちらが効くかを詳しく測ったものは{" "}
            <Link href="/column/timing-vs-shop" className="underline underline-offset-2">
              売る日と売る店、どちらが金額を動かすのか
            </Link>
            にまとめています。
          </p>
        </section>
      )}

      {/* ---- 4. 効かない準備 ---- */}
      <section className="mb-10">
        <h2 className="font-serif-jp mb-3 text-lg font-semibold">磨いても、単価は上がりません</h2>
        <p className="mb-3 text-base leading-relaxed">
          売る前に磨いておく、という話をよく見ます。ただ、買う側はそう書いていません。
        </p>
        {CONDITION_QUOTES.map((q) => (
          <Quote key={q.sourceId} entry={q} />
        ))}
        <p className="mb-3 text-base leading-relaxed">
          地金としての金額は<strong>重さと純度だけ</strong>
          で決まります。汚れも傷も変形も、そこには入りません。磨く時間があるなら、もう1社に見せたほうが金額は動きます。
        </p>
        <p className="text-base leading-relaxed">
          強く磨けば、そのぶん削れて軽くなります。重さがそのまま金額なので、落とすのは表面のほこり程度にとどめてください。
        </p>
      </section>

      {/* ---- 5. 付属品が効く場合 ---- */}
      <section className="mb-10">
        <h2 className="font-serif-jp mb-3 text-lg font-semibold">
          箱や保証書が効くのは、地金ではないほうです
        </h2>
        <p className="mb-3 text-base leading-relaxed">
          一方で、品物によっては地金の金額に上乗せが付くことがあります。効くのはこちらです。
        </p>
        {PRODUCT_VALUE_QUOTES.map((q) => (
          <Quote key={q.sourceId} entry={q} />
        ))}
        <p className="text-base leading-relaxed">
          ブランドのジュエリーや、製品として売れる状態のものは、溶かさずに売られる可能性があります。その場合は箱・保証書・鑑定書が効きます。逆に、切れたチェーンや片方だけのピアスは地金として量られるので、付属品を探す必要はありません。壊れた品物の扱いは{" "}
          <Link href="/column/broken-jewelry" className="underline underline-offset-2">
            壊れていても、金の単価は下がりません
          </Link>
          にまとめています。
        </p>
      </section>

      {/* ---- 6. まとめて出す ---- */}
      <section className="mb-10">
        <h2 className="font-serif-jp mb-3 text-lg font-semibold">
          まとめて出すのは、気前よくしてもらうためではありません
        </h2>
        {smallLot.length > 0 ? (
          <>
            <p className="mb-3 text-base leading-relaxed">
              少量でも受け付ける社がほとんどです。それでもまとめたほうがいいのは、
              <strong>引かれる額が品物ごと・1回ごとに決まっている社があるため</strong>
              です。金額が小さいほど、同じ手数料が重くのしかかります。
            </p>
            <div className="mb-3 overflow-hidden rounded-xl border border-border">
              <table className="w-full table-fixed text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface text-left">
                    <th className="px-3 py-2 font-medium">社</th>
                    <th className="px-3 py-2 text-right font-medium">
                      {yen(SMALL_LOT_YEN)}円のときに引かれる額
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {smallLot.map((s) => (
                    <tr key={s.name} className="border-b border-border last:border-0">
                      <td className="px-3 py-2">{s.name}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{yen(s.amount)}円</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-base leading-relaxed">
              同じ額でも、{yen(SMALL_LOT_YEN)}円から引かれるのと{yen(SMALL_LOT_YEN * 10)}
              円から引かれるのとでは、手取りに対する重さが10倍違います。何回かに分けるより、1回にまとめたほうが引かれる回数も減ります。社ごとの条件は{" "}
              <Link href="/column/fees" className="underline underline-offset-2">
                金買取の手数料は、どこでいくら引かれるのか
              </Link>
              に集めています。
            </p>
          </>
        ) : (
          <p className="text-base leading-relaxed">
            いま確認できている範囲では、品物ごと・1回ごとに引かれる社はありません。社ごとの条件は{" "}
            <Link href="/column/fees" className="underline underline-offset-2">
              金買取の手数料は、どこでいくら引かれるのか
            </Link>
            にまとめています。
          </p>
        )}
      </section>

      {/* ---- 7. 手順 ---- */}
      <section id="steps" className="mb-10 scroll-mt-20">
        <h2 className="font-serif-jp mb-3 text-lg font-semibold">やることは、この順番です</h2>
        <ol className="mb-3 list-decimal space-y-2 rounded-xl border border-border bg-surface p-4 pl-9 text-sm leading-relaxed">
          <li>
            <strong>刻印を読む。</strong>
            純度が分からないと、どの表を見ればいいかも決まりません。読み方は{" "}
            <Link href="/column/hallmark" className="underline underline-offset-2">
              金の刻印はどこにある？
            </Link>
            に。
          </li>
          <li>
            <strong>その純度で、今日の各社の金額を見る。</strong>
            <Link href="/compare" className="underline underline-offset-2">
              買取価格の比較
            </Link>
            に並べています。持っていく前に、幅が分かります。
          </li>
          <li>
            <strong>引かれるものを引いた額で比べる。</strong>
            表示単価が1位の店が、手取りでも1位とはかぎりません。
            <Link href="/simulator" className="underline underline-offset-2">
              シミュレーター
            </Link>
            が重さを入れて計算します。
          </li>
          <li>
            <strong>2社以上に実際に見せる。</strong>
            公表価格は品物を見る前の参考値で、現物を見てからの金額は別です。査定だけで断れる店がほとんどです。
          </li>
          <li>
            <strong>磨かない。急がない。</strong>
            単価は重さと純度で決まります。手を加えても上がりません。
          </li>
        </ol>
        <div className="mb-4">
          <p className="mb-3 text-base leading-relaxed">
            見積もりを取る先の候補として、{PURITY_LABELS.k18}の公表価格が高い順に5社を並べます。価格を見ずに偶然選ぶより、公表価格の高い側から2〜3社に聞くほうが、その日の最高値に近づきます。ただし手数料を引くかどうかは社によって違うので、手順3のとおり手取りでも確かめてください。
          </p>
          <RankingCard companies={companies} purity="k18" limit={5} source="column-multiple-quotes" />
          {samePriceInTop5.length > 0 && (
            <p className="mt-2 text-sm leading-relaxed">
              今日のこの5社には、毎日同じ単価を出している組（
              {samePriceInTop5.map((ids) => ids.map(nameOf).join("・")).join("、")}
              ）が入っています。聞く先を選ぶときは、組の中から1社だけにして、残りは6位以下の店に替えると比べる意味が出ます。
            </p>
          )}
          <p className="mt-2 text-xs leading-relaxed text-muted">
            並び順は公表価格だけで決めています。「PR」の印がある社は、当サイトが広告の提携をしている社で、押すとその社の申し込みページに移ります。印の無い社は当サイトの会社ページに移り、そこから公式サイトへ行けます。
          </p>
        </div>
        <p className="text-base leading-relaxed">
          出張や宅配で売る場合、断れる期間が売り方によって違います。
          <Link href="/column/visit-purchase" className="underline underline-offset-2">
            出張買取の8日間
          </Link>
          を先に読んでおいてください。
        </p>
      </section>

      <section className="mb-10 rounded-xl border border-border bg-surface p-4">
        <h2 className="font-serif-jp mb-2 text-base font-semibold">この記事について</h2>
        <p className="text-xs leading-relaxed text-muted">
          店による差と、1位の入れ替わり、何社に聞けばどこまで近づくか、毎日同じ単価を出している店の組は、当サイトが毎日取得している各社の公表価格から、このページを作るたびに計算しています。
          {EXAMPLE_GRAMS}gという重さと{yen(SMALL_LOT_YEN)}
          円という金額は、桁を見せるために置いた例で、それ以上の意味はありません。
        </p>
        <p className="mt-2 text-xs leading-relaxed text-muted">
          各社の記載は{PREP_CHECKED_AT}
          に公式サイトから引きました。要約ではなく原文のままで、出典から消えていないかは当サイトの日次の点検で毎日取り直して照合しています。公表価格は品物を見る前の参考値で、実際の査定額は状態や店の基準によります。
        </p>
      </section>

      <OtherColumns current={PATH} />
    </div>
  );
}
