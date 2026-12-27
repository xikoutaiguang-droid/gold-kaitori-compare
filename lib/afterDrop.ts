import { getPriceHistory } from "@/lib/priceHistory";
import type { Purity } from "@/lib/types";

/**
 * /trend の「大きく下がった日のあと、待ったら戻ったか」。
 *
 * 各社平均の日次記録(priceHistory.json)から、前日より DROP_THRESHOLD 以上下がった日を
 * すべて拾い、7日後・14日後の値と並べる。都合のよい日だけを選ばない。
 *
 * 起きたことを数えるだけで、次に下がったときの予想には使えない。回数が少ないうえ、
 * 近い日どうしは待つ期間が重なっていて、1回ずつ独立した結果ではない(ページにも書く)。
 */

/** 「大きく下がった」とみなす、前日からの下げ幅 */
export const DROP_THRESHOLD = 0.015;
/** 14日後まで分かっている回数がこれを下回るうちは、数えて見せない */
const MIN_RESOLVED = 5;

export interface DropDay {
  date: string;
  /** 下がる前(前日)の値と、下がった日の値 */
  before: number;
  price: number;
  changePct: number;
  /** その日から7日後・14日後の値。まだ来ていない・記録が無いときは null */
  after7: number | null;
  after14: number | null;
}

export interface AfterDrop {
  purity: Purity;
  /** 新しい日が先 */
  drops: DropDay[];
  /** 14日後の値がある回数 */
  resolved: number;
  /** うち、14日後が「下がった日の値」より高かった回数 */
  higher: number;
  /** うち、14日後が「下がる前の値」以上まで戻っていた回数 */
  recovered: number;
}

const DAY_MS = 86_400_000;
const addDays = (iso: string, n: number) =>
  new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

export function measureAfterDrop(purity: Purity): AfterDrop | null {
  const byDate = new Map<string, number>();
  for (const e of getPriceHistory().entries) {
    const v = e.prices[purity];
    if (v !== undefined) byDate.set(e.date, v);
  }

  const drops: DropDay[] = [];
  for (const [date, price] of byDate) {
    // 記録が飛んだ日は「1日で下がった」と言えないので、前日の値があるときだけ
    const before = byDate.get(addDays(date, -1));
    if (before === undefined) continue;
    const changePct = (price - before) / before;
    if (changePct > -DROP_THRESHOLD) continue;
    drops.push({
      date,
      before,
      price,
      changePct,
      after7: byDate.get(addDays(date, 7)) ?? null,
      after14: byDate.get(addDays(date, 14)) ?? null,
    });
  }

  const done = drops.filter((d) => d.after14 !== null);
  if (done.length < MIN_RESOLVED) return null;

  return {
    purity,
    drops: drops.sort((a, b) => (a.date < b.date ? 1 : -1)),
    resolved: done.length,
    higher: done.filter((d) => d.after14! > d.price).length,
    recovered: done.filter((d) => d.after14! >= d.before).length,
  };
}
