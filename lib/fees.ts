import { getCompanies } from "@/lib/companies";
import rawCompanies from "@/data/companies.json";
import type { Company } from "@/lib/types";

/**
 * 手数料・分析料の開示状況。
 *
 * 各社の価格ページに書かれている文言を転記したもの。単価と違って日々動くものではないが、
 * 転記である以上いつ読んだものかを必ず残す。書き換えられていれば古くなる。
 *
 * 「手数料無料」という同じ4文字が、店によって別のことを指している。
 * 後から引かないという意味の店もあれば、費用を単価に織り込んだうえで
 * 「手数料は取らない」と言っている店もある。並べないと見分けられない。
 */
export type FeeModel =
  /** 表示単価から、あとで引かれる */
  | "deducted"
  /** 費用を単価に織り込み済み。あとから引かれるものはない */
  | "builtIn"
  /** 引かれるものはないと明記 */
  | "free"
  /** 店舗ごとに異なる */
  | "varies";

export interface FeeDisclosure {
  companyId: string;
  model: FeeModel;
  /** 公式サイトの記載そのまま。当サイトの要約ではない */
  quote: string;
  sourceUrl: string;
  /** その文言を読んだ日 */
  checkedAt: string;
  /**
   * いつ・いくら引かれるのか。条件つきの社に書く。
   * 「手数料あり」とだけ出すと、条件に当たらない人まで身構えることになる。
   */
  condition?: string;
  /**
   * 同じ社の別のページに、上と食い違う書き方がある場合にそれを残す。
   * どちらかを隠すと、読む人がその食い違いに自分で気づけない。
   */
  contrast?: { quote: string; sourceUrl: string };
  /**
   * どこまで読んだか。
   *
   * 価格ページだけを読んでいたときは、リファスタとネクサスの差し引きに気づけなかった。
   * どちらも規約や宅配買取の注意事項のほうに書いてある。「無料と書いてあった」と
   * 「無料だと確かめた」は違うので、どこまで見たかを持っておく。
   */
  checkedScope?: "price" | "terms";
}

