// 不動産執行 配当計算 ― 計算エンジン
// ファイルを開くだけで動くように（file://）、モジュールにせず名前空間 HT に載せる。
// 画面からも Node のテストからも同じものを使う。DOM には触れない。
//
// 処理の流れ（docs/エンジン仕様.md）
//   1 正規化：債権を行にし、利息・損害金の計算、最後の2年分の区切り、期限未到来の中間利息の控除をする
//   2 配当を受けるべき債権者（民執法87条）：終期・登記の先後・仮差押えとの関係で除外又は二重配当表
//   3 物件ごとの売却代金（86条の2第2項）と手続費用の割付け
//   4 二つ以上の物件にかかる優先債権の割付け（民法392条1項・最判平14.10.22・物上保証人の代位）
//   5 物件ごとに順位の層を高い順に配る（国税徴収法26条の2段階）。一般債権の層は物件をまたいで按分
//   6 枠（担保権とその転抵当・一部代位など）の中で配り分け、剰余金・分配金を所有者・共有者へ
//   7 配当表の行・案分計算結果一覧表・公債権用配当表・二重配当表・供託の一覧を作る
(function (g) {
  'use strict';
  const HT = (g.HT = g.HT || {});

  // ---------------------------------------------------------------
  // 定数
  // ---------------------------------------------------------------
  // 債権の種別
  //   TPE 第三取得者の必要費・有益費の償還請求権（民法391条）
  //   SPP 登記した不動産保存・不動産工事の先取特権（民法337条・338条・339条）
  //   SEC 担保権（secType: MTG 抵当権 / RMTG 根抵当権 / PLG 不動産質権 / KARI 仮登記担保権 / SALE 不動産売買の先取特権）
  //   TAX 租税  PUB 公課（交付要求）
  //   GPP 一般の先取特権（登記なし。配当要求・一般の先取特権の実行。gppClass: 1 共益の費用（区分所有法7条を含む） 2 雇用関係 3 子の監護の費用 4 葬式の費用 5 日用品の供給）
  //   SUP 子の監護の費用（養育費等）。各期の定期金を先取特権の部分（GPP 3）とそれ以外（一般債権）に分ける
  //   GEN 一般債権（差押債権者・配当要求債権者）
  //   PRV 仮差押え（一般債権の順位。配当額は供託）
  HT.KINDS = ['TPE', 'SPP', 'SEC', 'TAX', 'PUB', 'GPP', 'SUP', 'GEN', 'PRV'];
  HT.KIND_LABEL = {
    TPE: '第三取得者の費用償還請求権', SPP: '不動産保存・工事の先取特権', SEC: '担保権', TAX: '租税', PUB: '公課',
    GPP: '一般の先取特権', SUP: '子の監護の費用（養育費等）', GEN: '一般債権', PRV: '仮差押え',
  };
  HT.SEC_TYPE_LABEL = { MTG: '抵当権', RMTG: '根抵当権', PLG: '不動産質権', KARI: '仮登記担保権', SALE: '不動産売買の先取特権' };
  HT.GPP_CLASS_LABEL = { 1: '共益の費用', 2: '雇用関係', 3: '子の監護の費用', 4: '葬式の費用', 5: '日用品の供給' };
  HT.SPP_TYPE_LABEL = { preserve: '不動産保存の先取特権', work: '不動産工事の先取特権' };
  // 枠の中の関係（担保権に付いた権利・担保権の一部の移転など）
  //   sub       転抵当・抵当権の質入れ・抵当権の譲渡：元の担保権者の取り分から先に受ける（民法376条1項）
  //   subShare  抵当権の放棄：元の担保権者の取り分を債権額で按分する（民法376条1項）
  //   share     準共有（根抵当権の一部譲渡、一部移転の一部譲渡）：同順位で債権額で按分する（民法398条の14第1項）
  //   after     一部代位・弁済による代位・後順位抵当権者の代位：元の担保権者に劣後して受ける（民法502条3項、392条2項、500条・501条）
  //   rankTransfer / rankWaive  抵当権の順位の譲渡・放棄：二つの担保権の取り分を合わせて、譲受人が先に受ける／債権額で按分する（民法376条1項）
  HT.LINK_LABEL = {
    sub: '転抵当・質入れ・抵当権の譲渡（先に受ける）', subShare: '抵当権の放棄（按分）', share: '準共有・一部譲渡（按分）', shareFirst: '準共有で先に受ける定め（民法398条の14第1項ただし書）',
    after: '一部代位・代位（劣後して受ける）', rankTransfer: '順位の譲渡', rankWaive: '順位の放棄',
  };
  // 供託の事由（民執法91条1項各号）
  HT.HOLD_LABEL = {
    cond: '停止条件付・不確定期限付（民執法91条1項1号）', prv: '仮差押え（同項2号）', stay: '執行停止の文書（同項3号）',
    ban: '担保権の実行を一時禁止する裁判（同項4号）', kari: '担保権の仮登記（同項5号）', dual: '仮差押えに後れる担保権（同項6号）', objection: '配当異議の訴え（同項7号）',
    claimSeizure: '被担保債権の差押え・仮差押え（執行裁判所が第三債務者の立場で供託。民執法156条の類推）',
  };
  HT.HOLD_SHORT = { cond: '停止条件付等', prv: '仮差押え', stay: '執行停止', ban: '実行禁止', kari: '仮登記', dual: '二重配当表', objection: '配当異議の訴え', claimSeizure: '被担保債権の差押え等' };
  HT.HOLD_NO = { cond: 1, prv: 2, stay: 3, ban: 4, kari: 5, dual: 6, objection: 7 };

  // 子の監護費用の先取特権（民法308条の2、令和7年法務省令第56号1条・2条）
  HT.SUPPORT_LIEN_START = '2026-04-01';
  HT.SUPPORT_LIEN_PER_CHILD = 80000;

  // 法定利率（民法404条。期限未到来の無利息債権の中間利息の控除に使う。民執法88条2項）
  HT.LEGAL_RATE_TABLE = [
    { from: '0000-01-01', rate: 5 },
    { from: '2020-04-01', rate: 3 },
  ];

  HT.DEFAULT_SETTINGS = {
    remainder: 'fraction',    // 按分の端数：fraction（小数点以下の大きい順）| order（記載順）
    twoYearAuto: true,        // 担保権の利息・損害金を計算行から自動で最後の2年分に区切る
    guarantorOrder: true,     // 債務者所有物件と物上保証人所有物件の共同抵当：債務者所有物件から先に割り付ける（民法392条1項の割付けをしない）
    omitUnpaidAmounts: true,  // 配当の回らない債権者の債権額の記載を省略する
    costStatement: true,      // 手続費用計算書を付ける（内訳を入れていなければ名目と金額だけ）
    rankColumn: 'blank',      // 順位欄：blank（省略）| number（番号を振る）
    formalDemand: 'allow',    // 形式的競売での配当要求：allow（加える。警告）| exclude（加えない）
    art22Limit: 'demand',     // 国税徴収法22条：demand（交付要求の額を所与とする）| statute（同条2項の限度額を計算する）
    unitTable: true,          // 物件が二つ以上のとき案分計算結果一覧表を付ける
    shareBase: 'limited',     // 一つの担保権の枠内で按分する者（準共有・抵当権の放棄・順位の放棄）の按分の基礎：
                              //   limited（最後の2年分・極度額の範囲の額）| full（各自の債権の全額。枠の取り分は範囲の額で決める）
  };

  // ---------------------------------------------------------------
  // 小道具
  // ---------------------------------------------------------------
  const int = (v) => {
    const n = typeof v === 'string' ? Number(v.replace(/[,，\s円]/g, '')) : Number(v);
    return Number.isFinite(n) ? Math.trunc(n) : 0;
  };
  HT.int = int;
  const sum = (arr, f) => arr.reduce((s, x) => s + (f ? f(x) : x), 0);
  const nameOf = (c) => (c.creditor || '').trim() || c.id;

  // 日付
  const dayNum = (iso) => { const [y, m, d] = iso.slice(0, 10).split('-').map(Number); return Date.UTC(y, m - 1, d) / 86400000; };
  const isoOf = (n) => new Date(n * 86400000).toISOString().slice(0, 10);
  HT.addDays = (iso, k) => (iso ? isoOf(dayNum(iso) + k) : '');
  const isLeap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  // iso の n 年前の応当日（2月29日の応当日がなければ2月28日）
  HT.yearsBefore = (iso, n) => {
    const [y, m, d] = iso.split('-').map(Number);
    const yy = y - n;
    const dd = m === 2 && d === 29 && !isLeap(yy) ? 28 : d;
    return `${yy}-${String(m).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
  };

  // 持分（"1/2"、"2分の1"）を小数に
  HT.shareValue = (s) => {
    const t = String(s == null ? '' : s).trim();
    let m = t.match(/^(\d+)\s*[/／]\s*(\d+)$/);
    if (m) return Number(m[2]) ? Number(m[1]) / Number(m[2]) : 0;
    m = t.match(/^(\d+)\s*分の\s*(\d+)$/);
    if (m) return Number(m[1]) ? Number(m[2]) / Number(m[1]) : 0;
    const n = Number(t);
    return Number.isFinite(n) ? n : 0;
  };

  // ---------------------------------------------------------------
  // 利息・損害金の日割計算
  // base 円、ratePct 年利（%）、from〜to（両端を含む）
  // basis: 'year'（年365日の日割の特約がない場合。起算日から1年に満つる期間は年利率に年数を掛け、1年未満の端数の期間だけ
  //               年365日で日割する。期間は暦に従って計算する。民法143条）
  //      | '365'（年365日の日割の特約がある場合。うるう年も365日で割る）
  //      | 'actual'（うるう年の日は366日で割る）。1円未満切捨て
  // ---------------------------------------------------------------
  HT.calcInterest = function (base, ratePct, from, to, basis) {
    base = int(base);
    const rs = String(ratePct == null ? '' : ratePct).replace(/[%％\s]/g, '');
    if (!base || !rs || !from || !to || !/^\d+(\.\d+)?$/.test(rs)) return { amount: 0, days: 0 };
    const dec = (rs.split('.')[1] || '').length;
    const rNum = BigInt(rs.replace('.', ''));
    const rDen = 10n ** BigInt(dec) * 100n;
    const d0 = dayNum(from), d1 = dayNum(to);
    if (d1 < d0) return { amount: 0, days: 0 };
    const days = d1 - d0 + 1;
    let amount;
    if (basis === 'year') {
      // 起算日から k 年後の応当日の前日までが k 年（応当日がなければ翌月1日の前日。民法143条2項）
      const [fy, fm, fd] = from.slice(0, 10).split('-').map(Number);
      const anniv = (k) => { const yy = fy + k; return fm === 2 && fd === 29 && !isLeap(yy) ? dayNum(`${yy}-03-01`) : dayNum(`${yy}-${String(fm).padStart(2, '0')}-${String(fd).padStart(2, '0')}`); };
      let k = 0;
      while (anniv(k + 1) - 1 <= d1) k++;
      const rest = BigInt(d1 - anniv(k) + 1);
      amount = (BigInt(base) * rNum * (BigInt(k) * 365n + rest)) / (rDen * 365n);
      return { amount: Number(amount), days, years: k, restDays: Number(rest) };
    }
    if (basis === 'actual') {
      let n365 = 0n, n366 = 0n;
      let y = Number(from.slice(0, 4));
      let cur = d0;
      while (cur <= d1) {
        const yEnd = Math.min(d1, dayNum(`${y}-12-31`));
        const n = BigInt(yEnd - cur + 1);
        if (isLeap(y)) n366 += n; else n365 += n;
        cur = yEnd + 1; y++;
      }
      amount = (BigInt(base) * rNum * (n365 * 366n + n366 * 365n)) / (rDen * 365n * 366n);
    } else {
      amount = (BigInt(base) * rNum * BigInt(days)) / (rDen * 365n);
    }
    return { amount: Number(amount), days };
  };

  // 最後の2年分の始期。配当期日の2年前の応当日の翌日から配当期日までの日数（730日又は731日）を2年分の日数とし、
  // その間に利息・損害金を計算していない期間（空白期間）があるときは、空白期間を2年分の日数に数えず、
  // 計算の対象となっている期間だけを配当期日からさかのぼって通算する（民法375条1項。実務上の扱い）
  HT.twoYearStart = function (lines, payDate, windowFrom) {
    if (!windowFrom || !payDate) return windowFrom;
    const end = dayNum(payDate);
    const need = end - dayNum(windowFrom) + 1;
    const iv = lines.filter((l) => l.from).map((l) => [dayNum(l.from), Math.min(dayNum(l.to || payDate), end)]).filter(([a, b]) => b >= a).sort((x, y) => y[1] - x[1]);
    if (!iv.length) return windowFrom;
    // 期間を合わせ（重なりを除き）、配当期日からさかのぼって数える
    const merged = [];
    for (const [a, b] of iv.slice().sort((x, y) => x[0] - y[0])) {
      const last = merged[merged.length - 1];
      if (last && a <= last[1] + 1) last[1] = Math.max(last[1], b); else merged.push([a, b]);
    }
    let left = need;
    for (let i = merged.length - 1; i >= 0; i--) {
      const [a, b] = merged[i];
      const n = b - a + 1;
      if (n >= left) return isoOf(b - left + 1);
      left -= n;
    }
    return isoOf(merged[0][0]);
  };

  // 計算行を配当期日まで計算する。windowFrom があれば、その日以後の部分（最後の2年分）も出す
  HT.calcClaimExtras = function (c, payDate, windowFrom) {
    const out = { interest: 0, damages: 0, within: { interest: 0, damages: 0 }, lines: [] };
    windowFrom = HT.twoYearStart(c.calcs || [], payDate, windowFrom);
    out.windowFrom = windowFrom;
    for (const l of c.calcs || []) {
      const to = l.to || payDate || '';
      const r = HT.calcInterest(l.base, l.rate, l.from, to, l.basis);
      const target = l.target === 'interest' ? 'interest' : 'damages';
      out[target] += r.amount;
      let w = r.amount;
      if (windowFrom && l.from && to) {
        const from = l.from > windowFrom ? l.from : windowFrom;
        w = from > to ? 0 : HT.calcInterest(l.base, l.rate, from, to, l.basis).amount;
      }
      out.within[target] += w;
      out.lines.push(Object.assign({}, l, { to, amount: r.amount, days: r.days, within: w }));
    }
    return out;
  };

  // 期限未到来の無利息債権（民執法88条2項）：配当等の日から期限までの法定利率による利息との合算額が債権額となる元本額
  HT.legalRate = (iso) => HT.LEGAL_RATE_TABLE.filter((r) => (iso || '9999') >= r.from).pop().rate;
  HT.discountUnmatured = function (amount, payDate, due) {
    amount = int(amount);
    if (!amount || !payDate || !due || due <= payDate) return amount;
    // 年数は応当日で数え、1年に満たない日数は365日で割る
    let years = 0;
    while (HT.yearsBefore(due, years + 1) >= payDate) years++;
    const days = dayNum(HT.yearsBefore(due, years)) - dayNum(payDate);
    const r = BigInt(HT.legalRate(payDate));
    // amount / (1 + r/100 × (years + days/365)) を切り捨て
    return Number((BigInt(amount) * 36500n) / (36500n + r * BigInt(years * 365 + days)));
  };

  // 子の監護の費用：各期の定期金を先取特権の部分とそれ以外に分ける
  // installments: [{ due, amount, children }]、agreedOn: 取決めの日、statutory: 法定養育費（民法766条の3）
  // 改正法附則：施行日前の取決めは、施行日以後に生じた各期の定期金に限り先取特権
  HT.splitSupport = function (installments, agreedOn, statutory) {
    let lien = 0, other = 0;
    for (const it of installments || []) {
      const p = int(it.amount);
      const covered = statutory || (it.due || '') >= HT.SUPPORT_LIEN_START || (agreedOn || '') >= HT.SUPPORT_LIEN_START;
      const l = covered ? Math.min(p, HT.SUPPORT_LIEN_PER_CHILD * Math.max(1, int(it.children) || 1)) : 0;
      lien += l; other += p - l;
    }
    return { lien, other };
  };

  // ---------------------------------------------------------------
  // 按分（整数で計算し、端数の残りを配る）
  // items: [{ key, base, order, cap? }]。cap は受けられる上限（一部請求の請求限度額）。基礎は base のまま
  // 上限に当たった者の超過分は、上限に当たっていない者でさらに按分する
  // ---------------------------------------------------------------
  function prorata(amount, items, mode) {
    const res = new Map(items.map((x) => [x.key, 0]));
    let left = Math.max(0, amount);
    let open = items.filter((x) => x.base > 0);
    const capOf = (x) => Math.min(x.base, x.cap == null ? Infinity : x.cap);
    for (let guard = 0; guard < 50 && left > 0 && open.length; guard++) {
      const need = sum(open, (x) => capOf(x) - res.get(x.key));
      if (left >= need) { open.forEach((x) => res.set(x.key, capOf(x))); left -= need; break; }
      const T = BigInt(sum(open, (x) => x.base));
      const A = BigInt(left);
      const add = new Map();
      let given = 0;
      const fr = [];
      for (const x of open) {
        const num = A * BigInt(x.base);
        const q = Number(num / T);
        add.set(x.key, q); given += q;
        fr.push({ x, frac: num % T });
      }
      let rest = left - given;
      const ord = mode === 'order' ? fr.slice().sort((p, q) => p.x.order - q.x.order)
        : fr.slice().sort((p, q) => (q.frac > p.frac ? 1 : q.frac < p.frac ? -1 : p.x.order - q.x.order));
      for (const { x } of ord) { if (rest <= 0) break; add.set(x.key, add.get(x.key) + 1); rest--; }
      // 上限を超えた分を戻す
      let back = 0;
      const nextOpen = [];
      for (const x of open) {
        const v = res.get(x.key) + add.get(x.key);
        if (v >= capOf(x)) { back += v - capOf(x); res.set(x.key, capOf(x)); } else { res.set(x.key, v); nextOpen.push(x); }
      }
      left = back;
      open = nextOpen;
    }
    return res;
  }
  HT.prorata = prorata;
  // 額を重みに比例して割り付ける（上限なし。端数は小数点以下の大きい順）
  function apportion(amount, items) {
    const res = new Map(items.map((x) => [x.key, 0]));
    const T = BigInt(sum(items, (x) => x.weight));
    if (amount <= 0 || T <= 0n) return res;
    const A = BigInt(amount);
    let given = 0;
    const fr = [];
    for (const x of items) { const num = A * BigInt(x.weight); const q = Number(num / T); res.set(x.key, q); given += q; fr.push({ x, frac: num % T }); }
    let rest = amount - given;
    fr.sort((p, q) => (q.frac > p.frac ? 1 : q.frac < p.frac ? -1 : p.x.order - q.x.order));
    for (const { x } of fr) { if (rest <= 0) break; res.set(x.key, res.get(x.key) + 1); rest--; }
    return res;
  }
  HT.apportion = apportion;

  // ---------------------------------------------------------------
  // 二者間の優劣（同じ物件の上で比べる）。1 = a が先、-1 = b が先、0 = 同順位
  // ignorePublicMutual: 国税徴収法26条の第1段階（公債権相互の順位を考えない）
  // ---------------------------------------------------------------
  const isPublic = (c) => c.kind === 'TAX' || c.kind === 'PUB';
  HT.isPublic = isPublic;
  // 層：PROC は別扱い。TPE > SPP > 担保権・公租公課（日付で比べる）> 一般の先取特権 > 一般債権
  function tierOf(c) {
    if (c.kind === 'TPE') return 'TPE';
    if (c.kind === 'SPP') return 'SPP';
    if (c.kind === 'SEC') return 'SEC';
    if (isPublic(c)) return 'PUB';
    if (c.kind === 'GPP') return c.gppRegisteredOn ? 'SEC' : 'GPP';
    return 'GEN';
  }
  HT.tierOf = tierOf;
  const regKey = (c) => `${c.registeredOn || '9999-99-99'}#${String(c.receiptNo || '').padStart(12, '0')}`;
  // 担保権相互（民法373条。順位変更後の順位番号があればそれで比べる。374条）
  function cmpSec(a, b) {
    if (a._slot && a._slot === b._slot) return 0;
    if (a.rankNo && b.rankNo) { const x = Number(a.rankNo), y = Number(b.rankNo); return x === y ? 0 : x < y ? 1 : -1; }
    const ka = regKey(a), kb = regKey(b);
    return ka === kb ? 0 : ka < kb ? 1 : -1;
  }
  // 担保権と公租公課（国税徴収法15条〜20条）。同じ日なら担保権が先（16条「以前」）
  function secVsPublic(s, p) {
    if (s.priorOwner) return 1;                              // 譲受前に設定された担保権（同法17条1項）
    if (p.secured) {                                         // 担保を徴した租税：担保権の設定の先後で比べる
      const ps = p.securedOn || '';
      if (ps && s._taxDate) return s._taxDate <= ps ? 1 : -1;
    }
    const d = s._taxDate || '';
    if (!d || !p.legalDue) return -1;
    return d <= p.legalDue ? 1 : -1;
  }
  // 公租公課相互（国税徴収法8条・12条〜14条、滞調法10条4項）
  function cmpPublic(a, b) {
    if (a.kind !== b.kind) return a.kind === 'TAX' ? 1 : -1;                // 租税は公課に先立つ
    if (!!a.secured !== !!b.secured) return a.secured ? 1 : -1;               // 担保を徴した租税（14条）
    if (a.secured && b.secured && a.securedOn !== b.securedOn) return (a.securedOn || '9') < (b.securedOn || '9') ? 1 : -1;
    const sa = a.seized ? a.seizureOn || '0' : '', sb = b.seized ? b.seizureOn || '0' : '';   // 差押先着手（12条。続行決定のある滞納処分の差押え）
    if (!!sa !== !!sb) return sa ? 1 : -1;
    if (sa && sb && sa !== sb) return sa < sb ? 1 : -1;
    const da = a.demandAt || '', db = b.demandAt || '';                       // 交付要求先着手（13条）
    if (da && db && da !== db) return da < db ? 1 : -1;
    return 0;
  }
  function rel(a, b, ignorePublicMutual) {
    const ta = tierOf(a), tb = tierOf(b);
    if (ta === 'TPE' || tb === 'TPE') return ta === tb ? 0 : ta === 'TPE' ? 1 : -1;
    if (ta === 'SPP' || tb === 'SPP') {
      if (ta !== tb) return ta === 'SPP' ? 1 : -1;
      if (a.sppType !== b.sppType) return a.sppType === 'preserve' ? 1 : -1; // 保存が工事に先立つ（民法331条1項・325条）
      return 0;
    }
    if (ta === 'PUB' && tb === 'PUB') return ignorePublicMutual ? 0 : cmpPublic(a, b);
    if (ta === 'SEC' && tb === 'PUB') return secVsPublic(a, b);
    if (tb === 'SEC' && ta === 'PUB') return -secVsPublic(b, a);
    if (ta === 'SEC' && tb === 'SEC') return cmpSec(a, b);
    if (ta === 'SEC') return 1;                               // 登記した担保権は、登記のない一般の先取特権・一般債権に先立つ（民法336条ただし書）
    if (tb === 'SEC') return -1;
    if (ta === 'PUB') return 1;                               // 公租公課は登記のない一般の先取特権・一般債権に先立つ（国税徴収法8条）
    if (tb === 'PUB') return -1;
    if (ta === 'GPP' && tb === 'GPP') { const x = int(a.gppClass) || 2, y = int(b.gppClass) || 2; return x === y ? 0 : x < y ? 1 : -1; } // 民法329条1項
    if (ta === 'GPP') return 1;                               // 一般の先取特権は一般債権に先立つ（民法336条本文）
    if (tb === 'GPP') return -1;
    return 0;
  }
  HT.rel = rel;

  // 国税徴収法26条2号の段階：私債権相互は順位変更を考えず登記の日の順、公債権相互は同順位とみて、公債権グループと私債権グループの取り分を決める
  function relStage1(a, b) {
    if (tierOf(a) === 'SEC' && tierOf(b) === 'SEC') {
      if (a._slot && a._slot === b._slot) return 0;
      const ka = `${a._taxDate || '9999-99-99'}#${String(a.receiptNo || '').padStart(12, '0')}`, kb = `${b._taxDate || '9999-99-99'}#${String(b.receiptNo || '').padStart(12, '0')}`;
      return ka === kb ? 0 : ka < kb ? 1 : -1;
    }
    return rel(a, b, true);
  }
  // 順位の層に分ける（先順位から）。循環すれば null
  function layers(claims, ignorePublicMutual) { return layersBy(claims, (a, b) => rel(a, b, ignorePublicMutual)); }
  function layersBy(claims, cmp) {
    let remaining = claims.slice();
    const out = [];
    while (remaining.length) {
      const top = remaining.filter((a) => !remaining.some((b) => b !== a && cmp(b, a) === 1));
      if (!top.length) return null;
      out.push(top);
      remaining = remaining.filter((x) => !top.includes(x));
    }
    return out;
  }
  HT.layers = layers;

  // ---------------------------------------------------------------
  // 1 正規化
  // ---------------------------------------------------------------
  // 求償債権を担保する抵当権・代位弁済による移転（民法459条・460条・442条2項・499条・501条）
  //   pre      事前求償債権：配当時点の原債権の元本・利息・損害金の合計を元本とし、登記債権額を限度とする（実務上の扱い）
  //   post     事後求償債権：代位弁済額を元本（登記債権額を限度）、代位弁済日の翌日から求償の約定利率による損害金
  //   transfer 移転型：原債権（入力どおり）を求償権の範囲の額（reimbCap）の範囲内で行使
  //   future   代位弁済前で事前求償権も行使しない求償債権：停止条件付として配当額を供託（民執法91条1項1号）
  HT.REIMB_LABEL = { pre: '事前求償債権', post: '事後求償債権', transfer: '代位弁済による移転（原債権）', future: '代位弁済前の求償債権（停止条件付）' };
  function applyReimb(c, date, warn) {
    const hasReg = String(c.regAmount == null ? '' : c.regAmount).trim() !== '';
    const capReg = (v) => (hasReg ? Math.min(v, int(c.regAmount)) : v);
    const notes = [];
    if (c.reimb === 'pre') {
      let t = int(c.interest) + int(c.damages) + int(c.principal);
      for (const l of c.calcs || []) t += HT.calcInterest(l.base, l.rate, l.from, l.to || date, l.basis).amount;
      const p = capReg(t);
      notes.push(`事前求償債権（配当時点の原債権の元本・利息・損害金の合計${t.toLocaleString()}円を元本とする）`);
      if (p < t) notes.push(`登記債権額${int(c.regAmount).toLocaleString()}円を限度`);
      c.principal = p; c.interest = 0; c.damages = 0; c.calcs = []; c.beyond2y = '';
    } else if (c.reimb === 'post') {
      const sub = int(c.subrogatedAmount);
      if (!sub) warn(`${nameOf(c)}: 事後求償債権の代位弁済額を入れてください。`);
      const p = capReg(sub);
      c.principal = p; c.interest = 0;
      notes.push(`事後求償債権（元本は${c.subrogatedOn ? `${HT.wareki(c.subrogatedOn)}の` : ''}代位弁済額${sub.toLocaleString()}円${p < sub ? `。登記債権額${int(c.regAmount).toLocaleString()}円を限度` : ''}）`);
      if (String(c.reimbRate == null ? '' : c.reimbRate).trim() !== '' && c.subrogatedOn) {
        c.damages = 0;
        c.calcs = [{ target: 'damages', base: String(p), rate: c.reimbRate, from: HT.addDays(c.subrogatedOn, 1), to: '', basis: c.reimbBasis || '365' }];
        notes.push(`損害金は代位弁済日の翌日から年${c.reimbRate}%`);
      }
    } else if (c.reimb === 'transfer') {
      notes.push(`代位弁済による移転（原債権を求償権の範囲内で行使。民法501条2項）${String(c.reimbCap == null ? '' : c.reimbCap).trim() !== '' ? `。求償権の範囲の額${int(c.reimbCap).toLocaleString()}円` : ''}`);
    } else if (c.reimb === 'future') {
      if (!c.hold) c.hold = 'cond';
      notes.push('代位弁済前の求償債権（配当時の主債務の残高を記載し、停止条件付債権として供託）');
    }
    c._reimbNote = notes.join('。');
  }

  function normalize(input, settings, warn) {
    const meta = input.meta || {};
    const date = meta.date || '';
    const windowFrom = date ? HT.addDays(HT.yearsBefore(date, 2), 1) : '';
    const claims = [];
    (input.claims || []).forEach((raw, i) => {
      const c0 = Object.assign({}, raw);
      c0.id = c0.id || `c${i + 1}`;
      c0._index = i;
      if (!HT.KINDS.includes(c0.kind)) { warn(`${nameOf(c0)}: 種別が不明です（${c0.kind}）。一般債権として扱いました。`); c0.kind = 'GEN'; }
      if (c0.kind === 'GPP' && int(c0.gppClass) === 3 && (c0.installments || []).length) c0.kind = 'SUP';
      if (c0.kind === 'SEC' && c0.reimb) applyReimb(c0, date, warn);
      // 子の監護の費用：先取特権の部分（一般の先取特権・3順位）とそれ以外（一般債権）に分ける
      if (c0.kind === 'SUP') {
        const asserted = !!c0.lienAsserted;
        const sp = HT.splitSupport(c0.installments, c0.agreedOn, !!c0.statutory);
        const hasInst = (c0.installments || []).length > 0;
        const lien = hasInst ? (asserted ? sp.lien : 0) : (asserted ? int(c0.principal) : 0);
        const other = hasInst ? (asserted ? sp.other : sp.lien + sp.other) : (asserted ? 0 : int(c0.principal));
        if (hasInst && (c0.installments || []).some((it) => date && it.due && it.due > date)) warn(`${nameOf(c0)}: 配当期日の後に支払期限が来る定期金が入っています。不動産の配当では、既に支払期限が来た各期の定期金だけが配当の対象です（定期金債権には民執法88条1項は当たらないという扱い）。除いて計算しました。`);
        const limitDate = c0.demandOn && c0.basis === 'demand' ? c0.demandOn : date;
        if (c0.demandOn && c0.basis === 'demand' && (c0.installments || []).some((it) => it.due && it.due > c0.demandOn && (!date || it.due <= date))) warn(`${nameOf(c0)}: 配当要求の後に支払期限が来た定期金が入っています。配当要求債権者は配当要求の額を広げられないため、除いて計算しました。`);
        const filt = (c0.installments || []).filter((it) => !limitDate || !it.due || it.due <= limitDate);
        const sp2 = HT.splitSupport(filt, c0.agreedOn, !!c0.statutory);
        const L = hasInst ? (asserted ? sp2.lien : 0) : lien;
        const O = hasInst ? (asserted ? sp2.other : sp2.lien + sp2.other) : other;
        if (L > 0) {
          claims.push(Object.assign({}, c0, { id: `${c0.id}`, kind: 'GPP', gppClass: 3, principal: L, interest: 0, damages: 0, calcs: [], _supPart: 'lien',
            label: c0.label || '', proven: true, _supNote: c0.statutory ? '法定養育費（民法766条の3）' : '子の監護の費用の先取特権の部分（民法308条の2）' }));
        }
        if (O > 0) {
          if (!c0.hasTitle) {
            warn(`${nameOf(c0)}: 先取特権のない部分（${O.toLocaleString()}円）は、債務名義に基づく配当要求・差押えがなければ配当を受けられません。除きました。`);
          } else {
            claims.push(Object.assign({}, c0, { id: `${c0.id}#gen`, kind: 'GEN', principal: O, interest: L > 0 ? 0 : c0.interest, damages: L > 0 ? 0 : c0.damages, cost: L > 0 ? 0 : c0.cost, calcs: L > 0 ? [] : c0.calcs,
              _supPart: 'other', _supNote: '子の監護の費用のうち先取特権のない部分' }));
          }
        }
        if (!asserted && hasInst && sp.lien > 0) warn(`${nameOf(c0)}: 子の監護の費用の先取特権を、配当要求の終期までに先取特権を証する文書により行使（配当要求・一般の先取特権の実行としての競売の申立て）していないため、全額を一般債権として扱いました。`);
        return;
      }
      claims.push(c0);
    });

    for (const c of claims) {
      // 利息・損害金の自動計算（配当期日まで）
      const twoYear = settings.twoYearAuto && is2y(c);
      if ((c.calcs || []).length) {
        if (!date && c.calcs.some((l) => !l.to)) warn(`${nameOf(c)}: 配当期日が空欄のため、終期が空欄の利息・損害金を計算できません。`);
        const ex = HT.calcClaimExtras(c, date, twoYear ? windowFrom : '');
        c.interest = int(c.interest) + ex.interest;
        c.damages = int(c.damages) + ex.damages;
        c._calc = ex;
        if (twoYear) {
          const over = ex.interest + ex.damages - ex.within.interest - ex.within.damages;
          if (over > 0) c._autoBeyond = over;
        }
      }
      // 期限未到来の無利息債権（民執法88条2項）
      if (c.unmaturedDue && date && c.unmaturedDue > date) {
        const p = int(c.principal);
        const d = HT.discountUnmatured(p, date, c.unmaturedDue);
        if (d !== p) { c._unmaturedFrom = p; c.principal = d; }
      }
      c._full = int(c.cost) + int(c.interest) + int(c.damages) + int(c.principal);
      // 最後の2年分を超える利息・損害金（民法375条。341条・仮登記担保法13条2項による準用）
      let beyond = int(c.beyond2y) + int(c._autoBeyond);
      if (beyond && !is2y(c)) {
        if (c.kind === 'SEC' && c.secType === 'RMTG') warn(`${nameOf(c)}: 根抵当権は極度額の範囲で優先するため、最後の2年分の区切りは使いません。`);
        beyond = 0;
      }
      beyond = Math.min(beyond, int(c.interest) + int(c.damages));
      // 代位弁済による移転（移転型）：原債権は求償権の範囲内でしか行使できない（民法501条2項）。超える分を
      // 2年分を超える部分 → 損害金 → 利息 → 元本の順に減らす
      // 被担保債権の一部について担保権を実行する旨の明示（民事執行規則170条1項4号）：実行の範囲の額だけを債権額とする
      if (c.partialExec && int(c.requestCap) > 0 && c._full > int(c.requestCap)) {
        let over = c._full - int(c.requestCap);
        c._partialFrom = c._full;
        const t0 = Math.min(over, beyond); beyond -= t0; over -= t0;
        if (t0) { const d0 = Math.min(t0, int(c.damages)); c.damages = int(c.damages) - d0; c.interest = int(c.interest) - (t0 - d0); }
        for (const k of ['damages', 'interest', 'principal', 'cost']) { if (over <= 0) break; const t = Math.min(int(c[k]), over); c[k] = int(c[k]) - t; over -= t; }
        c._full = int(c.cost) + int(c.interest) + int(c.damages) + int(c.principal);
        beyond = Math.min(beyond, int(c.interest) + int(c.damages));
      }
      // 共同抵当の異時配当で、先の配当で最後の2年分の利息・損害金を受けたとき：その額だけ今回優先する利息・損害金を減らす
      // （民法375条。数回の配当を通じて最後の2年分に限る。大阪高決昭37.5.31高民集15巻6号409頁参照）
      if (int(c.priorTwoYearPaid) > 0 && is2y(c)) {
        const room = int(c.interest) + int(c.damages) - beyond;
        const add = Math.min(room, int(c.priorTwoYearPaid));
        if (add > 0) { beyond += add; c._priorTwoYearCut = add; }
      }
      if (c.reimb === 'transfer' && String(c.reimbCap == null ? '' : c.reimbCap).trim() !== '' && c._full > int(c.reimbCap)) {
        let over = c._full - int(c.reimbCap);
        c._reimbCut = over;
        const t0 = Math.min(over, beyond); beyond -= t0; over -= t0;
        if (t0) { const d0 = Math.min(t0, int(c.damages)); c.damages = int(c.damages) - d0; c.interest = int(c.interest) - (t0 - d0); }
        for (const k of ['damages', 'interest', 'principal', 'cost']) { if (over <= 0) break; const t = Math.min(int(c[k]), over); c[k] = int(c[k]) - t; over -= t; }
        c._full = int(c.cost) + int(c.interest) + int(c.damages) + int(c.principal);
        beyond = Math.min(beyond, int(c.interest) + int(c.damages));
      }
      c._beyond = beyond;
      // 極度額（民法398条の3第1項）
      let base = c._full - beyond;
      if (c.kind === 'SEC' && c.secType === 'RMTG' && (int(c.maxAmount) || c._maxBefore != null)) {
        if (base > int(c.maxAmount)) c._overMax = base - int(c.maxAmount);
        base = Math.min(base, int(c.maxAmount));
      }
      // 不動産工事の先取特権：登記した予算額と、鑑定人が評価した現存増価額の範囲に限る（民法327条2項、338条1項・2項）
      if (c.kind === 'SPP' && c.sppType === 'work') {
        const hasInc = c.increaseValue != null && String(c.increaseValue).trim() !== '';
        const lims = [hasInc ? int(c.increaseValue) : null, String(c.budget == null ? '' : c.budget).trim() !== '' ? int(c.budget) : null].filter((x) => x != null);
        if (!hasInc) warn(`${nameOf(c)}: 不動産工事の先取特権は、配当加入の時に鑑定人に評価させた現存増価額の範囲でだけ存在します（民法327条2項・338条2項）。現存増価額を入れてください。`);
        if (lims.length) {
          const lim = Math.min(...lims);
          const own = c._full - int(c.cost) - beyond;
          const costPart = int(c.cost);
          c._workLimit = lim;
          base = costPart + Math.min(own, lim);
        }
      }
      c._base = base;
      c._cap = int(c.requestCap) > 0 && !c.partialExec ? int(c.requestCap) : null;    // 請求限度額（一部請求。按分の基礎は被担保債権の全額。一部実行の明示があれば実行の範囲の額だけを債権額にしている）
      if (c.kind === 'GPP' && c.gppRegisteredOn) c.registeredOn = c.gppRegisteredOn;
      c._taxDate = c.registeredOn || '';                               // 公租公課と比べる日（順位変更は考えない）
    }
    return claims;
  }
  // 最後の2年分の区切りが当たる担保権・先取特権
  function is2y(c) {
    if (c.kind === 'SEC') return c.secType !== 'RMTG';
    if (c.kind === 'SPP') return true;
    if (c.kind === 'GPP') return !!c.gppRegisteredOn;
    return false;
  }

  // ---------------------------------------------------------------
  // 2 配当を受けるべき債権者（民執法87条）
  // ---------------------------------------------------------------
  function eligibility(claims, meta, settings, warn) {
    const cutoff = meta.cutoff || '';
    const seizureReg = meta.seizureRegOn || '';
    const formal = meta.procedure === 'formal';
    for (const c of claims) {
      const who = nameOf(c);
      const basis = c.basis || defaultBasis(c);
      c._basis = basis;
      if (c._preExcluded) { c._excluded = c._preExcluded; continue; }
      if (c.zeroFiled) { c._excluded = '債権額0円の届出（債権が存在しない旨の届出）'; continue; }
      if (c.kind === 'SEC' && c.secType === 'KARI') {
        if (c.rootKari) { c._excluded = '根担保仮登記（仮登記担保法14条により強制競売等では効力を有しない）'; continue; }
        if (c.withMortgage) { c._excluded = '抵当権と併用の担保仮登記で、被担保債権が抵当権と同一（抵当権の欄で配当する）'; continue; }
        if (!c.notifiedOn) { c._excluded = '仮登記担保権の届出（仮登記担保法17条2項）がない'; continue; }
        if (cutoff && c.notifiedOn > cutoff) { c._excluded = '仮登記担保権の届出が配当要求の終期後'; continue; }
      }
      if (['SEC', 'SPP', 'TPE'].includes(c.kind) || (c.kind === 'GPP' && c.gppRegisteredOn)) {
        const reg = c.kind === 'GPP' ? c.gppRegisteredOn : c.registeredOn;
        if (c.kind !== 'TPE' && seizureReg && reg && reg > seizureReg && basis !== 'applicant') {
          c._excluded = '差押えの登記後に登記された担保権（民執法87条1項4号に当たらない）'; continue;
        }
      }
      if (c.kind === 'PRV') {
        if (basis === 'demand') {
          if (cutoff && c.demandOn && c.demandOn > cutoff) { c._excluded = '配当要求の終期後の配当要求'; continue; }
        } else if (seizureReg && c.registeredOn && c.registeredOn > seizureReg) {
          c._excluded = '差押えの登記後の仮差押えで、配当要求がない（民執法87条1項2号・3号）'; continue;
        }
      }
      if (basis === 'demand' && ['GEN', 'GPP'].includes(c.kind)) {
        if (cutoff && c.demandOn && c.demandOn > cutoff) { c._excluded = '配当要求の終期後の配当要求'; continue; }
        if (formal) {
          if (settings.formalDemand === 'exclude') { c._excluded = '形式的競売での配当要求（加えない扱い）'; continue; }
          warn(`${who}: 形式的競売での配当要求は、認めるかどうか見解が分かれます。加えて計算しました（設定で除けます）。`);
        }
      }
      if (basis === 'later') {
        // 二重開始決定の後行事件の差押債権者：強制競売・一般の先取特権の実行は終期までの申立てに限る（87条1項1号）
        if (['GEN', 'GPP'].includes(c.kind) && cutoff && c.filedOn && c.filedOn > cutoff) { c._excluded = '配当要求の終期後に申し立てた後行事件の差押債権者（民執法87条1項1号）'; continue; }
      }
      if (isPublic(c)) {
        if (!c.demandAt && !c.secured) { c._excluded = '交付要求がない（滞納処分の差押え・参加差押えだけでは配当を受けられない）'; continue; }
        if (cutoff && c.demandAt && c.demandAt > cutoff) { c._excluded = '配当要求の終期後の交付要求'; continue; }
        // 譲渡担保財産からの徴収（国税徴収法24条、地方税法14条の18）：法定納期限等は告知書を発した日（国税徴収法15条1項6号）
        if (c.art24) {
          if (c.transferRegOn && c.origLegalDue && c.transferRegOn <= c.origLegalDue) { c._excluded = '担保の目的でされた譲渡に係る権利の移転の登記が、滞納者の租税の法定納期限等以前にある（国税徴収法24条8項）'; continue; }
          if (c.noticeOn) { c.legalDue = c.noticeOn; c.legalDueTo = ''; }
          else warn(`${who}: 譲渡担保財産から徴収する租税の法定納期限等は、譲渡担保権者への告知書を発した日です（国税徴収法15条1項6号）。その日を入れてください。`);
        }
        if (!c.legalDue && !c.secured) warn(`${who}: 法定納期限等が入っていないため、担保権との優劣を決められません（担保権に後れるものとしました）。`);
        if (c.legalDue && c.demandAt && c.legalDue < HT.yearsBefore(c.demandAt.slice(0, 10), 5)) warn(`${who}: 法定納期限等が交付要求の5年以上前です。徴収権の時効（国税通則法72条）の更新・完成猶予を確かめてください。`);
      }
      if (c.kind === 'GPP' && !c.gppRegisteredOn && !c.proven) {
        // 一般の先取特権は、先取特権を証する文書による配当要求・実行が必要（民執法51条1項・181条1項）
        if (c.hasTitle) { c.kind = 'GEN'; warn(`${who}: 一般の先取特権を証する文書の提出がないため、一般債権として扱いました。`); }
        else { c._excluded = '一般の先取特権を証する文書の提出がない'; continue; }
      }
    }
    // 仮差押えに後れる担保権（87条2項）
    const prvs = claims.filter((c) => c.kind === 'PRV' && !c._excluded && c.registeredOn && c._basis !== 'demand');
    for (const s of claims.filter((c) => !c._excluded && (c.kind === 'SEC' || c.kind === 'SPP'))) {
      const before = prvs.filter((p) => s.registeredOn && p.registeredOn < s.registeredOn);
      if (!before.length) continue;
      if (before.some((p) => p.prvLost)) { /* 仮差押債権者の敗訴・失効：後れる担保権は配当を受ける */ }
      if (before.some((p) => p.merits && !p.prvLost)) { s._excluded = '仮差押債権者が本案の債務名義を得ているため、仮差押えに後れる担保権は配当を受けられない（民執法87条2項）'; continue; }
      const pending = before.filter((p) => !p.prvLost);
      if (pending.length) { s._afterPrv = pending.map((p) => p.id); }
    }
    for (const p of claims.filter((c) => c.kind === 'PRV' && c.prvLost && !c._excluded)) p._excluded = '仮差押債権者が本案で敗訴し、又は仮差押えが効力を失った';
  }
  function defaultBasis(c) {
    if (c.kind === 'SEC' || c.kind === 'SPP' || c.kind === 'TPE') return 'registered';
    if (isPublic(c)) return 'grant';
    if (c.kind === 'PRV') return 'registered';
    return 'demand';
  }

  // ---------------------------------------------------------------
  // 3 物件・売却代金・手続費用
  // ---------------------------------------------------------------
  function buildUnits(input, warn) {
    const meta = input.meta || {};
    const fund = input.fund || {};
    const total = int(fund.price) + int(fund.guarantee) + int(fund.forfeit);
    let units = (input.units || []).filter((u) => u && (u.name || u.owner || u.basePrice || u.price || u.share || u.id));
    if (!units.length) units = [{ id: 'u1', name: meta.propertyLabel || '', owner: meta.owner || meta.debtor || '' }];
    units = units.map((u, i) => Object.assign({}, u, { id: u.id || `u${i + 1}`, _index: i }));
    const explicit = units.filter((u) => String(u.price == null ? '' : u.price).trim() !== '');
    const others = units.filter((u) => !explicit.includes(u));
    const rest = total - sum(explicit, (u) => int(u.price));
    explicit.forEach((u) => { u._price = int(u.price); });
    if (others.length) {
      const bases = others.map((u) => {
        const bp = int(u.basePrice);
        if (bp > 0) return bp;
        const sh = HT.shareValue(u.share);
        return sh > 0 ? Math.round(sh * 1e9) : 0;
      });
      if (others.length > 1 && bases.some((b) => !b)) warn('売却基準価額（又は持分）が入っていない物件があります。等分しました。');
      const items = others.map((u, k) => ({ key: u.id, weight: bases.every((b) => b) ? bases[k] : 1, order: k }));
      const m = apportion(Math.max(0, rest), items);
      others.forEach((u) => { u._price = m.get(u.id); });
      if (rest < 0) warn('物件ごとに入れた代金の合計が売却代金を超えています。');
    } else if (rest !== 0 && units.length) {
      warn(`物件ごとの代金の合計が売却代金の合計と${Math.abs(rest).toLocaleString()}円違います。`);
    }
    return { units, total };
  }
  // 共益費用たる執行費用（手続費用）を物件に割り付ける（民執法86条の2第2項後段。独自費用はその物件、共通費用は代金で按分）
  function allocateCosts(input, units, warn) {
    const rows = [];
    (input.costs || []).forEach((x, i) => {
      const items = (x.items || []).filter((it) => it && (String(it.label || '').trim() || int(it.amount)));
      const amount = items.some((it) => int(it.amount)) ? sum(items, (it) => int(it.amount)) : int(x.amount);
      if (!amount) return;
      if (x.commonBenefit === false) { warn(`手続費用「${x.label || x.payee || i + 1}」は共益費用と認めない扱いにしたため、配当表に載せていません。`); return; }
      const tgt = (x.units && x.units.length ? units.filter((u) => x.units.includes(u.id)) : units);
      const m = apportion(amount, tgt.map((u, k) => ({ key: u.id, weight: Math.max(1, u._price), order: k })));
      rows.push({ id: `cost${i + 1}`, payee: x.payee || '', label: x.label || '手続費用', note: x.note || '', amount, items: items.map((it) => ({ label: it.label || '', amount: int(it.amount), note: it.note || '' })),
        byUnit: Object.fromEntries(tgt.map((u) => [u.id, m.get(u.id)])) });
    });
    return rows;
  }

  // ---------------------------------------------------------------
  // 枠（担保権とその付随の権利）
  // ---------------------------------------------------------------
  function buildSlots(active, warn) {
    const byId = new Map(active.map((c) => [c.id, c]));
    const slots = [];
    for (const c of active) {
      const l = c.link;
      if (!l || !l.to || !l.mode) continue;
      const p = byId.get(l.to);
      if (!p) { warn(`${nameOf(c)}: 結び付ける担保権が見つからないか、除外されています。結び付けを外しました。`); c.link = null; continue; }
      if (p.link && p.link.to && !['rankTransfer', 'rankWaive'].includes(p.link.mode)) { warn(`${nameOf(c)}: 結び付け先がさらに別の権利に結び付いています（二段の結び付けは扱えません）。`); c.link = null; continue; }
    }
    for (const c of active) {
      if (c.link && c.link.to && !['rankTransfer', 'rankWaive'].includes(c.link.mode)) continue;
      const kids = active.filter((k) => k.link && k.link.to === c.id && !['rankTransfer', 'rankWaive'].includes(k.link.mode));
      const slot = { id: `S_${c.id}`, parent: c, kids, members: [c, ...kids] };
      c._slot = slot.id;
      kids.forEach((k) => { k._slot = slot.id; k._child = true; });
      slots.push(slot);
    }
    for (const s of slots) {
      const p = s.parent;
      const additive = s.kids.filter((k) => ['share', 'after', 'shareFirst'].includes(k.link.mode));
      for (const k of additive) {
        const lim = int(k.link.limit);
        if (lim > 0 || (k.link._autoLimit && String(k.link.limit == null ? '' : k.link.limit).trim() !== '')) k._base = Math.min(k._base, lim);
      }
      let base = p._base + sum(additive, (k) => k._base);
      if (p.kind === 'SEC' && p.secType === 'RMTG' && (int(p.maxAmount) || p._maxBefore != null)) base = Math.min(base, int(p.maxAmount));
      s._base = base;
      s._cap = p._cap != null && !additive.length ? p._cap : null;
      // 枠は親の順位・物件・日付をそのまま使う
      Object.assign(s, { kind: p.kind, secType: p.secType, sppType: p.sppType, gppClass: p.gppClass, gppRegisteredOn: p.gppRegisteredOn,
        registeredOn: p.registeredOn, receiptNo: p.receiptNo, rankNo: p.rankNo, _taxDate: p._taxDate, priorOwner: p.priorOwner,
        legalDue: p.legalDue, demandAt: p.demandAt, secured: p.secured, securedOn: p.securedOn, seized: p.seized, seizureOn: p.seizureOn,
        units: p.units, unitReg: p.unitReg, debtorName: p.debtorName, jointSince: p.jointSince, _order: p._order, creditor: p.creditor, _slot: s.id, _afterPrv: p._afterPrv });
    }
    return slots;
  }
  // 一つの担保権の枠内で按分するときの按分の基礎（設定 shareBase）
  //   limited：最後の2年分・極度額の範囲の額（枠の外の者との関係と同じ額）
  //   full   ：各自の債権の全額（枠内の取り合いでは民法375条・398条の3の制限を考えない立場）
  function shareBaseOf(m, settings) {
    return settings.shareBase === 'full' ? Math.max(m._base, m._full || 0) : m._base;
  }
  // 枠に配られた額を、親と子に配り分ける
  function splitSlot(slot, amount, settings) {
    const out = new Map(slot.members.map((m) => [m.id, 0]));
    let X = amount;
    const p = slot.parent;
    const shares = slot.kids.filter((k) => k.link.mode === 'share');
    const afters = slot.kids.filter((k) => k.link.mode === 'after');
    const subs = slot.kids.filter((k) => k.link.mode === 'sub').sort((a, b) => (a.link.on || '').localeCompare(b.link.on || '') || a._order - b._order);
    const subShares = slot.kids.filter((k) => k.link.mode === 'subShare');
    // 準共有で先に受ける定めのある者（民法398条の14第1項ただし書）
    for (const f of slot.kids.filter((k) => k.link.mode === 'shareFirst').sort((a, b) => a._order - b._order)) {
      const t = Math.min(X, f._base); out.set(f.id, t); X -= t;
    }
    const grp = [p, ...shares];
    const grpNeed = sum(grp, (m) => m._base);
    const grpAmt = Math.min(X, grpNeed);
    const gm = prorata(grpAmt, grp.map((m) => ({ key: m.id, base: shareBaseOf(m, settings), order: m._order })), settings.remainder);
    for (const [k, v] of gm) out.set(k, v);
    X -= grpAmt;
    for (const a of afters.sort((x, y) => (x.link._rank || 0) - (y.link._rank || 0) || (x.link.on || '').localeCompare(y.link.on || '') || x._order - y._order)) {
      const t = Math.min(X, a._base); out.set(a.id, t); X -= t;
    }
    // 親の取り分から、転抵当等が先に受ける
    let pv = out.get(p.id);
    for (const s of subs) { const t = Math.min(pv, s._base); out.set(s.id, t); pv -= t; }
    if (subShares.length && pv > 0) {
      const m = prorata(pv, [p, ...subShares].map((x) => ({ key: x.id, base: shareBaseOf(x, settings), order: x._order })), settings.remainder);
      for (const [k, v] of m) out.set(k, v);
    } else out.set(p.id, pv);
    return { out, rest: X };
  }

  // ---------------------------------------------------------------
  // 4・5 物件ごとの配分
  // ---------------------------------------------------------------
  function distributeCore(entities, units, costRows, settings, warn, ctx) {
    const unitIds = units.map((u) => u.id);
    const U = new Map(units.map((u) => [u.id, u]));
    // 物件ごとの配当財団（代金から手続費用を引いた額）
    const avail = new Map();
    const costPaid = new Map(costRows.map((r) => [r.id, {}]));
    for (const u of units) {
      let a = u._price;
      for (const r of costRows) {
        const need = r.byUnit[u.id] || 0;
        const t = Math.min(a, need);
        costPaid.get(r.id)[u.id] = t;
        a -= t;
        if (t < need) warn(`物件「${u.name || u.id}」の代金では手続費用を償還しきれません。`);
      }
      avail.set(u.id, a);
    }
    const tgtUnits = (e) => {
      const ids = (e.units && e.units.length ? e.units : unitIds).filter((id) => U.has(id));
      return ids.length ? ids : unitIds;
    };
    entities.forEach((e) => { e._units = tgtUnits(e); });
    const rem = new Map(entities.map((e) => [e.id, e._base]));
    const paid = new Map(entities.map((e) => [e.id, {}]));
    const add = (e, u, v) => { if (!v) return; const p = paid.get(e.id); p[u] = (p[u] || 0) + v; rem.set(e.id, rem.get(e.id) - v); };
    const inUnit = (u) => entities.filter((e) => e._units.includes(u));
    // 物件ごとに登記の日・受付番号・順位番号が違う担保権（共同担保の順位が入れ違う場合など）
    const view = (e, u) => {
      const r = e.unitReg && e.unitReg[u];
      if (!r || !(r.registeredOn || r.receiptNo || r.rankNo)) return e;
      const v = Object.create(e);
      if (r.registeredOn) { v.registeredOn = r.registeredOn; v._taxDate = r.registeredOn; }
      if (r.receiptNo) v.receiptNo = r.receiptNo;
      if (r.rankNo) v.rankNo = r.rankNo;
      return v;
    };
    const firstIn = new Map();
    const isBottom = (e) => tierOf(e) === 'GEN';

    // 二つ以上の物件にかかる優先債権の割付け（民法392条1項、最判平14.10.22民集56巻8号1705頁）
    const burden = new Map();
    const multis = entities.filter((e) => e._units.length > 1 && !isBottom(e));
    const done = new Set();
    const n392 = new Set();
    const dependsOn = (J) => multis.filter((K) => K !== J && !done.has(K.id) && K._units.some((u) => J._units.includes(u) && rel(view(K, u), view(J, u), true) === 1));
    let guard = 0;
    while (done.size < multis.length && guard++ < 1000) {
      let next = multis.find((J) => !done.has(J.id) && !dependsOn(J).length);
      if (!next) {
        // 共同抵当の順位が物件によって入れ違う（たすきがけ）：先に共同担保となったものに392条1項を当て、他方は当てない（第1説）
        const left = multis.filter((J) => !done.has(J.id));
        left.sort((a, b) => (b.jointSince || b.registeredOn || '').localeCompare(a.jointSince || a.registeredOn || ''));
        next = left[0];
        n392.add(next.id);
        warn(`${nameOf(next)}: 共同担保の順位が物件によって入れ違っています（たすきがけ）。先に共同担保となった担保権に民法392条1項を当て、${nameOf(next)}には当てずに計算しました（「共同担保となった日」で選びます）。`);
      }
      const J = next;
      const share = new Map();
      for (const u of J._units) {
        let v = avail.get(u);
        const others = inUnit(u).filter((K) => K !== J && !isBottom(K));
        const vJ = view(J, u);
        for (const K of others) {
          if (rel(view(K, u), vJ, true) !== 1) continue;
          if (K._units.length > 1) v -= done.has(K.id) ? (burden.get(K.id)[u] || 0) : 0;
          else v -= K._base;
        }
        v = Math.max(0, v);
        // 同順位の担保権がある物件：その物件の価額を同順位の各担保権の被担保債権額で按分した額が、Jの把握する価額
        const same = tierOf(J) === 'SEC' ? others.filter((K) => rel(view(K, u), vJ, true) === 0 && tierOf(K) === 'SEC') : [];
        if (same.length) {
          (firstIn.get(J.id) || firstIn.set(J.id, new Set()).get(J.id)).add(u);
          const tot = J._base + sum(same, (K) => K._base);
          v = v >= tot ? v - sum(same, (K) => K._base) : v - sum(same, (K) => Math.floor(v * K._base / tot)); // 同順位者の案分額は1円未満切捨て、端数は共同抵当権者へ（同判決の計算）
        }
        share.set(u, v);
      }
      const b = {};
      const total = sum([...share.values()]);
      if (n392.has(J.id)) {
        // 392条1項を当てない：その物件で先順位にある物件から順に取る
        let left = J._base;
        const ahead = (u) => inUnit(u).filter((K) => K !== J && !isBottom(K) && rel(view(K, u), view(J, u), true) === 1).length;
        const order = J._units.slice().sort((x, y) => ahead(x) - ahead(y) || J._units.indexOf(x) - J._units.indexOf(y));
        for (const u of order) { const t = Math.min(left, share.get(u)); b[u] = t; left -= t; }
      } else if (J._base >= total) {
        for (const u of J._units) b[u] = share.get(u);
      } else {
        const own = J.kind === 'SEC' && settings.guarantorOrder && J.debtorName ? J._units.filter((u) => (U.get(u).owner || '') === J.debtorName) : [];
        const guarantors = J._units.filter((u) => !own.includes(u));
        if (own.length && guarantors.length) {
          // 債務者所有物件と物上保証人所有物件の共同抵当：債務者所有物件から先に（物上保証人の代位（民法500条・501条）を害さない）
          const tOwn = sum(own, (u) => share.get(u));
          if (J._base <= tOwn) {
            const m = prorata(J._base, own.map((u, k) => ({ key: u, base: share.get(u), order: k })), 'fraction');
            own.forEach((u) => { b[u] = m.get(u); });
            guarantors.forEach((u) => { b[u] = 0; });
          } else {
            own.forEach((u) => { b[u] = share.get(u); });
            const m = prorata(J._base - tOwn, guarantors.map((u, k) => ({ key: u, base: share.get(u), order: k })), 'fraction');
            guarantors.forEach((u) => { b[u] = m.get(u); });
          }
          ctx.notes.push({ id: J.id, text: '債務者所有物件から先に割り付け' });
        } else {
          const m = prorata(J._base, J._units.map((u, k) => ({ key: u, base: share.get(u), order: k })), 'fraction');
          J._units.forEach((u) => { b[u] = m.get(u); });
        }
      }
      burden.set(J.id, b);
      done.add(J.id);
    }
    ctx.burden = burden;

    // 物件ごとに、優先する層から配る
    const publicGroups = [];
    const privateGroups = [];
    const leftover = new Map();
    for (const u of unitIds) {
      let a = avail.get(u);
      const here = inUnit(u).filter((e) => !isBottom(e)).map((e) => view(e, u));
      const demand = (e) => {
        const r = rem.get(e.id);
        if (e._units.length > 1 && burden.has(e.id)) return Math.min(r, burden.get(e.id)[u] || 0);
        return r;
      };
      let ls = layersBy(here, relStage1);
      if (!ls) {
        warn('順位を決められない組合せがあります（二者間の優劣が循環）。種別ごとの原則の順で配りました。');
        const rank = { TPE: 1, SPP: 2, SEC: 3, PUB: 4, GPP: 5 };
        const by = {};
        for (const e of here) (by[rank[tierOf(e)]] = by[rank[tierOf(e)]] || []).push(e);
        ls = Object.keys(by).sort().map((k) => by[k]);
      }
      const got = new Map();
      const capOf = (e) => (e._cap != null ? Math.max(0, e._cap - (e._base - rem.get(e.id))) : null);
      // 1つの層に配る。配った額の合計を返す
      const fillLayer = (L, amt) => {
        let x = amt;
        // 同順位の担保権がある物件での共同抵当権：割り付けた負担額を先に受け、残りを同順位の他の担保権が受ける（最判平14.10.22集民208号291頁）
        const firsts = L.filter((e) => firstIn.has(e.id) && firstIn.get(e.id).has(u));
        for (const e of firsts) { const t = Math.min(x, demand(e)); got.set(e.id, (got.get(e.id) || 0) + t); x -= t; }
        const items = L.filter((e) => !firsts.includes(e)).map((e) => ({ key: e.id, base: demand(e), order: e._order, cap: capOf(e) })).filter((y) => y.base > 0);
        const need = sum(items, (y) => Math.min(y.base, y.cap == null ? Infinity : y.cap));
        const m = prorata(Math.min(x, need), items, settings.remainder);
        for (const [k, v] of m) got.set(k, (got.get(k) || 0) + v);
        x -= sum([...m.values()]);
        return amt - x;
      };
      for (const L of ls) {
        if (a <= 0) break;
        a -= fillLayer(L, a);
      }
      // 国税徴収法26条：公債権グループに入った額を、公債権相互の順位で配り直す
      const pubs = here.filter(isPublic);
      if (pubs.length > 1) {
        const pool = sum(pubs, (e) => got.get(e.id) || 0);
        const before = new Map(pubs.map((e) => [e.id, got.get(e.id) || 0]));
        let left = pool;
        pubs.forEach((e) => got.set(e.id, 0));
        for (const L of layers(pubs, false) || [pubs]) {
          if (left <= 0) break;
          const items = L.map((e) => ({ key: e.id, base: demand(e), order: e._order }));
          const m = prorata(Math.min(left, sum(items, (x) => x.base)), items, settings.remainder);
          for (const [k, v] of m) got.set(k, v);
          left -= sum([...m.values()]);
        }
        const changed = pubs.some((e) => (got.get(e.id) || 0) !== before.get(e.id));
        if (changed) publicGroups.push({ unit: u, pool, members: pubs.map((e) => e.id), paid: Object.fromEntries(pubs.map((e) => [e.id, got.get(e.id) || 0])) });
      }
      // 同条4号：私債権グループに入った額を、民法の順位（順位変更を含む）で配り直す
      const privs = here.filter((e) => ['SEC', 'GPP'].includes(tierOf(e)));
      if (privs.length > 1 && privs.some((e) => e.rankNo || e._childType === 'inc')) {
        let left = sum(privs, (e) => got.get(e.id) || 0);
        const before = new Map(privs.map((e) => [e.id, got.get(e.id) || 0]));
        privs.forEach((e) => got.set(e.id, 0));
        for (const L of layers(privs, false) || [privs]) {
          if (left <= 0) break;
          left -= fillLayer(L, left);
        }
        if (privs.some((e) => (got.get(e.id) || 0) !== before.get(e.id))) privateGroups.push({ unit: u });
      }
      for (const [k, v] of got) add(entities.find((e) => e.id === k), u, v);
      leftover.set(u, a);
    }

    // 一般債権の層：物件をまたいで、各物件の残りに比例して按分する
    const bottoms = entities.filter(isBottom);
    const processed = new Map(bottoms.map((e) => [e.id, 0]));
    for (const u of unitIds) {
      let a = leftover.get(u);
      if (a <= 0) continue;
      const here = bottoms.filter((e) => e._units.includes(u) && rem.get(e.id) > 0);
      if (!here.length) continue;
      const items = here.map((e) => {
        const restUnits = e._units.filter((v) => unitIds.indexOf(v) >= unitIds.indexOf(u));
        const pool = sum(restUnits, (v) => Math.max(0, leftover.get(v)));
        const r = rem.get(e.id);
        const d = restUnits.length <= 1 || pool <= 0 ? r : Math.min(r, Math.ceil(r * a / pool));
        return { key: e.id, base: d, order: e._order };
      });
      const m = prorata(Math.min(a, sum(items, (x) => x.base)), items, settings.remainder);
      for (const [k, v] of m) { add(here.find((e) => e.id === k), u, v); processed.set(k, processed.get(k) + v); }
      a -= sum([...m.values()]);
      leftover.set(u, a);
    }
    return { paid, rem, leftover, costPaid, avail, publicGroups, privateGroups };
  }

  // ---------------------------------------------------------------
  // 1回分の計算（二重配当表のときは2回呼ぶ）
  // ---------------------------------------------------------------
  // 按分の基礎を債権の全額とする設定では、枠内で最後の2年分を超える部分まで受けた者がいると、その分だけ
  // 「最後の2年分を超える利息・損害金」の行（一般債権と同順位）の額を減らして計算し直す
  function runOnce(active, units, costRows, settings, warn) {
    let adj = new Map();
    for (let it = 0; it < 6; it++) {
      const r = runPass(active, units, costRows, settings, warn, adj);
      r.shareExcess = adj;
      if (settings.shareBase !== 'full') return r;
      const next = new Map();
      for (const c of active) {
        if (!(c._beyond > 0)) continue;
        const got = Object.values(r.paidBy.get(c.id) || {}).reduce((a, b) => a + b, 0);
        const ex = Math.min(c._beyond, Math.max(0, got - c._base));
        if (ex > 0) next.set(c.id, ex);
      }
      const same = next.size === adj.size && [...next].every(([k, v]) => adj.get(k) === v);
      if (same) return r;
      adj = next;
    }
    const r = runPass(active, units, costRows, settings, warn, adj);
    r.shareExcess = adj;
    return r;
  }
  function runPass(active, units, costRows, settings, warn, adj) {
    const ctx = { notes: [] };
    const slots = buildSlots(active, warn);
    // 2年分を超える部分・極度額を超える部分は一般債権と同順位（民法375条）。枠の外の独立の行にする
    const extras = [];
    for (const c of active) {
      const exBase = c._beyond - ((adj && adj.get(c.id)) || 0);
      if (exBase > 0) extras.push(Object.assign({}, c, { id: `${c.id}#ex`, kind: 'GEN', secType: undefined, _base: exBase, _parent: c.id, _childType: 'ex', _cap: null, link: null, _slot: undefined, _child: false }));
    }
    // 抵当権の債権額・根抵当権の極度額を増加する付記登記：公租公課との関係では増加部分について新たに設定したものとみなす（国税徴収法18条2項）
    const incs = [];
    for (const s of slots) {
      const p = s.parent;
      const from = int(p.increaseFrom);
      if (!p.increaseOn || !from || s._base <= from) continue;
      const e = Object.assign({}, s, { id: `${s.id}#inc`, _base: s._base - from, _taxDate: p.increaseOn, _slot: undefined, _childType: 'inc', _incOf: s.id, _cap: null });
      s._base = from;
      incs.push(e);
    }
    const ents = [...slots, ...incs, ...extras];
    const core = distributeCore(ents, units, costRows, settings, warn, ctx);
    for (const e of incs) {
      const pu = core.paid.get(e._incOf);
      for (const [u, v] of Object.entries(core.paid.get(e.id))) pu[u] = (pu[u] || 0) + v;
    }
    // 枠の中を配り分ける（物件ごと）
    const paidBy = new Map();
    const addP = (id, u, v) => { const p = paidBy.get(id) || {}; p[u] = (p[u] || 0) + v; paidBy.set(id, p); };
    for (const s of slots) {
      const pu = core.paid.get(s.id);
      for (const [u, v] of Object.entries(pu)) {
        const r = splitSlot(s, v, settings);
        for (const [k, x] of r.out) if (x) addP(k, u, x);
        if (r.rest > 0) core.leftover.set(u, core.leftover.get(u) + r.rest);
      }
    }
    for (const e of extras) for (const [u, v] of Object.entries(core.paid.get(e.id))) addP(e.id, u, v);
    // 順位の譲渡・放棄（二つの担保権の取り分を合わせて配り直す）
    for (const c of active.filter((x) => x.link && ['rankTransfer', 'rankWaive'].includes(x.link.mode))) {
      const p = active.find((x) => x.id === c.link.to);
      if (!p) continue;
      const pp = paidBy.get(p.id) || {}, cp = paidBy.get(c.id) || {};
      for (const u of new Set([...Object.keys(pp), ...Object.keys(cp)])) {
        const pool = (pp[u] || 0) + (cp[u] || 0);
        if (c.link.mode === 'rankTransfer') {
          const cg = Math.min(pool, c._base); cp[u] = cg; pp[u] = pool - cg;
        } else {
          const m = prorata(pool, [{ key: 'p', base: shareBaseOf(p, settings), order: 0 }, { key: 'c', base: shareBaseOf(c, settings), order: 1 }], settings.remainder);
          pp[u] = m.get('p'); cp[u] = m.get('c');
        }
      }
      paidBy.set(p.id, pp); paidBy.set(c.id, cp);
    }
    return { paidBy, core, slots, extras, ctx };
  }

  // ---------------------------------------------------------------
  // 配当の計算
  // ---------------------------------------------------------------
  const distributeOnce = function (input) {
    const settings = Object.assign({}, HT.DEFAULT_SETTINGS, input.settings || {});
    const warnings = [];
    const warn = (m) => { if (!warnings.includes(m)) warnings.push(m); };
    const meta = Object.assign({ procedure: 'security' }, input.meta || {});
    const claims = normalize(input, settings, warn);
    eligibility(claims, meta, settings, warn);
    claims.slice().sort((a, b) => a._index - b._index).forEach((c, i) => { c._order = i; });
    const { units, total } = buildUnits(input, warn);
    const costRows = allocateCosts(input, units, warn);
    // 債権額0円でも、他の権利の結び付け先（異時配当で全額の弁済を受けた共同抵当権者など）は残す
    const linkedTo = new Set(claims.filter((c) => c.link && c.link.to && !c._excluded).map((c) => c.link.to));
    const active = claims.filter((c) => !c._excluded && (c._full > 0 || linkedTo.has(c.id)));
    claims.filter((c) => c._excluded).forEach((c) => warn(`${nameOf(c)}: ${c._excluded}のため除外しました。`));
    // 根抵当権の極度額を超える部分
    active.filter((c) => c._overMax).forEach((c) => { c._noteOverMax = true; });

    // 仮差押えに後れる担保権があり、仮差押えの帰すうが決まっていない：二重配当表（甲表：仮差押債権者の本案勝訴、乙表：敗訴）
    const pendingPrvIds = [...new Set(active.flatMap((c) => c._afterPrv || []))];
    let dual = null;
    let main;
    if (pendingPrvIds.length) {
      const kouSet = active.filter((c) => !(c._afterPrv && c._afterPrv.length));
      const otsuSet = active.filter((c) => !pendingPrvIds.includes(c.id));
      const kou = runOnce(kouSet.map((c) => Object.assign({}, c)), units, costRows, settings, warn);
      const otsu = runOnce(otsuSet.map((c) => Object.assign({}, c)), units, costRows, settings, () => {});
      main = kou;
      dual = { kou, otsu, kouSet, otsuSet, pendingPrvIds };
      warn('仮差押えに後れる担保権があり、仮差押えの帰すうが決まっていないため、二重配当表（甲表：仮差押債権者の本案勝訴の場合、乙表：敗訴等の場合）を作りました。どちらの表でも受けられる額を交付し、仮差押債権者の配当額は民執法91条1項2号、変動する部分は同項6号により供託します。');
    } else {
      main = runOnce(active, units, costRows, settings, warn);
    }

    const result = buildResult({ input, meta, settings, claims, active, units, total, costRows, main, dual, warnings });
    return result;
  };

  // ---------------------------------------------------------------
  // 異時配当（先に売却・配当を終えた物件がある共同抵当）
  // 物件の欄で「先に配当を終えた物件」とした物件は今回の配当の対象から外す。後順位抵当権者の代位（民法392条2項後段）で
  // 「代位の限度額を計算する」としたものは、先に配当を終えた物件を含めて同時に配当したとすれば共同抵当権者が今回の物件から
  // 受けるべきであった額を計算して限度額とする。先に配当を終えた物件の「代金」には、その物件の代価から手続費用と
  // 共同抵当権者に先立つ者への配当を引いた額（共同抵当権者以下に回った額）を入れる。共同抵当権者の欄には、
  // 今回の配当の時の残りの債権額と、先の配当で受けた額（priorPaid）を入れる。
  // ---------------------------------------------------------------
 // ---------------------------------------------------------------
  // 担保権付財産が譲渡された場合の租税の徴収（国税徴収法22条、地方税法14条の16）
  // 徴収することができる金額（同条2項の限度額）と要件は徴収機関が判断し、その額で交付要求をする（同条5項）。
  // 執行裁判所は交付要求額を所与として、対象の抵当権者等の配当額の範囲でこれを交付する（他の債権者の配当は変わらない）。
  // 交付要求は配当要求の終期までにする（最判平2.6.28民集44巻4号785頁）。
  // ---------------------------------------------------------------
  // ---------------------------------------------------------------
  // 担保不動産収益執行・強制管理（民執法93条以下、188条、180条2号）
  // 配当等に充てるべき金銭＝収益から分与額・不動産に課される租税その他の公課・管理人の報酬その他の必要な費用を控除したもの（106条1項）
  // 配当等を受けるべき債権者は107条4項による（87条1項は準用されない。111条）。期間ごとに配当する（107条1項）
  // ---------------------------------------------------------------
  HT.isRent = (proc) => proc === 'rentSecurity' || proc === 'rentCompulsory';
  HT.RENT_LABEL = { rentSecurity: '担保不動産収益執行', rentCompulsory: '強制管理' };
  HT.rentNet = function (rent) {
    const r = rent || {};
    return int(r.income) - int(r.allotment) - int(r.taxes) - int(r.fee) - int(r.expenses);
  };
  HT.distribute = function (input) {
    const meta0 = (input && input.meta) || {};
    if (!HT.isRent(meta0.procedure)) return distribute22(input);
    const cur = JSON.parse(JSON.stringify(input));
    const meta = cur.meta;
    const rent = cur.rent || {};
    const net = HT.rentNet(rent);
    const notes = [];
    if (net < 0) notes.push('収益から控除する公課・費用等が収益を超えています。配当等に充てるべき金銭がありません（民執法106条2項の取消しの要否を確かめてください）。');
    meta.cutoff = meta.periodTo || '';
    if (!meta.periodTo) notes.push('配当期間の終期を入れてください（申立て・配当要求・交付要求はその満了までのものに限る。民執法107条4項）。');
    cur.fund = { price: String(Math.max(0, net)), guarantee: '', forfeit: '' };
    delete cur.units;
    (cur.costs || []).forEach((x) => { x.units = []; });
    const end = meta.periodTo || '';
    const late = (d) => end && d && String(d).slice(0, 10) > end;
    for (const c of cur.claims || []) {
      c.units = []; c.unitReg = {};
      if (c.kind === 'SEC' && c.secType === 'KARI') { c._preExcluded = '担保仮登記の権利者は、強制管理・担保不動産収益執行では配当を受けない（仮登記担保法13条1項の「強制競売等」に当たらない）'; continue; }
      if (c.kind === 'SEC' || c.kind === 'SPP' || (c.kind === 'GPP' && c.gppRegisteredOn && c.basis === 'registered')) {
        if (c.basis === 'applicant') continue;
        if (c.basis === 'rentApplicant') {
          if (!c.filedOn) { c._preExcluded = '担保不動産収益執行の申立ての日が入っていない'; continue; }
          if (late(c.filedOn)) { c._preExcluded = '配当期間の満了後に担保不動産収益執行の申立てをした（次の期間から配当を受ける。民執法107条4項1号ハ）'; continue; }
          if (meta.seizureRegOn && c.registeredOn && c.registeredOn > meta.seizureRegOn) { c._preExcluded = '最初の差押えの登記後に登記された担保権に基づく申立て（民執法107条4項1号ハ）'; continue; }
          c.basis = 'applicant';
          continue;
        }
        c._preExcluded = '登記をしているだけで、担保不動産収益執行の申立てをしていない（民執法107条4項。87条1項4号は準用されない）';
        continue;
      }
      if (c.kind === 'PRV') {
        if (c.basis === 'rentPrv') {
          if (late(c.filedOn)) { c._preExcluded = '配当期間の満了後に強制管理の方法による仮差押えの執行の申立てをした（民執法107条4項2号）'; continue; }
          c.basis = 'demand'; c.demandOn = c.filedOn || ''; continue;
        }
        c._preExcluded = '強制管理の方法による仮差押えの執行の申立てをしていない（民執法107条4項2号）';
        continue;
      }
      if (c.kind === 'TPE') notes.push(`${c.creditor || c.id}: 第三取得者の費用償還（民法391条）は抵当不動産の代価からの償還です。収益執行で加えてよいか確かめてください。`);
      if ((c.kind === 'TAX' || c.kind === 'PUB') && late(c.demandAt)) { c._preExcluded = '配当期間の満了後の交付要求（次の期間の配当に加わる）'; continue; }
    }
    const r = distribute22(cur);
    const proc = meta0.procedure;
    r.rent = { procedure: proc, label: HT.RENT_LABEL[proc], income: int(rent.income), allotment: int(rent.allotment), taxes: int(rent.taxes), fee: int(rent.fee), expenses: int(rent.expenses), net: Math.max(0, net), periodFrom: meta.periodFrom || '', periodTo: end, court: !!meta.courtDistribution };
    if (r.type === '売却代金交付計算書') r.type = '弁済金交付計算書';
    else if (r.type === '配当表' && !meta.courtDistribution) r.type = '配当計算書';
    r.signerTitle = meta.courtDistribution ? '裁判所書記官' : '管理人';
    r.fund = Object.assign({}, r.fund, { label: '配当等に充てるべき金銭（円）' });
    r.fundRows = [
      ['期間内の収益（円）', int(rent.income)],
      ['公租公課（円）', int(rent.taxes)],
      [int(rent.allotment) ? '管理人の報酬・費用・分与（円）' : '管理人の報酬・費用（円）', int(rent.fee) + int(rent.expenses) + int(rent.allotment)],
      ['配当等に充てるべき金銭（円）', Math.max(0, net)],
    ];
    if (r.rent.court) notes.push('配当協議が調わなかったため、執行裁判所が配当表を作成する形にしています（民執法107条5項・109条・111条）。');
    for (const n of notes) if (!r.warnings.includes(n)) r.warnings.push(n);
    return r;
  };

  // 次期へ繰り越す：今期の配当額（供託した額を含む）を各債権に充当し（費用→利息→損害金→元本。民法489条）、
  // 期間を次期に進めた入力を返す。日割計算の行は、元本1本に対する行なら残りの元本で翌日から引き継ぐ
  HT.carryForward = function (input, result) {
    const x = JSON.parse(JSON.stringify(input));
    const warnings = [];
    const date = (x.meta || {}).date || '';
    const paidOf = (id) => sum(result.allRows.filter((r) => r.type === 'claim' && (r.id === id || String(r.id).startsWith(`${id}#`))), (r) => r.paid);
    const next = (d) => (d ? HT.addDays(d, 1) : '');
    for (const c of x.claims || []) {
      const P = paidOf(c.id);
      if (!P) continue;
      if (c.kind === 'SUP' && (c.installments || []).length) {
        // 各期の定期金は支払期限の早いものから充当する
        let left = P;
        c.installments = c.installments.slice().sort((a, b) => (a.due || '').localeCompare(b.due || '')).map((it) => { const t = Math.min(int(it.amount), left); left -= t; return Object.assign({}, it, { amount: String(int(it.amount) - t) }); }).filter((it) => int(it.amount) > 0);
        continue;
      }
      let fi = int(c.interest), fd = int(c.damages);
      const lines = c.calcs || [];
      for (const l of lines) { const a = HT.calcInterest(l.base, l.rate, l.from, l.to || date, l.basis).amount; if (l.target === 'interest') fi += a; else fd += a; }
      const amt = { cost: int(c.cost), interest: fi, damages: fd, principal: int(c.principal) };
      let left = P;
      for (const k of ['cost', 'interest', 'damages', 'principal']) { const t = Math.min(amt[k], left); amt[k] -= t; left -= t; }
      const open = lines.filter((l) => !l.to);
      let newCalcs = [];
      if (open.length === 1 && int(open[0].base) === int(c.principal)) {
        if (amt.principal > 0) newCalcs = [Object.assign({}, open[0], { base: String(amt.principal), from: next(date), to: '' })];
      } else if (open.length) warnings.push(`${c.creditor || c.id}: 日割計算の行を額に直しました。次期の利息・損害金の計算行を入れ直してください。`);
      c.cost = String(amt.cost); c.interest = String(amt.interest); c.damages = String(amt.damages); c.principal = String(amt.principal);
      c.calcs = newCalcs; c.beyond2y = '';
      c.note = [c.note, `前期までの配当額${P.toLocaleString()}円を充当済み`].filter(Boolean).join('、');
    }
    (x.costs || []).forEach((k, i) => { const r = result.allRows.find((y) => y.type === 'cost' && y.id === `cost${i + 1}`); if (r) { k.amount = String(Math.max(0, int(k.amount) - r.paid)); k.items = []; } });
    x.costs = (x.costs || []).filter((k) => int(k.amount) > 0);
    x.meta = Object.assign({}, x.meta, { periodFrom: next((x.meta || {}).periodTo), periodTo: '', date: '', courtDistribution: false });
    x.rent = { income: '', allotment: '', taxes: '', fee: '', expenses: '' };
    x.agreement = { enabled: false, amounts: {} };
    return { input: x, warnings };
  };

  function distribute22(input) {
    const t22 = (input.claims || []).filter((c) => (c.kind === 'TAX' || c.kind === 'PUB') && c.art22 && c.art22Mortgage);
    if (!t22.length) return distributeSold(input);
    const settings22 = Object.assign({}, HT.DEFAULT_SETTINGS, input.settings || {});
    const ids22 = new Set(t22.map((c) => c.id));
    const base = JSON.parse(JSON.stringify(input));
    base.claims = base.claims.filter((c) => !ids22.has(c.id));
    const r1 = distributeSold(base);
    if (r1.dual) { r1.warnings.push('国税徴収法22条による徴収は、二重配当表には対応していません。'); return r1; }
    const inserts = [];
    for (const mid of [...new Set(t22.map((c) => c.art22Mortgage))]) {
      const mc = (input.claims || []).find((c) => c.id === mid);
      const taxes = t22.filter((c) => c.art22Mortgage === mid);
      const name = (c) => c.creditor || c.id;
      if (!mc) { r1.warnings.push(`${taxes.map(name).join('、')}: 国税徴収法22条の抵当権者等を選んでください。`); continue; }
      const ok = taxes;
      const mrow = r1.allRows.find((r) => r.id === mid);
      // 行の記載（債権の種類・金額欄）と交付要求の時期の判定のため、租税を通常の交付要求として加えた計算をする（配当額には使わない）
      const sim = JSON.parse(JSON.stringify(base));
      for (const t of ok) sim.claims.push(Object.assign(JSON.parse(JSON.stringify(t)), { art22: false, art22Mortgage: '', obligor: '' }));
      const r2 = distributeSold(sim);
      let limit = mrow ? mrow.paid - (mrow.held || 0) : 0;
      // 同条2項の限度額を計算する設定：1号の額（譲渡があった今の配当額）から2号の額（譲渡した財産を納税者の財産とみなし、
      // その租税の交付要求があったものとした場合の配当額）を引いた額を超えない
      let statute = null;
      if (settings22.art22Limit === 'statute' && mrow) {
        const m2 = r2.allRows.find((r) => r.id === mid);
        const no1 = mrow.paid, no2 = m2 ? m2.paid : 0;
        statute = { no1, no2, cap: Math.max(0, no1 - no2) };
        limit = Math.min(limit, statute.cap);
      }
      const lim0 = limit;
      for (const t of ok) {
        const tr = r2.allRows.find((r) => r.id === t.id);
        if (!tr) { const ex = r2.excluded.find((x) => x.id === t.id); if (ex) r1.excluded.push(ex); continue; }
        const v = Math.min(limit, tr.total);
        limit -= v;
        const row = Object.assign({}, tr, { paid: v, held: 0, holdReason: '', byUnit: {}, omit: false,
          note: [tr.note, statute
            ? `国税徴収法22条5項の交付要求：抵当権者等 ${name(mc)} の配当額から、同条2項の限度額（${statute.no1.toLocaleString()}円－${statute.no2.toLocaleString()}円＝${statute.cap.toLocaleString()}円）の範囲で交付`
            : `国税徴収法22条5項の交付要求：抵当権者等 ${name(mc)} の配当額（${lim0.toLocaleString()}円）から交付`, t.obligor ? `滞納者（譲渡人） ${t.obligor}` : ''].filter(Boolean).join('\n') });
        inserts.push({ before: mid, row });
      }
      if (mrow) {
        const took = lim0 - limit;
        if (took > 0) {
          mrow.paid -= took;
          let left = took;
          for (const [u, v] of Object.entries(mrow.byUnit || {})) { const t = Math.min(v, left); mrow.byUnit[u] = v - t; left -= t; }
          const tx = inserts.filter((x) => x.before === mid);
          let k = 0;
          for (const x of tx) { x.row.byUnit = {}; let need = x.row.paid; for (const u of Object.keys(mrow.byUnit || {})) { if (!need) break; const t = Math.min(need, took); x.row.byUnit[u] = (x.row.byUnit[u] || 0) + t; need -= t; } k++; }
          mrow.note = [mrow.note, `国税徴収法22条により配当額から${took.toLocaleString()}円を徴収`].filter(Boolean).join('\n');
          if (r1.held && mrow.held) mrow.held = Math.min(mrow.held, mrow.paid);
        }
      }
    }
    if (!inserts.length) return r1;
    const out = [];
    for (const r of r1.allRows) { for (const x of inserts.filter((y) => y.before === r.id)) out.push(x.row); out.push(r); }
    const codeMap = new Map();
    let k = 0; out.forEach((r) => { const nc = `A${++k}`; if (r.code) codeMap.set(r.code, nc); r.code = nc; });
    for (const d of r1.deposits || []) if (d.code && codeMap.has(d.code)) d.code = codeMap.get(d.code);
    r1.allRows = out; r1.rows = out;
    r1.paidById = Object.fromEntries(out.map((r) => [r.id, r.paid]));
    if (r1.unitTable) r1.warnings.push('国税徴収法22条による徴収は、案分計算結果一覧表には反映していません。');
    if (!r1.publicGroup || !r1.publicGroup.by26) {
      const old = new Map(((r1.publicGroup || {}).rows || []).map((x) => [x.payee + x.label, x.note]));
      const pr = out.filter((r) => r.type === 'claim' && (r.kind === 'TAX' || r.kind === 'PUB') && !String(r.id).includes('#'));
      if (pr.length) r1.publicGroup = { pool: sum(pr, (r) => r.paid), by26: false, note: (r1.publicGroup || {}).note || '（注）公債権相互の順位（担保を徴した租税、差押先着手、交付要求先着手。公租は公課に先立つ）により記載した。国税徴収法8条・12条〜14条、地方税法14条・14条の6〜14条の8。',
        rows: pr.map((r) => ({ code: r.code, payee: r.payee, label: r.label, kindLabel: r.kind === 'TAX' ? '公租' : '公課', cost: r.cost, interest: r.interest, damages: r.damages, principal: r.principal, total: r.total, paid: r.paid, note: old.get(r.payee + r.label) || r.note || '' })) };
    }
    return r1;
  }

  function distributeSold(input) {
    const sold = (input.units || []).filter((u) => u && u.sold);
    if (!sold.length) return distributeOnce(input);
    const notes = [];
    const soldIds = new Set(sold.map((u) => u.id));
    const cur = JSON.parse(JSON.stringify(input));
    cur.units = cur.units.filter((u) => !u.sold);
    if (!cur.units.length) {
      const r = distributeOnce(Object.assign({}, cur, { units: [] }));
      r.warnings.unshift('すべての物件が「先に配当を終えた物件」になっています。今回配当する物件を入れてください。');
      return r;
    }
    const strip = (list) => (list || []).filter((id) => !soldIds.has(id));
    const dropC = new Set();
    for (const c of cur.claims || []) {
      if (c.units && c.units.length) { const k = strip(c.units); if (!k.length && !(c.link && c.link.to)) dropC.add(c.id); c.units = k; }
      if (c.unitReg) for (const id of soldIds) delete c.unitReg[id];
    }
    // 共同根抵当（民法398条の16）の異時配当：極度額は全物件を通じたものなので、先の配当で受けた額を引いた残りが限度
    for (const c of cur.claims || []) {
      if (c.kind === 'SEC' && c.secType === 'RMTG' && int(c.maxAmount) && int(c.priorPaid) && !c.cumulative) {
        const orig = (input.claims || []).find((x) => x.id === c.id) || {};
        if ((orig.units || []).some((id) => soldIds.has(id))) { c._maxBefore = int(c.maxAmount); c.maxAmount = String(Math.max(0, int(c.maxAmount) - int(c.priorPaid))); }
      }
    }
    if (dropC.size) notes.push(`先に配当を終えた物件だけにかかる権利（${(cur.claims || []).filter((c) => dropC.has(c.id)).map((c) => c.creditor || c.id).join('、')}）は今回の配当に入れていません。`);
    cur.claims = (cur.claims || []).filter((c) => !dropC.has(c.id));
    cur.costs = (cur.costs || []).filter((x) => { if (x.units && x.units.length) { x.units = strip(x.units); return x.units.length > 0; } return true; });
    const autoKids = cur.claims.filter((c) => c.link && c.link.mode === 'after' && c.link.limitAuto && c.link.to);
    if (autoKids.length) {
      // 今回の物件ごとの代金（共通の割付け）を求める
      const pre = distributeOnce(JSON.parse(JSON.stringify(Object.assign({}, cur, { claims: cur.claims.filter((c) => !autoKids.includes(c)), agreement: null }))));
      const priceOf = new Map(pre.units.map((u) => [u.id, u.price]));
      const curIds = cur.units.map((u) => u.id);
      const sim = JSON.parse(JSON.stringify(cur));
      delete sim.agreement;
      if (sim.fund) delete sim.fund.offset;
      sim.units = (input.units || []).map((u) => Object.assign({}, u, { sold: false, price: String(u.sold ? int(u.price) : priceOf.get(u.id) || 0) }));
      sim.fund = { price: String(sum(sim.units, (u) => int(u.price))) };
      sim.costs = (sim.costs || []).map((x) => Object.assign({}, x, { units: x.units && x.units.length ? x.units : curIds }));
      sim.claims = (input.claims || []).filter((c) => !autoKids.some((k) => k.id === c.id) && !dropC.has(c.id)).map((c) => {
        const x = JSON.parse(JSON.stringify(c));
        if (x.priorPaid) x.principal = String(int(x.principal) + int(x.priorPaid));
        x.hold = ''; x.claimSeizure = null; x.offsetBuyer = false;
        return x;
      });
      const sres = distributeOnce(sim);
      const meta = input.meta || {};
      const byId = new Map((input.claims || []).map((c) => [c.id, c]));
      const unitById = new Map((input.units || []).map((u) => [u.id, u]));
      const claimTotal = (c) => int(c.cost) + int(c.interest) + int(c.damages) + int(c.principal)
        + sum(c.calcs || [], (l) => HT.calcInterest(l.base, l.rate, l.from, l.to || meta.date, l.basis).amount);
      const yen = (n) => `${n.toLocaleString()}円`;
      let usedSim = false;
      for (const pid of [...new Set(autoKids.map((k) => k.link.to))]) {
        const pc = byId.get(pid) || {};
        const kids = autoKids.filter((k) => k.link.to === pid);
        const debtor = pc.debtorName || meta.debtor || '';
        const pUnits = (pc.units && pc.units.length ? pc.units : (input.units || []).map((u) => u.id)).map((id) => unitById.get(id)).filter(Boolean);
        const isDebtorU = (u) => !debtor || !u.owner || u.owner === debtor;
        const soldP = pUnits.filter((u) => u.sold), curP = pUnits.filter((u) => !u.sold);
        const preRow = pre.allRows.find((r) => r.id === pid);
        const remaining = preRow ? preRow.total : 0;
        if (!int(pc.priorPaid)) notes.push(`${pc.creditor || pid}: 先に配当を終えた物件の配当で受けた額が入っていません。代位の限度額の計算に使います。`);
        // 後順位抵当権者の代位（民法392条2項後段）
        for (const k of kids.filter((x) => (x.link.role || 'junior') === 'junior')) {
          k.link._rank = 2;
          if (soldP.length && soldP.every(isDebtorU) && curP.length && curP.every((u) => !isDebtorU(u))) {
            k.link.limit = '0';
            k.link._autoNote = '債務者所有の物件が先に競売された場合、その物件の後順位抵当権者は物上保証人所有の物件について代位できない（最判昭44.7.3民集23巻8号1297頁）';
            continue;
          }
          usedSim = true;
          const pr = sres.allRows.find((r) => r.id === pid);
          const burden = pr ? sum(curP.map((u) => u.id), (id) => int((pr.byUnit || {})[id])) : 0;
          const lim = Math.max(0, burden - remaining);
          k.link.limit = String(lim);
          k.link._autoNote = remaining > 0
            ? `代位の限度額${yen(lim)}（同時配当なら共同抵当権者が今回の物件から受けるべき${yen(burden)}から、共同抵当権者の残りの債権${yen(remaining)}を引いた額。民法392条2項後段・502条の趣旨による解釈）`
            : `代位の限度額${yen(lim)}（同時配当なら共同抵当権者が今回の物件から受けるべき額。民法392条2項後段）`;
        }
        // 物上保証人の代位（民法499条・501条。最判昭44.7.3）と、物上保証人所有物件の後順位抵当権者の優先（最判昭53.7.4）
        const gKids = kids.filter((x) => ['guarantor', 'guarantorJunior'].includes(x.link.role));
        if (gKids.length) {
          if (!(soldP.length && soldP.every((u) => !isDebtorU(u)) && curP.every(isDebtorU))) notes.push(`${pc.creditor || pid}: 物上保証人の代位は、物上保証人所有の物件が先に配当され、今回が債務者所有の物件である場合を想定しています。物件の所有者と被担保債権の債務者を確かめてください。`);
          let left = int(pc.priorPaid);
          const L = left;
          for (const k of gKids.filter((x) => x.link.role === 'guarantorJunior')) {
            const lim = Math.min(claimTotal(k), left); left -= lim;
            k.link.limit = String(lim); k.link._rank = 0;
            k.link._autoNote = `物上保証人に移転した抵当権から、物上保証人に優先して弁済を受ける（最判昭53.7.4民集32巻5号785頁）。限度額${yen(lim)}（物上保証人の代位額${yen(L)}の範囲）`;
          }
          for (const k of gKids.filter((x) => x.link.role === 'guarantor')) {
            k.link.limit = String(left); k.link._rank = 1;
            k.link._autoNote = `物上保証人の代位（民法499条・501条1項・2項。共同抵当権者が物上保証人所有の物件から受けた${yen(L)}の全額について代位する。最判昭44.7.3民集23巻8号1297頁）${L !== left ? `。物上保証人所有の物件の後順位抵当権者が優先する分を除き${yen(left)}` : ''}`;
            left = 0;
          }
        }
        kids.forEach((k) => { k.link._autoLimit = true; });
      }
      const soldVals = sold.map((u) => `${u.name || u.id} ${int(u.price).toLocaleString()}円`).join('、');
      if (usedSim) notes.push(`後順位抵当権者の代位の限度額は、先に配当を終えた物件（${soldVals}）を含めて同時に配当したとすれば共同抵当権者が今回の物件から受けるべきであった額として計算しました（民法392条1項・2項後段）。先に配当を終えた物件の額は、共同抵当権者以下に回った額として扱っています。`);
    }
    const r = distributeOnce(cur);
    r.soldUnits = sold.map((u) => ({ id: u.id, name: u.name || '', value: int(u.price) }));
    for (const n of notes) if (!r.warnings.includes(n)) r.warnings.push(n);
    return r;
  }

  // ---------------------------------------------------------------
  // 7 結果（配当表の行など）
  // ---------------------------------------------------------------
  const unitSum = (o) => sum(Object.values(o || {}));
  function claimLabel(c, meta) {
    if (c.label) return c.label;
    const d = (iso) => (iso ? `${HT.wareki(iso)}付` : '');
    switch (c.kind) {
      case 'SEC': {
        const t = { MTG: '抵当権', RMTG: '根抵当権', PLG: '質権', KARI: '仮登記担保', SALE: '不動産売買の先取特権', GPPREG: '一般の先取特権' }[c.secType] || '担保権';
        let s = `${d(c.registeredOn)} ${t}${c.provisional ? '仮登記' : ''}`;
        if (c.mainRegisteredOn) s += `　${d(c.mainRegisteredOn)}本登記`;
        return s.trim();
      }
      case 'SPP': return `${d(c.registeredOn)} ${HT.SPP_TYPE_LABEL[c.sppType] || '先取特権'}`.trim();
      case 'TPE': return '第三取得者の費用償還請求権（民法391条）';
      case 'TAX': case 'PUB': return c.legalDueTo && c.legalDueTo !== c.legalDue ? `${d(c.legalDue)}～${d(c.legalDueTo)}` : d(c.legalDue);
      case 'GPP': {
        if (c.gppRegisteredOn) return `${d(c.gppRegisteredOn)} 一般の先取特権（${HT.GPP_CLASS_LABEL[int(c.gppClass) || 2]}）`;
        const what = c._supPart === 'lien' ? '子の監護の費用' : c.condoLien ? '区分所有法7条' : `先取特権（${HT.GPP_CLASS_LABEL[int(c.gppClass) || 2]}）`;
        if (c._basis === 'later' || c._basis === 'applicant') return `${d(c.registeredOn || c.filedOn)}差押（${what}）`.replace(/^差押/, '差押');
        return `${d(c.demandOn)}配当要求（${what}）`;
      }
      case 'PRV': return `${d(c.registeredOn)}仮差押（一般債権）`;
      default:
        if (c._basis === 'applicant' || c._basis === 'later') return `${d(c.registeredOn || c.filedOn)}差押`;
        if (c._basis === 'demand') return `${d(c.demandOn)}配当要求（一般債権）`;
        return '一般債権';
    }
  }
  HT.claimLabel = claimLabel;

  function buildResult(o) {
    const { meta, settings, claims, active, units, total, costRows, main, dual, warnings } = o;
    const warn = (m) => { if (!warnings.includes(m)) warnings.push(m); };
    const paidOf = (run, id) => unitSum(run.paidBy.get(id));
    // 行の並び：手続費用 → 順位（物件1の順位を基準に、枠の親の直後に子） → 2年分超・極度額超 → 剰余金
    const ordered = [];
    const firstUnit = units[0].id;
    const rankEnts = [...main.slots];
    const L = layers(rankEnts, true) || [rankEnts];
    const prevLayerOf = new Map();
    L.forEach((ly, i) => ly.forEach((e) => prevLayerOf.set(e.id, i)));
    // 二重配当表の乙表にしかない担保権も並べる
    const extraSlots = dual ? dual.otsu.slots.filter((s) => !rankEnts.some((r) => r.id === s.id)) : [];
    const allSlots = [...rankEnts, ...extraSlots];
    const LL = layers(allSlots, true) || [allSlots];
    LL.forEach((ly) => ly.sort((a, b) => a._order - b._order).forEach((s) => {
      ordered.push(s.parent);
      s.kids.slice().sort((a, b) => a._order - b._order).forEach((k) => ordered.push(k));
    }));
    void firstUnit; void prevLayerOf;
    const extras = dual ? [...dual.kou.extras, ...dual.otsu.extras.filter((e) => !dual.kou.extras.some((x) => x.id === e.id))] : main.extras;

    const rows = [];
    let code = 0;
    const nextCode = () => `A${++code}`;
    // 手続費用
    for (const r of costRows) {
      rows.push({ type: 'cost', id: r.id, code: nextCode(), payee: r.payee, label: r.label || '手続費用', total: r.amount, paid: r.amount, held: 0, note: r.note, byUnit: Object.assign({}, r.byUnit), items: r.items, statement: (r.items && r.items.length > 0) || (settings.costStatement !== false && r.amount > 0) });
    }
    const rowOf = new Map();
    const pushClaim = (c, opt) => {
      const run = main;
      const paidK = paidOf(run, c.id);
      const isEx = c._childType === 'ex';
      const parent = isEx ? active.find((x) => x.id === c._parent) : null;
      const src = isEx ? parent : c;
      const shEx = (main.shareExcess && main.shareExcess.get(src.id)) || 0;   // 枠内で最後の2年分を超えて受けた額（shareBase=full）
      const exAmt = (src._beyond || 0) - shEx;
      const holdReason = src.hold || (src.kind === 'PRV' && !src.merits ? 'prv' : '') || (src.kind === 'SEC' && src.provisional ? 'kari' : '');
      const r = {
        type: 'claim', id: c.id, code: nextCode(), payee: src.creditor || '', creditorNote: src.creditorNote || '', label: isEx ? `${rowOf.get(parent.id) ? rowOf.get(parent.id).code : ''}${({ MTG: '抵当権', PLG: '質権', KARI: '仮登記担保', SALE: '先取特権', GPPREG: '先取特権' }[parent.secType] || '担保権')}の最後の2年分を超える利息・損害金` : claimLabel(src, meta),
        kind: src.kind, secType: src.secType,
        cost: isEx ? 0 : int(src.cost), interest: isEx ? 0 : int(src.interest), damages: isEx ? exAmt : int(src.damages), principal: isEx ? 0 : int(src.principal),
        total: isEx ? exAmt : src._full, paid: paidK, held: 0, holdReason: '', notes: [], byUnit: Object.assign({}, run.paidBy.get(c.id) || {}),
      };
      if (!isEx && src._beyond) {
        // 主たる行は最後の2年分までの額を示す
        let cut = exAmt;
        const dCut = Math.min(cut, r.damages); r.damages -= dCut; cut -= dCut;
        r.interest -= Math.min(cut, r.interest);
        r.total = src._full - exAmt;
        if (shEx > 0) r.notes.push(`同じ担保権の枠内では債権の全額を按分の基礎とし、最後の2年分を超える利息・損害金のうち${shEx.toLocaleString()}円もこの枠から受けた`);
      }
      if (holdReason && paidK > 0) { r.held = paidK; r.holdReason = holdReason; }
      // 備考
      const n = r.notes;
      if (c._child && c.link) {
        const p = active.find((x) => x.id === c.link.to);
        const pc = p && rowOf.get(p.id) ? rowOf.get(p.id).code : '';
        const lbl = { sub: '転抵当等', subShare: '抵当権の放棄', share: '準共有', shareFirst: '準共有', after: '一部代位・代位' }[c.link.mode];
        if (!c.label) r.label = `${c.link.on ? `${HT.wareki(c.link.on)}付` : ''}${pc}${({ MTG: '抵当権', RMTG: '根抵当権', PLG: '質権' }[p && p.secType] || '担保権')}の${c.link.what || lbl}`;
        if (c.link.mode === 'after' && (int(c.link.limit) || c.link._autoLimit)) n.push(c.link._autoNote || `代位の限度額${int(c.link.limit).toLocaleString()}円`);
        if (c.link.mode === 'sub') n.push(`${pc}の優先弁済権の範囲内で先に配当`);
        if (c.link.mode === 'shareFirst') n.push(`共有者間の定めにより${pc}に先立って弁済を受ける（民法398条の14第1項ただし書）`);
      }
      if (c.link && ['rankTransfer', 'rankWaive'].includes(c.link.mode)) {
        const p = active.find((x) => x.id === c.link.to);
        n.push(`${p && rowOf.get(p.id) ? rowOf.get(p.id).code : ''}からの順位の${c.link.mode === 'rankTransfer' ? '譲渡' : '放棄'}${c.link.on ? `（${HT.wareki(c.link.on)}）` : ''}`);
      }
      if (src.kind === 'SEC' && src.secType === 'RMTG' && int(src.maxAmount) && !isEx) n.push(src._maxBefore ? `極度額${int(src._maxBefore).toLocaleString()}円から先の配当で受けた${int(src.priorPaid).toLocaleString()}円を引いた${int(src.maxAmount).toLocaleString()}円が限度（共同根抵当。民法398条の16・392条）` : `極度額${int(src.maxAmount).toLocaleString()}円`);
      if (!isEx && is2y(src) && (int(src.interest) || int(src.damages))) n.push(src._beyond ? '利息・損害金は最後の2年分を記載' : '利息・損害金は最後の2年分の範囲内');
      if (!isEx && is2y(src) && src._calc && src._calc.windowFrom && meta.date && src._calc.windowFrom < HT.addDays(HT.yearsBefore(meta.date, 2), 1)) n.push(`最後の2年分は、利息・損害金を計算していない期間を除き、${HT.wareki(src._calc.windowFrom)}から通算した`);
      if (src._cap != null && !isEx) n.push(`請求限度額${src._cap.toLocaleString()}円`);
      if (src.rankNo && !isEx && src.rankChangedOn) n.push(`${HT.wareki(src.rankChangedOn)}付順位変更`);
      if (src.priorOwner && !isEx) n.push('現所有者の取得前に設定（国税徴収法17条）');
      if (src._workLimit != null && !isEx) n.push(`${String(src.increaseValue || '').trim() !== '' ? `現存増価額${int(src.increaseValue).toLocaleString()}円` : ''}${String(src.budget || '').trim() !== '' ? `${String(src.increaseValue || '').trim() !== '' ? '・' : ''}予算額${int(src.budget).toLocaleString()}円` : ''}の範囲（民法327条2項・338条1項）`);
      if (src.increaseOn && int(src.increaseFrom) && !isEx) n.push(`${HT.wareki(src.increaseOn)}${src.secType === 'RMTG' ? '極度額' : '債権額'}変更（変更前：${int(src.increaseFrom).toLocaleString()}円）`);
      if (isPublic(src)) {
        if (src.demandAt) n.push(`交付要求日 ${HT.wareki(src.demandAt.slice(0, 10))}`);
        if (src.seized) n.push('差押あり');
        if (src.obligor) n.push(`滞納者 ${src.obligor}`);
      }
      if (src._supNote && !isEx) n.push(src._supNote);
      if (src.kind === 'PRV' && src.merits) n.push('本案債務名義あり');
      if (src._basis === 'later' && src.filedOn && ['GEN', 'GPP'].includes(src.kind)) n.push(`強制競売等申立日 ${HT.wareki(src.filedOn)}`);
      if (src._unmaturedFrom) n.push(`期限未到来（${HT.wareki(src.unmaturedDue)}）の無利息債権。中間利息を控除（${src._unmaturedFrom.toLocaleString()}円から。民執法88条2項）`);
      if (src.noStatement && !isEx) n.push(src.kind === 'SEC' && src.secType === 'RMTG' ? '債権の届出・計算書の提出がないため、極度額で記載' : '債権の届出・計算書の提出がないため、登記された債権額で記載');
      // 所有者の破産：別除権とならない債権（一般債権・仮差押え・配当要求・2年分を超える部分・破産手続開始前に滞納処分に着手していない公租公課）の配当金は破産管財人に交付
      if (meta.ownerBankrupt && (isEx || ['GEN', 'PRV'].includes(src.kind) || (src.kind === 'GPP' && !src.gppRegisteredOn) || (isPublic(src) && !src.seizedBeforeBankruptcy))) n.push('破産管財人に交付');
      if (!isEx && src._reimbNote) n.push(src._reimbNote);
      if (!isEx && src._partialFrom) n.push(`被担保債権（${int(src._partialFrom).toLocaleString()}円）のうち${int(src.requestCap).toLocaleString()}円について担保権を実行（一部実行の明示。民事執行規則170条1項4号）`);
      if (!isEx && src._priorTwoYearCut) n.push(`先の配当で最後の2年分として受けた利息・損害金${int(src.priorTwoYearPaid).toLocaleString()}円の分は、今回は優先しない（民法375条）`);
      if (!isEx && src._reimbCut) n.push(`求償権の範囲を超える${int(src._reimbCut).toLocaleString()}円を除いた`);
      if (!isEx && src.art24) n.push(`譲渡担保財産からの徴収（国税徴収法24条）。法定納期限等は告知書を発した日${src.noticeOn ? `（${HT.wareki(src.noticeOn)}）` : ''}`);
      if (!isEx && src.kind === 'SEC' && Array.isArray(src.debtorParts) && src.debtorParts.filter((d) => d && int(d.amount) > 0).length > 1 && paidK > 0) {
        const parts = src.debtorParts.filter((d) => d && int(d.amount) > 0);
        const m = apportion(paidK, parts.map((d, k) => ({ key: k, weight: int(d.amount), order: k })));
        n.push(`債務者ごとの部分への案分（最判平9.1.20民集51巻1号1頁）：${parts.map((d, k) => `${d.name || `債務者${k + 1}`} ${m.get(k).toLocaleString()}円`).join('、')}`);
      }
      if (!isEx && int(src.priorPaid)) n.push(`先に配当を終えた物件の配当で${int(src.priorPaid).toLocaleString()}円の弁済を受けた`);
      if (src.note && !isEx) n.push(src.note);
      if (opt && opt.extraNote) n.push(opt.extraNote);
      rows.push(r);
      rowOf.set(c.id, r);
    };
    for (const c of ordered) pushClaim(c);
    for (const e of extras) pushClaim(e);
    // 二重配当表
    let dualOut = null;
    if (dual) {
      const otsuPaid = (id) => unitSum(dual.otsu.paidBy.get(id));
      const kouPaid = (id) => unitSum(dual.kou.paidBy.get(id));
      for (const r of rows.filter((x) => x.type === 'claim')) {
        r.kou = kouPaid(r.id); r.otsu = otsuPaid(r.id);
        r.paid = r.kou;
        r.byUnit = Object.assign({}, dual.kou.paidBy.get(r.id) || {});
        if (dual.pendingPrvIds.includes(r.id)) { r.payNow = 0; r.held = r.kou; r.holdReason = 'prv'; }
        else if (r.holdReason) { r.payNow = 0; r.held = Math.min(r.kou, r.otsu); }
        else { r.payNow = Math.min(r.kou, r.otsu); }
      }
      const kouSurplus = sum([...dual.kou.core.leftover.values()]);
      const otsuSurplus = sum([...dual.otsu.core.leftover.values()]);
      dualOut = { kouSurplus, otsuSurplus, surplusNow: Math.min(kouSurplus, otsuSurplus) };
    }

    // 剰余金・分配金（形式的競売では分配金として共有者等に持分の割合で交付）
    const formal = meta.procedure === 'formal';
    const ownersOf = (run) => {
      const byOwner = new Map();
      for (const u of units) {
        const v = run.core.leftover.get(u.id) || 0;
        if (v <= 0) continue;
        const k = u.owner || meta.owner || meta.debtor || '所有者';
        const cur = byOwner.get(k) || { owner: k, amount: 0, byUnit: {}, share: u.share };
        cur.amount += v; cur.byUnit[u.id] = (cur.byUnit[u.id] || 0) + v;
        byOwner.set(k, cur);
      }
      return byOwner;
    };
    const surplusRows = [];
    const dists = (o.input.distributees || []).filter((d) => d && (d.name || d.share));
    const splitDists = (tot) => apportion(tot, dists.map((d, k) => ({ key: k, weight: Math.max(1, Math.round(HT.shareValue(d.share) * 1e9)), order: k })));
    if (formal && dists.length && units.length === 1) {
      const tot = sum([...ownersOf(main).values()], (x) => x.amount);
      const m = splitDists(tot);
      const m2 = dual ? splitDists(sum([...ownersOf(dual.otsu).values()], (x) => x.amount)) : null;
      dists.forEach((d, k) => { if (m.get(k) > 0 || (m2 && m2.get(k) > 0)) surplusRows.push({ type: 'surplus', id: `dist${k}`, payee: d.name || '', label: '分配金', paid: m.get(k), otsu: m2 ? m2.get(k) : undefined, total: 0, held: 0, notes: [d.share ? `持分${d.share}` : ''].filter(Boolean), byUnit: { [units[0].id]: m.get(k) } }); });
    } else {
      const k1 = ownersOf(main), k2 = dual ? ownersOf(dual.otsu) : new Map();
      for (const owner of new Set([...k1.keys(), ...k2.keys()])) {
        const x = k1.get(owner) || { owner, amount: 0, byUnit: {}, share: (k2.get(owner) || {}).share };
        surplusRows.push({ type: 'surplus', id: `sur_${owner}`, payee: owner, label: formal ? '分配金' : '剰余金', paid: x.amount, otsu: dual ? (k2.get(owner) || { amount: 0 }).amount : undefined, total: 0, held: 0, notes: formal && x.share ? [`持分${x.share}`] : [], byUnit: x.byUnit });
      }
    }
    if (dual) for (const s2 of surplusRows) s2.payNow = Math.min(s2.paid, s2.otsu || 0);
    surplusRows.forEach((s) => { s.code = nextCode(); rows.push(s); });

    // 2年分を超える部分の行：一般債権まで配当が回らず剰余もないときは記載しない（主たる行の備考に記す）
    const genReached = rows.some((r) => r.type === 'claim' && ['GEN', 'PRV'].includes(r.kind) && r.paid > 0 && !String(r.id).endsWith('#ex')) || surplusRows.length > 0 || rows.some((r) => String(r.id).endsWith('#ex') && r.paid > 0);
    const outRows = rows.filter((r) => !(String(r.id).endsWith('#ex') && !genReached));

    // 手続の種類：弁済金交付（売却代金交付計算書）か配当か（民執法84条）
    const claimRows = outRows.filter((r) => r.type === 'claim');
    const creditors = new Set(claimRows.map((r) => (r.payee || r.id).trim()));
    const allPaid = active.every((c) => {
      const tot = c._full;
      const got = unitSum(main.paidBy.get(c.id)) + unitSum(main.paidBy.get(`${c.id}#ex`));
      return got >= Math.min(tot, c.kind === 'SEC' && c.secType === 'RMTG' && int(c.maxAmount) ? int(c.maxAmount) : tot);
    });
    let type;
    if (formal && !claimRows.length) type = '分配金交付計算書';
    else if (!dual && (creditors.size <= 1 || allPaid)) type = '売却代金交付計算書';
    else type = '配当表';
    // 弁済金交付では最後の2年分の制限はない：2年分を超える部分を主たる行にまとめる（民法375条は第三者に対する優先の制限）
    let finalRows = outRows;
    if (type === '売却代金交付計算書') {
      finalRows = [];
      for (const r of outRows) {
        if (String(r.id).endsWith('#ex')) {
          const p = finalRows.find((x) => x.id === r.id.replace(/#ex$/, ''));
          if (p) {
            p.damages += r.total; p.total += r.total; p.paid += r.paid;
            for (const [u, v] of Object.entries(r.byUnit)) p.byUnit[u] = (p.byUnit[u] || 0) + v;
            p.notes = p.notes.filter((x) => !/最後の2年分/.test(x));
            p.notes.push('最後の2年分の制限はない（全額を記載）');
            continue;
          }
        }
        finalRows.push(r);
      }
      // 記号を振り直す
      let k = 0; finalRows.forEach((r) => { r.code = `A${++k}`; });
    }
    // 2年分を超える部分のラベルの記号を合わせる
    for (const r of finalRows) {
      if (String(r.id).endsWith('#ex')) {
        const p = finalRows.find((x) => x.id === r.id.replace(/#ex$/, ''));
        if (p) r.label = r.label.replace(/^A\d*/, p.code);
      }
    }
    // 合意配当（民執法85条1項ただし書）：配当期日に全債権者の合意が成立したときは、その合意による配当の順位・額
    let agreed = false;
    const ag = o.input.agreement;
    if (ag && ag.enabled) {
      const why = [];
      if (dual) why.push('二重配当表では使えません');
      if (units.length > 1) why.push('物件・持分ごとに計算するときは使えません');
      if (type !== '配当表') why.push('全額を弁済できる（弁済金交付）ので合意は要りません');
      const cr = finalRows.filter((r) => r.type === 'claim');
      const costSum = sum(finalRows.filter((r) => r.type === 'cost'), (r) => r.paid);
      const amt = new Map();
      if (!why.length) {
        for (const r of cr) {
          const v = (ag.amounts || {})[r.id];
          if (v == null || String(v).trim() === '') { why.push(`${r.code}（${r.payee}）の合意額が入っていません`); continue; }
          const a = int(v);
          if (a < 0 || a > r.total) why.push(`${r.code}（${r.payee}）の合意額が債権額（${r.total.toLocaleString()}円）を超えます`);
          amt.set(r.id, a);
        }
        const tot = sum([...amt.values()]);
        if (costSum + tot > total) why.push(`手続費用と合意額の合計（${(costSum + tot).toLocaleString()}円）が売却代金を超えます`);
      }
      if (why.length) warn(`合意配当：${why.join('、')}。計算による配当を表示しています。`);
      else {
        for (const r of cr) {
          const a = amt.get(r.id);
          r.paid = a; r.byUnit = { [units[0].id]: a };
          r.held = r.holdReason ? a : 0;
          r.notes.push('配当期日における全債権者の合意による');
        }
        const rest = total - costSum - sum([...amt.values()]);
        finalRows = finalRows.filter((r) => r.type !== 'surplus');
        if (rest > 0) {
          const owner = units[0].owner || meta.owner || meta.debtor || '所有者';
          finalRows.push({ type: 'surplus', id: `sur_${owner}`, code: '', payee: owner, label: formal ? '分配金' : '剰余金', paid: rest, total: 0, held: 0, notes: [], byUnit: { [units[0].id]: rest } });
        }
        let k = 0; finalRows.forEach((r) => { r.code = `A${++k}`; });
        agreed = true;
      }
    }
    // 配当の回らない債権者は債権額の記載を省略（設定）
    for (const r of finalRows) {
      r.omit = settings.omitUnpaidAmounts && r.type === 'claim' && !r.paid && !(r.otsu > 0);
      r.note = r.notes ? r.notes.filter(Boolean).join('\n') : (r.note || '');
      if (r.held && !/供託/.test(r.note)) r.note = [r.note, `供託（${HT.HOLD_SHORT[r.holdReason] || ''}）`].filter(Boolean).join('\n');
    }
    // 順位欄
    if (settings.rankColumn === 'number') {
      let n = 0, prevKey = null;
      for (const r of finalRows) {
        if (r.type === 'cost') { r.rank = 1; prevKey = 'cost'; n = 1; continue; }
        const key = r.type === 'surplus' ? `s${r.id}` : r.id;
        if (key !== prevKey) n++;
        r.rank = n; prevKey = key;
      }
    }

    const paidTotal = sum(finalRows, (r) => r.paid || 0);
    if (paidTotal !== total) warn(`配当額等の合計（${paidTotal.toLocaleString()}円）が売却代金の合計（${total.toLocaleString()}円）と一致しません。入力を確かめてください。`);

    // 案分計算結果一覧表（物件が二つ以上）
    let unitTable = null;
    if (units.length > 1 && settings.unitTable !== false) {
      unitTable = {
        units: units.map((u) => ({ id: u.id, name: u.name || u.id, owner: u.owner || '', share: u.share || '', basePrice: int(u.basePrice), price: u._price, explicit: String(u.price == null ? '' : u.price).trim() !== '' })),
        rows: finalRows.map((r) => ({ code: r.code, payee: r.payee, label: r.type === 'surplus' ? r.label : r.label, byUnit: r.byUnit, total: r.paid })),
      };
    }
    // 公債権用配当表（公租公課があるときに付ける。国税徴収法26条で公債権グループの取り合いが生じたときは、その配り直しを示す）
    let publicGroup = null;
    const pubNote = (c) => [c.seized && c.seizureOn ? `差押年月日 ${HT.wareki(c.seizureOn)}` : '', c.demandAt ? `交付要求日 ${HT.wareki(c.demandAt.slice(0, 10))}` : '', c.secured ? '担保徴取' : ''].filter(Boolean).join('\n');
    if (main.core.publicGroups.length) {
      const pool = sum(main.core.publicGroups, (g2) => g2.pool);
      const ids = [...new Set(main.core.publicGroups.flatMap((g2) => g2.members))];
      const sorted = layers(ids.map((id) => main.slots.find((s) => s.id === id)).filter(Boolean), false) || [];
      const list = sorted.flat().map((s) => finalRows.find((r) => r.id === s.parent.id)).filter(Boolean);
      publicGroup = { pool, rows: list.map((r) => {
        const c = active.find((x) => x.id === r.id);
        return { code: r.code, payee: r.payee, label: r.label, kindLabel: c.kind === 'TAX' ? '公租' : '公課', cost: r.cost, interest: r.interest, damages: r.damages, principal: r.principal, total: r.total, paid: r.paid,
          note: pubNote(c) };
      }), by26: true, note: '（注）国税徴収法26条により、公債権グループに充てる額を法定納期限等と設定登記の日の先後で定め、その額を公債権相互の順位（担保徴取・差押先着手・交付要求先着手等）で配った。' };
    } else {
      const pubRows = finalRows.filter((r) => r.type === 'claim' && !String(r.id).includes('#') && active.some((c) => c.id === r.id && isPublic(c)));
      if (pubRows.length) {
        publicGroup = { pool: sum(pubRows, (r) => r.paid), by26: false, rows: pubRows.map((r) => {
          const c = active.find((x) => x.id === r.id);
          return { code: r.code, payee: r.payee, label: r.label, kindLabel: c.kind === 'TAX' ? '公租' : '公課', cost: r.cost, interest: r.interest, damages: r.damages, principal: r.principal, total: r.total, paid: r.paid, note: pubNote(c) };
        }), note: '（注）公債権相互の順位（担保を徴した租税、差押先着手、交付要求先着手。公租は公課に先立つ）により記載した。国税徴収法8条・12条〜14条、地方税法14条・14条の6〜14条の8。' };
      }
    }
    // 供託
    const deposits = [];
    for (const r of finalRows.filter((x) => x.held > 0)) deposits.push({ code: r.code, payee: r.payee, amount: r.held, reason: HT.HOLD_LABEL[r.holdReason] || r.holdReason });
    let dualSummary = null;
    if (dual) {
      const payNow = sum(finalRows, (r) => r.payNow || 0);
      const dep2 = sum(finalRows.filter((r) => r.holdReason === 'prv'), (r) => r.held);
      const depOther = sum(finalRows.filter((r) => r.holdReason && r.holdReason !== 'prv'), (r) => r.held);
      const dep6 = total - payNow - dep2 - depOther;
      dualSummary = { payNow, dep2, dep6, depOther };
      if (dep6 > 0) deposits.push({ code: '', payee: '（仮差押えの本案の結果により変動する部分）', amount: dep6, reason: HT.HOLD_LABEL.dual });
      // 乙表
      const otsuRows = finalRows.filter((r) => !dual.pendingPrvIds.includes(r.id) && !(r.type === 'surplus' && !r.otsu)).map((r) => Object.assign({}, r, { paid: r.type === 'claim' || r.type === 'surplus' ? r.otsu : r.paid }));
      const kouRows = finalRows.filter((r) => !(r.type === 'claim' && active.find((c) => c.id === r.id && c._afterPrv && c._afterPrv.length)) && !(r.type === 'surplus' && !r.paid));
      dualSummary.kouRows = kouRows; dualSummary.otsuRows = otsuRows;
    }

    // 被担保債権の差押え・仮差押え：配当額は変わらず、交付先・供託を変える
    for (const r of finalRows.filter((x) => x.type === 'claim')) {
      const c = active.find((x) => x.id === r.id);
      const cs = c && c.claimSeizure;
      if (!cs || !cs.kind || !r.paid) continue;
      const free = r.paid - (r.held || 0);
      if (cs.kind === 'seize' && cs.collectable) {
        const t = Math.min(free, int(cs.amount) || free);
        r.redirect = { to: cs.creditor || '差押債権者', amount: t };
        r.note = [r.note, `被担保債権の差押え（差押債権者 ${cs.creditor || ''}。取立権あり）：${t.toLocaleString()}円を差押債権者に交付`].filter(Boolean).join('\n');
      } else if (free > 0) {
        r.held = (r.held || 0) + free; r.holdReason = r.holdReason || 'claimSeizure';
        r.note = [r.note, `被担保債権の${cs.kind === 'provisional' ? '仮差押え' : cs.kind === 'multiple' ? '差押えの競合' : '差押え（取立権の発生前）'}（${cs.creditor || ''}）のため供託`].filter(Boolean).join('\n');
        deposits.push({ code: r.code, payee: r.payee, amount: free, reason: HT.HOLD_LABEL.claimSeizure });
      }
    }
    // 差引納付（民執法78条4項）：買受人である債権者の配当額を代金から差し引く
    let offset = null;
    const off = (o.input.fund || {}).offset;
    if (off && off.enabled && formal) {
      warn('差引納付：形式的競売では、差引納付の申出を認めない扱いです（民執法78条4項・195条。実務上の扱い）。差引納付の表示をしませんでした。');
    } else if (off && off.enabled) {
      const buyerClaimIds = active.filter((c) => c.offsetBuyer).map((c) => c.id);
      const buyerCostIds = (o.input.costs || []).map((x, i) => (x.offsetBuyer ? `cost${i + 1}` : null)).filter(Boolean);
      const buyers = finalRows.filter((r) => (r.type === 'claim' && (buyerClaimIds.includes(r.id) || buyerClaimIds.includes(String(r.id).replace(/#(ex|gen)$/, '')))) || (r.type === 'cost' && buyerCostIds.includes(r.id)));
      if (dual) warn('差引納付：二重配当表には対応していません。');
      else if (!buyers.length) warn('差引納付：買受人である債権者（差引納付の申出をした者）の欄に印を付けてください。');
      else {
        const fund = o.input.fund || {};
        const G = int(off.guaranteeAmount);
        const cashAvail = G + int(fund.guarantee) + int(fund.forfeit);
        const buyerPaid = sum(buyers, (r) => r.paid - (r.held || 0));
        const cashNeeded = total - buyerPaid;
        const pay = Math.max(0, cashNeeded - cashAvail);
        let buyerCash = Math.max(0, cashAvail - cashNeeded);
        for (const r of finalRows) r.cash = r.paid;
        for (const r of buyers) {
          const own = r.paid - (r.held || 0);
          const c = Math.min(own, buyerCash);
          buyerCash -= c;
          r.cash = c + (r.held || 0); r.offset = own - c;
          r.note = [r.note, `差引納付（差引${r.offset.toLocaleString()}円${c ? `、保証金から現金${c.toLocaleString()}円` : ''}）`].filter(Boolean).join('\n');
        }
        const offsetTotal = sum(buyers, (r) => r.offset);
        offset = { guarantee: G, pay, offsetTotal, cashTotal: sum(finalRows, (r) => r.cash) };
        if (G + pay + offsetTotal !== int(fund.price)) warn('差引納付：保証金・配当期日に納付する額・差引額の合計が代金と一致しません。保証金の額を確かめてください。');
        warn('差引納付：配当期日に買受人の受けるべき配当の額について異議の申出があったときは、買受人は1週間以内に異議に係る部分に相当する金銭を納付しなければなりません（民執法78条4項ただし書）。');
      }
    }

    return {
      type, meta, settings, agreed, offset,
      fund: { price: int((o.input.fund || {}).price), guarantee: int((o.input.fund || {}).guarantee), forfeit: int((o.input.fund || {}).forfeit), total, label: (o.input.fund || {}).label || '' },
      units: units.map((u) => ({ id: u.id, name: u.name || '', owner: u.owner || '', price: u._price })),
      rows: dualSummary ? dualSummary.kouRows : finalRows,
      allRows: finalRows,
      excluded: claims.filter((c) => c._excluded).map((c) => ({ id: c.id, payee: c.creditor || '', label: claimLabel(c, meta), reason: c._excluded })),
      unitTable, publicGroup, deposits, dual: dualSummary,
      costStatements: costRows.filter((r) => (r.items && r.items.length) || (settings.costStatement !== false && r.amount > 0)).map((r) => ({ payee: r.payee, items: r.items && r.items.length ? r.items : [{ label: r.label || '手続費用', amount: r.amount, note: r.note || '' }], amount: r.amount })),
      warnings,
      paidById: Object.fromEntries(finalRows.map((r) => [r.id, r.paid])),
    };
  }


  // ---------------------------------------------------------------
  // 供託した配当額の配当（追加配当。民執法92条）
  // decisions[債権のid] = { outcome, amount, plaintiff }
  //   pay      : 供託の事由が消滅し、その債権者に支払う（仮差押債権者の本案勝訴、仮登記の本登記、条件成就、
  //              執行停止の解除、配当異議の訴えの取下げ・債権者勝訴など）。92条1項
  //   void     : その債権者に配当できなくなった（仮差押債権者の敗訴・仮差押えの失効、条件不成就、
  //              債務者の配当異議の訴えで債権者敗訴など）。異議の申出をしなかった債権者のためにも配当表を変更する（92条2項）
  //   reduce   : 債権額を amount に減らして支払い、残りについて同じく配当表を変更する（92条2項）
  //   relative : 債権者間の配当異議の訴えで、原告 plaintiff の請求が認められ、被告の債権額が amount とされた。
  //              原告と被告の間だけで解決する（最判平6.7.14民集48巻5号1109頁）。原告は、被告の債権が amount であったなら
  //              増えた配当額を被告の供託額の範囲で受け、残りは被告に支払う
  //   （指定なし）: 引き続き供託する
  // 利息・損害金は元の配当期日までで計算する（配当表の変更であって、新たな配当表ではないため）
  // ---------------------------------------------------------------
  HT.additionalDistribution = function (input, result, decisions, opt) {
    decisions = decisions || {}; opt = opt || {};
    const warnings = [];
    const base = JSON.parse(JSON.stringify(input));
    delete base.agreement;
    if (base.fund && base.fund.offset) { delete base.fund.offset; warnings.push('差引納付の表示は追加配当表には付けません。'); }
    const comps = ['cost', 'interest', 'damages', 'principal'];
    const isSeizureHold = (r) => r.holdReason === 'claimSeizure';
    const deliveredOf = (res) => {
      const m = new Map();
      for (const r of res.allRows) {
        let v;
        if (res.dual && r.type !== 'cost') v = r.payNow || 0;
        else v = r.paid - (isSeizureHold(r) ? 0 : (r.held || 0));
        m.set(r.id, v);
      }
      return m;
    };
    const before = deliveredOf(result);
    const fundTotal = result.fund.total;
    const released = fundTotal - sum([...before.values()]);
    // 債権額を amount に減らす（計算行は額に直し、最後の2年分を超える部分は元の計算結果のまま。元本→損害金→利息→費用の順に減らす）
    const shrink = (c, amount) => {
      const row = result.allRows.find((x) => x.id === c.id);
      let fi = int(c.interest), fd = int(c.damages);
      for (const l of c.calcs || []) { const a = HT.calcInterest(l.base, l.rate, l.from, l.to || (base.meta || {}).date, l.basis).amount; if (l.target === 'interest') fi += a; else fd += a; }
      c.calcs = []; c.interest = String(fi); c.damages = String(fd);
      if (row) { c.principal = String(row.principal); c.unmaturedDue = ''; c.beyond2y = String(Math.max(0, fi + fd - row.interest - row.damages)); }
      let over = comps.reduce((t, k) => t + int(c[k]), 0) - Math.max(0, int(amount));
      for (const k of ['principal', 'damages', 'interest', 'cost']) { if (over <= 0) break; const t = Math.min(int(c[k]), over); c[k] = String(int(c[k]) - t); over -= t; }
    };
    const release = (c) => { c.hold = ''; if (c.kind === 'PRV') c.merits = true; if (c.kind === 'SEC' && c.provisional) c.provisional = false; };
    const ids = new Set((base.claims || []).map((c) => c.id));
    const valid = {};
    for (const [id, dc] of Object.entries(decisions)) {
      if (!dc || !dc.outcome || !ids.has(id)) continue;
      if (dc.outcome === 'relative' && !(dc.plaintiff && ids.has(dc.plaintiff) && dc.plaintiff !== id)) { warnings.push('配当異議の訴えの原告を選んでください。'); continue; }
      valid[id] = dc;
    }
    // (1) 供託の事由の消滅・配当表の変更（pay・void・reduce）
    const mod = JSON.parse(JSON.stringify(base));
    const dropped = new Set();
    for (const c of mod.claims) {
      const dc = valid[c.id];
      if (!dc) continue;
      if (dc.outcome === 'pay') release(c);
      else if (dc.outcome === 'void') { if (c.kind === 'PRV') c.prvLost = true; else dropped.add(c.id); }
      else if (dc.outcome === 'reduce') { shrink(c, dc.amount); release(c); }
    }
    mod.claims = mod.claims.filter((c) => !dropped.has(c.id));
    for (const c of mod.claims) if (c.link && dropped.has(c.link.to)) { warnings.push(`${c.creditor || c.id}: 結び付け先の担保権に配当できなくなったため、結び付けを外して計算しました。確かめてください。`); c.link = null; }
    const after = HT.distribute(mod);
    const avail = deliveredOf(after);
    const extra = new Map();
    const addX = (id, v) => { if (v) extra.set(id, (extra.get(id) || 0) + v); };
    for (const id of new Set([...before.keys(), ...avail.keys()])) {
      const d = (avail.get(id) || 0) - (before.get(id) || 0);
      if (d < 0) { const r = result.allRows.find((x) => x.id === id) || {}; warnings.push(`${r.code || ''}（${r.payee || id}）は、変更後の配当額が既に交付した額を${(-d).toLocaleString()}円下回ります。入力を確かめてください。`); continue; }
      addX(id, d);
    }
    let stillHeld = fundTotal - sum([...avail.values()]);
    // (2) 債権者間の配当異議（相対的解決）
    const relDone = new Set();
    for (const [id, dc] of Object.entries(valid)) {
      if (dc.outcome !== 'relative') continue;
      const ra = after.allRows.find((x) => x.id === id);
      const heldNow = ra ? (after.dual ? (ra.held || 0) : (ra.held || 0)) : 0;
      if (!heldNow) { warnings.push(`${(ra || {}).payee || id}: 供託額がないため、配当異議の訴えの結果を反映できません。`); continue; }
      const m2 = JSON.parse(JSON.stringify(base));
      const c2 = m2.claims.find((x) => x.id === id);
      shrink(c2, dc.amount); c2.hold = '';
      const p2 = HT.distribute(m2).paidById[dc.plaintiff] || 0;
      const gain = Math.max(0, p2 - (result.paidById[dc.plaintiff] || 0));
      const toP = Math.min(heldNow, gain);
      addX(dc.plaintiff, toP);
      addX(id, heldNow - toP);
      stillHeld -= heldNow;
      relDone.add(id);
    }
    // 追加配当表の行
    const outcomeOf = (id) => (valid[id] || {}).outcome;
    const relPlaintiffs = new Set(Object.values(valid).filter((d) => d.outcome === 'relative').map((d) => d.plaintiff));
    const rows = [];
    for (const ra of after.allRows) {
      const v = extra.get(ra.id) || 0;
      if (!v) continue;
      const rb = result.allRows.find((x) => x.id === ra.id) || ra;
      const r = Object.assign({}, ra, { paid: v, held: 0, holdReason: '', payNow: undefined, kou: undefined, otsu: undefined, offset: 0, redirect: null, omit: false });
      if (ra.type === 'claim') {
        let left = before.get(ra.id) || 0;
        const src = outcomeOf(ra.id) === 'reduce' ? ra : rb;
        for (const k of comps) { const t = Math.min(int(src[k]), left); r[k] = int(src[k]) - t; left -= t; }
        r.total = comps.reduce((t, k) => t + r[k], 0);
      }
      const oc = outcomeOf(ra.id);
      const why = oc === 'pay' ? '供託の事由の消滅による支払（民執法92条1項）'
        : oc === 'reduce' ? '債権額の変更による配当表の変更（民執法92条2項）'
        : oc === 'relative' ? '配当異議の訴えの結果、残額を支払'
        : relPlaintiffs.has(ra.id) ? '配当異議の訴えの結果（争いのある当事者間で相対的に解決）'
        : result.dual ? '仮差押えの本案の結果等による配当表の変更（民執法92条1項・2項）'
        : '配当表の変更（民執法92条2項）';
      r.note = [why, ra.type === 'claim' && (before.get(ra.id) || 0) ? `既に交付した${(before.get(ra.id)).toLocaleString()}円を差し引いた残りの債権額を記載` : ''].filter(Boolean).join('\n');
      rows.push(r);
    }
    let k = 0; rows.forEach((r) => { r.code = `A${++k}`; });
    const paidTotal = sum(rows, (r) => r.paid);
    if (paidTotal + stillHeld !== released) warnings.push(`追加配当の合計（${paidTotal.toLocaleString()}円）と引き続き供託する額（${stillHeld.toLocaleString()}円）の合計が、供託した額（${released.toLocaleString()}円）と一致しません。`);
    const deposits = [];
    if (stillHeld > 0) {
      for (const r of after.allRows) {
        if (!r.held || isSeizureHold(r) || relDone.has(r.id)) continue;
        deposits.push({ code: '', payee: r.payee, amount: r.held, reason: HT.HOLD_LABEL[r.holdReason] || '' });
      }
      const rest = stillHeld - sum(deposits, (d) => d.amount);
      if (rest > 0) deposits.push({ code: '', payee: '（仮差押えの本案の結果により変動する部分）', amount: rest, reason: HT.HOLD_LABEL.dual });
      warnings.push(`引き続き供託する額：${stillHeld.toLocaleString()}円`);
    }
    for (const w of after.warnings) if (!warnings.includes(w)) warnings.push(w);
    const out = {
      type: '配当表', additional: true, caption: '（追加配当表：供託した配当額についての配当。民事執行法92条）',
      meta: Object.assign({}, result.meta, { date: opt.date || result.meta.date }), settings: result.settings, agreed: false, offset: null,
      fund: { price: released, guarantee: null, forfeit: null, total: released, label: '供　託　金（円）' },
      units: result.units, rows, allRows: rows, excluded: [], unitTable: null, publicGroup: null, deposits, dual: null, costStatements: [], warnings,
      paidById: Object.fromEntries(rows.map((r) => [r.id, r.paid])),
    };
    return { result: out, released, stillHeld, extra: Object.fromEntries(extra) };
  };

  // 追加配当で選べる結果（供託の事由ごと）
  HT.additionalOptions = function (row) {
    const o = [['', '引き続き供託']];
    const h = row.holdReason;
    if (h === 'prv') return o.concat([['pay', '本案で勝訴した（支払う）'], ['reduce', '本案で一部勝訴した（債権額を変えて支払う）'], ['void', '本案で敗訴し、又は仮差押えが効力を失った']]);
    if (h === 'kari') return o.concat([['pay', '仮登記に基づく本登記がされた（支払う）'], ['void', '本登記ができなくなった（配当表を変更）']]);
    if (h === 'objection') return o.concat([['pay', '異議の訴えの取下げ・債権者勝訴（支払う）'], ['void', '債務者の異議の訴えで債権者が敗訴（配当表を変更）'], ['reduce', '債務者の異議の訴えで債権額が減った（配当表を変更）'], ['relative', '債権者間の異議の訴えで原告が勝訴（相対的解決）']]);
    return o.concat([['pay', '供託の事由が消滅した（支払う）'], ['reduce', '債権額を変えて支払う（配当表を変更）'], ['void', '配当できなくなった（配当表を変更）']]);
  };

  // ---------------------------------------------------------------
  // 和暦
  // ---------------------------------------------------------------
  HT.wareki = function (iso) {
    if (!iso) return '令和　　年　　月　　日';
    const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
    if (iso >= '2019-05-01') return `令和${y - 2018 === 1 ? '元' : y - 2018}年${m}月${d}日`;
    if (iso >= '1989-01-08') return `平成${y - 1988 === 1 ? '元' : y - 1988}年${m}月${d}日`;
    if (iso >= '1926-12-25') return `昭和${y - 1925 === 1 ? '元' : y - 1925}年${m}月${d}日`;
    return `${y}年${m}月${d}日`;
  };
})(typeof window !== 'undefined' ? window : globalThis);
