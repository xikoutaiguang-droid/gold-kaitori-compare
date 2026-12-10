import type { Metadata } from "next";
import Link from "next/link";
import JsonLd from "@/components/JsonLd";
import { articleJsonLd, columnBreadcrumb } from "@/lib/structuredData";
import OtherColumns from "@/components/OtherColumns";
import ColumnHero from "@/components/ColumnHero";
import { INHERITANCE_CHECKED_AT, INHERITANCE_QUOTES } from "@/lib/inheritanceLaw";
import type { LawQuote } from "@/lib/taxLaw";
import { measureBundleSale } from "@/lib/bundleSale";
import { MATRIX_PURITIES } from "@/lib/purityRankMatrix";
import type { Purity } from "@/lib/types";

/**
 * 条文は lib/inheritanceLaw.ts に置いてある。
 * 以前この節は出典を持っていなかった。相続は読む人がいちばん不安な部分なので、
 * 当サイトの他の法律記事と同じく、原文を引いて日次で照合する。
 */
function Quote({ entry, highlight }: { entry: LawQuote; highlight?: boolean }) {
  return (
    <blockquote
      className={`mb-3 rounded-xl border p-4 text-sm leading-relaxed ${
        highlight ? "border-accent/30 bg-accent-soft/40" : "border-border bg-surface"
      }`}
    >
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
        （e-Gov法令検索、{INHERITANCE_CHECKED_AT}に確認）
      </footer>
    </blockquote>
  );
}

const SHORT_LABELS: Record<string, string> = {
  k24: "24金",
  k18: "18金",
  k14: "14金",
  k10: "10金",
  pt900: "Pt900",
};

/** 例に使う「純度ごとに1位の店へ分けて売った場合の合計」。内訳に関係なく比で効くので、切りのいい額にする */
const EXAMPLE_TOTAL = 100_000;

function pct(n: number): string {
  return n.toFixed(1);
}

function jaDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${y}年${m}月${d}日`;
}

/**
 * 遺品の貴金属は純度が混ざっていることが多い。「1社にまとめて出すと、
 * 純度ごとに1位の店へ分けた場合よりどれだけ下がるか」を、内訳に依存しない形で出す。
 * 計算は lib/bundleSale.ts(毎ビルド、今日の公表価格から)。
 */
function BundleSection() {
  const b = measureBundleSale();
  const linkClass = "font-semibold text-accent-strong hover:underline";
  const fallback = (
    <p>
      1回にまとめたほうがいいのは、手間の問題だけではありません。引かれる額が品物ごと・1回ごとに決まっている社があり、何回かに分けるとその回数だけ引かれるためです。社ごとの条件と、相見積もりの取り方は{" "}
      <Link href="/column/multiple-quotes" className={linkClass}>
        金買取の相見積もり
      </Link>
      にまとめています。
    </p>
  );
  if (!b) {
    return (
      <section>
        <h2 className="font-serif-jp mb-2 text-lg font-semibold">まとめて査定に出す</h2>
        {fallback}
      </section>
    );
  }
  const first = b.rows[0];
  const last = b.rows[b.rows.length - 1];
  const within = (x: number) => b.rows.filter((r) => r.worst <= x).length;
  const atLeast = (x: number) => Math.floor((EXAMPLE_TOTAL * (100 - x)) / 100 / 100) * 100;
  const leaderNames = new Set(MATRIX_PURITIES.flatMap((p) => b.best[p].names));
  const feeRows = b.rows.filter((r) => r.perItemFee);
  const dateText = b.dateFrom === b.dateTo ? jaDate(b.dateFrom) : `${jaDate(b.dateFrom)}〜${jaDate(b.dateTo)}`;

  return (
    <section>
      <h2 className="font-serif-jp mb-2 text-lg font-semibold">まとめて1社に出すなら、どの純度でも1位に近い店を</h2>
      <p className="mb-3">
        遺品整理・生前整理では、18金のネックレス、プラチナの指輪、24金の記念品のように、純度の違う品が何点もまとまって出てくることがよくあります。ところが、1gあたりの買取価格がいちばん高い店は純度ごとに違います。当サイトが毎日記録している各社の公表価格({dateText}公表)では、1位は
        {MATRIX_PURITIES.map((p) => `${SHORT_LABELS[p]}が${b.best[p].names.join("・")}`).join("、")}
        で、{leaderNames.size}社に分かれました(
        <Link href="/compare" className={linkClass}>
          比較ページの純度別の順位表
        </Link>
        )。
      </p>
      <p className="mb-3">
        純度ごとに1位の店へ分けて売れば合計はいちばん高くなりますが、店を何軒も回る・何箱も送るのは、遺品整理の最中には負担です。そこで、1社にまとめた場合に、分けて売った場合より最大で何%下がるかを、5つの純度(24金・18金・14金・10金・Pt900)すべての価格を出している{b.count}社について計算しました。
        <strong>
          その店の単価が、どの純度でも1位よりx%以内の差に収まっていれば、品物の内訳がどうであっても、まとめて出した合計は分けて売った合計よりx%以上は下がりません
        </strong>
        。下の表の「最大の差」がこのxです。
      </p>
      <div className="mb-3 overflow-x-auto">
        <table className="w-full min-w-[18rem] text-sm">
          <thead>
            <tr className="border-b border-border text-left text-muted">
              <th className="py-2 pr-2 font-medium">買取店</th>
              <th className="py-2 pr-2 text-right font-medium">最大の差</th>
              <th className="py-2 text-right font-medium">差が最大の純度</th>
            </tr>
          </thead>
          <tbody>
            {b.rows.map((r) => (
              <tr key={r.id} className="border-b border-border/60">
                <td className="py-1.5 pr-2">
                  <Link href={`/company/${r.id}`} className="hover:underline">
                    {r.name}
                  </Link>
                  {r.perItemFee && <span className="ml-1 text-xs text-muted">(1点ごとに{r.perItemFee})</span>}
                </td>
                <td className="py-1.5 pr-2 text-right tabular-nums">{pct(r.worst)}%</td>
                <td className="py-1.5 text-right">{SHORT_LABELS[r.worstPurity as Purity]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mb-3 text-sm text-muted">
        並びは「最大の差」の小さい順で、提携の有無は関係ありません。価格は各社の公表価格(参考価格)で、公表日が古い店は比較から外しています。毎日の価格の更新に合わせて計算し直しています。
      </p>
      <p className="mb-3">
        いちばん差が小さかったのは{first.name}で、どの純度でも1位との差は{pct(first.worst)}%以内でした。純度ごとに1位の店へ分けて売れば{EXAMPLE_TOTAL.toLocaleString("ja-JP")}円になる品物を全部この店に出しても、公表価格の上では{atLeast(first.worst).toLocaleString("ja-JP")}円以上になる計算です。差が3%以内の店は{b.count}社中{within(3)}社、5%以内は{within(5)}社でした。反対に、いちばん差が大きかった{last.name}は、{SHORT_LABELS[last.worstPurity]}で1位より{pct(last.worst)}%低く、内訳によっては分けて売った場合よりそれだけ下がります。
      </p>
      {feeRows.length > 0 && (
        <p className="mb-3">
          点数が多いときに気をつけたいのは、品物1点ごとに差し引きがある店です。{feeRows.map((r) => `${r.name}(${r.perItemFee})`).join("・")}
          は、表示の単価から1点ごとに額が引かれるので、小さな品が何点もあると、表の差よりも下がります。額は{" "}
          <Link href="/column/fees" className={linkClass}>
            金買取の手数料
          </Link>
          にまとめています。ほかに、1回の取引ごとに送料や手数料が引かれる店もあり、分けて売るとその回数だけ引かれます。
        </p>
      )}
      <p>
        まとめて出す店の候補が決まったら、1社だけで決めずに、差の小さい店をもう1〜2社比べてください(
        <Link href="/column/multiple-quotes" className={linkClass}>
          金買取の相見積もり
        </Link>
        )。表は公表されている参考価格での計算で、実際の査定額は品物の状態や、刻印のない品の扱いなどで変わります。店によっては、掲載の単価が特定の品(地金やメダルなど)を基準にしていて、指輪などの品は別の査定になると書いている場合もあります(
        <Link href="/column/what-a-gram-means" className={linkClass}>
          「1gいくら」は、店ごとに同じ意味ではない
        </Link>
        )。各店の注記は店ごとのページに載せています。
      </p>
    </section>
  );
}

export const metadata: Metadata = {
  title: "遺品整理・生前整理で貴金属を手放すときの心構え｜査定に出す前に知っておきたいこと",
  description:
    "遺品整理や生前整理で出てきた指輪やネックレスをどうするか迷ったときに。相続人が複数いるときの民法の決まりと、純度の混ざった品を1社にまとめて出すと分けて売るより何%下がるか(各社の公表価格から毎日計算)をまとめました。",
  alternates: { canonical: "/column/estate-cleanup" },
};

export default function EstateCleanupColumnPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-6 sm:py-10">
      <JsonLd data={[articleJsonLd("/column/estate-cleanup", metadata), columnBreadcrumb("/column/estate-cleanup", metadata)]} />
      <p className="mb-2 text-sm font-medium text-accent-strong">
        <Link href="/column" className="hover:underline">
          コラム
        </Link>
      </p>
      <h1 className="font-serif-jp mb-2 text-xl font-semibold sm:text-2xl">
        遺品整理・生前整理で貴金属を手放すときの心構え
      </h1>

      <ColumnHero href="/column/estate-cleanup" />
      <p className="mb-8 text-base leading-relaxed text-muted">
        亡くなった家族の指輪やネックレス、あるいは自分自身の生前整理で出てきたアクセサリー。「売ってもいいのだろうか」と迷う方は少なくありません。実務的な注意点とあわせて、少しでも気持ちが楽になればと思いまとめました。
      </p>

      <div className="flex flex-col gap-8 text-base leading-relaxed">
        <section>
          <h2 className="font-serif-jp mb-2 text-lg font-semibold">手放すことは、悪いことではありません</h2>
          <p>
            思い出の品を売ることに、うしろめたさを感じる方もいらっしゃいます。ただ、引き出しの奥で眠らせたままにしておくより、必要としている誰かの手に渡ったり、次の暮らしに役立てたりすることも、故人や自分自身への一つの向き合い方だと思います。すべてを手放す必要はなく、気持ちの整理がついたものから、少しずつで構いません。
          </p>
        </section>

        <section>
          <h2 className="font-serif-jp mb-2 text-lg font-semibold">
            相続人が複数いるなら、一人では決められません
          </h2>
          <p className="mb-3">
            気持ちの話とは別に、ここだけは条文を確かめておいたほうがいい部分です。故人の持ち物は、亡くなった時点で相続人のものになります。
          </p>
          <Quote entry={INHERITANCE_QUOTES.succession} />
          <p className="mb-3">そして、相続人が複数いる場合の持ち方はこうなっています。</p>
          <Quote entry={INHERITANCE_QUOTES.coOwned} highlight />
          <p className="mb-3">
            <strong>共有</strong>
            なので、指輪1つであっても一人の持ち物ではありません。遺産分割が済む前に誰かが売ってしまった場合の扱いも、条文に書かれています。
          </p>
          <Quote entry={INHERITANCE_QUOTES.disposedBefore} />
          <Quote entry={INHERITANCE_QUOTES.disposerExcluded} />
          <p>
            読み合わせると、<strong>売ってしまった本人の同意は要らない</strong>
            、という形になっています。つまり他の相続人だけで「売られた品物は、まだ遺産にあるものとして分ける」と決められます。売った人が受け取った代金はその人の取り分から差し引かれる、という向きに働くということです。あとから揉めない順番は、分割の話を先に済ませることです。
          </p>
        </section>

        <section>
          <h2 className="font-serif-jp mb-2 text-lg font-semibold">刻印を確認しておく</h2>
          <p>
            「K18」「Pt900」などの刻印があれば、査定の際の目安になります。刻印が見当たらない場合の簡易チェックについては、
            <Link href="/column/plating-check" className="font-semibold text-accent-strong hover:underline">
              メッキと金の見分け方
            </Link>
            もあわせてご覧ください。
          </p>
        </section>

        <BundleSection />

        <section>
          <h2 className="font-serif-jp mb-2 text-lg font-semibold">税金については、事前に確認を</h2>
          <p>
            貴金属を売却して利益が出た場合の税金の考え方(譲渡所得)については、
            <Link href="/guide/tax" className="font-semibold text-accent-strong hover:underline">
              買取と税金のガイド
            </Link>
            でまとめています。なお、相続そのものにかかる相続税は、売却時の譲渡所得税とは別の制度です。相続税の申告が必要かどうかなど、相続に関する税務のご判断は、税理士や国税庁への確認をおすすめします。
          </p>
        </section>
      </div>

      <div className="mt-8 rounded-2xl border border-accent/30 bg-accent-soft/60 p-4 text-sm leading-relaxed text-foreground/80 sm:p-5">
        急いで決める必要はありません。まずは
        <Link href="/compare" className="font-semibold text-accent-strong hover:underline">
          買取相場比較
        </Link>
        で、今の相場感だけでも確認してみてください。
      </div>

      <p className="mt-8 text-sm">
        <Link href="/column" className="text-accent-strong hover:underline">
          ← コラム一覧に戻る
        </Link>
      </p>
      <OtherColumns current="/column/estate-cleanup" />
    </div>
  );
}