export const FEE_DISCLOSURES: FeeDisclosure[] = [
  {
    companyId: "manekiya",
    model: "deducted",
    quote: "分析料は商品1点ごとにかかります",
    condition: "商品1点ごと。買取金額に応じて1,000〜10,000円(税抜)。",
    sourceUrl: "https://manekiya.com/rate",
    checkedAt: "2026-09-22",
  },
  {
    companyId: "otakaraya",
    model: "builtIn",
    quote: "買取価格は、精錬・加工に要する費用等を差し引いた金額となります",
    sourceUrl: "https://www.otakaraya.jp/gold/souba/",
    checkedAt: "2026-09-22",
  },
  {
    companyId: "komehyo",
    checkedScope: "terms",
    model: "free",
    quote: "店頭買取、宅配買取共に手数料は一切かかりません",
    sourceUrl: "https://komehyo.jp/kaitori/faq/",
    checkedAt: "2026-10-01",
  },
  // ここから下は2026-10-01に各社の価格ページを読んで追加した。
  // 引用はすべて、取得したHTMLに同じ文字列があることを確認している。
  {
    companyId: "nanboya",
    checkedScope: "terms",
    model: "deducted",
    quote:
      "買取相場価格に手数料は含まれておりません。手数料に関しては実物拝見時にご案内させていただきます。",
    sourceUrl: "https://nanboya.com/gold-kaitori/",
    checkedAt: "2026-10-01",
    contrast: {
      // 無料だと書かれているのは査定料・送料・出張費・振込手数料で、
      // 単価に含まれていない「手数料」のことではない。並べて読めるようにしておく。
      quote: "査定料、送料（宅配買取）、出張費（出張買取）、振込手数料などは、一切いただいておりません。",
      sourceUrl: "https://nanboya.com/gold-kaitori/yokuaru-questions/",
    },
  },
  {
    companyId: "brand-revalue",
    checkedScope: "terms",
    model: "deducted",
    quote: "買取相場価格に手数料は含まれておりません",
    sourceUrl: "https://brandrevalue.com/cat/gold/souba",
    checkedAt: "2026-10-01",
  },
  {
    // 価格ページには「参考買取価格に手数料は含まれておりません」という一文があるが、
    // 宅配買取のページでは「代金から差し引くことは行っていない」と明記している。
    // 後者のほうが読む人の問い(引かれるのか)に直接答えているので、そちらを採る。
    companyId: "galleryrare",
    checkedScope: "terms",
    model: "free",
    // 2026-10-04に照合したところ、10-01に読んだ一文はページから消えていた。
    // 無料だという中身は変わっていないので model はそのままに、
    // いま書かれている文に引用を差し替える。
    quote: "ギャラリーレアでは送料、手数料、査定料のすべてが無料！",
    sourceUrl: "https://galleryrare.jp/flow/takuhai/",
    checkedAt: "2026-10-04",
    contrast: {
      quote: "参考買取価格に手数料は含まれておりません",
      sourceUrl: "https://galleryrare.jp/goldplatinum/",
    },
  },
  {
    // 2026-10-01に読んだときは「金・プラチナの買取手数料・査定料￥０なので安心して
    // ご利用いただけます」とあり free にしていた。2026-10-04に引用を照合し直したところ、
    // その一文はページから消えていて、逆の内容に変わっていた。
    // 無料だと書いていた社を無料のまま載せ続けるのが、いちばん読む人に損をさせる。
    // 金額は書かれていないので、なんぼや・ブラリバと同じ「引かれるが額は未公表」に移す。
    companyId: "kaitori-elite",
    checkedScope: "terms",
    model: "deducted",
    quote: "買取相場価格に手数料は含まれておりません。手数料に関しては宅配買取もしくは店頭でご案内させていただきます。",
    condition:
      "金額は書かれていません。無料と書かれているのは査定料で、" +
      "「店頭買取・宅配買取・出張買取全てにおいて査定料はいただいておりません」とあります。",
    sourceUrl: "https://kaitori-off.net/gold/",
    checkedAt: "2026-10-04",
  },
  {
    companyId: "goldmrs",
    checkedScope: "terms",
    model: "free",
    quote: "当店では、手数料は一切いただいておりません。査定は無料となっております。",
    sourceUrl: "https://goldmrs.jp/",
    checkedAt: "2026-10-01",
  },
  {
    // 貴金属ページには「手数料は一切いただきません」とあるが、
    // 宅配買取の注意事項に金額別の差し引きが書かれている。
    //
    // 以前ここは「宅配買取のみ。」で始めていた。差し引きが宅配の話だと言いたかった
    // のだが、読むと「この会社は宅配買取しかやっていない」としか取れない。同社には
    // 阪急十三駅から徒歩1分の店頭買取があり(services.ts にも引用がある)、事実と
    // 違っていた。同社のよくある質問が、差し引きの範囲をはっきり書いている:
    // 「はい、どちらでもお支払いの金額は同じです。…宅配買取でも送料・振込手数料
    // 当社負担（少量の場合を除く。詳しくは こちら ）ですので店頭買取と同じ金額を
    // お支払い致します。」(https://www.nexus13.co.jp/faq/faqBoxFrame.php?entry=300
    // 2026-10-03に確認)。つまり店頭に持ち込めば引かれない。それは読む人にとって
    // 「宅配のみ」より役に立つ情報なので、そちらを書く。
    companyId: "nexus13",
    checkedScope: "terms",
    model: "deducted",
    quote:
      "少量のお取り扱いに関しては 送料・事務手数料他をご負担いただく場合 がございます。",
    condition:
      "差し引かれるのは宅配買取で少量のときです。買取金額が15万円未満だと支払金額から送料、" +
      "10万円未満だと送料と事務手数料770円、7万円未満で宅配キットを使うとさらに実費550円〜。" +
      "同社の例では買取金額68,000円が、送料1,034円と事務手数料770円を引いて66,196円になります。" +
      "大阪・十三の店頭買取もあり、同社は「どちらでもお支払いの金額は同じです」と書いています。",
    sourceUrl: "https://www.nexus13.co.jp/buy2/notice.php",
    checkedAt: "2026-10-04",
    // contrast を外した。2026-10-04に照合し直したところ、根拠にしていた
    // 「手数料は一切いただきません」が /metals/ から消えていた(同ページには
    // 「手数料」という語が1度も出てこない。JS描画ではなく、価格はHTMLに入っていて
    // スクレイパーも同じページから取れている)。
    // 「価格ページでは無料と言い、規約では差し引くと書いている」という並べ方は、
    // 価格ページ側がそう言っていない以上もう成り立たない。
    // 差し引きそのもの(上の quote と condition)は同日に読み直して確認済み。
  },
  {
    companyId: "rodeodrive",
    checkedScope: "terms",
    model: "free",
    quote: "当社は査定および買取に際して手数料をいただいておりません。",
    sourceUrl: "https://kaitori.rodeodrive.co.jp/gold/",
    checkedAt: "2026-10-01",
  },
  {
    // 価格ページのよくある質問には「買取手数料など一切掛かりません」とあるが、
    // 利用規約には宅配買取の負担金が定められている。当サイトを見て
    // 「K18のネックレスを送ろう」とする人は、まさにその対象商品に当たる。
    companyId: "refasta",
    checkedScope: "terms",
    model: "deducted",
    quote:
      "宅配買取サービス時に、本項2号【対象商品】のご依頼で、買取金額が20万円未満だった場合、以下のご負担金を頂戴致します。",
    condition:
      "宅配買取で、ノンブランドの貴金属製品のみ(または宝石のみ等)を送り、1度の成約が20万円未満だった場合。" +
      "ベーシック宅配買取1,650円(税込)、スピード宅配買取は1,100円(税込)で、成約金額から差し引かれます。" +
      "店頭買取と、ブランドジュエリー等を含む依頼は対象外と書かれています。",
    sourceUrl: "https://kinkaimasu.jp/kiyaku/",
    checkedAt: "2026-10-01",
    contrast: {
      quote:
        "貴金属の場合「重量」×「単価」とシンプルな計算方法で、買取手数料など一切掛かりませんのでご安心願えますでしょうか。",
      sourceUrl: "https://kinkaimasu.jp/",
    },
  },
  {
    companyId: "netoff",
    checkedScope: "terms",
    model: "free",
    quote: "送料・手数料・査定料・振込手数料・キャンセル料・返送料 すべて0円！",
    sourceUrl: "https://www.netoff.co.jp/brand/jewelry/gold/",
    checkedAt: "2026-10-01",
  },
  {
    companyId: "kaitori-daikichi",
    checkedScope: "terms",
    model: "free",
    quote: "査定料、出張料、キャンセル料などの手数料は全て無料です。",
    sourceUrl: "https://www.kaitori-daikichi.jp/",
    checkedAt: "2026-10-01",
  },
  {
    companyId: "okuraya",
    checkedScope: "terms",
    model: "free",
    quote: "大蔵屋は一切手数料はかかりません!",
    sourceUrl: "https://okuraya.jp/",
    checkedAt: "2026-10-01",
  },
  // ここから下は2026-10-14に掲載を始めた3社。同じ日に各社の公式サイトを読んだ。
  {
    // 同じページの中で、2か所の書き方が食い違って読める社。
    // インゴットの相場表の注記には相場から手数料を取ると書いてあり、
    // 「選ばれる理由」のほうには査定金額がそのまま支払われると書いてある。
    // 両方を並べて、読む人が自分で突き合わせられるようにする。
    // 当サイトが採っているのは純度別のレート表のほうで、注記はインゴットの欄にある。
    companyId: "goldplaza",
    checkedScope: "price",
    model: "builtIn",
    quote: "上記の金相場価格からお手数料を頂いております。",
    condition:
      "インゴットの参考買取相場の注記。相場から手数料を取ったあとの額が表示価格になる、という意味に読める。当サイトが採っているのは純度別のレート表のほうで、そちらに同じ注記は無い。",
    contrast: {
      quote:
        "査定金額から各種手数料が引かれて実際にもらえる金額と異なる買取店もございますがゴールドプラザでは査定金額がそのままお支払い金額となります。",
      sourceUrl: "https://goldplaza.jp/gold",
    },
    sourceUrl: "https://goldplaza.jp/gold",
    checkedAt: "2026-10-14",
  },
  {
    companyId: "brandcom",
    checkedScope: "terms",
    model: "free",
    quote:
      "手数料等は一切無料ですのでお気軽にご利用ください。 宅配キット、査定料、キャンセル料、また宅配買取の送料等もすべて弊社で負担いたします。",
    sourceUrl: "https://brandcom.co.jp/faq/",
    checkedAt: "2026-10-14",
  },
  {
    companyId: "sanoya",
    checkedScope: "price",
    model: "free",
    // 10-14に読んだ「手数料を差し引いたり、お品物によって買取単価を下げたりすることは
    // ありません。」は、少なくとも11月下旬から原文に無い。12-30の日次の照合が出した
    // 原文は「…料等を差し引くお店もありますが、さのやでは(下の引用)」で、
    // 引かれないという中身は残っているので free のまま、いまの文に差し替えた。
    quote: "さのやでは今日の表示価格×g数がお客様に実際にお渡しする価格になります。",
    sourceUrl: "https://www.sanoya.co.jp/gold/",
    checkedAt: "2026-12-30",
  },
];

