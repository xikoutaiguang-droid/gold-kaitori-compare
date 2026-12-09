import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { getCompanies } from "@/lib/companies";
import SimulatorTabs from "@/components/SimulatorTabs";
import { getPriceHistory } from "@/lib/priceHistory";
import TrustBadges from "@/components/TrustBadges";
import PriceFreshness from "@/components/PriceFreshness";
import RelatedColumns from "@/components/RelatedColumns";
import RemoteBuyers from "@/components/RemoteBuyers";
import { remoteBuyers } from "@/lib/services";
import { PURITY_LABELS } from "@/lib/types";
import { measureFeeImpact } from "@/lib/priceMeaning";
import { FEE_DEDUCTIONS, UNDISCLOSED_FEE_COMPANIES } from "@/lib/feeDeductions";
import { measureSpread } from "@/lib/spread";

export const metadata: Metadata = {
  title: "金・貴金属買取シミュレーター｜重さを入力するだけで買取額の見積もりを計算",
  description:
    "金・プラチナの重さ(g)と純度を入力するだけで、主要買取店ごとの概算買取額を自動計算。店に見積もりを頼む前に、各社の公表価格から相場感をつかめます。計算結果と店の見積もりがずれる3つの理由(差し引かれる額・計量・店の差)も、今日の公表価格で示します。",
  alternates: { canonical: "/simulator" },
};

const faq = [
  {
    q: "計算結果はそのまま買取額になりますか？",
    a: "いいえ、あくまで概算です。実際の買取額は品物の状態・傷・純度の実測値・当日の相場変動などにより変わります。また、表示単価から分析料や送料を差し引くと公表している社があり、その場合は引いたあとの金額も一覧に出しています。金額を公表していない社は、推測せず「公表されていません」と表示しています。",
    link: { href: "/column/fees", label: "手数料の引かれ方を各社で比べる →" },
  },
  {
    // /tools/weight-converter は /tools からの1本しか入口が無かった。
    // 匁は宝飾の店先で今も使われる単位なので、重さを入れるこのページから繋ぐ。
    q: "重さが「匁(もんめ)」や「オンス」で書かれている場合は？",
    a: "このシミュレーターはグラム(g)で計算します。1匁は3.75g、金地金の国際取引で使われるトロイオンスは31.1034768gです。古い鑑定書や店頭で匁を使われた場合は、換算してから入力してください。",
    link: { href: "/tools/weight-converter", label: "g・匁・オンスを換算する →" },
  },
  {
    q: "純度(K24・K18など)がわからない場合は？",
    a: "アクセサリーの刻印(K18やPt900など)を確認するのが一番確実です。刻印が見当たらない場合は、店舗の無料査定で確認してもらうことをおすすめします。",
  },
  {
    q: "インゴットと宝飾品で買取額は変わりますか？",
    a: "同じ純度でも、インゴット(地金)は加工賃がかからない分、宝飾品より高値になることが多いです。このシミュレーターは各社が公表する1gあたりのスクラップ(宝飾品)買取価格を基準にしています。",
  },
  {
    q: "大きいインゴットを売るときの注意点はありますか？",
    a: "インゴットを個人が小さく分割することは基本的にできず、無理に加工すると刻印や鑑定書番号が失われて査定が下がる場合があります。分割せずそのまま持ち込むのが基本です。また、200万円を超える高額な取引は本人確認や税務署への書類提出が必要になるなど、税金に関わるルールもあります。",
    link: { href: "/guide/tax", label: "税金について詳しく見る →" },
  },
];

const yen = (n: number) => Math.round(n).toLocaleString("ja-JP");

/** 分析料が公表されている範囲(買取金額20万円未満)に収まる重さ */
const FEE_EXAMPLE_GRAMS = [2, 5, 10];
/** 店の差を金額に直すときの重さ。/compare と同じ10g */
const SHOP_EXAMPLE_GRAMS = 10;

/**
 * 「金 買取 見積もり」で来た人は、計算した金額がそのまま見積もりになるかを知りたい。
 * 計算ツール本体は画面内で動くので、検索エンジンにも読める文字で、
 * ずれる理由を今日の公表価格から出す。数字は本文に書かず毎ビルド計算する。
 */
