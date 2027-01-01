import type { Metadata } from "next";
import Link from "next/link";
import { getCompaniesForIndex } from "@/lib/companyPages";
import { hasAffiliateLink } from "@/lib/outboundLink";
import { getCompanyIdsWithCampaign } from "@/lib/campaigns";
import CompanyLogo from "@/components/CompanyLogo";
import JsonLd from "@/components/JsonLd";
import { breadcrumbJsonLd, collectionJsonLd } from "@/lib/structuredData";
import { SITE_NAME } from "@/lib/siteConfig";

export const metadata: Metadata = {
  title: "掲載している金・貴金属買取店の一覧",
  description:
    "当サイトが日次で価格を追っている金・貴金属買取店の一覧です。各社の買取参考価格・対応地域・店舗数・Google口コミを、会社ごとのページでまとめています。",
  alternates: { canonical: "/company" },
};

export default function CompanyIndexPage() {
  const companies = getCompaniesForIndex();
  const priced = companies.filter((c) => Object.keys(c.priceData.prices).length > 0);
  const withCampaign = getCompanyIdsWithCampaign();

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:py-10">
      <JsonLd
        data={[
          collectionJsonLd(
            "/company",
            metadata,
            companies.map((c) => ({ name: c.name, path: `/company/${c.id}` })),
          ),
          breadcrumbJsonLd([
            { name: SITE_NAME, path: "/" },
            { name: "買取店一覧", path: "/company" },
          ]),
        ]}
      />
      <h1 className="font-serif-jp mb-2 text-xl font-semibold sm:text-2xl">
        掲載している金・貴金属買取店
      </h1>
      <p className="mb-6 text-base text-muted">
        当サイトが価格を追っている{companies.length}社です。うち{priced.length}社は1gあたりの買取価格を公開しているため、日次で取得して比較しています。会社名を押すと、その社の価格が他社の中で何番目か、対応地域、口コミの評価をまとめたページに移ります。
      </p>

      <ul className="divide-y divide-border border-y border-border">
        {companies.map((c) => {
          const k24 = c.priceData.prices.k24;
          return (
            <li key={c.id}>
              <Link
                href={`/company/${c.id}`}
                className="flex items-center gap-3 py-3 hover:bg-accent-soft/30"
              >
                <CompanyLogo id={c.id} name={c.name} size={32} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">
                    {c.name}
                    {withCampaign.has(c.id) && (
                      <span className="ml-2 rounded-full bg-accent-strong px-1.5 py-0.5 text-[10px] font-semibold text-white">
                        増額中
                      </span>
                    )}
                  </span>
                  {/* 全部を1つの truncate に入れると、地域を8つ持つ全国チェーンでは
                      文字列が幅の2倍になり、後ろにある店舗数と口コミが丸ごと消えていた。
                      短くて固定幅の店舗数・口コミを縮まない側に置き、地域だけを詰める。 */}
                  <span className="flex items-center text-xs text-muted">
                    <span className="min-w-0 truncate">{c.regions.join("・")}</span>
                    <span className="shrink-0">
                      {c.storeCount === null
                        ? ""
                        : c.storeCount === 0
                          ? "／実店舗なし"
                          : `／約${c.storeCount}店舗`}
                      {c.googleReview ? `／口コミ ${c.googleReview.avgRating.toFixed(2)}` : ""}
                    </span>
                  </span>
                </span>
                <span className="shrink-0 text-right text-sm tabular-nums">
                  {k24 !== undefined ? (
                    <>
                      {k24.toLocaleString("ja-JP")}
                      <span className="text-xs text-muted">円/g</span>
                    </>
                  ) : c.priceData.staleDays !== undefined ? (
                    <span className="text-xs text-muted">{c.priceData.oldDateOnPage ? "単価の日付が古く保留" : "取得データが古く保留"}</span>
                  ) : (
                    <span className="text-xs text-muted">価格非公開</span>
                  )}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>

      <p className="mt-6 text-xs text-muted">
        価格は各社が公表している数値をそのまま掲載しています。公表していない社は「価格非公開」と表示し、推定値を作ることはしていません。
        {companies.filter(hasAffiliateLink).length}社については、申し込み導線にアフィリエイトリンクを使用しています（該当箇所にPRと表示）。
      </p>

      <p className="mt-4 text-sm">
        <Link href="/compare" className="underline underline-offset-2">
          価格を横並びで比較する
        </Link>
      </p>
    </div>
  );
}
