// 計算エンジンのテスト。設例（site/js/app/examples.js）の期待値と、不変条件を確かめる
import assert from 'node:assert/strict';
import path from 'node:path';
import { loadHT, root } from './load.mjs';

const HT = loadHT([path.join(root, 'site/js/app/examples.js')]);
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ok  ', name); } catch (e) { fail++; console.log('  NG  ', name); console.log('       ' + String(e.message).split('\n').join('\n       ')); } };
const clone = (x) => JSON.parse(JSON.stringify(x));

// 不変条件：配当額等の合計 = 売却代金の合計、物件ごとの合計 = その物件の代金、債権額を超えない
function invariants(r) {
  const rows = r.allRows;
  const tot = rows.reduce((s, x) => s + (x.paid || 0), 0);
  assert.equal(tot, r.fund.total, `配当額等の合計 ${tot} ≠ 売却代金 ${r.fund.total}`);
  for (const u of r.units) {
    const s = rows.reduce((a, x) => a + ((x.byUnit || {})[u.id] || 0), 0);
    assert.equal(s, u.price, `物件 ${u.id} の合計 ${s} ≠ 代金 ${u.price}`);
  }
  for (const x of rows.filter((y) => y.type === 'claim')) assert.ok(x.paid <= x.total || x.total === 0, `${x.id}: 配当額 ${x.paid} が債権額 ${x.total} を超える`);
  assert.ok(!r.warnings.some((w) => /一致しません/.test(w)), r.warnings.join('\n'));
}

for (const ex of HT.EXAMPLES) {
  t(`${ex.title}`, () => {
    const r = HT.distribute(clone(ex.input));
    const e = ex.expect;
    if (e.type) assert.equal(r.type, e.type);
    for (const [id, v] of Object.entries(e.paid || {})) {
      const row = r.allRows.find((x) => x.id === id);
      assert.equal(row ? row.paid : 0, v, `${id} の配当額`);
    }
    for (const [name, v] of Object.entries(e.surplus || {})) {
      const row = r.allRows.find((x) => x.type === 'surplus' && x.payee === name);
      assert.ok(row, `剰余金・分配金の行（${name}）がない`);
      assert.equal(row.paid, v, `${name} の剰余金・分配金`);
    }
    for (const [id, byUnit] of Object.entries(e.unit || {})) {
      const row = r.allRows.find((x) => x.id === id);
      for (const [u, v] of Object.entries(byUnit)) assert.equal((row.byUnit || {})[u] || 0, v, `${id} の物件 ${u} からの配当額`);
    }
    if (e.excluded) assert.deepEqual(r.excluded.map((x) => x.id).sort(), e.excluded.slice().sort());
    if (e.publicGroup) assert.ok(r.publicGroup, '公債権用配当表がない');
    if (e.offset) { assert.ok(r.offset, '差引納付がない'); for (const [k, v] of Object.entries(e.offset)) assert.equal(r.offset[k], v, `差引納付の${k}`); }
    for (const [id, v] of Object.entries(e.redirect || {})) assert.equal((r.allRows.find((x) => x.id === id).redirect || {}).amount, v, `${id} の差押債権者への交付額`);
    if (e.dual) {
      assert.ok(r.dual, '二重配当表がない');
      for (const [id, v] of Object.entries(e.dual.payNow || {})) assert.equal(r.allRows.find((x) => x.id === id).payNow, v, `${id} の交付額`);
      for (const [id, v] of Object.entries(e.dual.otsu || {})) assert.equal(r.allRows.find((x) => x.id === id).otsu, v, `${id} の乙表の額`);
      assert.equal(r.dual.dep2, e.dual.dep2, '91条1項2号の供託額');
      assert.equal(r.dual.dep6, e.dual.dep6, '91条1項6号の供託額');
    } else invariants(r);
  });
}

