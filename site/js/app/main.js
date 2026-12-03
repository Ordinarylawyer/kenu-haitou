// 不動産執行 配当計算 ― 画面
(function () {
  'use strict';
  const HT = window.HT;
  const esc = HT.esc;
  const $ = (s, el = document) => el.querySelector(s);
  const REPO = 'https://github.com/Ordinarylawyer/kenu-haitou';

  // ---------------------------------------------------------------
  // 状態
  // ---------------------------------------------------------------
  let seq = 0;
  const newId = (p) => `${p}${Date.now().toString(36)}${(seq++).toString(36)}`;
  const blankUnit = (i) => ({ id: newId('u'), name: `物件${i + 1}`, owner: '', share: '', basePrice: '', price: '', sold: false });
  const blankCost = () => ({ payee: '', label: '手続費用', amount: '', units: [], items: [], note: '', offsetBuyer: false });
  const blankClaim = (kind) => ({
    id: newId('c'), creditor: '', creditorNote: '', kind: kind || 'SEC', secType: 'MTG', basis: '', label: '',
    registeredOn: '', receiptNo: '', rankNo: '', rankChangedOn: '', mainRegisteredOn: '', provisional: false, priorOwner: false,
    maxAmount: '', increaseFrom: '', increaseOn: '', requestCap: '', units: [], unitReg: {}, jointSince: '', debtorName: '',
    notifiedOn: '', rootKari: false, withMortgage: false, sppType: 'preserve', budget: '', increaseValue: '', offsetBuyer: false, priorPaid: '', debtorParts: [], reimb: '', partialExec: false, priorTwoYearPaid: '', regAmount: '', subrogatedOn: '', subrogatedAmount: '', reimbRate: '', reimbCap: '',
    art22: false, art22Mortgage: '', art24: false, noticeOn: '', transferRegOn: '', origLegalDue: '',
    claimSeizure: { kind: '', creditor: '', amount: '', collectable: false },
    legalDue: '', legalDueTo: '', demandAt: '', seized: false, seizureOn: '', secured: false, securedOn: '', obligor: '', seizedBeforeBankruptcy: false,
    gppClass: 2, condoLien: false, proven: false, hasTitle: false, gppRegisteredOn: '', demandOn: '', filedOn: '',
    lienAsserted: false, statutory: false, agreedOn: '', installments: [],
    merits: false, prvLost: false, unmaturedDue: '',
    cost: '', interest: '', damages: '', principal: '', beyond2y: '', calcs: [],
    hold: '', noStatement: false, zeroFiled: false, note: '', link: null,
  });
  const blankState = () => ({
    version: 1,
    meta: { procedure: 'security', caseNos: '', propertyLabel: '', date: '', cutoff: '', seizureRegOn: '', court: '', signer: '', debtor: '', owner: '', ownerBankrupt: false, periodFrom: '', periodTo: '', courtDistribution: false },
    rent: { income: '', allotment: '', taxes: '', fee: '', expenses: '' },
    fund: { price: '', guarantee: '', forfeit: '', offset: { enabled: false, guaranteeAmount: '' } },
    agreement: { enabled: false, amounts: {} },
    additional: { date: '', decisions: {}, view: false },
    useUnits: false,
    units: [],
    costs: [blankCost()],
    claims: [],
    distributees: [],
    settings: Object.assign({}, HT.DEFAULT_SETTINGS),
  });
  let state = blankState();
  let example = null;
  let lastResult = null;
  const printOpts = { pageNo: true, start: 1, heading: true };
  let printPanel = false;
  const open = new Set(); // 開いている「詳しく」

  function adoptInput(s) {
    const b = blankState();
    state = Object.assign(b, JSON.parse(JSON.stringify(s)));
    state.meta = Object.assign(blankState().meta, s.meta || {});
    state.fund = Object.assign(blankState().fund, s.fund || {});
    state.fund.offset = Object.assign({ enabled: false, guaranteeAmount: '' }, (s.fund || {}).offset || {});
    state.agreement = Object.assign({ enabled: false, amounts: {} }, s.agreement || {});
    state.rent = Object.assign(blankState().rent, s.rent || {});
    state.agreement.amounts = Object.assign({}, state.agreement.amounts || {});
    state.additional = Object.assign({ date: '', decisions: {}, view: false }, s.additional || {});
    state.additional.decisions = Object.assign({}, state.additional.decisions || {});
    state.settings = Object.assign({}, HT.DEFAULT_SETTINGS, s.settings || {});
    state.units = (state.units || []).map((u, i) => Object.assign(blankUnit(i), u));
    if (state.units.length && s.useUnits == null) state.useUnits = true;
    state.costs = (state.costs || []).map((c) => Object.assign(blankCost(), c));
    state.claims = (state.claims || []).map((c) => Object.assign(blankClaim(c.kind), c, { unitReg: Object.assign({}, c.unitReg || {}), claimSeizure: Object.assign(blankClaim(c.kind).claimSeizure, c.claimSeizure || {}) }));
    state.distributees = state.distributees || [];
    safeIds();
    openFilled();
  }
  // 読み込んだ JSON の債権者・物件の id は、画面の属性や入力欄の名前に使うので、英数字・_・- だけの重ならない値に限る。
  // そうでない id は新しい id に置き換え、その id を指している箇所（結び付け先・徴収の対象・物件・合意額・追加配当）も置き換える
  const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/;
  function safeIds() {
    const remap = (list, prefix) => {
      const map = new Map();
      const seen = new Set();
      for (const x of list) {
        const id = String(x.id == null ? '' : x.id);
        if (!SAFE_ID.test(id) || seen.has(id)) { const n = newId(prefix); map.set(id, n); x.id = n; }
        seen.add(x.id);
      }
      return map;
    };
    const cm = remap(state.claims, 'c');
    const um = remap(state.units, 'u');
    if (!cm.size && !um.size) return;
    const cid = (v) => (cm.has(String(v)) ? cm.get(String(v)) : v);
    const uid = (v) => (um.has(String(v)) ? um.get(String(v)) : v);
    // 配当表の行の id は債権者の id か、それに「#ex」などを付けたもの
    const rowId = (k) => { const [h, ...t] = String(k).split('#'); return cm.has(h) ? [cm.get(h), ...t].join('#') : k; };
    const rekey = (o, f) => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [f(k), v]));
    for (const c of state.claims) {
      if (c.link && c.link.to != null) c.link.to = cid(c.link.to);
      if (c.art22Mortgage) c.art22Mortgage = cid(c.art22Mortgage);
      if (Array.isArray(c.units)) c.units = c.units.map(uid);
      c.unitReg = rekey(c.unitReg, uid);
    }
    for (const c of state.costs) if (Array.isArray(c.units)) c.units = c.units.map(uid);
    state.agreement.amounts = rekey(state.agreement.amounts, rowId);
    state.additional.decisions = rekey(state.additional.decisions, rowId);
    for (const d of Object.values(state.additional.decisions)) if (d && d.plaintiff) d.plaintiff = rowId(d.plaintiff);
  }
  // 折りたたみ欄の中に入力があるか（設例・JSON を読み込んだときに開いておく。見出しに「（入力あり）」と付ける）
  const filled = (v) => v != null && v !== '' && v !== false && v !== 0 && v !== '0';
  const secHas = (c) => ['rankNo', 'rankChangedOn', 'increaseFrom', 'increaseOn', 'priorOwner', 'priorPaid', 'priorTwoYearPaid', 'jointSince', 'debtorName'].some((k) => filled(c[k]))
    || !!(c.link && c.link.mode) || Object.values(c.unitReg || {}).some((r) => r && Object.values(r).some(filled));
  const etcHas = (c) => ['hold', 'noStatement', 'zeroFiled', 'creditorNote', 'label', 'note'].some((k) => filled(c[k])) || !!(c.claimSeizure && c.claimSeizure.kind);
  const calcHas = (c) => (c.calcs || []).length > 0 || filled(c.beyond2y);
  function openFilled() {
    open.clear();
    state.claims.forEach((c) => {
      if (secHas(c)) open.add(`sec${c.id}`);
      if (etcHas(c)) open.add(`etc${c.id}`);
      if (calcHas(c)) open.add(`calc${c.id}`);
    });
    state.costs.forEach((c, i) => { if ((c.items || []).length) open.add(`cost${i}`); });
  }

  function getPath(path) { return path.split('.').reduce((o, k) => (o == null ? o : o[k]), state); }
  function setPath(path, v) {
    const ks = path.split('.');
    const last = ks.pop();
    let o = state;
    for (const k of ks) { if (o[k] == null) o[k] = {}; o = o[k]; }
    o[last] = v;
  }

  // ---------------------------------------------------------------
  // 入力欄の部品
  // ---------------------------------------------------------------
  const val = (p) => { const v = getPath(p); return v == null ? '' : v; };
  const inp = (p, label, cls = '', type = 'text', extra = '') =>
    `<label class="field ${cls}"><span class="label">${label}</span><input class="in${type === 'num' ? ' num' : ''}" ${type === 'num' ? 'inputmode="numeric"' : `type="${type}"`} data-bind="${esc(p)}" value="${esc(val(p))}" ${extra}></label>`;
  const date = (p, label, cls = '') => inp(p, label, cls, 'date');
  const num = (p, label, cls = '') => inp(p, label, cls, 'num');
  const chk = (p, label, rerender = false) => `<label class="chk"><input type="checkbox" data-bind="${esc(p)}" ${getPath(p) ? 'checked' : ''} ${rerender ? 'data-rerender="1"' : ''}> ${label}</label>`;
  const sel = (p, label, opts, rerender = false, cls = '') =>
    `<label class="field ${cls}"><span class="label">${label}</span><select class="in" data-bind="${esc(p)}" ${rerender ? 'data-rerender="1"' : ''}>${
      opts.map(([v, t]) => `<option value="${esc(v)}" ${String(val(p)) === String(v) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
  const hint = (t) => `<p class="hint span-all">${t}</p>`;

  const KIND_OPTS = [
    ['SEC', '担保権（抵当権・根抵当権・質権・仮登記担保等）'], ['TAX', '租税（交付要求）'], ['PUB', '公課（交付要求）'],
    ['GPP', '一般の先取特権（管理費・雇用関係等）'], ['SUP', '子の監護の費用（養育費・婚姻費用）'], ['GEN', '一般債権（差押債権者・配当要求）'],
    ['PRV', '仮差押え'], ['SPP', '不動産保存・工事の先取特権（登記あり）'], ['TPE', '第三取得者の必要費・有益費（民法391条）'],
  ];
  const SEC_OPTS = [['MTG', '抵当権'], ['RMTG', '根抵当権'], ['PLG', '不動産質権'], ['KARI', '仮登記担保権（所有権移転の仮登記）'], ['SALE', '不動産売買の先取特権']];
  const LINK_OPTS = [['', '（結び付けない）'], ['sub', '転抵当・抵当権の質入れ・抵当権の譲渡（元の担保権者の取り分から先に受ける）'], ['subShare', '抵当権の放棄（元の担保権者の取り分を按分）'],
    ['share', '準共有・一部譲渡（同順位で按分）'], ['shareFirst', '準共有で先に受ける定め（民法398条の14第1項ただし書）'], ['after', '一部代位弁済・代位（元の担保権者に劣後）'], ['rankTransfer', '抵当権の順位の譲渡'], ['rankWaive', '抵当権の順位の放棄']];
  const HOLD_OPTS = [['', 'なし'], ['cond', '停止条件付・不確定期限付（91条1項1号）'], ['stay', '執行停止の文書（同項3号）'], ['ban', '担保権の実行を一時禁止する裁判（同項4号）'], ['objection', '配当異議の訴え（同項7号）']];
  const PROC_OPTS = [['security', '担保不動産競売（ケ）'], ['compulsory', '強制競売（ヌ）'], ['formal', '形式的競売（共有物分割・換価のための競売等）（ケ）'], ['rentSecurity', '担保不動産収益執行（ケ）'], ['rentCompulsory', '強制管理（ヌ）']];
  const isRent = () => HT.isRent(state.meta.procedure);
  const int0 = (v) => HT.int(v);

  // ---------------------------------------------------------------
  // テンプレート・設例
  // ---------------------------------------------------------------
  const TEMPLATES = [
    ['mtg', '担保不動産競売：抵当権・根抵当権', () => { state.meta.procedure = 'security'; state.claims = [Object.assign(blankClaim('SEC'), { basis: 'applicant' }), Object.assign(blankClaim('SEC'), { secType: 'RMTG' })]; }],
    ['tax', '担保不動産競売：抵当権＋租税・公課の交付要求', () => { state.meta.procedure = 'security'; state.claims = [Object.assign(blankClaim('SEC'), { basis: 'applicant' }), blankClaim('TAX'), blankClaim('PUB')]; }],
    ['ce', '強制競売：差押債権者＋配当要求＋抵当権', () => { state.meta.procedure = 'compulsory'; state.claims = [blankClaim('SEC'), Object.assign(blankClaim('GEN'), { basis: 'applicant' }), Object.assign(blankClaim('GEN'), { basis: 'demand' })]; }],
    ['sup', '強制競売：管理費・養育費の先取特権＋一般債権', () => { state.meta.procedure = 'compulsory'; state.claims = [blankClaim('SEC'), Object.assign(blankClaim('GPP'), { gppClass: 1, condoLien: true, proven: true, basis: 'demand' }), Object.assign(blankClaim('SUP'), { lienAsserted: true, hasTitle: true, basis: 'demand' }), Object.assign(blankClaim('GEN'), { basis: 'applicant' })]; }],
    ['joint', '共同抵当（物件2つ）', () => { state.meta.procedure = 'security'; state.useUnits = true; state.units = [blankUnit(0), blankUnit(1)]; const a = Object.assign(blankClaim('SEC'), { basis: 'applicant' }); a.units = state.units.map((u) => u.id); state.claims = [a, Object.assign(blankClaim('SEC'), { units: [state.units[0].id] }), Object.assign(blankClaim('SEC'), { units: [state.units[1].id] })]; }],
    ['ijihaitou', '異時配当：先に配当を終えた物件がある共同抵当（代位の限度額を計算）', () => { state.meta.procedure = 'security'; state.useUnits = true; state.units = [Object.assign(blankUnit(0), { name: '先に配当を終えた物件', sold: true }), Object.assign(blankUnit(1), { name: '今回の物件' })]; const a = Object.assign(blankClaim('SEC'), { basis: 'applicant', creditor: '', priorPaid: '' }); a.units = state.units.map((u) => u.id); const b = Object.assign(blankClaim('SEC'), { units: [state.units[0].id] }); b.link = { mode: 'after', to: a.id, on: '', limit: '', what: '代位（民法392条2項後段）', limitAuto: true }; state.claims = [a, b, Object.assign(blankClaim('SEC'), { units: [state.units[1].id] })]; open.add(`sec${a.id}`); open.add(`sec${b.id}`); }],
    ['rent', '担保不動産収益執行：申立債権者＋申立てをした担保権者＋交付要求', () => { state.meta.procedure = 'rentSecurity'; state.useUnits = false; state.claims = [Object.assign(blankClaim('SEC'), { basis: 'applicant' }), Object.assign(blankClaim('SEC'), { basis: 'rentApplicant' }), blankClaim('TAX')]; }],
    ['formal', '形式的競売（共有物分割）：持分ごと', () => { state.meta.procedure = 'formal'; state.useUnits = true; state.units = [Object.assign(blankUnit(0), { name: '持分1', share: '1/2' }), Object.assign(blankUnit(1), { name: '持分2', share: '1/2' })]; state.claims = []; }],
  ];
  const RONTEN_SECTIONS = {
    1: '第1-手続の種類と書面', 2: '第2-配当を受けるべき債権者', 3: '第3-形式的競売', 4: '第4-順位', 5: '第5-債権額',
    6: '第6-複数の物件共同抵当と物上保証', 7: '第7-担保権の処分代位と供託', 8: '第8-一般の先取特権と子の監護の費用', 11: '第11-担保不動産収益執行強制管理',
  };
  // 設例の計算過程（docs/設例の計算過程.md・.pdf）。設例ごとの見出しには <a id="ex1"> などの目印がある
  const SETSUREI_MD = `${REPO}/blob/main/docs/${encodeURIComponent('設例の計算過程.md')}`;
  const SETSUREI_PDF = `${REPO}/blob/main/docs/${encodeURIComponent('設例の計算過程.pdf')}`;
  const processLink = (id, text) => `<a href="${SETSUREI_MD}#${encodeURIComponent(id)}" target="_blank" rel="noopener noreferrer">${esc(text || '計算の過程')}</a>`;
  const rontenLink = (r) => `<a href="${REPO}/blob/main/docs/%E8%AB%96%E7%82%B9%E6%95%B4%E7%90%86.md#${encodeURIComponent(RONTEN_SECTIONS[r.split('-')[0]] || '')}" target="_blank" rel="noopener noreferrer">${esc(r)}</a>`;
  let tplOpen = true;
  function renderTemplate() {
    if (!tplOpen) return '';
    return `<section class="card tpl"><div class="row between"><h2>テンプレート・設例</h2><button class="btn small" data-act="closeTpl">閉じる</button></div>
      <p class="hint">典型的な形の入力欄を用意します（今の入力は消えます）。</p>
      <div class="tpl-list">${TEMPLATES.map(([id, t]) => `<button class="btn small" data-act="tpl" data-id="${id}">${esc(t)}</button>`).join('')}</div>
      <details ${example ? 'open' : ''}><summary>設例から選ぶ（${HT.EXAMPLES.length}件。テストで結果を確かめている。複数の論点にわたる設例は、関係する分類のそれぞれに重ねて載せている）</summary>
      <p class="hint">各設例の計算の順序・考え方と結果は「<a href="${SETSUREI_MD}" target="_blank" rel="noopener noreferrer">設例の計算過程</a>」（<a href="${SETSUREI_PDF}" target="_blank" rel="noopener noreferrer">PDF 版</a>）にまとめています。各設例の「計算の過程」から、その設例の説明に飛べます。</p>
      ${(HT.EXAMPLE_GROUPS || [['設例', HT.EXAMPLES.map((e) => e.id)]]).map(([g, ids]) => { const list = ids.map((id) => HT.EXAMPLES.find((e) => e.id === id)).filter(Boolean); return `<details class="ex-group" ${example && ids.includes(example.id) ? 'open' : ''}><summary>${esc(g)}（${list.length}件）</summary>
      <ul class="ex-list">${list.map((e) => `<li><button class="link" data-act="ex" data-id="${e.id}">${esc(e.title)}</button>　<span class="hint">${esc(e.note || '')}</span>　${(e.ronten || []).map(rontenLink).join(' ')}　${processLink(e.id)}</li>`).join('')}</ul></details>`; }).join('')}</details>
    </section>`;
  }

  // ---------------------------------------------------------------
  // 入力画面
  // ---------------------------------------------------------------
  const unitsOn = () => state.useUnits && state.units.length > 0;
  const unitName = (id) => { const u = state.units.find((x) => x.id === id); return u ? (u.name || u.id) : id; };
  function unitChecks(path, list) {
    if (!unitsOn()) return '';
    return `<div class="field span-all"><span class="label">対象の物件（何も選ばなければすべて）</span><div class="row">${state.units.map((u) => `<label class="chk"><input type="checkbox" data-unit="${esc(path)}" value="${esc(u.id)}" ${(list || []).includes(u.id) ? 'checked' : ''}> ${esc(u.name || u.id)}</label>`).join('')}</div></div>`;
  }

  function renderForm() {
    const m = state.meta;
    const formal = m.procedure === 'formal';
    const rent = isRent();
    let h = renderTemplate();
    if (example) h += `<div class="card ex-banner">設例「${esc(example.title)}」を読み込んでいます。${esc(example.note || '')}　${processLink(example.id, 'この設例の計算の過程を見る')}</div>`;
    h += `<section class="card"><h2>事件</h2><div class="grid">
      ${sel('meta.procedure', '手続の種類', PROC_OPTS, true, 'wide2')}
      <label class="field wide2"><span class="label">事件番号（1行に1件。二重開始の後行事件も）</span><textarea class="in" rows="2" data-bind="meta.caseNos">${esc(m.caseNos)}</textarea></label>
      ${inp('meta.propertyLabel', '物件の表示（例：物件1、2）')}
      ${rent ? `${date('meta.date', '配当協議の日（弁済金交付の日）')}${date('meta.periodFrom', '配当期間の始期')}${date('meta.periodTo', '配当期間の終期（申立て・配当要求・交付要求の締切り）')}${date('meta.seizureRegOn', '最初の差押えの登記日（開始決定）')}` : `${date('meta.date', '配当期日（弁済金交付日）')}${date('meta.cutoff', '配当要求の終期')}${date('meta.seizureRegOn', '最初の差押えの登記日')}`}
      ${inp('meta.court', '裁判所（例：○○地方裁判所第○民事部）', 'wide2')}
      <label class="field"><span class="label">作成者の氏名（<span id="signer-role">${signerRole()}</span>）</span><input class="in" data-bind="meta.signer" value="${esc(m.signer)}"><span class="hint">${rent ? '（管理人）・（裁判所書記官）は自動で切り替わります（配当計算書・弁済金交付計算書は管理人、協議が調わず執行裁判所が配当するときの配当表は裁判所書記官）。' : '（裁判官）・（裁判所書記官）は計算の結果に合わせて自動で切り替わります（配当表は裁判所書記官、売却代金交付計算書・分配金交付計算書は裁判官）。'}</span></label>
      ${formal ? '' : inp('meta.debtor', '債務者')}
      ${inp('meta.owner', formal ? '所有者（共有者は物件・持分の欄に）' : '所有者（剰余金の交付先）')}
      ${formal || rent ? '' : chk('meta.ownerBankrupt', '所有者に破産手続開始決定がある（一般債権等の配当は破産管財人に交付）')}
      ${rent ? `<div class="span-all">${chk('meta.courtDistribution', '配当協議が調わず、執行裁判所が配当する（民執法107条5項・109条。配当表を作る）', true)}</div>` : ''}
    </div></section>`;
    if (rent) {
      const net = HT.rentNet(state.rent);
      h += `<section class="card"><h2>配当等に充てるべき金銭（民執法106条1項）</h2><div class="grid">
        ${num('rent.income', '期間内に収取した収益又はその換価代金（円）', 'wide2')}${num('rent.allotment', '債務者に分与した額（98条1項。円）')}
        ${num('rent.taxes', '不動産に対して課される租税その他の公課（円）')}${num('rent.fee', '管理人の報酬（円）')}${num('rent.expenses', 'その他の必要な費用（円）')}
        <p class="span-all"><strong>配当等に充てるべき金銭：<span id="rent-net">${net.toLocaleString()}</span>円</strong></p>
        ${hint('管理人が期間ごとに執行裁判所に報告する収益・分与額・公課・費用の明細（民事執行規則68条）から入れます。交付要求による租税は、ここではなく債権者の欄に入れます。')}
      </div></section>`;
    }
    if (!rent) h += `<section class="card"><h2>売却代金</h2><div class="grid">
      ${num('fund.price', '代金（円）')}${num('fund.guarantee', '無剰余の場合の保証（円）')}${num('fund.forfeit', '前買受人の保証（円）')}
      ${hint('民執法86条の2第1項。差引納付の額・最高価買受申出人の保全処分の金銭も代金に含めて入れる。')}
      <div class="span-all">${chk('fund.offset.enabled', '買受人である債権者が差引納付の申出をした（民執法78条4項）', true)}</div>
      ${state.fund.offset.enabled ? `${num('fund.offset.guaranteeAmount', '買受申出保証金（円）')}${hint('差引納付をする買受人の手続費用・債権の欄に「差引納付の申出をした買受人」の印を付けてください。代金のうち、他の債権者への配当等に要する額（保証金で足りない分）を配当期日に納付させ、残りを買受人への配当額から差し引きます。')}` : ''}
    </div></section>`;
    // 合意配当
    h += `<section class="card"><h2>合意配当</h2><div class="grid">
      <div class="span-all">${chk('agreement.enabled', rent ? '配当協議で、計算と異なる配当の協議が調った（民執法107条3項、民事執行規則70条3項）' : '配当期日に全債権者の間で配当の順位・額の合意が成立した（民執法85条1項ただし書）', true)}</div>
      ${state.agreement.enabled ? `${hint('合意の額を債権者ごとに入れます（計算による配当額を初めの値にしています）。手続費用は合意の対象にせず、そのまま償還します。合意額の合計が代金から手続費用を除いた額に満たないときは、残りを剰余金とします。物件・持分ごとに計算するとき、二重配当表のとき、弁済金交付のときは使えません。')}<div class="span-all" id="agree-rows"></div>` : ''}
    </div></section>`;
    // 物件
    if (!rent) h += `<section class="card"><div class="row between"><h2>物件・持分</h2>${chk('useUnits', '物件・持分ごとに計算する（共同抵当、所有者・持分の違い、一部の物件だけの権利）', true)}</div>`;
    if (state.useUnits && !rent) {
      h += hint('一括売却の代金は売却基準価額（内訳価額）、持分は持分の割合で割り付けます（民執法86条の2第2項）。分け売りなどで物件ごとの代金が決まっていれば「代金」に入れてください。');
      h += state.units.map((u, i) => `<div class="sub-card"><div class="grid">
        ${inp(`units.${i}.name`, '名称')}${inp(`units.${i}.owner`, '所有者（共有者）')}${inp(`units.${i}.share`, '持分（例：1/2）')}
        ${u.sold ? num(`units.${i}.price`, '先の配当で共同抵当権者以下に回った額（円）', 'wide2') : `${num(`units.${i}.basePrice`, '売却基準価額・内訳価額（円）')}${num(`units.${i}.price`, '代金（個別に決まっていれば）')}`}
        <div class="span-all">${chk(`units.${i}.sold`, '先に売却・配当を終えた物件（異時配当。今回は配当せず、代位の限度額の計算にだけ使う）', true)}</div>
        ${u.sold ? hint('前の配当表から、この物件の代価から手続費用と共同抵当権者に先立つ者への配当を引いた額を入れます。共同抵当権者の欄には「先に配当を終えた物件の配当で受けた額」と今回の残りの債権額を、代位する後順位抵当権者の欄には共同抵当権者への「一部代位・代位」の結び付けと「代位の限度額を計算する」を入れます。') : ''}
        <div class="row"><button class="btn small" data-act="delUnit" data-i="${i}">この物件を消す</button></div></div></div>`).join('');
      h += `<button class="btn small" data-act="addUnit">物件・持分を加える</button>`;
    }
    if (!rent) h += '</section>';
    // 手続費用
    h += `<section class="card"><h2>手続費用（共益費用たる執行費用）</h2>${hint('最優先で償還します。物件ごとの独自費用は対象の物件を選び、共通費用は選ばずに入れます（売却代金で割り付けます）。内訳を入れると手続費用計算書を作ります。')}`;
    h += state.costs.map((c, i) => `<div class="sub-card"><div class="grid">
      ${inp(`costs.${i}.payee`, '償還を受ける者（例：申立債権者 ○○）', 'wide2')}${inp(`costs.${i}.label`, '名目')}${num(`costs.${i}.amount`, '金額（円）')}
      ${inp(`costs.${i}.note`, '備考', 'wide2')}
      ${state.fund.offset.enabled ? chk(`costs.${i}.offsetBuyer`, '差引納付の申出をした買受人') : ''}
      ${unitChecks(`costs.${i}.units`, c.units)}
      </div>
      <details ${open.has(`cost${i}`) ? 'open' : ''} data-open="cost${i}"><summary>内訳（手続費用計算書）${c.items.length ? `：${c.items.length}項目` : ''}</summary>
        ${c.items.map((it, k) => `<div class="calc-line">${inp(`costs.${i}.items.${k}.label`, '項目')}${num(`costs.${i}.items.${k}.amount`, '金額')}${inp(`costs.${i}.items.${k}.note`, '備考')}<button class="btn small" data-act="delItem" data-i="${i}" data-k="${k}">消す</button></div>`).join('')}
        <button class="btn small" data-act="addItem" data-i="${i}">項目を加える</button> <button class="btn small" data-act="stdItems" data-i="${i}">書式の項目を入れる</button>
      </details>
      <div class="row"><button class="btn small" data-act="delCost" data-i="${i}">この費用を消す</button></div></div>`).join('');
    h += `<button class="btn small" data-act="addCost">手続費用を加える</button></section>`;
    // 債権者
    h += `<section class="card"><h2>配当を受けるべき債権者</h2>${hint('民執法87条1項の債権者・交付要求・仮登記担保権の届出をした者。配当を受けられない者（終期後の配当要求など）も入れると、除外の理由を示します。')}`;
    h += state.claims.map((c, i) => renderClaim(c, i)).join('');
    h += `<div class="row">${KIND_OPTS.map(([k, t]) => `<button class="btn small" data-act="addClaim" data-kind="${k}" title="${esc(t)}">＋${esc(t.replace(/（.*$/, ''))}</button>`).join('')}</div></section>`;
    // 形式的競売の分配金の交付先
    if (formal && !unitsOn()) {
      h += `<section class="card"><h2>分配金の交付先（共有者等）</h2>${hint('売却代金から手続費用と配当を差し引いた残りを、持分の割合で分けます。共有物分割で持分ごとに担保権・交付要求があるときは、「物件・持分ごとに計算する」を使ってください。')}`;
      h += state.distributees.map((d, i) => `<div class="calc-line">${inp(`distributees.${i}.name`, '氏名')}${inp(`distributees.${i}.share`, '持分（例：1/2）')}<button class="btn small" data-act="delDist" data-i="${i}">消す</button></div>`).join('');
      h += `<button class="btn small" data-act="addDist">交付先を加える</button></section>`;
    }
    // 設定
    h += `<section class="card"><h2>計算の設定</h2><div class="grid">
      ${sel('settings.remainder', '按分の端数', [['fraction', '小数点以下の大きい者から1円ずつ'], ['order', '記載順に1円ずつ']])}
      ${sel('settings.rankColumn', '順位欄', [['blank', '記載を省略する'], ['number', '番号を振る']])}
      ${chk('settings.twoYearAuto', '担保権の利息・損害金を計算行から最後の2年分に区切る（民法375条）')}
      ${chk('settings.guarantorOrder', '債務者所有物件と物上保証人所有物件の共同抵当は債務者所有物件から先に割り付ける')}
      ${chk('settings.omitUnpaidAmounts', '配当の回らない債権者の債権額の記載を省略する')}
      ${chk('settings.costStatement', '手続費用計算書を付ける（内訳を入れていなければ名目と金額だけの計算書）')}
      ${sel('settings.formalDemand', '形式的競売での配当要求', [['allow', '配当に加える（警告を出す）'], ['exclude', '配当に加えない']])}
      ${chk('settings.unitTable', '物件が二つ以上のときは案分計算結果一覧表を付ける')}
      ${sel('settings.art22Limit', '国税徴収法22条の交付要求', [['demand', '交付要求の額をそのまま交付する（限度額は徴収機関が判断）'], ['statute', '同条2項の限度額（1号の額－2号の額）も計算する']])}
      ${sel('settings.shareBase', '同じ担保権の枠内で按分するとき（準共有・抵当権の放棄・順位の放棄）の按分の基礎', [['limited', '最後の2年分・極度額の範囲の額'], ['full', '各自の債権の全額（枠の取り分は範囲の額で決める）']], false, 'wide2')}
    </div></section>`;
    $('#form').innerHTML = h;
    renderAgreeRows();
  }

  function basisOpts(kind) {
    if (isRent()) {
      const sc = state.meta.procedure === 'rentSecurity';
      if (kind === 'SEC' || kind === 'SPP') return [['applicant', sc ? '申立債権者（担保不動産収益執行）' : '申立債権者（担保不動産収益執行。強制管理と併行）'], ['rentApplicant', '期間の満了までに担保不動産収益執行の申立てをした担保権者'], ['registered', '登記をしているだけ（配当を受けない。民執法107条4項）']];
      if (kind === 'GEN') return [['applicant', '差押債権者（強制管理の申立債権者）'], ['later', '期間の満了までに強制管理の申立てをした差押債権者'], ['demand', '期間の満了までに配当要求をした債権者']];
      if (kind === 'GPP' || kind === 'SUP') return [['demand', '期間の満了までに配当要求（先取特権を証する文書）'], ['applicant', '一般の先取特権の実行（収益執行）の申立債権者'], ['later', '期間の満了までに一般の先取特権の実行（収益執行）を申し立てた債権者']];
      if (kind === 'PRV') return [['rentPrv', '期間の満了までに強制管理の方法による仮差押えの執行の申立てをした'], ['registered', '仮差押えの登記だけ（配当を受けない）']];
      return null;
    }
    if (kind === 'SEC' || kind === 'SPP') return [['registered', '差押えの登記前に登記（民執法87条1項4号）'], ['applicant', '申立債権者（担保権の実行）']];
    if (kind === 'GEN') return [['applicant', '差押債権者（強制競売の申立債権者）'], ['later', '二重開始決定の後行事件の差押債権者'], ['demand', '配当要求債権者']];
    if (kind === 'GPP' || kind === 'SUP') return [['demand', '配当要求（先取特権を証する文書）'], ['applicant', '一般の先取特権の実行の申立債権者'], ['later', '後行事件の差押債権者（一般の先取特権の実行）']];
    if (kind === 'PRV') return [['registered', '差押えの登記前に登記された仮差押え（87条1項3号）'], ['demand', '差押えの登記後の仮差押え（配当要求をした）']];
    return null;
  }

  function renderClaim(c, i) {
    const p = (k) => `claims.${i}.${k}`;
    const kind = c.kind;
    const others = state.claims.filter((x) => x.id !== c.id && x.kind === 'SEC');
    let h = `<div class="sub-card claim" data-claim="${i}"><div class="row between"><strong>${i + 1}. ${esc(c.creditor || '（債権者）')}</strong><span class="hint">${esc(HT.KIND_LABEL[kind] || '')}</span></div><div class="grid">
      ${inp(p('creditor'), '債権者', 'wide2')}${sel(p('kind'), '種別', KIND_OPTS, true, 'wide2')}${state.fund.offset.enabled ? chk(p('offsetBuyer'), '差引納付の申出をした買受人') : ''}`;
    const bo = basisOpts(kind);
    if (bo) {
      if (!c.basis || !bo.some(([v]) => v === c.basis)) c.basis = c.basis === 'rentApplicant' || c.basis === 'rentPrv' ? 'registered' : (bo.some(([v]) => v === 'registered') && c.basis !== 'applicant' ? 'registered' : bo[0][0]);
      h += sel(p('basis'), '配当を受ける資格', bo, true, 'wide2');
    }
    if (kind === 'SEC') {
      h += sel(p('secType'), '担保権の種類', SEC_OPTS, true);
      h += date(p('registeredOn'), c.secType === 'KARI' ? '仮登記の日' : '設定登記（仮登記）の日') + inp(p('receiptNo'), '受付番号');
      if (isRent() && c.basis === 'rentApplicant') h += date(p('filedOn'), '担保不動産収益執行の申立ての日');
      if (c.secType === 'RMTG') {
        h += num(p('maxAmount'), '極度額（円）');
        h += `<details class="span-all" ${open.has(`dp${c.id}`) || (c.debtorParts || []).length ? 'open' : ''} data-open="dp${esc(c.id)}"><summary>債務者が複数（共用根抵当）${(c.debtorParts || []).length ? `：${c.debtorParts.length}人` : ''}</summary>
          ${(c.debtorParts || []).map((d, k) => `<div class="calc-line">${inp(`${p('debtorParts')}.${k}.name`, '債務者')}${num(`${p('debtorParts')}.${k}.amount`, 'この債務者についての被担保債権額（円）')}<button class="btn small" data-act="delPart" data-i="${i}" data-k="${k}">消す</button></div>`).join('')}
          <button class="btn small" data-act="addPart" data-i="${i}">債務者を加える</button>
          <p class="hint">配当額を各債務者についての被担保債権額（連帯保証債権なども全額算入）で案分し、備考に示します。各部分の中では法定充当（民法488条4項・489条）によります（最判平9.1.20民集51巻1号1頁）。</p></details>`;
      }
      if (c.secType === 'KARI') h += date(p('notifiedOn'), '仮登記担保の届出の日（仮登記担保法17条2項）') + chk(p('rootKari'), '根担保仮登記（効力なし）') + chk(p('withMortgage'), '抵当権と併用で被担保債権が同じ（抵当権の欄で配当）');
      else h += chk(p('provisional'), '仮登記のまま（配当額は供託）') + date(p('mainRegisteredOn'), '仮登記に基づく本登記の日');
      h += num(p('requestCap'), '請求限度額（一部請求のとき）');
      h += chk(p('partialExec'), '被担保債権の一部について担保権を実行する旨とその範囲の明示がある（民事執行規則170条1項4号。請求限度額だけを債権額とする）');
      if (c.secType === 'MTG') {
        h += sel(p('reimb'), '求償債権・代位弁済', [['', '（該当しない）'], ['pre', '求償債権を担保する抵当権：事前求償債権'], ['post', '求償債権を担保する抵当権：事後求償債権（代位弁済済み）'], ['future', '求償債権を担保する抵当権：代位弁済前（停止条件付）'], ['transfer', '代位弁済による移転（原債権を行使）']], true, 'wide2');
        if (c.reimb === 'pre' || c.reimb === 'post') h += num(p('regAmount'), '登記された債権額（円）');
        if (c.reimb === 'pre') h += hint('配当時点の原債権の元本・利息・損害金を下の欄に入れます。合計を事前求償債権の元本とし、登記された債権額を限度とします（最後の2年分の制限はかかりません）。');
        if (c.reimb === 'post') h += date(p('subrogatedOn'), '代位弁済の日') + num(p('subrogatedAmount'), '代位弁済額（円）') + inp(p('reimbRate'), '求償債権の損害金の年利（%）', 'narrow') + hint('代位弁済額を元本（登記された債権額を限度）、代位弁済日の翌日から配当期日までの損害金を計算します（民法459条2項・442条2項）。申立て時が事前求償債権の一部請求だったときは、事前求償債権のままなら受けられた額を「請求限度額」に入れます。');
        if (c.reimb === 'future') h += hint('配当時の主債務の残高を元本の欄に入れます。停止条件付債権として配当額を供託します（民執法91条1項1号）。');
        if (c.reimb === 'transfer') h += num(p('reimbCap'), '求償権の範囲の額（求償債権の計算による額。円）') + hint('原債権（元本・利息・損害金）を下の欄に入れ、求償権の範囲の額を超える分は除きます（民法501条2項）。');
      }
      h += `<details class="span-all" ${open.has(`sec${c.id}`) ? 'open' : ''} data-open="sec${esc(c.id)}"><summary>順位変更・増額・譲受前の設定・共同担保・結び付け${secHas(c) ? '（入力あり）' : ''}</summary><div class="grid">
        ${inp(p('rankNo'), '順位番号（順位変更・同順位のとき。小さいほど先）')}${date(p('rankChangedOn'), '順位変更の登記の日')}
        ${num(p('increaseFrom'), c.secType === 'RMTG' ? '増額前の極度額（円）' : '増額前の債権額（円）')}${date(p('increaseOn'), '増額の付記登記の日（国税徴収法18条2項）')}
        ${chk(p('priorOwner'), '現所有者の取得前に設定された担保権（国税徴収法17条）')}
        ${unitsOn() && state.units.some((u) => u.sold) ? num(p('priorPaid'), '先に配当を終えた物件の配当で受けた額（円）') + num(p('priorTwoYearPaid'), 'そのうち最後の2年分として受けた利息・損害金（円）') : ''}
        ${unitsOn() ? `${date(p('jointSince'), '共同担保となった日（たすきがけのとき）')}${inp(p('debtorName'), '被担保債権の債務者（物上保証の判定）')}` : ''}
        ${unitsOn() && (c.units || []).length > 1 ? `<div class="field span-all"><span class="label">物件ごとに登記の日・受付番号・順位番号が違うとき</span>${(c.units || []).map((u) => `<div class="calc-line"><span class="calc-out">${esc(unitName(u))}</span>${date(`claims.${i}.unitReg.${u}.registeredOn`, '登記の日')}${inp(`claims.${i}.unitReg.${u}.receiptNo`, '受付番号')}${inp(`claims.${i}.unitReg.${u}.rankNo`, '順位番号')}</div>`).join('')}</div>` : ''}
        ${sel(`${p('link')}.mode`, '他の担保権との結び付け', LINK_OPTS, true, 'wide2')}
        ${c.link && c.link.mode ? `${sel(`${p('link')}.to`, '結び付け先の担保権', [['', '（選ぶ）'], ...others.map((x) => [x.id, `${state.claims.indexOf(x) + 1}. ${x.creditor || '（債権者）'}`])], false, 'wide2')}${date(`${p('link')}.on`, '付記登記等の日')}${c.link.mode === 'after' ? `${state.units.some((u) => u.sold) ? `${chk(`${p('link')}.limitAuto`, '代位の限度額を計算する（異時配当）', true)}${c.link.limitAuto ? sel(`${p('link')}.role`, '代位する者', [['junior', '後順位抵当権者（民法392条2項後段）'], ['guarantor', '物上保証人（民法499条・501条。最判昭44.7.3）'], ['guarantorJunior', '物上保証人所有の物件の後順位抵当権者（最判昭53.7.4）']], true, 'wide2') : ''}` : ''}${c.link.limitAuto && state.units.some((u) => u.sold) ? '' : num(`${p('link')}.limit`, '代位の限度額（円）')}` : ''}${inp(`${p('link')}.what`, '表示（例：転抵当、一部移転（一部代位弁済））')}` : ''}
      </div></details>`;
    }
    if (kind === 'SPP') {
      h += sel(p('sppType'), '先取特権の種類', [['preserve', '不動産保存の先取特権'], ['work', '不動産工事の先取特権']], true) + date(p('registeredOn'), '登記の日');
      if (isRent() && c.basis === 'rentApplicant') h += date(p('filedOn'), '担保不動産収益執行の申立ての日');
      if (c.sppType === 'work') h += num(p('budget'), '登記した工事費用の予算額（円）') + num(p('increaseValue'), '鑑定人が評価した現存増価額（円）')
        + hint('不動産工事の先取特権は、工事によって生じた不動産の価格の増加が現存する場合に限り、その増価額についてだけ存在し（民法327条2項）、予算額を超える部分には及びません（民法338条1項）。増価額は配当加入の時に鑑定人が評価した額（同条2項）を入れます。');
    }
    if (kind === 'TAX' || kind === 'PUB') {
      h += date(p('legalDue'), '法定納期限等（最も早いもの）') + date(p('legalDueTo'), '法定納期限等（最も遅いもの）') + inp(p('demandAt'), '交付要求の日（同じ日なら時刻も。例 2026-02-01T10:00）')
        + inp(p('obligor'), '滞納者（所有者と違うとき）')
        + chk(p('seized'), '続行決定のある滞納処分の差押え（滞調法10条3項の交付要求）', true) + (c.seized ? date(p('seizureOn'), '滞納処分の差押えの日') : '')
        + chk(p('secured'), 'この不動産に担保を徴した（国税徴収法14条）', true) + (c.secured ? date(p('securedOn'), '担保の設定登記の日') : '')
        + (state.meta.ownerBankrupt ? chk(p('seizedBeforeBankruptcy'), '破産手続開始前に滞納処分に着手（破産法43条）') : '')
        + `<details class="span-all" ${open.has(`tx${c.id}`) || c.art22 || c.art24 ? 'open' : ''} data-open="tx${esc(c.id)}"><summary>前の所有者（譲渡人）の租税（国税徴収法22条・24条）</summary><div class="grid">
          <div class="span-all">${chk(p('art22'), '担保権付財産が譲渡された場合の徴収（国税徴収法22条・地方税法14条の16）：譲渡人の租税を、その法定納期限等の後に登記された抵当権等の配当額から徴収する', true)}</div>
          ${c.art22 ? sel(p('art22Mortgage'), '徴収の対象となる抵当権等', [['', '（選ぶ）'], ...others.map((x) => [x.id, `${state.claims.indexOf(x) + 1}. ${x.creditor || '（債権者）'}`])], false, 'wide2') + hint('徴収することができる額（同条2項）と要件は徴収機関が判断して交付要求をする（同条5項）ので、交付要求額を本税等の欄に入れてください。その額を、選んだ抵当権者等の配当額の範囲で交付します。他の債権者の配当は変わりません。滞納者（譲渡人）を上の欄に入れてください。') : ''}
          <div class="span-all">${chk(p('art24'), '譲渡担保財産からの徴収（国税徴収法24条・地方税法14条の18）：所有者が譲渡担保権者で、譲渡人の租税を徴収する', true)}</div>
          ${c.art24 ? `${date(p('noticeOn'), '譲渡担保権者への告知書を発した日（＝法定納期限等。国税徴収法15条1項6号）')}${date(p('transferRegOn'), '担保の目的でされた移転の登記の日')}${date(p('origLegalDue'), '滞納者の租税の本来の法定納期限等')}${hint('移転の登記が本来の法定納期限等以前なら、24条は使えません（同条8項）。')}` : ''}
        </div></details>`;
    }
    if (kind === 'GPP') {
      h += sel(p('gppClass'), '先取特権の種類（民法306条）', [[1, '共益の費用（区分所有法7条を含む）'], [2, '雇用関係'], [4, '葬式の費用'], [5, '日用品の供給']])
        + chk(p('condoLien'), '区分所有法7条の先取特権（管理費等）') + chk(p('proven'), '先取特権を証する文書を出した（民執法181条1項）') + chk(p('hasTitle'), '債務名義もある')
        + date(p('gppRegisteredOn'), '登記した一般の先取特権の登記日（登記がなければ空欄）');
    }
    if (kind === 'SUP') {
      h += chk(p('lienAsserted'), '先取特権を行使した（先取特権を証する文書による配当要求・実行）') + chk(p('statutory'), '法定養育費（民法766条の3。全額が先取特権）')
        + chk(p('hasTitle'), '債務名義がある（先取特権のない部分を一般債権として受ける）') + date(p('agreedOn'), '養育費等の取決めの日');
    }
    if (kind === 'GEN' || kind === 'GPP' || kind === 'SUP' || kind === 'PRV') {
      if (c.basis === 'demand') h += date(p('demandOn'), '配当要求の日');
      else if (c.basis === 'later') h += date(p('filedOn'), isRent() ? '申立ての日' : '後行事件の申立ての日');
      else if (c.basis === 'rentPrv') h += date(p('filedOn'), '仮差押えの執行の申立ての日') + date(p('registeredOn'), '仮差押えの登記の日');
      else if (kind === 'GEN' || kind === 'PRV') h += date(p('registeredOn'), kind === 'PRV' ? '仮差押えの登記の日' : '差押えの登記の日');
    }
    if (kind === 'PRV') h += (c.basis === 'demand' ? date(p('registeredOn'), '仮差押えの登記の日') : '') + chk(p('merits'), '本案の債務名義を提出した（供託しない）') + chk(p('prvLost'), '本案で敗訴し、又は仮差押えが効力を失った');
    if (kind === 'GEN') h += date(p('unmaturedDue'), '期限未到来の無利息債権の期限（民執法88条2項）');
    h += unitChecks(p('units'), c.units);
    // 金額
    if (kind === 'SUP') {
      h += `<div class="field span-all"><span class="label">各期の定期金（支払期限が既に来たもの。月8万円×子の数まで先取特権）</span>
        ${c.installments.map((it, k) => `<div class="calc-line">${date(`${p('installments')}.${k}.due`, '支払期限')}${num(`${p('installments')}.${k}.amount`, '金額')}${num(`${p('installments')}.${k}.children`, '子の数', 'narrow')}<button class="btn small" data-act="delInst" data-i="${i}" data-k="${k}">消す</button></div>`).join('')}
        <div class="calc-line"><label class="field"><span class="label">毎月の額</span><input class="in num" id="bulk-amt-${i}" inputmode="numeric"></label><label class="field narrow"><span class="label">子の数</span><input class="in num" id="bulk-ch-${i}" inputmode="numeric" value="1"></label>
        <label class="field"><span class="label">最初の月（末日払い）</span><input class="in" type="month" id="bulk-from-${i}"></label><label class="field"><span class="label">最後の月</span><input class="in" type="month" id="bulk-to-${i}"></label>
        <button class="btn small" data-act="bulkInst" data-i="${i}">月ごとに入れる</button> <button class="btn small" data-act="addInst" data-i="${i}">1期を加える</button></div></div>`;
    }
    h += `${num(p('cost'), '費用（円）')}${num(p('interest'), kind === 'TAX' || kind === 'PUB' ? '加算税等（円）' : '利息（円）')}${num(p('damages'), kind === 'TAX' || kind === 'PUB' ? '延滞税等（円）' : '損害金（円）')}${kind === 'SUP' && c.installments.length ? '' : num(p('principal'), kind === 'TAX' || kind === 'PUB' ? '本税（円）' : '元本（円）')}`;
    h += `<details class="span-all" ${open.has(`calc${c.id}`) || c.calcs.length ? 'open' : ''} data-open="calc${esc(c.id)}"><summary>利息・損害金を日割計算する（配当期日まで）${c.calcs.length ? `：${c.calcs.length}行` : filled(c.beyond2y) ? '（入力あり）' : ''}</summary>
      ${c.calcs.map((l, k) => { const r = HT.calcInterest(l.base, l.rate, l.from, l.to || state.meta.date, l.basis); return `<div class="calc-line">
        ${sel(`${p('calcs')}.${k}.target`, '種類', [['damages', '損害金'], ['interest', '利息']])}${num(`${p('calcs')}.${k}.base`, '元本')}${inp(`${p('calcs')}.${k}.rate`, '年利（%）', 'narrow')}
        ${date(`${p('calcs')}.${k}.from`, '起算日')}${date(`${p('calcs')}.${k}.to`, '終期（空欄は配当期日）')}${sel(`${p('calcs')}.${k}.basis`, '計算方法', [['year', '1年ごとは年利・端数だけ日割（年365日の特約なし）'], ['365', '全期間を年365日で日割（特約あり）'], ['actual', '全期間を日割・うるう年は366日']])}
        <span class="calc-out">${r.days}日　${r.amount.toLocaleString()}円</span><button class="btn small" data-act="delCalc" data-i="${i}" data-k="${k}">消す</button></div>`; }).join('')}
      <button class="btn small" data-act="addCalc" data-i="${i}">計算行を加える</button>
      ${kind === 'SEC' && c.secType !== 'RMTG' ? `<p class="hint">計算行の額は上の欄の額に加えます。担保権は配当期日から遡る2年の範囲を超える部分を自動で区切ります（設定）。計算行を使わずに入れた額のうち2年分を超える部分は下の欄に。</p>${num(p('beyond2y'), '最後の2年分を超える利息・損害金（手入力分）')}` : ''}
    </details>`;
    h += `<details class="span-all" ${open.has(`etc${c.id}`) ? 'open' : ''} data-open="etc${esc(c.id)}"><summary>供託・記載の補足${etcHas(c) ? '（入力あり）' : ''}</summary><div class="grid">
      ${sel(p('hold'), '配当額を供託する事由', HOLD_OPTS, false, 'wide2')}
      ${kind === 'SEC' || kind === 'SPP' ? `${sel(`${p('claimSeizure')}.kind`, '被担保債権の差押え・仮差押え', [['', 'なし'], ['seize', '差押え'], ['provisional', '仮差押え'], ['multiple', '差押え・仮差押えの競合']], true, 'wide2')}${c.claimSeizure && c.claimSeizure.kind ? `${inp(`${p('claimSeizure')}.creditor`, '差押債権者等')}${num(`${p('claimSeizure')}.amount`, '差押えの額（円）')}${c.claimSeizure.kind === 'seize' ? chk(`${p('claimSeizure')}.collectable`, '取立権がある（差押命令の送達から1週間を経過）') : ''}${hint('担保権の被担保債権が差し押さえられた場合、配当額はそのまま担保権者の欄に記載し、取立権のある差押債権者には差押えの額まで交付し、それ以外は供託します（民執法155条1項・156条の類推。実務上の取扱い）。')}` : ''}` : ''}
      ${chk(p('noStatement'), '債権届出書・債権計算書の提出がない（登記債権額・極度額を記載）')}${chk(p('zeroFiled'), '債権額0円の届出（配当表に載せない）')}
      ${inp(p('creditorNote'), '債権者欄の補記（例：登記簿上 ○○）', 'wide2')}${inp(p('label'), '債権の種類欄（空欄なら自動）', 'wide2')}${inp(p('note'), '備考に加える文', 'wide2')}
    </div></details>`;
    h += `</div><div class="row"><button class="btn small" data-act="upClaim" data-i="${i}">上へ</button><button class="btn small" data-act="dupClaim" data-i="${i}">複製</button><button class="btn small" data-act="delClaim" data-i="${i}">この債権者を消す</button></div></div>`;
    return h;
  }

  // ---------------------------------------------------------------
  // 計算・結果
  // ---------------------------------------------------------------
  function toInput() {
    const s = JSON.parse(JSON.stringify(state));
    const input = { meta: s.meta, fund: s.fund, costs: s.costs, claims: s.claims, settings: s.settings, distributees: s.distributees };
    if (s.agreement && s.agreement.enabled) input.agreement = s.agreement;
    if (HT.isRent(s.meta.procedure)) { input.rent = s.rent; delete input.units; }
    if (!s.fund.offset || !s.fund.offset.enabled) delete input.fund.offset;
    input.claims.forEach((c) => { if (c.claimSeizure && !c.claimSeizure.kind) delete c.claimSeizure; });
    if (unitsOn() && !HT.isRent(s.meta.procedure)) input.units = s.units;
    else input.claims.forEach((c) => { c.units = []; c.unitReg = {}; }), input.costs.forEach((c) => { c.units = []; });
    input.claims.forEach((c) => { if (c.link && !c.link.mode) c.link = null; });
    return input;
  }
  function signerRole() { try { if (lastResult && lastResult.signerTitle) return lastResult.signerTitle; if (isRent()) return state.meta.courtDistribution ? '裁判所書記官' : '管理人'; return lastResult && lastResult.type !== '配当表' ? '裁判官' : '裁判所書記官'; } catch (e) { return '裁判所書記官'; } }
  function compute() {
    try {
      lastResult = HT.distribute(toInput());
    } catch (e) {
      lastResult = null;
      $('#result').innerHTML = `<p class="err">計算できませんでした：${esc(e.message)}</p>`;
      return;
    }
    const el = document.getElementById('signer-role'); if (el) el.textContent = signerRole();
    const rn = document.getElementById('rent-net'); if (rn) rn.textContent = HT.rentNet(state.rent).toLocaleString();
    renderAgreeRows();
    renderResult();
  }
  let agreeKey = '';
  function renderAgreeRows() {
    const box = document.getElementById('agree-rows');
    if (!box || !lastResult) { agreeKey = ''; return; }
    const rows = lastResult.allRows.filter((r) => r.type === 'claim');
    const key = rows.map((r) => `${r.id}:${r.code}:${r.payee}:${r.total}`).join('|');
    if (key === agreeKey && box.innerHTML) return;
    agreeKey = key;
    const am = state.agreement.amounts;
    for (const r of rows) if (am[r.id] == null || am[r.id] === '') am[r.id] = String(r.paid);
    box.innerHTML = rows.length ? rows.map((r) => `<div class="calc-line"><span class="calc-out">${esc(r.code)} ${esc(r.payee)}（${esc(r.label || '')}　債権額 ${r.total.toLocaleString()}円）</span>${num(`agreement.amounts.${r.id}`, '合意額（円）')}</div>`).join('') : '<p class="hint">債権者がいません。</p>';
  }
  function exampleCheck(r) {
    if (!example) return '';
    const e = example.expect || {};
    const bad = [];
    for (const [id, v] of Object.entries(e.paid || {})) { const row = r.allRows.find((x) => x.id === id); if ((row ? row.paid : 0) !== v) bad.push(id); }
    for (const [n, v] of Object.entries(e.surplus || {})) { const row = r.allRows.find((x) => x.type === 'surplus' && x.payee === n); if (!row || row.paid !== v) bad.push(n); }
    if (e.type && r.type !== e.type) bad.push('書面の種類');
    return bad.length ? `<p class="warn">設例の期待値と違う結果です（${esc(bad.join('、'))}）。入力を書き換えた場合は、この表示は気にしなくて構いません。</p>` : `<p class="ok">設例の期待値（テストで確かめている値）と一致しています。（${processLink(example.id, 'この設例の計算の過程')}）</p>`;
  }
  // 追加配当（民執法92条）
  const heldRowsOf = (r) => (r ? r.allRows.filter((x) => x.type === 'claim' && x.held > 0 && x.holdReason && x.holdReason !== 'claimSeizure') : []);
  function additionalResult() {
    if (!lastResult) return null;
    const dec = {};
    for (const [id, v] of Object.entries(state.additional.decisions || {})) if (v && v.outcome) dec[id] = v;
    try { return HT.additionalDistribution(toInput(), lastResult, dec, { date: state.additional.date }); } catch (e) { return { error: e.message }; }
  }
  // 表示・印刷・Excel に使う結果。配当表が次葉にわたるときは記号を B1、C1…に改めたもの（印刷の設定による）
  let pagedCache = { src: null, key: '', out: null };
  function paged(r) {
    if (!r || !HT.paginateResult) return r;
    const key = JSON.stringify([printOpts.heading]);
    if (pagedCache.src === r && pagedCache.key === key) return pagedCache.out;
    let out = r;
    try { out = HT.paginateResult(r, printOpts); } catch (e) { out = r; }
    pagedCache = { src: r, key, out };
    return out;
  }
  function shownResult() {
    if (state.additional.view) { const a = additionalResult(); if (a && a.result) return paged(a.result); }
    return paged(lastResult);
  }
  function additionalPanel(r) {
    const held = heldRowsOf(r);
    if (!held.length) return '';
    const ad = state.additional;
    const claimRows = r.allRows.filter((x) => x.type === 'claim');
    const body = held.map((x) => {
      const q = (k) => `additional.decisions.${x.id}.${k}`;
      const dc = ad.decisions[x.id] || {};
      const opts = HT.additionalOptions(x);
      return `<div class="sub-card"><strong>${esc(x.code)} ${esc(x.payee)}</strong>　<span class="hint">供託額 ${HT.yen(x.held)}円（${esc(HT.HOLD_SHORT[x.holdReason] || '')}）</span><div class="grid">
        ${sel(q('outcome'), '結果', opts, false, 'wide2')}
        ${dc.outcome === 'reduce' || dc.outcome === 'relative' ? num(q('amount'), dc.outcome === 'relative' ? '判決で認められた被告の債権額（円）' : '変更後の債権額（円）') : ''}
        ${dc.outcome === 'relative' ? sel(q('plaintiff'), '異議の訴えの原告', [['', '（選ぶ）'], ...claimRows.filter((y) => y.id !== x.id).map((y) => [y.id, `${y.code} ${y.payee}`])]) : ''}
      </div></div>`;
    }).join('');
    return `<details class="card noprint additional" ${Object.values(ad.decisions).some((d) => d && d.outcome) || ad.view ? 'open' : ''}><summary>供託した配当額の配当（追加配当。民執法92条）</summary>
      <p class="hint">供託の事由が消滅したときは供託金について配当を実施します（民執法92条1項）。仮差押債権者・停止条件付債権者等に配当できなくなったとき、債務者の配当異議の訴えで債権者が敗訴したときは、異議の申出をしなかった債権者のためにも配当表を変更します（同条2項）。債権者間の配当異議の訴えは原告と被告の間だけで解決します（最判平6.7.14民集48巻5号1109頁）。利息・損害金は元の配当期日までで計算します。</p>
      ${body}
      <div class="grid">${date('additional.date', '追加配当の期日')}</div>
      <div class="row"><button class="btn" data-act="showAdditional">追加配当表を表示</button></div>
    </details>`;
  }
  function renderResult() {
    const main = lastResult;
    if (!main) return;
    let r = paged(main);
    let banner = '';
    if (state.additional.view) {
      const a = additionalResult();
      if (a && a.result) { r = paged(a.result); banner = `<div class="card ex-banner noprint row between"><span><strong>追加配当表を表示しています。</strong>供託した${HT.yen(a.released)}円のうち${HT.yen(a.released - a.stillHeld)}円を配当します。</span><button class="btn small" data-act="hideAdditional">元の配当表に戻る</button></div>`; }
      else { state.additional.view = false; banner = `<p class="err">追加配当表を作れませんでした：${esc((a && a.error) || '')}</p>`; }
    }
    let h = `<div class="row between noprint"><div><span class="badge">${esc(r.type)}</span>${r.dual ? ' <span class="badge warn">二重配当表</span>' : ''}${r.additional ? ' <span class="badge">追加配当表</span>' : ''}</div>
      <div class="row">${main.rent && !r.additional ? '<button class="btn" data-act="carry" title="各債権者の債権額から今期の配当額を引き、期間を次期に進めた入力にします">次期へ繰り越す</button>' : ''}<button class="btn" data-act="print">印刷（A4横）</button><button class="btn" data-act="printOpts">印刷の設定</button><button class="btn" data-act="xlsx">Excel で保存</button></div></div>`;
    h += banner;
    if (printPanel) h += `<div class="card noprint"><div class="row">${'<label class="chk"><input type="checkbox" id="po-pageNo" ' + (printOpts.pageNo ? 'checked' : '') + '> ページ番号を付ける</label>'}<label class="field narrow"><span class="label">開始番号</span><input class="in num" id="po-start" value="${printOpts.start}"></label><label class="chk"><input type="checkbox" id="po-heading" ${printOpts.heading ? 'checked' : ''}> 2ページ目以降に列の見出しを付ける</label></div><p class="hint">配当表が次葉にわたるときは、次葉の債権の記号を B1、C1…とします（画面の表では、次葉の始まりの行の上に赤い線を引きます）。Excel で保存するときも同じ位置に改ページを入れますが、Excel では行の高さが画面・印刷と違うため改ページの位置がずれることがあります。印刷する前に、Excel の改ページプレビューで記号と改ページの位置が合っているかを確かめてください。</p></div>`;
    if (!r.additional) h += exampleCheck(r);
    if (Object.values(r.pageStarts || {}).some((a) => a.length)) h += `<p class="hint noprint">配当表が次葉にわたるため、次葉の債権の記号を B1、C1…としました（表の赤い線が次葉の始まり）。Excel で保存したときは、行の高さの違いで改ページの位置がずれることがあります。Excel の改ページプレビューで記号と改ページの位置を確かめてください。</p>`;
    if (r.warnings.length) h += `<div class="warnings noprint"><strong>確認してください</strong><ul>${r.warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></div>`;
    if (r.excluded.length) h += `<details class="noprint excluded"><summary>配当表に載せていない債権者（${r.excluded.length}件）</summary><ul>${r.excluded.map((x) => `<li>${esc(x.payee)}（${esc(x.label)}）：${esc(x.reason)}</li>`).join('')}</ul></details>`;
    h += `<div class="sheet-wrap">${HT.renderTableHTML(r)}</div>`;
    h += additionalPanel(main);
    h += `<p class="noprint report"><a href="${reportUrl(main)}" target="_blank" rel="noopener noreferrer">この計算の誤りを報告</a>　／　<a href="${REPO}/issues/new?template=proposal.yml" target="_blank" rel="noopener noreferrer">改善を提案</a>（GitHub。事件を特定できる情報は書かないでください）</p>`;
    $('#result').innerHTML = h;
    const rt = document.getElementById('result-title'); if (rt) rt.textContent = r.additional ? '追加配当表' : r.type;
  }
  function reportUrl(r) {
    const kinds = [...new Set(state.claims.map((c) => HT.KIND_LABEL[c.kind]))].join('、');
    const target = `書面：${r.type}／手続：${(PROC_OPTS.find((x) => x[0] === state.meta.procedure) || [])[1] || ''}／物件：${unitsOn() ? state.units.length : 1}／債権者の種類：${kinds}${example ? `／設例：${example.title}` : ''}`;
    return `${REPO}/issues/new?${new URLSearchParams({ template: 'report.yml', title: '[報告] ', target })}`;
  }
  let timer = null;
  const schedule = () => { clearTimeout(timer); timer = setTimeout(compute, 150); };

  // 名前等を消した入力（誤りの報告に添えるため）
  function anonymize(input) {
    const x = JSON.parse(JSON.stringify(input));
    const names = new Map();
    const nm = (s, p) => { const k = String(s || '').trim(); if (!k) return ''; if (!names.has(k)) names.set(k, `${p}${names.size + 1}`); return names.get(k); };
    x.meta = Object.assign({}, x.meta, { court: '', signer: '', caseNos: '', propertyLabel: '', debtor: nm(x.meta.debtor, '関係者'), owner: nm(x.meta.owner, '関係者') });
    (x.claims || []).forEach((c) => { c.creditor = nm(c.creditor, '関係者'); c.creditorNote = ''; c.obligor = nm(c.obligor, '関係者'); c.debtorName = nm(c.debtorName, '関係者'); c.note = ''; c.label = ''; (c.debtorParts || []).forEach((d) => { d.name = nm(d.name, '関係者'); }); if (c.claimSeizure) c.claimSeizure.creditor = nm(c.claimSeizure.creditor, '関係者'); });
    (x.units || []).forEach((u) => { u.owner = nm(u.owner, '関係者'); u.name = ''; });
    (x.costs || []).forEach((c) => { c.payee = nm(c.payee, '関係者'); });
    (x.distributees || []).forEach((d) => { d.name = nm(d.name, '関係者'); });
    return x;
  }

  function download(name, blob) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const stamp = () => { const d = new Date(); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`; };

  // ---------------------------------------------------------------
  // 操作
  // ---------------------------------------------------------------
  const STD_ITEMS = ['差押登記嘱託書・登記事項証明書等送付', '開始決定正本送付', '債権届出の催告書', '現況調査料', '不動産評価料', '新聞等公告掲載料', '売却実施手数料', '代金納付期限通知書', '配当期日呼出状', '競売申立て', '差押登記登録免許税'];
  function act(name, d) {
    const i = Number(d.i), k = Number(d.k);
    switch (name) {
      case 'closeTpl': tplOpen = false; break;
      case 'openTpl': tplOpen = true; break;
      case 'tpl': { const t = TEMPLATES.find((x) => x[0] === d.id); state = blankState(); example = null; t[2](); break; }
      case 'ex': { const e = HT.EXAMPLES.find((x) => x.id === d.id); adoptInput(e.input); example = e; break; }
      case 'addUnit': state.units.push(blankUnit(state.units.length)); break;
      case 'delUnit': { const id = state.units[i].id; state.units.splice(i, 1); state.claims.forEach((c) => { c.units = (c.units || []).filter((u) => u !== id); }); state.costs.forEach((c) => { c.units = (c.units || []).filter((u) => u !== id); }); break; }
      case 'addCost': state.costs.push(blankCost()); break;
      case 'delCost': state.costs.splice(i, 1); break;
      case 'addItem': state.costs[i].items.push({ label: '', amount: '', note: '' }); open.add(`cost${i}`); break;
      case 'stdItems': STD_ITEMS.forEach((l) => state.costs[i].items.push({ label: l, amount: '', note: '' })); open.add(`cost${i}`); break;
      case 'delItem': state.costs[i].items.splice(k, 1); break;
      case 'addClaim': state.claims.push(blankClaim(d.kind)); break;
      case 'delClaim': state.claims.splice(i, 1); break;
      case 'dupClaim': state.claims.splice(i + 1, 0, Object.assign(JSON.parse(JSON.stringify(state.claims[i])), { id: newId('c') })); break;
      case 'upClaim': if (i > 0) { const t = state.claims[i - 1]; state.claims[i - 1] = state.claims[i]; state.claims[i] = t; } break;
      case 'addCalc': { const c = state.claims[i]; c.calcs.push({ target: 'damages', base: c.principal || '', rate: '', from: '', to: '', basis: 'year' }); open.add(`calc${c.id}`); break; }
      case 'delCalc': state.claims[i].calcs.splice(k, 1); break;
      case 'addPart': { const c = state.claims[i]; c.debtorParts = c.debtorParts || []; c.debtorParts.push({ name: '', amount: '' }); open.add(`dp${c.id}`); break; }
      case 'delPart': state.claims[i].debtorParts.splice(k, 1); break;
      case 'addInst': state.claims[i].installments.push({ due: '', amount: '', children: 1 }); break;
      case 'delInst': state.claims[i].installments.splice(k, 1); break;
      case 'bulkInst': {
        const amt = HT.int($(`#bulk-amt-${i}`).value), ch = HT.int($(`#bulk-ch-${i}`).value) || 1;
        const from = $(`#bulk-from-${i}`).value, to = $(`#bulk-to-${i}`).value;
        if (!amt || !from || !to || to < from) { alert('毎月の額・最初の月・最後の月を入れてください。'); return; }
        let [y, mo] = from.split('-').map(Number);
        const [y2, m2] = to.split('-').map(Number);
        while (y * 12 + mo <= y2 * 12 + m2) {
          const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
          state.claims[i].installments.push({ due: `${y}-${String(mo).padStart(2, '0')}-${String(last).padStart(2, '0')}`, amount: String(amt), children: ch });
          mo++; if (mo > 12) { mo = 1; y++; }
        }
        break;
      }
      case 'addDist': state.distributees.push({ name: '', share: '' }); break;
      case 'delDist': state.distributees.splice(i, 1); break;
      case 'print': { const t = document.getElementById('print-pages'); t.innerHTML = ''; const r = shownResult(); if (r) HT.buildPrintPages(t, HT.renderTableHTML(r), printOpts); window.print(); return; }
      case 'carry': {
        if (!lastResult || !lastResult.rent) return;
        if (!confirm('今期の配当額を各債権に充当し、期間を次期に進めた入力に置き換えます（今の入力は「JSON に保存」で残しておけます）。よろしいですか。')) return;
        const { input, warnings } = HT.carryForward(toInput(), lastResult);
        adoptInput(Object.assign(input, { useUnits: false }));
        example = null;
        renderForm(); compute();
        if (warnings.length) alert(warnings.join('\n'));
        return;
      }
      case 'showAdditional': state.additional.view = true; renderResult(); window.scrollTo({ top: 0 }); return;
      case 'hideAdditional': state.additional.view = false; renderResult(); return;
      case 'printOpts': printPanel = !printPanel; renderResult(); return;
      case 'xlsx': { const r = shownResult(); if (r) HT.buildXlsx(r, window.JSZip, printOpts).then((z) => z.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })).then((b) => download(`${r.additional ? '追加配当表' : r.type}_${stamp()}.xlsx`, b)); return; }
      case 'save': download(`不動産配当_${stamp()}.json`, new Blob([JSON.stringify(state, null, 1)], { type: 'application/json' })); return;
      case 'saveAnon': download(`不動産配当_名前等を消したもの_${stamp()}.json`, new Blob([JSON.stringify(Object.assign(anonymize(toInput()), { useUnits: state.useUnits }), null, 1)], { type: 'application/json' })); return;
      case 'load': $('#loadfile').click(); return;
      case 'clear': if (!confirm('入力をすべて消します。よろしいですか。')) return; state = blankState(); example = null; break;
      default: return;
    }
    renderForm(); schedule();
  }

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    e.preventDefault();
    act(b.dataset.act, b.dataset);
  });
  document.addEventListener('toggle', (e) => {
    const d = e.target;
    if (d.tagName !== 'DETAILS' || !d.dataset.open) return;
    if (d.open) open.add(d.dataset.open); else open.delete(d.dataset.open);
  }, true);
  const onField = (e) => {
    const t = e.target;
    if (t.dataset.unit) {
      const list = getPath(t.dataset.unit) || [];
      const v = t.value;
      setPath(t.dataset.unit, t.checked ? [...new Set([...list, v])] : list.filter((x) => x !== v));
      if (e.type === 'change') renderForm();
      schedule();
      return;
    }
    const p = t.dataset.bind;
    if (!p) return;
    if (p.startsWith('additional.')) {
      setPath(p, t.type === 'checkbox' ? t.checked : t.value);
      if (e.type === 'change' && (t.tagName === 'SELECT' || state.additional.view)) renderResult();
      return;
    }
    if (p.endsWith('.link.mode') || p.endsWith('.link.to') || /\.link\.(on|limit|what|limitAuto|role)$/.test(p)) {
      const ci = Number(p.split('.')[1]);
      const c = state.claims[ci];
      if (!c.link) c.link = { mode: '', to: '', on: '', limit: '', what: '', limitAuto: false };
    }
    setPath(p, t.type === 'checkbox' ? t.checked : t.value);
    if (e.type === 'change' && (t.dataset.rerender || t.type === 'checkbox' && t.dataset.rerender)) renderForm();
    schedule();
  };
  document.addEventListener('input', (e) => { if (e.target.type !== 'checkbox' && e.target.tagName !== 'SELECT') onField(e); });
  document.addEventListener('change', (e) => {
    if (e.target.id && e.target.id.startsWith('po-')) {
      printOpts.pageNo = document.getElementById('po-pageNo').checked;
      printOpts.heading = document.getElementById('po-heading').checked;
      printOpts.start = Math.max(1, HT.int(document.getElementById('po-start').value) || 1);
      renderResult();
      return;
    }
    if (e.target.type === 'checkbox' || e.target.tagName === 'SELECT') onField(e);
  });
  $('#loadfile').addEventListener('change', (e) => {
    const f = e.target.files[0];
    if (!f) return;
    f.text().then((txt) => {
      try { adoptInput(JSON.parse(txt)); example = null; tplOpen = false; renderForm(); compute(); } catch (err) { alert(`読み込めませんでした：${err.message}`); }
    });
    e.target.value = '';
  });
  window.addEventListener('beforeprint', () => {
    const t = document.getElementById('print-pages');
    const r = shownResult();
    if (t && r && !t.innerHTML) HT.buildPrintPages(t, HT.renderTableHTML(r), printOpts);
  });
  window.addEventListener('afterprint', () => { const t = document.getElementById('print-pages'); if (t) t.innerHTML = ''; });

  renderForm();
  compute();
})();
