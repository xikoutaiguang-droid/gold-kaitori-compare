import type { Metadata } from "next";
import Link from "next/link";
import { KARAT_ORDER, measureKaratPricing, medianK24 } from "@/lib/karat";
import { PURITY_LABELS } from "@/lib/types";
import { PURITY_FINENESS } from "@/lib/units";
import { getCompaniesUnfiltered } from "@/lib/companies";
import { measureKaratStability, STABILITY_PURITIES, FIXED_TOLERANCE_PT, type PurityStability } from "@/lib/karatStability";
import JsonLd from "@/components/JsonLd";
import { articleJsonLd, columnBreadcrumb } from "@/lib/structuredData";
import OtherColumns from "@/components/OtherColumns";
import ColumnHero from "@/components/ColumnHero";

export function generateMetadata(): Metadata {
  return {
    title: "K18は「金75%」。では値段も75%になるのか",
    description:
      "K24・K22・K18・K14・K10といった刻印が示す金の含有率と、その純度に実際いくら払われているかを、掲載中の買取店の公表価格から測りました。純度が下がるほど、含有率よりも安く買われています。",
    alternates: { canonical: "/column/karat-and-price" },
  };
}

const pct = (v: number) => `${(v * 100).toFixed(1)}%`;
/** すでに%の値(40.52など)を表示する */
const pc = (v: number) => `${v.toFixed(1)}%`;
const jaDay = (d: string) => {
  const [y, m, day] = d.split("-").map(Number);
  return `${y}年${m}月${day}日`;
};

/** 比が変わった社について、どう変わったかを一文で */
function describeChange(p: PurityStability): string {
  switch (p.kind) {
    case "weekend":
      return `土日の記録は${pc(p.weekend!)}、平日はおおむね${pc(p.weekday!)}`;
    case "step": {
      const s = p.steps![0];
      return `${jaDay(s.date)}に${pc(s.from)}から${pc(s.to)}へ切り替え、その後は同じ`;
    }
    case "varies":
      return `期間中${pc(p.min)}〜${pc(p.max)}のあいだで変化`;
    default:
      return "";
  }
}

/** 刻印から分かること。数字は PURITY_FINENESS と同じ定義値を使う */
const CHARACTER: Partial<Record<(typeof KARAT_ORDER)[number], string>> = {
  k24: "純金。やわらかく傷が付きやすいため、指輪よりインゴットや金貨に使われます。実際の地金は99.99%などと表示されます。",
  k22: "コインやアジア圏のジュエリーに多い純度です。",
  k21_6: "金貨の一部に使われる純度です。",
  k20: "国内では多くありません。刻印が835になっていることがあります。",
  k18: "日本のジュエリーでもっともよく使われる純度です。",
  k14: "強度があり、普段使いのアクセサリーに向きます。",
  k10: "金の比率は半分以下。傷に強く、手ごろな価格帯の製品に使われます。",
  k9: "国内では少なく、英国などで一般的な純度です。",
};

