import { getHeldBackShops, getLaggingPrices, getMarketStatus } from "@/lib/marketDay";

function jaDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${Number(m[2])}月${Number(m[3])}日` : iso;
}

/**
 * 市場が止まっている間や、古い日付の単価が多い間に順位を見ている人への断り書き。
 * 順位そのものを隠すのではなく、いま何を見ているのかを添える。
 */
export default function MarketClosedNotice() {
  const s = getMarketStatus();
  const lag = getLaggingPrices();
  const closed = s?.stale ? s : null;
  const held = getHeldBackShops();
  if (!closed && !lag && !held) return null;

  return (
    <div className="mb-4 flex flex-col gap-2 rounded-lg border border-border bg-surface-2/60 px-3 py-2 text-xs leading-relaxed text-muted">
      {closed && (
        <p>
          <span className="font-medium text-foreground/80">
            現在、金の取引市場は動いていません（基準となる建値は{jaDate(closed.referenceDate)}時点）。
          </span>
          市場が止まっている間、多くの店は価格を据え置きますが、休み明けの変動に備えてあらかじめ下げる店もあります。そのため順位が平常時と入れ替わることがあります。急ぎでなければ、市場が開いてからもう一度ご確認ください。
        </p>
      )}
      {lag && (
        <p>
          <span className="font-medium text-foreground/80">
            単価の日付が4日以上前のままの店が、日付の分かる{lag.priced}社中{lag.lagging}社あります（いちばん多いのは{jaDate(lag.commonDate)}）。
          </span>
          {lag.marketMovePct !== null &&
            Math.abs(lag.marketMovePct) >= 0.5 &&
            `その日から、大阪取引所の金価格は${Math.abs(lag.marketMovePct).toFixed(1)}%${lag.marketMovePct < 0 ? "下がって" : "上がって"}います。`}
          古い日付の単価は、店が次に更新したときに変わることがあります。順位を見るときは、日付もあわせて確かめてください。
        </p>
      )}
      {held && (
        <p>
          <span className="font-medium text-foreground/80">
            店のページにある単価の日付が{held.maxAgeDays}日より前のままの{held.names.length}社は、順位に入れていません。
          </span>
          {held.names.join("、")}です。新しい日付の単価が出れば、自動で順位に戻ります。
        </p>
      )}
    </div>
  );
}
