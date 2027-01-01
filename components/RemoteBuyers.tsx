"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import CompanyLogo from "@/components/CompanyLogo";
import PrBadge from "@/components/PrBadge";
import { trackOutboundClick } from "@/lib/analytics";
import type { RemoteOption } from "@/lib/services";

const INITIAL = 6;

/**
 * 日付の範囲を年つきで出す。社ごとに日付が違うので、代表1社ではなく実際の範囲を出す。
 * 古い方を隠さない。
 *
 * 2026-11-28: 以前は出張・宅配の確認日だけを「読んだ日は2026年9月25日〜10月14日」と
 * 書いていて、すぐ上の単価(11月の公表値)まで9〜10月の値に見えていた。
 * 単価の公表日と、方法を確認した日を、別々に名前を付けて出す。
 */
function dateRangeLabel(isoDates: (string | null)[]): string | null {
  const dates = [...new Set(isoDates.filter((d): d is string => !!d))].sort();
  if (!dates.length) return null;
  const first = jpDate(dates[0]);
  const last = jpDate(dates[dates.length - 1]);
  return first === last ? first : `${first}〜${last}`;
}

function jpDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${m[1]}年${Number(m[2])}月${Number(m[3])}日` : iso;
}

/**
 * 表示する引用は、そのカードのボタンが申し込む方法のものにする。
 * 宅配の説明文を出しておいて出張のボタンを置くと、読んだ内容と行き先がずれる。
 * ボタンが方法を特定できない場合は、宅配→出張の順で確認できている方を出す。
 */
function quoteFor(o: RemoteOption): string | undefined {
  if (o.ctaService === "visit") return o.visit?.quote;
  if (o.ctaService === "shipping") return o.shipping?.quote;
  return o.shipping?.quote ?? o.visit?.quote;
}

/**
 * 近くに店舗が無い人向けの一覧。
 *
 * /nearby は「半径30km以内に該当する店舗が見つかりませんでした」で終わっていた。
 * 地方在住の人にとっては、そこが行き止まりになっていた。出張(家まで来る)か
 * 宅配(送る)なら売れるので、その方法を公式サイトで確認できた社を出す。
 *
 * 並びは公表単価の高い順。広告リンクがある社を上に寄せることはしない。
 * 単価を公表していない社は、0円扱いで最下位にするのではなく末尾に置き、
 * 「分からない」と書く。
 */
export default function RemoteBuyers({
  options,
  purityLabel,
  source,
  heading,
  lead,
}: {
  options: RemoteOption[];
  purityLabel: string;
  source: string;
  heading: string;
  /** 何を並べたものかの説明。場面ごとに違うので呼び出し側で書く */
  lead: ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  if (!options.length) return null;

  const shown = expanded ? options : options.slice(0, INITIAL);
  const rest = options.length - shown.length;
  const priced = options.filter((o) => o.price !== null).length;
  const priceDates = dateRangeLabel(options.map((o) => o.priceDate));
  const checkedDates = dateRangeLabel(options.map((o) => o.checkedAt));

  return (
    <section className="mt-6 rounded-2xl border border-border bg-surface p-4">
      <h3 className="mb-2 text-sm font-semibold">{heading}</h3>
      <p className="mb-4 text-sm leading-relaxed text-foreground/80">
        {lead}
        並び順は{purityLabel}の公表単価が高い順({priced}
        社)で、広告の有無は順番に入れていません。
      </p>

      <ul className="flex flex-col gap-2.5">
        {shown.map((o) => (
          <li key={o.id} className="rounded-xl border border-border p-3">
            <div className="flex items-start gap-3">
              <CompanyLogo id={o.id} name={o.name} size={32} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="break-keep font-medium [overflow-wrap:anywhere]">{o.name}</span>
                  {o.isAffiliate && <PrBadge />}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                  {o.price !== null ? (
                    <span className="font-semibold text-accent-strong">{o.price.toLocaleString()}円/g</span>
                  ) : (
                    <span className="text-muted">
                      {o.priceNote === "oldDate"
                        ? "単価の日付が古く保留"
                        : o.priceNote === "stale"
                          ? "単価を取得できず"
                          : `${purityLabel}の単価は非公表`}
                    </span>
                  )}
                  {o.visit && (
                    <span className="rounded border border-border px-1.5 py-0.5 text-muted">
                      出張{o.visit.area ? `・${o.visit.area}` : ""}
                    </span>
                  )}
                  {o.shipping && (
                    <span className="rounded border border-border px-1.5 py-0.5 text-muted">宅配</span>
                  )}
                  {o.storeCount === 0 && <span className="text-muted">実店舗なし</span>}
                </div>
                {quoteFor(o) && (
                  <p className="mt-1.5 text-xs leading-relaxed text-muted">「{quoteFor(o)}」</p>
                )}
              </div>
            </div>
            {/* 375pxではこの2本が折り返して、高さ16〜20pxのリンクが縦4pxの隙間で
                並んでいた。指で狙うと取り違える距離で、しかも片方は店の外に出る。
                それぞれに打鍵の高さを持たせ、折り返したときの間隔も空ける。 */}
            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 pl-11">
              <a
                href={o.ctaUrl}
                target="_blank"
                rel={o.isAffiliate ? "sponsored noopener noreferrer" : "noopener noreferrer"}
                onClick={() =>
                  trackOutboundClick({
                    shopId: o.id,
                    shopName: o.name,
                    hasAffiliate: o.isAffiliate,
                    source,
                  })
                }
                className="inline-flex min-h-11 items-center text-sm font-medium text-accent-strong hover:underline"
              >
                {o.ctaLabel} →
              </a>
              <Link
                href={`/company/${o.id}`}
                className="inline-flex min-h-11 items-center text-xs text-muted hover:underline"
              >
                この店の詳細
              </Link>
            </div>
          </li>
        ))}
      </ul>

      {rest > 0 && (
        <button
          onClick={() => setExpanded(true)}
          className="mt-3 min-h-11 w-full rounded-lg border border-border text-sm font-medium transition hover:border-accent/40 hover:bg-accent-soft/30"
        >
          残り{rest}社も表示する
        </button>
      )}

      <p className="mt-3 text-xs leading-relaxed text-muted">
        出張の対応エリアは社ごとに違います。上に「全国」と書いていない社は、当サイトでは全国対応かどうかを確認できていません(対応していないという意味ではありません)。申し込む前に各社のサイトでお住まいの地域が対象か確認してください。{priceDates && <>単価は各社の公表価格で、日付は{priceDates}です(毎日取得。店の日付を読み取れない社は取得日)。</>}出張・宅配の対応と「」の引用は各社の公式サイトの記載で、当サイトがその店舗情報を確認した日は{checkedDates}です(単価の日付とは別です)。手数料の扱いは店によって違うので、
        <Link href="/column/fees" className="underline hover:no-underline">
          手数料の記事
        </Link>
        も合わせてご覧ください。PR表記のある社は広告として掲載しており、申し込みがあると当サイトに報酬が入ります。
      </p>
    </section>
  );
}
