"use client";

import { useEffect, useState } from "react";
import type { PriceHistory } from "@/lib/priceHistory";
import type { Purity } from "@/lib/types";
import { PURITY_LABELS } from "@/lib/types";
import TrendChart from "@/components/TrendChart";

const STORAGE_KEY = "gold-kaitori-compare:first-visit-date";
const PURITY_TABS: Purity[] = ["k24", "k18", "pt850", "ag"];

type Range = "all" | "4w" | "since";

/**
 * 各社平均の推移グラフ。
 *
 * 以前は「このブラウザで初めて見た日から」だけを描いていたため、検索から初めて来た人には
 * 1日分しか無く「明日以降に表示されます」と出ていた。いまは記録の全期間を既定にして
 * (サーバー側の描画にもグラフが入る)、見始めた日からの推移は、2日分以上あるときだけ選べるようにしている。
 */
export default function PersonalTrend({ history }: { history: PriceHistory }) {
  const [firstVisitDate, setFirstVisitDate] = useState<string | null>(null);
  const [purity, setPurity] = useState<Purity>("k18");
  const [range, setRange] = useState<Range>("all");

  useEffect(() => {
    try {
      let stored = localStorage.getItem(STORAGE_KEY);
      if (!stored) {
        stored = new Date().toISOString().slice(0, 10);
        localStorage.setItem(STORAGE_KEY, stored);
      }
      // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorageはSSR時に読めないため初回マウント後に反映する
      setFirstVisitDate(stored);
    } catch {
      // localStorageが使えない場合は「見始めてから」を出さない
    }
  }, []);

  const availablePurities = PURITY_TABS.filter((p) => history.entries.some((e) => e.prices[p] !== undefined));
  const lastDate = history.entries.at(-1)?.date ?? "";
  const fourWeeksAgo = lastDate
    ? new Date(Date.parse(`${lastDate}T00:00:00Z`) - 28 * 86_400_000).toISOString().slice(0, 10)
    : "";

  const pointsFrom = (from: string) =>
    history.entries
      .filter((e) => e.date >= from)
      .map((e) => ({ date: e.date, value: e.prices[purity] }))
      .filter((p): p is { date: string; value: number } => p.value !== undefined);

  // 見始めた日が記録開始より後で、そこから2日分以上あるときだけ選べる
  const sinceAvailable =
    firstVisitDate !== null && firstVisitDate > history.recordingStartedAt && pointsFrom(firstVisitDate).length >= 2;
  const effectiveRange: Range = range === "since" && !sinceAvailable ? "all" : range;
  const from =
    effectiveRange === "4w" ? fourWeeksAgo : effectiveRange === "since" && firstVisitDate ? firstVisitDate : "";
  const points = pointsFrom(from);

  const ranges: { key: Range; label: string }[] = [
    { key: "all", label: "記録開始から" },
    { key: "4w", label: "直近4週間" },
    ...(sinceAvailable ? [{ key: "since" as Range, label: "あなたが見始めてから" }] : []),
  ];

  const tabClass = (active: boolean) =>
    `rounded-full border px-3 py-1 text-xs transition ${
      active
        ? "border-accent bg-accent text-accent-foreground"
        : "border-border text-foreground/80 hover:bg-accent-soft"
    }`;

  return (
    <div className="rounded-2xl border border-border bg-surface p-4 shadow-sm sm:p-6">
      <div className="mb-3">
        <p className="text-lg font-bold text-foreground">各社平均の買取価格の推移</p>
        <p className="text-xs text-muted">
          {PURITY_LABELS[purity]}・1gあたり
          {effectiveRange === "since" && firstVisitDate && <>(初回アクセス日 {firstVisitDate} から。このブラウザに記録)</>}
        </p>
      </div>
      <div className="mb-2 flex flex-wrap gap-1.5">
        {availablePurities.map((p) => (
          <button key={p} type="button" onClick={() => setPurity(p)} className={tabClass(purity === p)}>
            {PURITY_LABELS[p]}
          </button>
        ))}
      </div>
      <div className="mb-4 flex flex-wrap gap-1.5">
        {ranges.map((r) => (
          <button key={r.key} type="button" onClick={() => setRange(r.key)} className={tabClass(effectiveRange === r.key)}>
            {r.label}
          </button>
        ))}
      </div>
      <TrendChart points={points} unit="円/g" />
      <p className="mt-3 text-xs text-muted">
        {history.notes} 記録開始日: {history.recordingStartedAt}
      </p>
    </div>
  );
}