/**
 * 価格ページには「手数料は無料」と書いてあるのに、規約や宅配買取の案内では
 * 金額を決めて差し引いている社。2026-10-01時点でリファスタとネクサスの2社。
 *
 * この記事がいちばん伝えるべきなのはここだと思う。価格ページだけを読んでいた
 * 当サイトは、どちらの差し引きにも気づけていなかった。
 */
export function hiddenInTerms(): DisclosureRow[] {
  return measureFeeLandscape().rows.filter((r) => r.model === "deducted" && r.contrast && r.condition);
}

/** その社の手数料の記載。無ければ undefined */
export function feeDisclosureFor(companyId: string): FeeDisclosure | undefined {
  return FEE_DISCLOSURES.find((d) => d.companyId === companyId);
}

export const FEE_MODEL_LABEL: Record<FeeModel, string> = {
  deducted: "表示単価から、あとで引かれる",
  builtIn: "単価に織り込み済み。あとから引かれるものはない",
  free: "引かれるものはないと明記",
  varies: "店舗ごとに異なる",
};

export interface DisclosureRow extends FeeDisclosure {
  name: string;
  /** その社のK24単価。公表していなければ null */
  k24: number | null;
}

export interface FeeLandscape {
  /** 1gあたりの価格を公表している社数 */
  priced: number;
  /** そのうち、手数料の扱いを価格ページで確認できた社数 */
  disclosed: number;
  rows: DisclosureRow[];
  /** 「手数料」や「無料」に触れている社のうち、意味が分かれている数 */
  distinctModels: number;
}

