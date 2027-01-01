/**
 * 取得結果の点検。日次ジョブの最後に走らせ、問題があれば失敗させる。
 *
 * これが無かったせいで何が起きたか:
 * なんぼやの取得元JSONは2025-11-02で更新が止まっていたが、取得スクリプトは
 * [NG] をログに書くだけで、ワークフローは continue-on-error により緑のまま完走し、
 * 10か月前の価格が「今日の価格」として比較表に並び続けた。実際の公表価格より
 * 約2,100円/g低く、19社中17位という誤った順位で表示されていた。
 *
 * ログは誰も読まない。だから読まなくても分かる場所 ―― ワークフローの成否 ――
 * に出す。表示側の防御(lib/companies.ts の鮮度判定)とは別に、ここでは
 * 「取得が壊れていること自体」を検出する。
 */
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const DATA_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "data");

/** lib/companies.ts の PRICE_MAX_AGE_DAYS と揃えること */
const MAX_AGE_DAYS = 10;

/** lib/campaigns.ts の CAMPAIGN_MAX_VERIFY_AGE_DAYS と揃えること */
const CAMPAIGN_MAX_VERIFY_AGE_DAYS = 14;

/** 終了がこの日数以内に迫ったキャンペーンは、切れる前に確認を促す(報告のみ) */
const CAMPAIGN_ENDING_SOON_DAYS = 3;

/**
 * 終了したキャンペーンを、この日数までは残っていても落とさない。
 *
 * 以前は「あと3日で終了」も「終了済み」もジョブを落としていた。キャンペーンには必ず
 * 終わりが来るので、これは日次ジョブが恒常的に赤くなることを意味する。実際9月24日から
 * 9月27日まで8回連続で赤く、その間このジョブは価格の取得に問題があるのかどうかを
 * 何も伝えなくなっていた(取得は正常だった)。このファイルの冒頭に書いたとおり、
 * 常に赤い点検は読まれない点検で、それでは無いのと変わらない。
 *
 * 終了したキャンペーンも、期限切れの転記も、表示側(lib/campaigns.ts)が自動的に隠すので、
 * 読む人に間違った情報は出ない。だから「近く終わる」「終わった」は報告にとどめ、
 * 放置が続いた場合だけ落とす。落とすのは読む人に影響が出るか、直さないと直らないものに限る。
 */
const CAMPAIGN_ENDED_GRACE_DAYS = 14;

/**
 * 最後に取得できてからこの日数を超えて失敗が続いていたら、一時的な不通ではなく
 * ソースが壊れたものとして扱う。ジョブは1日2回なので、2日 = 4回連続の失敗。
 */
const STALE_FETCH_DAYS = 2;

/**
 * 失敗が続いていても、表示中の値がこの日数以内ならジョブは落とさない(報告だけ)。
 * これを超えたら、読む人が見る価格に影響が出ているので落とす。
 */
const DISPLAY_IMPACT_DAYS = 3;

function ageInDays(iso, today) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? "");
  if (!m) return null;
  const d = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Math.round((today - d) / 86400000);
}

async function readJson(name) {
  return JSON.parse(await readFile(path.join(DATA_DIR, name), "utf8"));
}

