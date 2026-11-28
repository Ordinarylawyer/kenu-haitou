// 配当表（売却代金交付計算書・分配金交付計算書）と付属の表を、実務の書式で組み立てる
// 書式は園部厚「書式 不動産執行の実務〔全訂12版〕」290頁以下（民事法研究会・2022年）の配当表（書式88）・手続費用計算書（書式90）による。
// 列：順位｜債権者・債権の種類｜費用・利息・損害金・元本｜合計｜配当実施額等｜備考
(function (g) {
  'use strict';
  const HT = (g.HT = g.HT || {});

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const yen = (n) => (n == null || n === '' ? '' : Number(n).toLocaleString('ja-JP'));
  const br = (s) => esc(s).replace(/\n/g, '<br>');
  HT.esc = esc;
  HT.yen = yen;

  HT.FOOTNOTES = [
    '（注）債権の種類欄の日付は、担保権は設定登記（仮登記）の日、交付要求債権は法定納期限等、配当要求は配当要求の日、仮差押え・差押えはその登記の日をそれぞれ示す。',
    '（注）公租公課庁の損害金欄は、延滞税・利子税・加算税等の合計を示す。',
  ];
  HT.FOOTNOTE_OMIT = '（注）配当の回らない債権者の元本、損害金、利息、費用等については、その記載を省略した。';

  // 行を表の形にする
  function modelRows(rows, opt) {
    return rows.map((r) => {
      const isClaim = r.type === 'claim';
      const omit = isClaim && r.omit;
      const paid = opt && opt.paidKey ? r[opt.paidKey] : r.paid;
      return {
        type: r.type, code: r.code || '', rank: r.rank == null ? '' : String(r.rank),
        payee: r.payee || '', label: r.type === 'cost' && (r.statement || (r.items && r.items.length)) ? `${r.label || '手続費用'}\n別紙手続費用計算書のとおり` : (r.label || ''),
        stack: isClaim && !omit ? [r.cost, r.interest, r.damages, r.principal] : [null, null, null, null],
        total: r.type === 'surplus' ? null : omit ? null : r.total,
        omitText: omit ? '債権額記載省略' : '',
        paid: paid || 0,
        offset: r.offset || 0,
        note: r.note || '',
      };
    });
  }

  // 債権の特定の記号（A1、A2…）。配当表が次葉にわたるときは、次葉ごとに B1、C1…と改める
  // codes：配当表の行の記号（元の通し番号）、pages：各行が何枚目か（0から）
  HT.pageCodeMap = function (codes, pages, result) {
    const map = {};
    const cnt = {};
    let last = 0;
    codes.forEach((c, i) => {
      if (!c) return;
      const p = pages[i] || 0;
      last = Math.max(last, p);
      cnt[p] = (cnt[p] || 0) + 1;
      map[c] = `${String.fromCharCode(65 + Math.min(p, 25))}${cnt[p]}`;
    });
    // 配当表に載らない行（乙表だけの行など）は、最後の葉の記号に続ける
    const others = new Set();
    const walk = (rows) => (rows || []).forEach((r) => { if (r && r.code && !(r.code in map)) others.add(r.code); });
    if (result) { walk(result.allRows); walk(result.rows); if (result.dual) { walk(result.dual.kouRows); walk(result.dual.otsuRows); } }
    [...others].sort((a, b) => Number(a.slice(1)) - Number(b.slice(1))).forEach((c) => {
      cnt[last] = (cnt[last] || 0) + 1;
      map[c] = `${String.fromCharCode(65 + Math.min(last, 25))}${cnt[last]}`;
    });
    return map;
  };
  // 結果の中の記号を改める（記号の欄と、行の表示・備考・注記の中の記号）
  const NO_RECODE = new Set(['id', 'payee', 'creditor', 'creditorNote', 'name', 'owner', 'input']);
  HT.recodeResult = function (result, map) {
    const re = /(^|[^A-Za-z0-9Ａ-Ｚａ-ｚ０-９])(A\d+)(?![0-9])/g;
    const fix = (str) => str.replace(re, (all, pre, c) => (map[c] ? pre + map[c] : all));
    const walk = (v, key) => {
      if (typeof v === 'string') return key === 'code' ? (map[v] || v) : NO_RECODE.has(key) ? v : fix(v);
      if (Array.isArray(v)) return v.map((x) => walk(x, key === 'notes' ? 'notes' : ''));
      if (v && typeof v === 'object') { const o = {}; for (const [k, x] of Object.entries(v)) o[k] = NO_RECODE.has(k) ? x : walk(x, k); return o; }
      return v;
    };
    return walk(result, '');
  };

  HT.tableModel = function (result) {
    const meta = result.meta || {};
    const type = result.type;
    const signerTitle = result.signerTitle || (type === '配当表' ? '裁判所書記官' : '裁判官');
    const base = {
      date: HT.wareki(meta.date), agreed: !!result.agreed, court: meta.court || '', signerTitle, signer: meta.signer || '',
      caseNos: String(meta.caseNos || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean),
      property: [meta.propertyLabel || '', result.rent ? `${result.rent.label}　配当期間 ${result.rent.periodFrom ? HT.wareki(result.rent.periodFrom) : ''}～${result.rent.periodTo ? HT.wareki(result.rent.periodTo) : ''}` : ''].filter(Boolean).join('\n'),
      fund: Object.assign({ priceLabel: (result.fund && result.fund.label) || '代　　　　金（円）' }, result.fund),
      fundRows: result.fundRows || [[(result.fund && result.fund.label) || '代　　　　金（円）', result.fund.price], ['無剰余の場合の保証（円）', result.fund.guarantee], ['前買受人の保証（円）', result.fund.forfeit], ['合　　　　計（円）', result.fund.total]],
    };
    const mk = (title, subtitle, rows, paidKey) => {
      const mr = modelRows(rows, { paidKey });
      const footnotes = HT.FOOTNOTES.slice();
      if (mr.some((r) => r.omitText)) footnotes.push(HT.FOOTNOTE_OMIT);
      return Object.assign({}, base, {
        title, subtitle, rows: mr,
        claimTotal: mr.reduce((s, r) => s + (r.total || 0), 0),
        paidTotal: mr.reduce((s, r) => s + (r.paid || 0), 0),
        footnotes,
        agreeNote: result.agreed ? '（配当の順位及び額は配当期日における全債権者の合意による）' : '',
        attach: [result.unitTable ? '各物件の配当額等は別紙案分計算結果一覧表のとおり' : '', result.publicGroup ? (result.publicGroup.by26 ? '公債権グループの配当額等は別紙公債権用配当表のとおり' : '公債権の配当額等は別紙公債権用配当表のとおり') : ''].filter(Boolean).join('、'),
      });
    };
    const sheets = [];
    const withStarts = (sh, i) => Object.assign(sh, { pageStarts: (result.pageStarts || {})[i] || [] });
    if (result.dual) {
      sheets.push(withStarts(mk('配当表', '（甲表）仮差押債権者が本案の訴訟で勝訴した場合', result.dual.kouRows), 0));
      sheets.push(withStarts(mk('配当表', '（乙表）仮差押債権者が本案の訴訟で敗訴し、又は仮差押えが効力を失った場合', result.dual.otsuRows), 1));
    } else {
      sheets.push(withStarts(mk(type, result.caption || '', result.rows), 0));
    }
    // 交付と供託の内訳（供託があるとき）
    let delivery = null;
    const all = result.allRows || result.rows;
    if ((result.deposits && result.deposits.length) || result.offset || all.some((r) => r.redirect)) {
      const rows = [];
      for (const r of all.filter((x) => x.paid > 0 || x.payNow > 0)) {
        const red = r.redirect ? r.redirect.amount : 0;
        const now = result.dual ? (r.payNow || 0) : (r.paid - (r.held || 0) - (r.offset || 0) - red);
        rows.push({ code: r.code, payee: r.payee, label: r.label, now, offset: r.offset || 0, held: r.held || 0, reason: r.held ? (HT.HOLD_LABEL[r.holdReason] || '') : '' });
        if (red) rows.push({ code: '', payee: `${r.redirect.to}（${r.code}の被担保債権の差押債権者）`, label: '', now: red, offset: 0, held: 0, reason: '' });
      }
      delivery = { rows, deposits: result.deposits, offset: result.offset, dual: result.dual ? { payNow: result.dual.payNow, dep2: result.dual.dep2, dep6: result.dual.dep6 } : null };
    }
    return Object.assign({}, base, { type, sheets, delivery, unitTable: result.unitTable, publicGroup: result.publicGroup, costStatements: result.costStatements || [] });
  };

  const stack = (arr) => `<td class="ht-n ht-stack">${arr.map((v, i) => `<div>${v == null || (!Number(v) && i < 3) ? '&nbsp;' : yen(v)}</div>`).join('')}</td>`;
  const spaced = (s) => s.split('').map(esc).join('　');

  function sheetHTML(m, s, idx) {
    const f = m.fund;
    const starts = new Set(s.pageStarts || []);
    return `
<div class="ht-block" data-sheet="${idx}">
<table class="ht-sheet">
  <colgroup><col class="c-rank"><col class="c-payee"><col class="c-amt"><col class="c-amt"><col class="c-amt"><col class="c-note"></colgroup>
  <thead>
    <tr>
      <td colspan="2" rowspan="4" class="ht-left"><div>${esc(m.date)}</div><div>${esc(m.court)}</div><div class="ht-signer">${esc(m.signerTitle)}　${esc(m.signer)}</div></td>
      <td colspan="2" class="ht-cases">${m.caseNos.map((c) => `<div>${esc(c)}</div>`).join('')}</td>
      <td class="ht-flabel">${esc(m.fundRows[0][0])}</td><td class="ht-fval">${yen(m.fundRows[0][1])}</td>
    </tr>
    <tr><td colspan="2" class="ht-prop">${br(m.property)}</td><td class="ht-flabel">${esc(m.fundRows[1][0])}</td><td class="ht-fval">${yen(m.fundRows[1][1])}</td></tr>
    <tr><td colspan="2" rowspan="2" class="ht-title">${spaced(s.title)}${s.subtitle ? `<div class="ht-subtitle">${esc(s.subtitle)}</div>` : ''}${s.agreeNote ? `<div class="ht-subtitle">${esc(s.agreeNote)}</div>` : ''}${s.attach ? `<div class="ht-subtitle">（${esc(s.attach)}）</div>` : ''}</td>
      <td class="ht-flabel">${esc(m.fundRows[2][0])}</td><td class="ht-fval">${yen(m.fundRows[2][1])}</td></tr>
    <tr><td class="ht-flabel">${esc(m.fundRows[3][0])}</td><td class="ht-fval">${yen(m.fundRows[3][1])}</td></tr>
    <tr class="ht-colhead">
      <th class="ht-c">順位</th>
      <th><div class="ht-uline">債　権　者</div><div>債権の種類</div></th>
      <th class="ht-stack"><div>費　　用（円）</div><div>利　　息（円）</div><div>損 害 金（円）</div><div>元　　本（円）</div></th>
      <th class="ht-bottom">合　計（円）</th>
      <th class="ht-bottom">配当実施額等（円）</th>
      <th class="ht-c ht-bottom">備　　　考</th>
    </tr>
  </thead>
  <tbody>
    ${s.rows.map((r, i) => `
    <tr class="ht-rec${starts.has(i) ? ' ht-pagestart' : ''}">
      <td class="ht-c">${esc(r.rank)}</td>
      <td class="ht-who"><div class="ht-uline">${esc(r.payee)}</div><div>${br(r.label)}</div><div class="ht-code">${esc(r.code)}</div></td>
      ${stack(r.stack)}
      <td class="ht-n ht-bottom">${r.omitText ? `<span class="ht-small">${esc(r.omitText)}</span>` : yen(r.total)}</td>
      <td class="ht-n ht-bottom">${r.offset ? `<div class="ht-small">うち差引 ${yen(r.offset)}</div>` : ''}${yen(r.paid)}</td>
      <td class="ht-note">${br(r.note)}</td>
    </tr>`).join('')}
    <tr class="ht-total">
      <td></td><td class="ht-c">合　　　　計</td><td></td>
      <td class="ht-n"></td><td class="ht-n">${yen(s.paidTotal)}</td><td></td>
    </tr>
  </tbody>
</table>
${s.footnotes.map((n) => `<p class="ht-foot">${esc(n)}</p>`).join('')}
</div>`;
  }

  function deliveryHTML(m) {
    const d = m.delivery;
    return `
<div class="ht-block ht-newpage">
<h3 class="ht-sub-title">配当金の交付と供託の内訳</h3>
<table class="ht-sheet ht-dl">
  <colgroup><col class="dl-code"><col class="dl-who"><col class="dl-amt">${d.offset ? '<col class="dl-amt">' : ''}<col class="dl-amt"><col class="dl-note"></colgroup>
  <thead><tr class="ht-colhead"><th>記号</th><th>債権者・債権の種類</th><th>交付する額（円）</th>${d.offset ? '<th>差引額（円）</th>' : ''}<th>供託する額（円）</th><th>供託の事由</th></tr></thead>
  <tbody>
    ${d.rows.map((r) => `<tr><td class="ht-c">${esc(r.code)}</td><td>${esc(r.payee)}<div class="ht-small">${br(r.label)}</div></td><td class="ht-n">${yen(r.now)}</td>${d.offset ? `<td class="ht-n">${r.offset ? yen(r.offset) : ''}</td>` : ''}<td class="ht-n">${r.held ? yen(r.held) : ''}</td><td class="ht-small">${esc(r.reason)}</td></tr>`).join('')}
    ${d.dual && d.dual.dep6 ? `<tr><td></td><td>仮差押えの本案の結果により配当額が変動する部分</td><td></td><td class="ht-n">${yen(d.dual.dep6)}</td><td class="ht-small">${esc(HT.HOLD_LABEL.dual)}</td></tr>` : ''}
    <tr class="ht-total"><td></td><td class="ht-c">合　　計</td><td class="ht-n">${yen(d.rows.reduce((s, r) => s + r.now, 0))}</td>${d.offset ? `<td class="ht-n">${yen(d.offset.offsetTotal)}</td>` : ''}<td class="ht-n">${yen(d.rows.reduce((s, r) => s + r.held, 0) + (d.dual ? d.dual.dep6 : 0))}</td><td></td></tr>
  </tbody>
</table>
${d.offset ? `<p class="ht-foot">差引納付（民執法78条4項）：代金 ${yen(m.fund.price)}円 ＝ 買受申出保証金 ${yen(d.offset.guarantee)}円 ＋ 配当期日に納付する額 ${yen(d.offset.pay)}円 ＋ 差引額 ${yen(d.offset.offsetTotal)}円</p>` : ''}
<p class="ht-foot">（注）この表は計算の内訳であり、配当表の一部ではない。</p>
</div>`;
  }

  function unitTableHTML(m) {
    const t = m.unitTable;
    const us = t.units;
    return `
<div class="ht-block ht-newpage">
<h3 class="ht-sub-title">案分計算結果一覧表</h3>
<p class="ht-small">${esc(m.caseNos.join('　'))}</p>
<table class="ht-sheet ht-ut">
  <thead>
    <tr class="ht-colhead"><th>項　　目</th>${us.map((u) => `<th>${esc(u.name)}${u.owner ? `<div class="ht-small">${esc(u.owner)}${u.share ? `（持分${esc(u.share)}）` : ''}</div>` : ''}</th>`).join('')}<th>合　　計</th></tr>
  </thead>
  <tbody>
    ${us.some((u) => u.basePrice) ? `<tr><td>売却基準価額（内訳価額）</td>${us.map((u) => `<td class="ht-n">${u.basePrice ? yen(u.basePrice) : ''}</td>`).join('')}<td class="ht-n">${yen(us.reduce((s, u) => s + u.basePrice, 0))}</td></tr>` : ''}
    <tr><td>売却代金</td>${us.map((u) => `<td class="ht-n">${yen(u.price)}</td>`).join('')}<td class="ht-n">${yen(us.reduce((s, u) => s + u.price, 0))}</td></tr>
    ${t.rows.map((r) => `<tr><td>${esc(r.payee)}　${esc(r.code)}</td>${us.map((u) => `<td class="ht-n">${r.byUnit && r.byUnit[u.id] != null ? yen(r.byUnit[u.id]) : '<span class="ht-dash">―</span>'}</td>`).join('')}<td class="ht-n">${yen(r.total)}</td></tr>`).join('')}
    <tr class="ht-total"><td>配当額等合計</td>${us.map((u) => `<td class="ht-n">${yen(t.rows.reduce((s, r) => s + ((r.byUnit || {})[u.id] || 0), 0))}</td>`).join('')}<td class="ht-n">${yen(t.rows.reduce((s, r) => s + r.total, 0))}</td></tr>
  </tbody>
</table>
<p class="ht-foot">（注）―は、その物件に権利を有しないことを示す。共通の手続費用は各物件の売却代金に応じて割り付けた。</p>
</div>`;
  }

  function publicGroupHTML(m) {
    const p = m.publicGroup;
    return `
<div class="ht-block ht-newpage">
<h3 class="ht-sub-title">公債権用配当表</h3>
<p class="ht-small">${esc(m.caseNos.join('　'))}　　公債権の配当財団　${yen(p.pool)}円</p>
<table class="ht-sheet">
  <colgroup><col class="c-payee"><col class="c-amt"><col class="c-amt"><col class="c-amt"><col class="c-note"></colgroup>
  <thead><tr class="ht-colhead"><th><div class="ht-uline">債　権　者</div><div>法定納期限等／公租・公課</div></th>
    <th class="ht-stack"><div>費　　用（円）</div><div>加算税等（円）</div><div>延滞税等（円）</div><div>本　　税（円）</div></th><th class="ht-bottom">合　計（円）</th><th class="ht-bottom">配当実施額等（円）</th><th class="ht-bottom">備　　考</th></tr></thead>
  <tbody>
    ${p.rows.map((r) => `<tr><td class="ht-who"><div class="ht-uline">${esc(r.payee)}</div><div>${esc(r.label)}</div><div>${esc(r.kindLabel)}</div></td>${stack([r.cost, r.interest, r.damages, r.principal])}<td class="ht-n ht-bottom">${yen(r.total)}</td><td class="ht-n ht-bottom">${yen(r.paid)}</td><td class="ht-note">${br(r.note)}</td></tr>`).join('')}
    <tr class="ht-total"><td class="ht-c">合　　計</td><td></td><td></td><td class="ht-n">${yen(p.rows.reduce((s, r) => s + r.paid, 0))}</td><td></td></tr>
  </tbody>
</table>
${p.note ? `<p class="ht-foot">${esc(p.note)}</p>` : ''}
</div>`;
  }

  // 手続費用計算書（書式90。番号・項目・金額・備考）
  HT.COST_STATEMENT_MIN_ROWS = 14;
  HT.renderCostStatementHTML = function (m, cs) {
    const rows = cs.items.slice();
    while (rows.length < HT.COST_STATEMENT_MIN_ROWS) rows.push(null);
    return `
<div class="ht-block ht-newpage ht-cost">
<div class="ht-cost-head"><h3 class="ht-cost-title">手続費用計算書</h3>
  <div class="ht-cost-meta"><div>事件番号：${esc(m.caseNos.join('　'))}</div><div>債　権　者：${esc(cs.payee)}</div></div></div>
<table class="ht-sheet ht-cs">
  <colgroup><col class="cs-no"><col class="cs-item"><col class="cs-amt"><col class="cs-note"></colgroup>
  <thead><tr class="ht-colhead ht-cshead"><th class="ht-c">番号</th><th class="ht-c">項　　　　目</th><th class="ht-c">金　額（円）</th><th class="ht-c">備　　　　考</th></tr></thead>
  <tbody>
    ${rows.map((it, i) => `<tr class="ht-csrow"><td class="ht-c">${it ? i + 1 : ''}</td><td>${it ? esc(it.label) : ''}</td><td class="ht-n">${it ? yen(it.amount) : ''}</td><td>${it ? esc(it.note) : ''}</td></tr>`).join('')}
    <tr class="ht-total"><td></td><td class="ht-c">合　　　　計</td><td class="ht-n">${yen(cs.amount)}</td><td></td></tr>
  </tbody>
</table>
</div>`;
  };

  HT.renderTableHTML = function (result) {
    const m = HT.tableModel(result);
    let html = m.sheets.map((s, i) => (i ? sheetHTML(m, s, i).replace('class="ht-block"', 'class="ht-block ht-newpage"') : sheetHTML(m, s, i))).join('');
    if (m.unitTable) html += unitTableHTML(m);
    if (m.publicGroup) html += publicGroupHTML(m);
    if (m.delivery) html += deliveryHTML(m);
    for (const cs of m.costStatements) html += HT.renderCostStatementHTML(m, cs);
    return html;
  };
})(typeof window !== 'undefined' ? window : globalThis);