// 個別の計算
t('日割計算：100万円×3%、2028年の1年（年365日／うるう年366日）', () => {
  assert.equal(HT.calcInterest(1000000, '3', '2028-01-01', '2028-12-31', '365').amount, 30082);
  assert.equal(HT.calcInterest(1000000, '3', '2028-01-01', '2028-12-31', 'actual').amount, 30000);
});
t('中間利息の控除：100万円、5年、年3%（ホフマン式）', () => {
  assert.equal(HT.discountUnmatured(1000000, '2026-06-01', '2031-06-01'), 869565);
});
t('子の監護の費用：施行日前の取決めは施行日以後の期に限る、月8万円×子の数', () => {
  const r = HT.splitSupport([{ due: '2026-03-31', amount: 100000, children: 1 }, { due: '2026-04-30', amount: 100000, children: 1 }, { due: '2026-05-31', amount: 200000, children: 2 }], '2025-01-01', false);
  assert.deepEqual({ ...r }, { lien: 240000, other: 160000 });
});
t('法定養育費は全額が先取特権', () => {
  const r = HT.splitSupport([{ due: '2026-05-31', amount: 20000, children: 1 }], '', true);
  assert.deepEqual({ ...r }, { lien: 20000, other: 0 });
});
t('一部請求：同順位の按分は被担保債権の全額で行い、請求限度額を超える分は他の同順位者へ', () => {
  const r = HT.distribute({ meta: { date: '2026-12-01' }, fund: { price: 1000000 },
    claims: [{ id: 'A', kind: 'SEC', secType: 'MTG', registeredOn: '2015-01-01', receiptNo: '1', principal: 1000000, requestCap: 300000 },
      { id: 'B', kind: 'SEC', secType: 'MTG', registeredOn: '2015-01-01', receiptNo: '1', principal: 1000000 }] });
  assert.equal(r.allRows.find((x) => x.id === 'A').paid, 300000);
  assert.equal(r.allRows.find((x) => x.id === 'B').paid, 700000);
});
t('受付番号の先後', () => {
  const r = HT.distribute({ meta: { date: '2026-12-01' }, fund: { price: 1000000 },
    claims: [{ id: 'A', kind: 'SEC', secType: 'MTG', registeredOn: '2015-01-01', receiptNo: '12', principal: 1000000 },
      { id: 'B', kind: 'SEC', secType: 'MTG', registeredOn: '2015-01-01', receiptNo: '3', principal: 1000000 }] });
  assert.equal(r.allRows.find((x) => x.id === 'B').paid, 1000000);
});
t('国税徴収法17条：現所有者の取得前に設定された抵当権は、現所有者の租税に先立つ', () => {
  const base = { meta: { date: '2026-12-01' }, fund: { price: 1000000 },
    claims: [{ id: 'M', kind: 'SEC', secType: 'MTG', registeredOn: '2020-01-01', principal: 800000 },
      { id: 'T', kind: 'TAX', legalDue: '2019-01-01', demandAt: '2026-01-01', principal: 500000 }] };
  let r = HT.distribute(clone(base));
  assert.equal(r.allRows.find((x) => x.id === 'T').paid, 500000);
  const b2 = clone(base); b2.claims[0].priorOwner = true;
  r = HT.distribute(b2);
  assert.equal(r.allRows.find((x) => x.id === 'M').paid, 800000);
});
t('差押先着手：続行決定のある滞納処分の差押えの租税が、交付要求の先後にかかわらず先', () => {
  const r = HT.distribute({ meta: { date: '2026-12-01' }, fund: { price: 100000 },
    claims: [{ id: 'B', kind: 'TAX', legalDue: '2020-01-01', demandAt: '2026-01-01', principal: 100000 },
      { id: 'A', kind: 'TAX', legalDue: '2021-01-01', demandAt: '2026-02-01', seized: true, seizureOn: '2025-01-01', principal: 200000 }] });
  assert.equal(r.allRows.find((x) => x.id === 'A').paid, 100000);
});
t('公租は公課に先立つ', () => {
  const r = HT.distribute({ meta: { date: '2026-12-01' }, fund: { price: 100000 },
    claims: [{ id: 'P', kind: 'PUB', legalDue: '2020-01-01', demandAt: '2026-01-01', principal: 100000 },
      { id: 'T', kind: 'TAX', legalDue: '2021-01-01', demandAt: '2026-02-01', principal: 100000 }] });
  assert.equal(r.allRows.find((x) => x.id === 'T').paid, 100000);
});
t('登記した不動産保存の先取特権は抵当権・租税に先立つ', () => {
  const r = HT.distribute({ meta: { date: '2026-12-01' }, fund: { price: 1000000 },
    claims: [{ id: 'M', kind: 'SEC', secType: 'MTG', registeredOn: '2015-01-01', principal: 1000000 },
      { id: 'T', kind: 'TAX', legalDue: '2010-01-01', demandAt: '2026-01-01', principal: 500000 },
      { id: 'S', kind: 'SPP', sppType: 'preserve', registeredOn: '2020-01-01', principal: 300000 }] });
  assert.equal(r.allRows.find((x) => x.id === 'S').paid, 300000);
  assert.equal(r.allRows.find((x) => x.id === 'T').paid, 500000);
  assert.equal(r.allRows.find((x) => x.id === 'M').paid, 200000);
});
t('一般の先取特権を証する文書がない配当要求（債務名義あり）は一般債権', () => {
  const r = HT.distribute({ meta: { date: '2026-12-01', cutoff: '2026-06-01' }, fund: { price: 100000 },
    claims: [{ id: 'K', kind: 'GPP', gppClass: 1, hasTitle: true, basis: 'demand', demandOn: '2026-05-01', principal: 100000 },
      { id: 'G', kind: 'GEN', basis: 'demand', demandOn: '2026-05-01', principal: 100000 }] });
  assert.equal(r.allRows.find((x) => x.id === 'K').paid, 50000);
});
t('所有者の破産：一般債権の配当は破産管財人に交付', () => {
  const r = HT.distribute({ meta: { date: '2026-12-01', ownerBankrupt: true }, fund: { price: 1000000 },
    claims: [{ id: 'M', kind: 'SEC', secType: 'MTG', registeredOn: '2015-01-01', principal: 500000 },
      { id: 'G', kind: 'GEN', basis: 'demand', principal: 1000000 }, { id: 'H', kind: 'GEN', basis: 'demand', principal: 1000000 }] });
  assert.match(r.allRows.find((x) => x.id === 'G').note, /破産管財人に交付/);
  assert.doesNotMatch(r.allRows.find((x) => x.id === 'M').note, /破産管財人/);
});
t('根担保仮登記・届出のない仮登記担保は除く', () => {
  const r = HT.distribute({ meta: { date: '2026-12-01', cutoff: '2026-06-01' }, fund: { price: 1000000 },
    claims: [{ id: 'K1', kind: 'SEC', secType: 'KARI', registeredOn: '2015-01-01', rootKari: true, notifiedOn: '2026-05-01', principal: 500000 },
      { id: 'K2', kind: 'SEC', secType: 'KARI', registeredOn: '2015-01-01', principal: 500000 },
      { id: 'K3', kind: 'SEC', secType: 'KARI', registeredOn: '2015-01-01', notifiedOn: '2026-05-01', principal: 500000 },
      { id: 'G', kind: 'GEN', basis: 'applicant', principal: 1000000 }] });
  assert.deepEqual([...r.excluded.map((x) => x.id)].sort(), ['K1', 'K2']);
  assert.equal(r.allRows.find((x) => x.id === 'K3').paid, 500000);
});
t('抵当権の仮登記の配当額は供託（91条1項5号）', () => {
  const r = HT.distribute({ meta: { date: '2026-12-01' }, fund: { price: 1000000 },
    claims: [{ id: 'K', kind: 'SEC', secType: 'MTG', provisional: true, registeredOn: '2015-01-01', principal: 500000 },
      { id: 'G', kind: 'GEN', basis: 'applicant', principal: 1000000 }] });
  assert.equal(r.deposits.find((x) => x.code === r.allRows.find((y) => y.id === 'K').code).amount, 500000);
});