async function main() {
  const companies = await readJson("companies.json");
  let status = null;
  try {
    status = await readJson("scrapeStatus.json");
  } catch {
    // 初回はまだ無い。取得側の結果が無くても価格の古さは点検できる。
  }

  const now = new Date();
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());

  // 会社が価格を公開していないため実装していないソースは失敗ではない。
  // これを混ぜると点検が常に赤くなり、本当の失敗が埋もれる。
  const skipped = (status?.sources ?? []).filter((s) => !s.ok && s.skipped && !s.ciBlocked);
  // CIから弾かれるので手元のPCに回しているソース。失敗ではないが「公表していない会社」
  // でもないので、数を混ぜない。これが本当に取れなくなったら、下の「古い価格」で出る。
  const deferred = (status?.sources ?? []).filter((s) => !s.ok && s.ciBlocked);
  const failures = (status?.sources ?? []).filter((s) => !s.ok && !s.skipped && !s.ciBlocked);

  // 価格を公表している前提の社だけを対象にする。そもそも公表していない社は
  // updatedAt が無く、古いのではなく最初から無い。
  const stale = companies
    .filter((c) => c.priceData?.updatedAt && Object.keys(c.priceData.prices ?? {}).length > 0)
    .map((c) => ({ name: c.name, id: c.id, at: c.priceData.updatedAt, age: ageInDays(c.priceData.updatedAt, today) }))
    .filter((c) => c.age === null || c.age > MAX_AGE_DAYS)
    .sort((a, b) => (b.age ?? 0) - (a.age ?? 0));

  const staleIds = new Set(stale.map((c) => c.id));

  // 取得に失敗しても、前回の値がまだ新しいなら実害は出ていない。一時的な不通は珍しくないので、
  // それで毎回落とすとやはり点検が見られなくなる。古い値が実際に表示されている場合だけ落とす。
  //
  // ただし「表示中の値が新しい」だけでは足りない。値の日付(updatedAt)は店が公表した日で、
  // こちらが取れた日ではない。手で直した値が入っていると、自動取得が一度も通っていなくても
  // updatedAt は新しいままになり、壊れたソースが何日でも見逃される
  // (ゴールドミセスとリファスタが実際にこの状態だった)。
  // 最後に取得できた日時(fetchedAt)を見て、続いている失敗は一時的な不通と分けて扱う。
  const fetchedAtById = new Map(
    companies.map((c) => [c.id, c.priceData?.fetchedAt ? c.priceData.fetchedAt.slice(0, 10) : null]),
  );
  const isOngoing = (f) => {
    const last = fetchedAtById.get(f.id);
    if (last === undefined) return false; // companies.json に無いIDは別の問題として扱わない
    if (last === null) return true; // 一度も取得できていない
    const age = ageInDays(last, today);
    return age === null || age > STALE_FETCH_DAYS;
  };

  const blockingFailures = failures.filter((f) => staleIds.has(f.id));
  const rest = failures.filter((f) => !staleIds.has(f.id));
  const ongoingFailures = rest.filter(isOngoing);
  const transientFailures = rest.filter((f) => !isOngoing(f));

  // 続いている失敗でも、表示している値がまだ新しいうちは読む人に実害が出ていない。
  // そこで落とすと、CIのIPだけ弾くサイトのせいで点検が永久に赤くなり、また誰も見なくなる。
  // 表示中の値が古くなり始めたら落とす。取れない状態が続けば必然的にそこへ至る。
  const updatedAtById = new Map(companies.map((c) => [c.id, c.priceData?.updatedAt ?? null]));
  const ongoingWithImpact = ongoingFailures.filter((f) => {
    const age = ageInDays(updatedAtById.get(f.id), today);
    return age === null || age > DISPLAY_IMPACT_DAYS;
  });

  // CIから手元のPCへ回したソースの見張り。
  //
  // これを失敗の一覧から外したことで、「取得の失敗が続いている」の判定からも
  // 外れてしまった。CIが失敗していないのは事実だが、手元のPCが動かなければ
  // 誰も取っていないのに誰も気づかない、という穴になる。
  // CIが取れたかどうかではなく「最後に実際に取れたのはいつか」を見る。
  // 価格そのものが MAX_AGE_DAYS(10日) に達する前に、ここで気づけるようにする。
  const deferredStale = deferred
    .map((d) => ({ id: d.id, last: fetchedAtById.get(d.id) ?? null }))
    .map((d) => ({ ...d, age: d.last === null ? null : ageInDays(d.last, today) }))
    .filter((d) => d.age === null || d.age > DISPLAY_IMPACT_DAYS);

  // 値が怪しくて書き込まなかった社。表示には古い値が出ているので、
  // 放っておくとそのまま古い値が載り続ける。
  const rejected = (status?.sources ?? []).filter((s) => s.rejected);

  const lines = [];
  lines.push(
    `取得: 成功 ${status?.ok ?? "?"} / 失敗 ${failures.length} / 対象外 ${skipped.length}` +
      (skipped.length ? `(価格を公表していない会社)` : "") +
      (deferred.length ? ` / 手元のPCで取得 ${deferred.length}` : ""),
  );
  if (blockingFailures.length) {
    lines.push("", `取得に失敗し、表示中の価格も古くなっているソース (${blockingFailures.length}件):`);
    for (const f of blockingFailures) lines.push(`  - ${f.id}: ${f.error}`);
  }
  if (ongoingFailures.length) {
    lines.push("", `取得の失敗が続いているソース (${ongoingFailures.length}件):`);
    for (const f of ongoingFailures) {
      const last = fetchedAtById.get(f.id);
      lines.push(`  - ${f.id}: ${f.error} / 最後に取得できたのは ${last ?? "記録なし"}`);
    }
    lines.push("  表示中の価格は手で直したものか、取得できていた頃の値です。ソースを直してください。");
    if (!ongoingWithImpact.length) {
      lines.push(`  (表示中の値はまだ${DISPLAY_IMPACT_DAYS}日以内なので、このジョブは落としません)`);
    }
  }
  if (deferredStale.length) {
    lines.push("", `手元のPCでの取得が止まっているソース (${deferredStale.length}件):`);
    for (const d of deferredStale) {
      lines.push(`  - ${d.id}: 最後に取得できたのは ${d.last ?? "記録なし"}${d.age === null ? "" : ` (${d.age}日前)`}`);
    }
    lines.push("  CIからは取得できないソースなので、手元のPCの定期実行が動いているかを見てください。");
    lines.push("  (scripts/local-refresh.cmd / タスク「kin-hikaku 価格取得」と .local/local-refresh.log)");
  }
  if (transientFailures.length) {
    lines.push("", `取得に失敗したが、前回の値がまだ新しいソース (${transientFailures.length}件):`);
    for (const f of transientFailures) lines.push(`  - ${f.id}: ${f.error}`);
    lines.push("  一時的な不通の可能性があります。続くようならソースを確認してください。");
  }
  if (rejected.length) {
    lines.push("", `値が不自然で書き込まなかったソース (${rejected.length}件):`);
    for (const r of rejected) lines.push(`  - ${r.id}: ${r.rejectReason}`);
    lines.push("  取得先のページを見て、本当にその価格になったのかを確かめてください。");
    lines.push("  正しければ `node scripts/scrape/index.mjs <会社ID>` と1社だけ実行すれば書き込めます。");
  }
  // 桁違いの純度だけ外した社。その純度が表から消えるだけで誤った値は出ないので、報告にとどめる。
  const partial = (status?.sources ?? []).filter((s) => s.droppedPurities?.length && !s.rejected);
  if (partial.length) {
    lines.push("", `桁違いの純度だけ外して書き込んだソース (${partial.length}件):`);
    for (const p of partial) lines.push(`  - ${p.id}: ${p.droppedReason}`);
    lines.push("  取得先のページの誤記か、読み取りの誤りです。何日も続くようならページを見て確かめてください。");
  }
  if (stale.length) {
    lines.push("", `${MAX_AGE_DAYS}日より古い価格 (${stale.length}社):`);
    // ページを最近も読めている社は、店が単価を更新していない(年末年始の休みなど)か、
    // 店が価格を別のページに移したかのどちらか。取得の故障とは見る所が違うので印を付ける
    const readRecently = (id) => {
      const last = fetchedAtById.get(id);
      const age = last ? ageInDays(last, today) : null;
      return age !== null && age <= STALE_FETCH_DAYS;
    };
    for (const c of stale) {
      const note = readRecently(c.id) ? " / ページは読めていて、店の日付が進んでいない" : " / ページを読めていない";
      lines.push(`  - ${c.name} (${c.id}): ${c.at} / ${c.age}日前${note}`);
    }
    lines.push("", "これらはサイト側の鮮度判定で順位から外れています。読めていない社はソースを、");
    lines.push("日付が進んでいない社は、店の休みか、価格のページが移っていないかを確認してください。");
  }
  // キャンペーンは自動取得ではなく人の転記なので、放っておくと確認が途絶える。
  // 表示側は古くなれば勝手に消えるが、消えたことに気づかないと載せ直されない。
  let campaigns = { campaigns: [] };
  try {
    campaigns = await readJson("campaigns.json");
  } catch {
    // まだ無い場合は点検対象なし
  }
  const campaignBlocking = [];
  const campaignNotes = [];
  const knownIds = new Set(companies.map((c) => c.id));
  for (const c of campaigns.campaigns ?? []) {
    // 会社IDを打ち間違えると、エラーも出ないまま単に表示されなくなる。
    // 「キャンペーンが無い」のと見分けが付かないので、ここで拾う。
    if (!knownIds.has(c.companyId)) {
      campaignBlocking.push(`  - ${c.id}: companyId "${c.companyId}" は companies.json に存在しません。表示されません。`);
      continue;
    }
    const left = ageInDays(c.endsAt, today);
    const verifiedAge = ageInDays(c.verifiedAt, today);
    if (left === null || verifiedAge === null) {
      campaignBlocking.push(`  - ${c.id}: 日付を読めません (endsAt=${c.endsAt} verifiedAt=${c.verifiedAt})`);
    } else if (left > CAMPAIGN_ENDED_GRACE_DAYS) {
      campaignBlocking.push(
        `  - ${c.id}: 終了から${left}日。data/campaigns.json から削除するか、後継の内容に更新してください。`,
      );
    } else if (left > 0) {
      campaignNotes.push(`  - ${c.id}: 終了済み (${c.endsAt} / ${left}日前)。表示からは外れています。`);
    } else if (verifiedAge > CAMPAIGN_MAX_VERIFY_AGE_DAYS) {
      campaignBlocking.push(
        `  - ${c.id}: 最終確認から${verifiedAge}日。期限内なのに表示から外れています。${c.sourceUrl} を見て verifiedAt を更新してください。`,
      );
    } else if (-left <= CAMPAIGN_ENDING_SOON_DAYS) {
      campaignNotes.push(`  - ${c.id}: あと${-left}日で終了。後継のキャンペーンが出ていないか確認してください。`);
    }
  }
  if (campaignBlocking.length) {
    lines.push("", `キャンペーンの要修正 (${campaignBlocking.length}件):`);
    lines.push(...campaignBlocking);
  }
  if (campaignNotes.length) {
    lines.push("", `キャンペーンのお知らせ (${campaignNotes.length}件):`);
    lines.push(...campaignNotes);
    lines.push("  表示は正しいままなので、このジョブは落としません。");
  }

  if (!failures.length && !stale.length && !rejected.length && !partial.length && !campaignBlocking.length && !campaignNotes.length) {
    lines.push("", "全ソース正常。古い価格もキャンペーンの確認漏れもありません。");
  }

  const report = lines.join("\n");
  console.log(report);

  // GitHub Actions の実行サマリーにも出す。ログを開かなくても見えるように。
  if (process.env.GITHUB_STEP_SUMMARY) {
    const { appendFile } = await import("node:fs/promises");
    await appendFile(process.env.GITHUB_STEP_SUMMARY, `## 価格取得の点検\n\n\`\`\`\n${report}\n\`\`\`\n`, "utf8");
  }

  if (
    blockingFailures.length ||
    ongoingWithImpact.length ||
    deferredStale.length ||
    stale.length ||
    rejected.length ||
    campaignBlocking.length
  ) {
    console.error("\n点検に引っかかりました。上記を確認してください。");
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