export default function KaratAndPricePage() {
  const rows = measureKaratPricing();
  const k24 = medianK24();

  if (!rows.length) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-10">
        <p className="text-sm text-muted">価格データが揃っていないため、この記事を一時的に出していません。</p>
      </div>
    );
  }

  const k18 = rows.find((r) => r.purity === "k18");
  const lowest = rows[rows.length - 1];
  const belowRows = rows.filter((r) => r.purity !== "k24" && r.gap < 0);
  const stability = measureKaratStability();
  const nameOf = (() => {
    const m = new Map(getCompaniesUnfiltered().map((c) => [c.id, c.name]));
    return (id: string) => m.get(id) ?? id;
  })();
  const k10s = stability?.summary.k10;
  // 重さあたり一定額を引いているなら、K24が下がった今、K10の比はいくつになっているはずか
  const k10Hypo =
    stability && k10s && k10s.startMedian > 0
      ? PURITY_FINENESS.k10 * 100 - (PURITY_FINENESS.k10 * 100 - k10s.startMedian) * (stability.k24First / stability.k24Last)
      : null;
  const changed = stability
    ? stability.companies.flatMap((c) =>
        STABILITY_PURITIES.flatMap((pu) => {
          const p = c.byPurity[pu];
          return p && p.kind !== "fixed" ? [{ id: c.id, p }] : [];
        }),
      )
    : [];

  return (
    <div className="mx-auto max-w-2xl px-4 py-6 sm:py-10">
      <JsonLd data={[articleJsonLd("/column/karat-and-price", generateMetadata()), columnBreadcrumb("/column/karat-and-price", generateMetadata())]} />
      <p className="mb-2 text-sm font-medium text-accent-strong">
        <Link href="/column" className="hover:underline">
          コラム
        </Link>
      </p>
      <h1 className="font-serif-jp mb-2 text-xl font-semibold sm:text-2xl">
        K18は「金75%」。では値段も75%になるのか
      </h1>

      <ColumnHero href="/column/karat-and-price" />
      <p className="mb-8 text-base leading-relaxed text-muted">
        指輪の内側にある「K18」「750」といった刻印は、その品物に金が何%入っているかを表しています。ここまでは決まった数字なので、どこで調べても同じです。では、その含有率どおりの金額で買い取られるのか。掲載中の買取店が純度ごとに公表している価格を使って、実際に確かめました。
      </p>

      {/* 1. 刻印の意味 */}
      <section className="mb-10">
        <h2 className="font-serif-jp mb-3 text-lg font-semibold">刻印が示す金の含有率</h2>
        <div className="mb-3 overflow-x-auto">
          <table className="w-full table-fixed border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted">
                <th className="py-2 pr-3 font-medium">刻印</th>
                <th className="py-2 pr-3 text-right font-medium">金の含有率</th>
                <th className="py-2 font-medium">主な使われ方</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.purity} className="border-b border-border/60">
                  <td className="py-2 pr-3 font-medium">{PURITY_LABELS[r.purity]}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{pct(r.fineness)}</td>
                  <td className="py-2 text-xs leading-relaxed text-muted">{CHARACTER[r.purity]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted">
          Kのあとの数字は24分率です。K18なら18/24で75%。刻印が「750」「585」のように千分率で書かれていることもあり、意味は同じです。なおK24をここでは100%としていますが、これは24/24という刻印上の定義で、純度100%の金を作ることは実際にはできません。地金は99.99%などと表示されます。
          {k24 ? `本日のK24の買取価格は、掲載社の中央値で1gあたり${k24.toLocaleString("ja-JP")}円です。` : ""}
        </p>
      </section>

      {/* 2. 本題 */}
      <section className="mb-10">
        <h2 className="font-serif-jp mb-3 text-lg font-semibold">含有率どおりには買われていない</h2>
        <p className="mb-4 text-sm leading-relaxed text-foreground/80">
          各社がK24とそれ以外の純度で公表している価格を割り算すると、「K24を100としたとき、その純度はいくらで買われているか」が出ます。これを含有率と並べたのが次の表です。
        </p>
        <div className="mb-3 overflow-x-auto">
          <table className="w-full table-fixed border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted">
                <th className="py-2 pr-3 font-medium">刻印</th>
                <th className="py-2 pr-3 text-right font-medium">含有率</th>
                <th className="py-2 pr-3 text-right font-medium">実際の価格比</th>
                <th className="py-2 pr-3 text-right font-medium">差</th>
                <th className="py-2 text-right font-medium">社数</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.purity} className="border-b border-border/60">
                  <td className="py-2 pr-3">{PURITY_LABELS[r.purity]}</td>
                  <td className="py-2 pr-3 text-right tabular-nums text-muted">{pct(r.fineness)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{pct(r.priceRatio)}</td>
                  <td
                    className={`py-2 pr-3 text-right tabular-nums ${
                      r.gap > 0.05 ? "text-emerald-700 dark:text-emerald-400" : "text-muted"
                    }`}
                  >
                    {r.purity === "k24" ? "—" : `${r.gap > 0 ? "+" : ""}${r.gap.toFixed(1)}pt`}
                  </td>
                  <td className="py-2 text-right tabular-nums text-muted">{r.count}社</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mb-4 text-xs text-muted">
          各社のK24価格を1としたときの比の中央値です。K24を基準にしているため、K24の行は必ず100%になります。
        </p>
        <p className="text-sm leading-relaxed text-foreground/80">
          純度が下がるほど、含有率より安く買われていることが分かります。
          {lowest && (
            <>
              いちばん低い{PURITY_LABELS[lowest.purity]}では、含有率{pct(lowest.fineness)}に対して実際は<span className="font-semibold">{pct(lowest.priceRatio)}</span>、差は{Math.abs(lowest.gap).toFixed(1)}ポイントです。比較できた{lowest.count}社のうち、含有率を上回る価格を出していたのは
              {lowest.above}社でした。
            </>
          )}
        </p>
      </section>

      {/* 3. K18の例外 */}
      {k18 && (
        <section className="mb-10">
          <h2 className="font-serif-jp mb-3 text-lg font-semibold">K18だけは逆になる</h2>
          <p className="mb-3 text-sm leading-relaxed text-foreground/80">
            例外がひとつあります。K18は含有率75%に対して、実際の価格比は
            <span className="font-semibold">{pct(k18.priceRatio)}</span>。含有率を<span className="font-semibold">{k18.gap.toFixed(1)}ポイント上回って</span>います。比較できた{k18.count}社のうち{k18.above}社が、含有率より高い価格を付けていました。一部の店の傾向ではなく、ほとんどの店がそうしているということです。
          </p>
          <p className="text-sm leading-relaxed text-foreground/80">
            K18は日本のジュエリーでもっとも多い純度です。ただ、なぜこの純度だけ扱いが違うのかは、各社が理由を公表していないため当サイトでは分かりません。分かるのは、そうなっているという事実だけです。
          </p>
        </section>
      )}

      {/* 4. 理由として考えられること */}
      <section className="mb-10">
        <h2 className="font-serif-jp mb-3 text-lg font-semibold">低い純度ほど不利になる理由</h2>
        <p className="mb-3 text-sm leading-relaxed text-foreground/80">
          買取店は買い取った金を精錬して金属に戻します。その費用について、おたからやは自社サイトでこう書いています。
        </p>
        <figure className="my-4 border-l-2 border-accent/50 pl-4">
          <blockquote className="text-sm leading-relaxed text-foreground/80">
            買取価格は、精錬・加工に要する費用等を差し引いた金額となります。
          </blockquote>
          <figcaption className="mt-1 text-xs text-muted">
            おたからや「金の買取相場」より（2026年9月22日閲覧）
          </figcaption>
        </figure>
        <p className="text-sm leading-relaxed text-foreground/80">
          この費用が、品物の重さに対してかかるのだとすれば、純度が低いほど取り出せる金は少なく、同じ手間に対して回収できる金属が減ります。そのぶん差し引く幅が広くなる、という説明は成り立ちます。ただしこれは表の形からの推測で、各社が費用の内訳を公表しているわけではありません。
          {stability && "この推測は、各社の価格の毎日の記録で確かめられます。次の節で確かめました。"}
        </p>
      </section>

      {/* 4.5 比は相場で変わるか */}
      {stability && k10s && (
        <section className="mb-10">
          <h2 className="font-serif-jp mb-3 text-lg font-semibold">その割合は、相場が下がっても変わらないのか</h2>
          <p className="mb-3 text-sm leading-relaxed text-foreground/80">
            当サイトは各社の公表価格を毎日記録しています。{jaDay(stability.firstDate)}から{jaDay(stability.lastDate)}までに、K24の買取価格は掲載社の中央値で1gあたり{Math.round(stability.k24First).toLocaleString("ja-JP")}円から{Math.round(stability.k24Last).toLocaleString("ja-JP")}円へ、
            <span className="font-semibold">{Math.abs(stability.k24ChangePct).toFixed(1)}%</span>
            {stability.k24ChangePct < 0 ? "下がりました" : "上がりました"}。もし店が重さあたり決まった額を差し引いているなら、K24が動けば、K10などの「K24の何%か」も動くはずです。
            {k10Hypo !== null && Math.abs(k10Hypo - k10s.startMedian) > FIXED_TOLERANCE_PT && (
              <>
                記録を始めたときのK10の割合(各社の中央値{pc(k10s.startMedian)})のまま差し引く額が変わらなければ、今は約{pc(k10Hypo)}になっている計算です。
              </>
            )}
          </p>
          <p className="mb-3 text-sm leading-relaxed text-foreground/80">
            実際には、K10の価格を記録できた{k10s.counted}社のうち
            <span className="font-semibold">{k10s.fixed}社は、期間中ずっと同じ割合</span>
            でした(いちばん動いた社でも{k10s.maxFixedRange.toFixed(2)}ポイントで、1円未満の端数の分です)。K14は{stability.summary.k14.counted}社中{stability.summary.k14.fixed}社、K18は{stability.summary.k18.counted}社中{stability.summary.k18.fixed}社が同じです。
            {k10s.fixed * 2 > k10s.counted && (
              <>
                少なくともこれらの店は、重さあたり決まった額を引くのではなく、
                <span className="font-semibold">純度ごとに「K24の何%」という割合を決めて</span>
                価格を出しているとみられます。前の節の推測は、多くの店には当てはまりませんでした。
              </>
            )}
          </p>
          <div className="mb-3 overflow-x-auto">
            <table className="w-full border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted">
                  <th className="py-2 pr-3 font-medium">店</th>
                  {STABILITY_PURITIES.map((pu) => (
                    <th key={pu} className="py-2 pr-3 text-right font-medium">
                      {PURITY_LABELS[pu]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {stability.companies.map((c) => (
                  <tr key={c.id} className="border-b border-border/60">
                    <td className="py-2 pr-3">
                      <Link href={`/company/${c.id}`} className="hover:text-accent hover:underline">
                        {nameOf(c.id)}
                      </Link>
                    </td>
                    {STABILITY_PURITIES.map((pu) => {
                      const p = c.byPurity[pu];
                      return (
                        <td key={pu} className="py-2 pr-3 text-right tabular-nums">
                          {p ? (
                            <>
                              {pc(p.latest)}
                              {p.kind !== "fixed" && <span className="text-accent-strong">*</span>}
                            </>
                          ) : (
                            <span className="text-muted">—</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {changed.length > 0 && (
            <div className="mb-3 text-xs leading-relaxed text-muted">
              <p className="mb-1">*の付いた割合は、期間中に変わったものです。</p>
              <ul className="list-disc pl-5">
                {changed.map(({ id, p }) => (
                  <li key={`${id}-${p.purity}`}>
                    {nameOf(id)}の{PURITY_LABELS[p.purity]}: {describeChange(p)}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className="mb-3 text-sm leading-relaxed text-foreground/80">
            割合が店ごとにほぼ決まっているということは、K24で上位の店がK10やK14で順位を落とすのも、その日の偶然ではなく、店の決め方の違いだということです。K10やK14の品を売るなら、その純度の割合が高い店から当たるのが近道です。ただし実際の単価は「その店のK24の単価×割合」なので、割合が高くてもK24の単価が低ければ上位にはなりません。今日の単価の順位は
            <Link href="/price/k10" className="underline underline-offset-2 hover:text-accent">
              K10
            </Link>
            ・
            <Link href="/price/k14" className="underline underline-offset-2 hover:text-accent">
              K14
            </Link>
            ・
            <Link href="/price/k18" className="underline underline-offset-2 hover:text-accent">
              K18
            </Link>
            のページで見られます。
          </p>
          <p className="text-xs leading-relaxed text-muted">
            割合は、同じ社が同じ日に公表したK24の価格で割ったもので、表は最新の記録の値をK10の割合が高い順に並べています(並びに提携の有無は関係ありません)。日付はその社が価格を公表した日です。記録が{28}日に満たない社と、最新の記録が7日より古い社(取得が止まっている社。12月28日〜1月3日は単価の日付を進めない店が多いので、日数に入れていません)は数えていません({stability.excluded}社)。割合の変わり方が{FIXED_TOLERANCE_PT}ポイント以内なら「同じ」としています。公表価格は品物を見る前の参考値で、実際の査定額とは別です。数字はページを作るたびに最新の記録から計算し直しています。
          </p>
        </section>
      )}

      {/* 5. 使い方 */}
      <section className="mb-10">
        <h2 className="font-serif-jp mb-3 text-lg font-semibold">売るときに効いてくること</h2>
        <ul className="mb-4 flex list-disc flex-col gap-2 pl-5 text-sm leading-relaxed text-foreground/80">
          <li>
            K24の価格だけを見て「自分のK18はその75%だろう」と見積もると、実際とずれます。
            {belowRows.length > 0 && (
              <>
                特に{belowRows.map((r) => PURITY_LABELS[r.purity]).slice(-3).join("・")}
                のような低い純度では、含有率から計算した金額より下がります。
              </>
            )}
          </li>
          <li>
            店を比べるときは、自分の持っている純度の価格で比べてください。
            K24で上位の店が、K10でも上位とは限りません。
          </li>
          {stability && k10s && k10s.fixed * 2 > k10s.counted && (
            <li>
              多くの店は、純度ごとの割合を相場にかかわらず決めています。K10やK14は、その純度の割合が高い店を選ぶと差が出ます。
            </li>
          )}
          <li>
            刻印が読めない、または刻印がない場合は、純度が確定しないため金額も出せません。その場合は査定で確認することになります。
          </li>
        </ul>
        <p className="text-sm leading-relaxed text-foreground/80">
          当サイトの比較表は純度を選んで並べ替えられます。K24ではなく、売りたい品物の刻印で見てください。
        </p>
      </section>

      <div className="flex flex-col gap-2 text-sm">
        <Link href="/compare" className="underline underline-offset-2">
          純度を選んで各社の価格を比べる
        </Link>
        <Link href="/tools/purity-calculator" className="underline underline-offset-2">
          純度と重さから、含まれる純金属の量を計算する
        </Link>
        <Link href="/column/plating-check" className="underline underline-offset-2">
          刻印がないとき、メッキかどうかを確かめる方法
        </Link>
      </div>
      <OtherColumns current="/column/karat-and-price" />
    </div>
  );
}
