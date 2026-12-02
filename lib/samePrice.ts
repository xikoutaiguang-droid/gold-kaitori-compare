import { getCompanyPriceHistory } from "@/lib/companyHistory";
import type { Purity } from "@/lib/types";

/**
 * 相見積もりの記事の「同じ単価を出している店どうしに聞いても、比べたことにならない」。
 *
 * 日次の記録を並べると、毎日1円単位まで同じ公表価格を出している社の組がある
 * (2026-12-02時点で、おたからやと買取大吉、ベストライフ・キングラム・鑑定空間)。
 * 相見積もりの効き目は「店によって値が違う」ことから来るので、この組の中で2社に聞いても、
 * 公表価格の上では1社に聞いたのと変わらない。
 *
 * - 運営会社の関係や、価格の出どころが共通かどうかは当サイトでは確かめていない。
 *   記事では「同じ値が出ている」という記録の事実だけを書く。
 * - 記録の日付は各社が価格を公表した日。同じ日付に両社の値がある日だけを比べる。
 * - たまたま1日同じになる組はいくらでもあるので、MIN_SHARED_DAYS日以上そろっていて、
 *   その MIN_EQUAL_SHARE 以上の日で同額だった組だけを「同じ値を出す組」とする。
 * - 公表価格は品物を見る前の参考値。実際の査定額まで同じとは言えない(記事側でもそう書く)。
 */

const DAYS = 28;
const MIN_SHARED_DAYS = 7;
const MIN_EQUAL_SHARE = 0.8;

export interface SamePricePair {
  a: string;
  b: string;
  /** 両社が同じ日付で公表していた日数 */
  sharedDays: number;
  /** そのうち1円単位まで同額だった日数 */
  equalDays: number;
}

export interface SamePriceGroup {
  /** 社ID。記録上の並び(ID順)で、価格の高さとは関係ない */
  ids: string[];
  pairs: SamePricePair[];
}

export interface SamePriceResult {
  purity: Purity;
  from: string;
  to: string;
  groups: SamePriceGroup[];
}

function shift(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function measureSamePrice(purity: Purity = "k18"): SamePriceResult | null {
  const { entries } = getCompanyPriceHistory();
  if (entries.length === 0) return null;
  const to = entries[entries.length - 1].date;
  const since = shift(to, -DAYS);
  const recent = entries.filter((e) => e.date > since);
  if (recent.length === 0) return null;

  const shared = new Map<string, number>();
  const equal = new Map<string, number>();
  for (const e of recent) {
    const ids = Object.keys(e.companies)
      .filter((id) => typeof e.companies[id]?.[purity] === "number")
      .sort();
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const key = `${ids[i]}|${ids[j]}`;
        shared.set(key, (shared.get(key) ?? 0) + 1);
        if (e.companies[ids[i]]![purity] === e.companies[ids[j]]![purity]) {
          equal.set(key, (equal.get(key) ?? 0) + 1);
        }
      }
    }
  }

  const pairs: SamePricePair[] = [];
  for (const [key, sharedDays] of shared) {
    const equalDays = equal.get(key) ?? 0;
    if (sharedDays < MIN_SHARED_DAYS || equalDays / sharedDays < MIN_EQUAL_SHARE) continue;
    const [a, b] = key.split("|");
    pairs.push({ a, b, sharedDays, equalDays });
  }

  // 組をつなげて、まとまり(グループ)にする
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    const p = parent.get(x) ?? x;
    if (p === x) return x;
    const r = find(p);
    parent.set(x, r);
    return r;
  };
  for (const p of pairs) {
    const ra = find(p.a);
    const rb = find(p.b);
    if (ra !== rb) parent.set(ra, rb);
  }
  const byRoot = new Map<string, SamePriceGroup>();
  for (const p of pairs) {
    const root = find(p.a);
    const g = byRoot.get(root) ?? { ids: [], pairs: [] };
    for (const id of [p.a, p.b]) if (!g.ids.includes(id)) g.ids.push(id);
    g.pairs.push(p);
    byRoot.set(root, g);
  }
  const groups = [...byRoot.values()].map((g) => ({ ...g, ids: g.ids.sort() }));
  groups.sort((x, y) => y.ids.length - x.ids.length || x.ids[0].localeCompare(y.ids[0]));

  return { purity, from: recent[0].date, to, groups };
}
