import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCompanies } from "@/lib/companies";
import { REGION_PAGES, getRegionPageBySlug } from "@/lib/regionPages";
import CompanyTable from "@/components/CompanyTable";
import JsonLd from "@/components/JsonLd";
import { breadcrumbJsonLd } from "@/lib/structuredData";
import RegionLinks from "@/components/RegionLinks";
import RelatedColumns from "@/components/RelatedColumns";
import Link from "next/link";
import { getCompaniesForIndex } from "@/lib/companyPages";
import { measureRegionSpread, REGION_SPREAD_GRAMS } from "@/lib/regionSpread";
import { PURITY_LABELS } from "@/lib/types";

/** 2026-10-04 を 2026年10月4日 にする */
const jpDate = (iso: string | null) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? "");
  return m ? `${m[1]}年${Number(m[2])}月${Number(m[3])}日` : "";
};
const dateSpan = (from: string | null, to: string | null) =>
  from === to ? jpDate(from) : `${jpDate(from)}〜${jpDate(to)}`;
const yen = (n: number) => `${n.toLocaleString("ja-JP")}円`;

export function generateStaticParams() {
  return REGION_PAGES.map((r) => ({ region: r.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ region: string }>;
}): Promise<Metadata> {
  const { region: slug } = await params;
  const config = getRegionPageBySlug(slug);
  if (!config) return {};

  return {
    title: `${config.label}の金・貴金属買取相場比較｜対応買取店一覧`,
    description: `${config.label}エリアに対応する金・貴金属買取店の1gあたり買取参考価格を比較できます。${config.intro}`,
    alternates: { canonical: `/compare/${config.slug}` },
  };
}

export default async function RegionComparePage({
  params,
}: {
  params: Promise<{ region: string }>;
}) {
  const { region: slug } = await params;
  const config = getRegionPageBySlug(slug);
  if (!config) notFound();

  const companies = getCompanies();
  const spread = measureRegionSpread(config.region);
  const k18 = spread.rows.find((r) => r.purity === "k18");
  const inRegion = getCompaniesForIndex().filter(
    (c) => c.regions.includes(config.region) || c.regions.includes("全国"),
  );

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:py-10">
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "買取店を比較", path: "/compare" },
          { name: `${config.label}の買取相場`, path: `/compare/${slug}` },
        ])}
      />
      <h1 className="font-serif-jp mb-2 text-xl font-semibold sm:text-2xl">
        {config.label}の金・貴金属買取相場比較
      </h1>
      <p className="mb-6 text-base text-muted">{config.intro}</p>
      <CompanyTable companies={companies} initialRegion={config.region} />

      {/* 地域ページは導入文と表だけで、表から何を読めばいいかが書かれていなかった。
          その地域で売れる店の中で、どこを選ぶかで金額がいくら動くかを毎ビルド測る。 */}
      {spread.rows.length > 0 && (
        <section className="mt-12 border-t border-border pt-8">
          <h2 className="font-serif-jp mb-3 text-lg font-semibold">
            {config.label}で売るとき、店を選ぶとどれだけ違うか
          </h2>
          <p className="mb-4 text-base leading-relaxed">
            {config.label}で売れる店(上の表と同じく、全国対応の店を含みます)の公表価格を、純度ごとに最高と中央値で並べました。
            {k18 && (
              <>
                18金なら、{k18.count}社のまん中の店といちばん高い店の差は1gあたり{yen(k18.upside)}、
                {REGION_SPREAD_GRAMS}gの品で{yen(k18.upside * REGION_SPREAD_GRAMS)}です。
              </>
            )}
          </p>
          <div className="mb-6 overflow-x-auto">
            <table className="w-full min-w-[20rem] border-collapse text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted">
                  <th className="py-2 pr-2 font-medium">純度</th>
                  <th className="py-2 pr-2 text-right font-medium">社数</th>
                  <th className="py-2 pr-2 text-right font-medium">最高</th>
                  <th className="py-2 pr-2 text-right font-medium">中央値</th>
                  <th className="py-2 text-right font-medium">差を{REGION_SPREAD_GRAMS}gで</th>
                </tr>
              </thead>
              <tbody>
                {spread.rows.map((r) => (
                  <tr key={r.purity} className="border-b border-border/60 align-top">
                    <td className="py-2 pr-2 whitespace-nowrap">{PURITY_LABELS[r.purity]}</td>
                    <td className="py-2 pr-2 text-right">{r.count}</td>
                    <td className="py-2 pr-2 text-right whitespace-nowrap">
                      {yen(r.high.price)}
                      <span className="block text-xs text-muted">{r.high.name}</span>
                    </td>
                    <td className="py-2 pr-2 text-right whitespace-nowrap">{yen(r.median)}</td>
                    <td className="py-2 text-right whitespace-nowrap">{yen(r.upside * REGION_SPREAD_GRAMS)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {spread.regionalShops.length > 0 && (
            <>
              <h3 className="font-serif-jp mb-2 text-base font-semibold">
                {config.label}を対応地域に挙げている店は、その中で何位か
              </h3>
              <p className="mb-3 text-base leading-relaxed">
                全国対応ではなく、{config.label}を名指しで対応地域にしている店だけを抜き出し、上の{config.label}の店の中での順位を出しました。地元に店舗があるから高い、とは限らないので、持ち込める店が決まっている場合も順位で確かめてから行くのがおすすめです。
              </p>
              <div className="mb-6 overflow-x-auto">
                <table className="w-full min-w-[20rem] border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs text-muted">
                      <th className="py-2 pr-2 font-medium">店</th>
                      {spread.rows.map((r) => (
                        <th key={r.purity} className="py-2 pr-2 text-right font-medium whitespace-nowrap">
                          {PURITY_LABELS[r.purity].replace(/\(.*\)$/, "")}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {spread.regionalShops.map((s) => (
                      <tr key={s.id} className="border-b border-border/60 align-top">
                        <td className="py-2 pr-2">
                          <Link href={`/company/${s.id}`} className="underline underline-offset-2">
                            {s.name}
                          </Link>
                        </td>
                        {spread.rows.map((r) => {
                          const cell = s.cells[r.purity];
                          return (
                            <td key={r.purity} className="py-2 pr-2 text-right whitespace-nowrap">
                              {cell ? (
                                <>
                                  {cell.rank}位
                                  <span className="block text-xs text-muted">/{cell.count}社</span>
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
            </>
          )}

          <p className="mb-3 text-sm leading-relaxed text-muted">
            1gあたりの公表価格(公表日は{dateSpan(spread.dateFrom, spread.dateTo)})で、同じ価格の店は上の順位にそろえています。「—」はその純度の価格を公表していない店です。手数料や精錬費の扱いは社ごとに違うので、差し引き後の金額で比べたい場合は上の表に重さを入れてください。
          </p>
          <p className="mb-3 text-sm leading-relaxed text-muted">
            対応地域は、当サイトが各社の公式サイトで確認した内容です
            {spread.regionsCheckedFrom ? `(確認日は${dateSpan(spread.regionsCheckedFrom, spread.regionsCheckedTo)}。価格の公表日とは別です)` : ""}。「全国」は宅配買取で全国に対応しているという意味の店もあり、府県ごと(たとえば京都府内)に店舗があるかは社によって違うので、持ち込む場合は各社の店舗一覧で確かめてください。フランチャイズ加盟店が中心のおたからや・買取大吉は、実際の価格が店舗ごとに異なる場合があると書いています。
          </p>
        </section>
      )}

      {/* この地域に対応している社の個別ページへ。地域ページから会社ページへの
          リンクが無く、会社ページ側も /compare と /company からの2本しか
          受けていなかった。読む人にとっても、地域で絞ったあとに見たいのは
          その店の中身である。 */}
      {inRegion.length > 0 && (
        <section className="mt-12 border-t border-border pt-8">
          <h2 className="font-serif-jp mb-3 text-lg font-semibold">
            {config.label}に対応する買取店を1社ずつ見る
          </h2>
          <p className="mb-3 text-sm text-muted">
            その社の価格が掲載社の中で何番目か、対応地域、口コミの評価をまとめています。
          </p>
          <div className="flex flex-wrap gap-2">
            {inRegion.map((c) => (
              <Link
                key={c.id}
                href={`/company/${c.id}`}
                className="rounded-full border border-border px-3.5 py-1.5 text-sm text-foreground/80 transition hover:border-accent/40 hover:bg-accent-soft"
              >
                {c.name}
              </Link>
            ))}
          </div>
        </section>
      )}

      <RelatedColumns context="compare" />

      <section className="mt-12 border-t border-border pt-8">
        <h2 className="font-serif-jp mb-3 text-lg font-semibold">他の地域から探す</h2>
        <RegionLinks exclude={slug} />
      </section>
    </div>
  );
}