/**
 * 手数料について何が分かっているかを数える。
 *
 * 「開示していない社」とは言わない。当サイトが価格ページを読んで見つけられなかった、
 * というだけで、別のページに書かれている可能性は残る。数えているのは
 * 「価格ページを見た人が気づけるか」であって、会社の姿勢ではない。
 */
export function measureFeeLandscape(): FeeLandscape {
  const companies = getCompanies();
  const all = rawCompanies as Company[];
  const priced = companies.filter((c) => Object.keys(c.priceData.prices).length > 0).length;

  const rows: DisclosureRow[] = FEE_DISCLOSURES.map((d) => {
    const c = all.find((x) => x.id === d.companyId);
    const live = companies.find((x) => x.id === d.companyId);
    return {
      ...d,
      name: c?.name ?? d.companyId,
      k24: live?.priceData.prices.k24 ?? null,
    };
  }).sort((a, b) => (b.k24 ?? 0) - (a.k24 ?? 0));

  return {
    priced,
    disclosed: rows.length,
    rows,
    distinctModels: new Set(rows.map((r) => r.model)).size,
  };
}

/** フランチャイズ中心で、同じ看板でも店舗ごとに条件が変わりうる社 */
export function franchiseCompanies(): { name: string; id: string; note: string }[] {
  return (rawCompanies as Company[])
    .filter((c) => typeof c.priceCaveat === "string" && c.priceCaveat.includes("フランチャイズ"))
    .map((c) => ({ name: c.name, id: c.id, note: c.priceCaveat as string }));
}