t('二重配当表で剰余金が出る場合：剰余金も両表の少ない方を交付', () => {
  const input = clone(HT.EXAMPLES.find((e) => e.id === 'ex11').input);
  input.fund.price = 2600000;
  const r = HT.distribute(input);
  const s = r.allRows.find((x) => x.type === 'surplus');
  assert.equal(s.paid, 600000);
  assert.equal(s.otsu, 500000);
  assert.equal(s.payNow, 500000);
  assert.equal(r.dual.dep2, 400000);
  assert.equal(r.dual.dep6, 100000);
});
t('公債権用配当表の内容（設例12）', () => {
  const r = HT.distribute(clone(HT.EXAMPLES.find((e) => e.id === 'ex12').input));
  assert.equal(r.publicGroup.pool, 500000);
  assert.deepEqual([...r.publicGroup.rows.map((x) => x.paid)], [400000, 100000]);
});
t('配当要求の後に期限が来た養育費の定期金は除く', () => {
  const r = HT.distribute({ meta: { date: '2027-03-01', cutoff: '2026-12-31' }, fund: { price: 1000000 },
    claims: [{ id: 'S', kind: 'SUP', basis: 'demand', demandOn: '2026-06-15', lienAsserted: true, agreedOn: '2026-05-01',
      installments: [{ due: '2026-05-31', amount: 50000, children: 1 }, { due: '2026-06-30', amount: 50000, children: 1 }] },
    { id: 'G', kind: 'GEN', basis: 'applicant', principal: 2000000 }] });
  assert.equal(r.allRows.find((x) => x.id === 'S').paid, 50000);
  assert.ok(r.warnings.some((w) => /配当要求の後に支払期限/.test(w)));
});
t('差引納付：保証金が他の債権者への配当を上回るとき、残りを買受人に現金で交付', () => {
  const input = clone(HT.EXAMPLES.find((e) => e.id === 'ex27').input);
  input.fund.offset.guaranteeAmount = 6000000;
  const r = HT.distribute(input);
  assert.equal(r.offset.pay, 0);
  assert.equal(r.offset.offsetTotal, 17000000);
  assert.equal(r.allRows.find((x) => x.id === 'cost1').offset, 200000);
});
t('合意配当：債権額を超える合意は採らず、計算による配当にする', () => {
  const input = clone(HT.EXAMPLES.find((e) => e.id === 'ex26').input);
  input.agreement.amounts.c = 9000000;
  const r = HT.distribute(input);
  assert.ok(!r.agreed);
  assert.equal(r.allRows.find((x) => x.id === 'c').paid, 1200000);
  assert.ok(r.warnings.some((w) => /合意配当/.test(w)));
});
t('被担保債権の仮差押え：抵当権者への配当額を供託', () => {
  const input = clone(HT.EXAMPLES.find((e) => e.id === 'ex29').input);
  input.claims[0].claimSeizure = { kind: 'provisional', creditor: 'Z', amount: 1500000 };
  const r = HT.distribute(input);
  assert.equal(r.allRows.find((x) => x.id === 'M').held, 2000000);
  assert.ok(r.deposits.some((d) => /被担保債権/.test(d.reason)));
});
t('追加配当：仮差押債権者の勝訴・敗訴・一部勝訴（設例11）', () => {
  const input = clone(HT.EXAMPLES.find((e) => e.id === 'ex11').input);
  const r = HT.distribute(input);
  const pick = (a) => Object.fromEntries(a.result.rows.map((x) => [x.id, x.paid]));
  const win = HT.additionalDistribution(input, r, { B: { outcome: 'pay' } });
  assert.equal(win.released, 500000);
  assert.deepEqual(pick(win), { B: 400000, D: 100000 });
  const lose = HT.additionalDistribution(input, r, { B: { outcome: 'void' } });
  assert.deepEqual(pick(lose), { C: 500000 });
  const part = HT.additionalDistribution(input, r, { B: { outcome: 'reduce', amount: 300000 } });
  assert.deepEqual(pick(part), { B: 300000, D: 100000, 'sur_所有者甲': 100000 });
  const keep = HT.additionalDistribution(input, r, {});
  assert.equal(keep.stillHeld, 500000);
  assert.equal(keep.result.rows.length, 0);
});
t('追加配当：配当異議の訴え（債務者の訴えは配当表を変更、債権者間の訴えは相対的に解決）', () => {
  const input = clone(HT.EXAMPLES.find((e) => e.id === 'ex1').input);
  input.claims.find((c) => c.id === 'b').hold = 'objection';
  const r = HT.distribute(input);
  const pick = (a) => Object.fromEntries(a.result.rows.map((x) => [x.id, x.paid]));
  assert.deepEqual(pick(HT.additionalDistribution(input, r, { b: { outcome: 'relative', plaintiff: 'c', amount: 12000000 } })), { b: 12000000, c: 1000000 });
  assert.deepEqual(pick(HT.additionalDistribution(input, r, { b: { outcome: 'void' } })), { c: 2400000, 'sur_所有者甲': 10600000 });
  const a = HT.additionalDistribution(input, r, { b: { outcome: 'pay' } }, { date: '2027-06-01' });
  assert.deepEqual(pick(a), { b: 13000000 });
  assert.equal(a.result.meta.date, '2027-06-01');
  assert.ok(a.result.caption.includes('追加配当表'));
});
t('国税徴収法24条：譲渡担保の登記が法定納期限等以前なら除外', () => {
  const input = clone(HT.EXAMPLES.find((e) => e.id === 'ex32').input);
  input.claims[1].transferRegOn = '2020-01-01';
  const r = HT.distribute(input);
  assert.ok(r.excluded.some((x) => x.id === 'T' && /24条8項/.test(x.reason)));
});
t('国税徴収法22条：交付要求額は所与とし、抵当権者等の配当額の範囲で交付する', () => {
  const input = clone(HT.EXAMPLES.find((e) => e.id === 'ex31').input);
  input.claims[2].principal = 9000000;
  const r = HT.distribute(input);
  assert.equal(r.paidById.T, 8000000);
  assert.equal(r.paidById.M, 0);
  assert.equal(r.paidById.N, 500000);
});
t('共用根抵当：債務者ごとの案分（最判平9.1.20の数値）', () => {
  const r = HT.distribute(HT.EXAMPLES.find((e) => e.id === 'ex33').input);
  const row = r.allRows.find((x) => x.id === 'R');
  assert.match(row.note, /会社D 32,426,040円、A1 84,351,188円/);
});
t('公租公課があれば公債権用配当表を付け、手続費用計算書は原則として付ける', () => {
  const r = HT.distribute(HT.EXAMPLES.find((e) => e.id === 'ex3').input);
  assert.ok(r.publicGroup && !r.publicGroup.by26);
  assert.equal(r.publicGroup.rows.length, 1);
  assert.equal(r.publicGroup.pool, 601000);
  assert.equal(r.costStatements.length, 1);
  const r31 = HT.distribute(HT.EXAMPLES.find((e) => e.id === 'ex31').input);
  assert.equal(r31.publicGroup.pool, 500000);
  const input = clone(HT.EXAMPLES.find((e) => e.id === 'ex2').input);
  input.settings = { costStatement: false };
  assert.equal(HT.distribute(input).costStatements.length, 0);
  assert.equal(HT.distribute(HT.EXAMPLES.find((e) => e.id === 'ex12').input).publicGroup.by26, true);
});
t('設例はどれもいずれかの分類に入っている（複数の分類に重ねて載せてよい）', () => {
  for (const [g, ids] of HT.EXAMPLE_GROUPS) assert.equal(new Set(ids).size, ids.length, `${g} に重複`);
  const inGroups = new Set(HT.EXAMPLE_GROUPS.flatMap(([, ids]) => ids));
  assert.deepEqual([...inGroups].sort(), [...HT.EXAMPLES.map((e) => e.id)].sort());
});
t('収益執行：書面の作成者と上段の表示', () => {
  const r = HT.distribute(HT.EXAMPLES.find((e) => e.id === 'ex52').input);
  assert.equal(r.signerTitle, '管理人');
  assert.equal(r.rent.net, 2400000);
  assert.equal(r.fundRows[3][1], 2400000);
  assert.ok(r.excluded.find((x) => x.id === 'C').reason.includes('107条4項'));
  assert.equal(HT.distribute(HT.EXAMPLES.find((e) => e.id === 'ex54').input).signerTitle, '裁判所書記官');
});
t('収益執行：仮登記担保と、申立てのない仮差押えは加わらない', () => {
  const input = clone(HT.EXAMPLES.find((e) => e.id === 'ex52').input);
  input.claims.push({ id: 'K', creditor: 'K', kind: 'SEC', secType: 'KARI', registeredOn: '2014-01-01', notifiedOn: '2026-09-01', principal: 1000000 });
  input.claims.push({ id: 'P', creditor: 'P', kind: 'PRV', basis: 'registered', registeredOn: '2016-01-01', principal: 1000000 });
  const r = HT.distribute(input);
  assert.ok(r.excluded.some((x) => x.id === 'K'));
  assert.ok(r.excluded.some((x) => x.id === 'P'));
  assert.equal(r.paidById.A, 1500000);
});
t('収益執行：次期へ繰り越す（配当額を充当し、期間を進める）', () => {
  const input = clone(HT.EXAMPLES.find((e) => e.id === 'ex52').input);
  input.claims[2].calcs = [{ target: 'damages', base: '3000000', rate: '14', from: '2026-01-01', to: '', basis: '365' }];
  const r = HT.distribute(input);
  const { input: nx } = HT.carryForward(input, r);
  assert.equal(nx.meta.periodFrom, '2026-11-01');
  assert.equal(nx.claims.find((c) => c.id === 'A').principal, '0');
  const B = nx.claims.find((c) => c.id === 'B');
  const dmg = HT.calcInterest(3000000, 14, '2026-01-01', '2026-11-14', '365').amount;
  const paidB = r.paidById.B;
  assert.equal(Number(B.damages) + Number(B.principal), 3000000 + dmg - paidB);
  assert.equal(B.calcs.length, 1);
  assert.equal(B.calcs[0].from, '2026-11-15');
});