function EstimateGap() {
  const k18 = measureSpread("k18");
  const fee = measureFeeImpact("manekiya", "k18", FEE_EXAMPLE_GRAMS).filter(
    (r) => r.fee !== null && r.effectiveRank !== null,
  );
  if (!k18) return null;
  const perTenth = k18.median / 10;
  const shopGap = (k18.high.price - k18.median) * SHOP_EXAMPLE_GRAMS;

  return (
    <section className="mt-12 border-t border-border pt-8">
      <h2 className="font-serif-jp mb-3 text-lg font-semibold">計算した金額と、店の見積もりがずれるところ</h2>
      <p className="mb-4 text-sm text-muted">
        このシミュレーターは「各社の公表価格×重さ」です。公表価格は各社が参考として出している1gあたりの値で、店の見積もりは品物を見て量ってから決まります。ずれが出るのは主に次の3か所です。数字は今日のK18(18金)の公表価格{k18.count}社分から計算しています。
      </p>
      <ol className="flex list-decimal flex-col gap-4 pl-5 text-sm">
        <li>
          <span className="font-medium">差し引かれるもの。</span>
          分析料や宅配の負担金などを、金額まで公表している社が{FEE_DEDUCTIONS.length}社、手数料がかかると書きながら金額を公表していない社が{UNDISCLOSED_FEE_COMPANIES.length}社あります(当サイトが各社のページで確かめた範囲)。
          {fee.length > 0 && (
            <>
              {" "}
              例えばまねきやはK18の公表価格が{fee[0].total}社中{fee[0].displayRank}位ですが、1点ごとの分析料を引くと、
              {fee.map((r, i) => (
                <span key={r.grams}>
                  {i > 0 && "、"}
                  {r.grams}gの品なら{yen(r.fee!)}円引かれて{r.effectiveRank}位相当
                </span>
              ))}
              になります。軽い品ほど、決まった額の差し引きが順位を動かします。
            </>
          )}
          <Link href="/column/fees" className="ml-1 font-medium text-accent-strong hover:underline">
            各社の手数料の扱いを見る →
          </Link>
        </li>
        <li>
          <span className="font-medium">重さ。</span>
          シミュレーターに入れる重さが家のはかりで量ったものなら、店のはかりとずれることがあります。K18の中央値では0.1g分が約{yen(perTenth)}円です。石が付いた品の重さをどう扱うか(石の重さを含めるか)も、店によって違います。
          <Link href="/column/scale" className="ml-1 font-medium text-accent-strong hover:underline">
            はかりの確かめ方を見る →
          </Link>
        </li>
        <li>
          <span className="font-medium">どの店に頼むか。</span>
          同じ日でも店によって単価が違います。K18を{SHOP_EXAMPLE_GRAMS}gで比べると、まん中の店({yen(k18.median)}円/g)と公表価格がいちばん高い店({k18.high.name}、{yen(k18.high.price)}円/g)で約{yen(shopGap)}円の差です。見積もりは1社で決めず、公表価格の高い側から2〜3社に頼むと、この差を取りこぼしにくくなります。ただし1.の差し引きがある店は、引いたあとの金額で比べてください(上の計算結果に、引いたあとの金額も出ています)。
          <Link href="/column/multiple-quotes" className="ml-1 font-medium text-accent-strong hover:underline">
            相見積もりの取り方を見る →
          </Link>
        </li>
      </ol>
      <p className="mt-4 text-sm text-muted">
        逆に、公表価格は「その店がその日に出している単価」なので、計算結果は見積もりの金額を確かめる物差しになります。見積もりが計算結果より大きく低いときは、何が引かれたのかを店に聞いてください。
      </p>
    </section>
  );
}

export default function SimulatorPage() {
  const companies = getCompanies();

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faq.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-6 sm:py-10">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <div className="mb-4 flex justify-center">
        <Image
          src="/tools-illustration.jpg"
          alt="指輪や金の延べ棒をはかりで計量する様子のイラスト"
          width={220}
          height={220}
          className="h-auto w-40 sm:w-52"
          priority
        />
      </div>
      <h1 className="font-serif-jp mb-2 text-xl font-semibold sm:text-2xl">金・貴金属買取シミュレーター</h1>
      <p className="mb-6 text-base text-muted">
        重さと純度を入力すると、各社の公表価格をもとにした概算買取額(価格×重さ)を高い順に一覧表示します。単価から差し引かれるものを公表している社については、その額と、引いたあとに残る金額も出します。引かれる額は持ち込み方(店頭・宅配)で変わるため、切り替えて比べられます。複数の品物をまとめて計算したい場合は「複数点まとめて計算」をお使いください。あくまで目安であり、実際の査定額は品物の状態などにより変動します。
      </p>
      <TrustBadges
        items={[
          "入力した重さ等はサーバーに送信されず、計算はこの画面内だけで行われます",
          "会員登録・電話番号の入力なしで計算できます",
        ]}
      />
      <SimulatorTabs companies={companies} history={getPriceHistory()} />

      {/* 計算結果のすぐ下。いくらになるか分かった直後が、売り方を決める場面になる。
          結果の順位は単価で付いているので、こちらは別枠だと分かるように見出しを変えている。 */}
      <RemoteBuyers
        options={remoteBuyers("k24")}
        purityLabel={PURITY_LABELS.k24}
        source="simulator"
        heading="計算したら、次は売り方を決める"
        lead={
          <>
            店舗に持ち込まなくても、自宅まで来てもらう「出張」か、送って査定してもらう「宅配」で売れます。公式サイトで対応を確認できた社です。
          </>
        }
      />
      <PriceFreshness className="mt-4" />

      <EstimateGap />

      <section className="mt-12 border-t border-border pt-8">
        <h2 className="font-serif-jp mb-4 text-lg font-semibold">よくある質問</h2>
        <dl className="flex flex-col gap-5">
          {faq.map((f) => (
            <div key={f.q}>
              <dt className="font-medium">{f.q}</dt>
              <dd className="mt-1 text-sm text-muted">
                {f.a}
                {f.link && (
                  <Link href={f.link.href} className="ml-1 font-medium text-accent-strong hover:underline">
                    {f.link.label}
                  </Link>
                )}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <RelatedColumns context="simulator" />
    </div>
  );
}
