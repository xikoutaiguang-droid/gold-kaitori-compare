import Link from "next/link";
import { getCompanies, getReferenceRate } from "@/lib/companies";
import { getMeasuredOn, measureSpread, type Spread } from "@/lib/spread";
import { PURITY_LABELS, type Purity } from "@/lib/types";

/**
 * 「金 買取 相場」で来た人への、文章での答え。
 *
 * トップの上のほうはランキングのカードで、純度ごとの上位数社しか出ていない。
 * 「今日の相場はいくらか」と聞かれたときに答えになるのは、1社の値ではなく
 * 掲載社全体の中央値と、そこからどこまで上があるか、なので、それを表にする。
 * 数字はすべて毎ビルド measureSpread で計算し直す(本文に数字を書かない)。
 *
 * 報道で「金相場」と呼ばれるのは田中貴金属の地金の価格なので、それと
 * 宝飾品を買取店に売るときの単価が別の数字であることも、ここで一言添える。
 */
const PURITIES: { purity: Purity; slug: string }[] = [
  { purity: "k24", slug: "k24" },
  { purity: "k18", slug: "k18" },
  { purity: "k14", slug: "k14" },
  { purity: "k10", slug: "k10" },
  { purity: "pt900", slug: "pt900" },
];

const yen = (n: number) => n.toLocaleString("ja-JP");

export default function TodayMarketSummary() {
  const rows = PURITIES.map((p) => ({ ...p, s: measureSpread(p.purity) })).filter(
    (r): r is { purity: Purity; slug: string; s: Spread } => r.s !== null,
  );
  if (!rows.length) return null;

  // 最高値の社が、取得が止まっていて数日前の値のまま並んでいることがある(順位からは
  // 相場が3%動くまで外さない規則)。「今日」の値に見えないよう、その社の公表日を添える。
  const latest = getMeasuredOn();
  const companies = getCompanies();
  const dateOf = (name: string) => companies.find((c) => c.name === name)?.priceData.updatedAt;
  const md = (iso: string) => `${Number(iso.slice(5, 7))}月${Number(iso.slice(8, 10))}日`;

  const ref = getReferenceRate();
  const refK24 = ref.prices.k24;
  const k24 = rows.find((r) => r.purity === "k24")?.s;
  const refGapPct =
    refK24 && k24 ? Math.round(((refK24 - k24.median) / refK24) * 1000) / 10 : null;

  return (
    <section className="mb-8 sm:mb-10" aria-labelledby="today-market">
      <h2 id="today-market" className="font-serif-jp mb-2 text-lg font-semibold">
        今日の金・プラチナの買取相場(1gあたり)
      </h2>
      <p className="mb-3 text-sm leading-relaxed text-muted">
        当サイトに載せている各社が公表している最新の買取価格を、純度ごとに並べたときの真ん中の値(中央値)と最高値です。「相場」として1つの数字を見るなら中央値、売る店を選ぶなら最高値との差を見てください。
      </p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[20rem] border-y border-border text-sm">
          <thead>
            <tr className="text-left text-xs text-muted">
              <th className="py-2 pr-2 font-medium">純度</th>
              <th className="py-2 pr-2 text-right font-medium">中央値</th>
              <th className="py-2 pr-2 text-right font-medium">最高値</th>
              <th className="py-2 text-right font-medium">差(10g)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {rows.map(({ purity, slug, s }) => (
              <tr key={purity}>
                <td className="whitespace-nowrap py-2 pr-2">
                  <Link href={`/price/${slug}`} className="underline underline-offset-2 hover:text-accent">
                    {PURITY_LABELS[purity]}
                  </Link>
                  <span className="block text-xs text-muted">{s.count}社</span>
                </td>
                <td className="whitespace-nowrap py-2 pr-2 text-right tabular-nums">{yen(s.median)}円</td>
                <td className="py-2 pr-2 text-right tabular-nums">
                  <span className="whitespace-nowrap font-semibold">{yen(s.high.price)}円</span>
                  <span className="block text-xs text-muted">
                    {s.high.name}
                    {(() => {
                      const d = dateOf(s.high.name);
                      return d && latest && d < latest ? `(${md(d)})` : null;
                    })()}
                  </span>
                </td>
                <td className="whitespace-nowrap py-2 text-right tabular-nums">{yen((s.high.price - s.median) * 10)}円</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-muted">
        差(10g)は、10gの品を中央値の店ではなく最高値の店に売った場合の違いです。最高値の店は日によって入れ替わります。公表日は社によって違います(上の「価格の更新日」)。分析料など、単価のあとで引かれるものは含みません(
        <Link href="/column/fees" className="underline underline-offset-2 hover:text-accent">
          手数料の記事
        </Link>
        )。
      </p>
      {refK24 && k24 && refGapPct !== null && (
        <p className="mt-3 text-sm leading-relaxed">
          ニュースなどで「金相場」として出てくるのは、{ref.source}の地金(インゴットなど)の価格です。{ref.source}が地金を買い取る価格は
          {yen(refK24)}円/g({Number(ref.updatedAt.slice(5, 7))}月{Number(ref.updatedAt.slice(8, 10))}日公表)で、
          {refGapPct > 0 ? (
            <>
              上の24金の中央値はそれより{refGapPct}%低い値です。指輪などの宝飾品は溶かして精錬する手間があるため、買取店の単価は地金の価格より下がります(
              <Link href="/column/retail-vs-buy" className="underline underline-offset-2 hover:text-accent">
                買う値段と売る値段の違い
              </Link>
              )。
            </>
          ) : (
            <>上の24金の中央値はそれと同じか上回っています。</>
          )}
        </p>
      )}
    </section>
  );
}