t('利息の計算：1年ごとは年利・端数だけ日割（年365日の特約なし。民法143条）', () => {
  assert.equal(HT.calcInterest(1000000, 14, '2022-04-01', '2024-03-31', 'year').amount, 280000);
  // うるう年をまたいでも1年は年利
  assert.equal(HT.calcInterest(1000000, 14, '2023-03-01', '2024-02-29', 'year').amount, 140000);
  assert.equal(HT.calcInterest(1000000, 14, '2023-03-01', '2024-02-29', '365').amount, 140383);
  // 1年＋30日
  assert.equal(HT.calcInterest(1000000, 14, '2023-04-01', '2024-04-30', 'year').amount, 140000 + Math.floor(1000000 * 0.14 * 30 / 365));
  // 2月29日起算：応当日がない年は2月末日で1年（民法143条2項）
  assert.equal(HT.calcInterest(1000000, 14, '2024-02-29', '2025-02-28', 'year').amount, 140000);
  // 1日足りなければ1年に満たず、365日の日割
  assert.equal(HT.calcInterest(1000000, 14, '2024-02-29', '2025-02-27', 'year').amount, 140000);
  assert.equal(HT.calcInterest(1000000, 14, '2024-02-29', '2025-02-27', 'year').years, 0);
});
t('最後の2年分：計算していない期間（空白期間）を除いて通算する', () => {
  const lines = [{ from: '2020-01-01', to: '2021-12-31' }, { from: '2023-01-01', to: '' }];
  // 2022-07-01〜2024-06-30 は731日。2023-01-01〜2024-06-30 は547日。残り184日を前の期間の末尾から
  assert.equal(HT.twoYearStart(lines, '2024-06-30', '2022-07-01'), '2021-07-01');
  // 空白期間がなければ暦どおり
  assert.equal(HT.twoYearStart([{ from: '2020-01-01', to: '' }], '2024-06-30', '2022-07-01'), '2022-07-01');
  // 重なった計算行（元本ごとの損害金）は日数を重ねて数えない
  assert.equal(HT.twoYearStart([{ from: '2020-01-01', to: '' }, { from: '2021-01-01', to: '' }], '2024-06-30', '2022-07-01'), '2022-07-01');
  const r = HT.distribute({ meta: { procedure: 'security', date: '2024-06-30' }, fund: { price: 100000000 },
    claims: [{ id: 'A', creditor: 'A', kind: 'SEC', secType: 'MTG', basis: 'applicant', registeredOn: '2015-01-01', principal: 10000000,
      calcs: [{ target: 'damages', base: 10000000, rate: '10', from: '2020-01-01', to: '2021-12-31', basis: '365' }, { target: 'damages', base: 10000000, rate: '10', from: '2023-01-01', to: '', basis: '365' }] },
    { id: 'G', creditor: 'G', kind: 'GEN', basis: 'demand', demandOn: '2024-01-01', principal: 200000000 }] });
  const A = r.allRows.find((x) => x.id === 'A');
  const within = HT.calcInterest(10000000, 10, '2021-07-01', '2021-12-31', '365').amount + HT.calcInterest(10000000, 10, '2023-01-01', '2024-06-30', '365').amount;
  assert.equal(A.damages, within);
  assert.ok(A.note.includes('計算していない期間を除き'));
});
t('形式的競売：差引納付の表示をしない', () => {
  const r = HT.distribute({ meta: { procedure: 'formal', date: '2026-03-01' }, fund: { price: 10000000, guarantee: 2000000, offset: { enabled: true } },
    claims: [{ id: 'A', creditor: 'A', kind: 'SEC', secType: 'MTG', registeredOn: '2015-01-01', principal: 3000000, offsetBuyer: true }],
    distributees: [{ name: 'X', share: '1/2' }, { name: 'Y', share: '1/2' }] });
  assert.ok(r.warnings.some((w) => w.includes('形式的競売では、差引納付の申出を認めない')));
  assert.ok(!r.fund.offset);
});
t('国税徴収法22条：同条2項の限度額を計算する設定', () => {
  const ex = HT.EXAMPLES.find((e) => e.id === 'ex31');
  // 交付要求額を所与（初期値）
  assert.equal(HT.distribute(clone(ex.input)).paidById.T, 500000);
  // 限度額を計算：Mは譲渡がなくても800万円を受けたので、利得はなく徴収できない
  const i2 = clone(ex.input); i2.settings = { art22Limit: 'statute' };
  const r2 = HT.distribute(i2);
  assert.equal(r2.paidById.T || 0, 0);
  assert.equal(r2.paidById.M, 8000000);
  assert.equal(r2.paidById.N, 500000);
  // 譲渡によって後順位の抵当権者が利得する例：X所有、P庁（法定納期限 最先、250万）、K（600万）、O（700万）、Yへ譲渡。代金1200万
  const base = { meta: { procedure: 'security', date: '2026-06-01', debtor: 'Y', owner: 'Y' }, fund: { price: 12000000 },
    claims: [
      { id: 'K', creditor: 'K', kind: 'SEC', secType: 'MTG', basis: 'applicant', registeredOn: '2019-01-01', principal: 6000000 },
      { id: 'O', creditor: 'O', kind: 'SEC', secType: 'MTG', registeredOn: '2019-06-01', principal: 7000000 },
      { id: 'T', creditor: 'P庁', kind: 'TAX', legalDue: '2018-03-31', demandAt: '2026-02-01', obligor: 'X', art22: true, art22Mortgage: 'O', principal: 2500000 },
    ], settings: { art22Limit: 'statute' } };
  const r3 = HT.distribute(clone(base));
  assert.equal(r3.paidById.T, 2500000);
  assert.equal(r3.paidById.O, 3500000);
  assert.ok(r3.allRows.find((x) => x.id === 'T').note.includes('6,000,000円－3,500,000円＝2,500,000円'));
  // Kから徴収しようとしても、Kは利得していない
  const b4 = clone(base); b4.claims[2].art22Mortgage = 'K';
  assert.equal(HT.distribute(b4).paidById.T || 0, 0);
});
t('案分計算結果一覧表：付けない設定', () => {
  const ex = HT.EXAMPLES.find((e) => (e.input.units || []).filter((u) => !u.sold).length > 1);
  assert.ok(HT.distribute(clone(ex.input)).unitTable);
  const i2 = clone(ex.input); i2.settings = Object.assign({}, i2.settings, { unitTable: false });
  assert.equal(HT.distribute(i2).unitTable, null);
});
t('同じ担保権の枠内の按分の基礎：範囲の額／債権の全額', () => {
  // 抵当権の放棄：A（元本600万、2年分を超える損害金200万）がB（400万）に放棄。代金1000万。後順位なし、一般債権G
  const mk = (sb) => ({ meta: { procedure: 'security', date: '2026-06-01' }, fund: { price: 10000000 }, settings: { shareBase: sb },
    claims: [
      { id: 'A', creditor: 'A', kind: 'SEC', secType: 'MTG', basis: 'applicant', registeredOn: '2015-01-01', principal: 6000000, damages: 2000000, beyond2y: 2000000 },
      { id: 'B', creditor: 'B', kind: 'GEN', basis: 'demand', demandOn: '2026-01-01', principal: 4000000, link: { mode: 'subShare', to: 'A' } },
      { id: 'G', creditor: 'G', kind: 'GEN', basis: 'demand', demandOn: '2026-01-01', principal: 20000000 },
    ] });
  const r1 = HT.distribute(mk('limited'));
  invariants(r1);
  // 枠の取り分600万を 600:400 で按分
  assert.equal(r1.paidById.A, 3600000);
  assert.equal(r1.paidById.B, 2400000);
  const r2 = HT.distribute(mk('full'));
  invariants(r2);
  // 枠の取り分600万を 800:400 で按分
  assert.equal(r2.paidById.A, 4000000);
  assert.equal(r2.paidById.B, 2000000);
  // 準共有：P（元本300万、2年分を超える損害金300万）とQ（300万）。代金700万。枠の取り分は600万
  const mk2 = (sb) => ({ meta: { procedure: 'security', date: '2026-06-01' }, fund: { price: 7000000 }, settings: { shareBase: sb },
    claims: [
      { id: 'P', creditor: 'P', kind: 'SEC', secType: 'MTG', basis: 'applicant', registeredOn: '2015-01-01', principal: 3000000, damages: 3000000, beyond2y: 3000000 },
      { id: 'Q', creditor: 'Q', kind: 'SEC', secType: 'MTG', registeredOn: '2015-01-01', principal: 3000000, link: { mode: 'share', to: 'P' } },
      { id: 'G', creditor: 'G', kind: 'GEN', basis: 'demand', demandOn: '2026-01-01', principal: 10000000 },
    ] });
  const q1 = HT.distribute(mk2('limited'));
  invariants(q1);
  assert.equal(q1.paidById.P, 3000000); assert.equal(q1.paidById.Q, 3000000);
  const q2 = HT.distribute(mk2('full'));
  invariants(q2);
  // 600万を 600:300 で按分。Pは2年分を超える損害金のうち100万円を枠から受け、2年分超過の行は残りの200万円になる
  assert.equal(q2.paidById.P, 4000000); assert.equal(q2.paidById.Q, 2000000);
  const Pex = q2.allRows.find((x) => x.id === 'P#ex');
  assert.equal(Pex.total, 2000000);
  assert.equal(q2.allRows.find((x) => x.id === 'P').total, 4000000);
  assert.equal(Pex.paid + q2.paidById.G, 1000000);
  assert.equal(Pex.paid, Math.floor(1000000 * 2 / 12) + (1000000 * 2 % 12 ? 1 : 0));
});

console.log(`engine: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
