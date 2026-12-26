import { getPriceHistory } from "@/lib/priceHistory";

/**
 * 記録の日付を「9月4日」の形にする。最新の記録と違う年の日付にだけ「2026年」を付ける。
 *
 * 記録は2026年9月からの積み上げなので、年が明けると「9月4日から1月2日まで」のように、
 * 何年の日付か分からない書き方になる。期間の始まりや最高値の日など、
 * 古い日付が出うる場所ではこちらを使う。
 */
export function formatRecordDay(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso;
  const latestYear = getPriceHistory().entries.at(-1)?.date.slice(0, 4);
  return `${m[1] === latestYear ? "" : `${m[1]}年`}${Number(m[2])}月${Number(m[3])}日`;
}
