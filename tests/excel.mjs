// 配当表の Excel 出力のテスト：JSZip で開き直し、主要なセルと書式（A4横・結合）を確かめる
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { root } from './load.mjs';

const ctx = { console, setImmediate, setTimeout, clearTimeout, Buffer, Uint8Array, ArrayBuffer, Promise };
vm.createContext(ctx);
for (const f of ['site/js/engine/haitou.js', 'site/vendor/jszip.min.js', 'site/js/app/table.js', 'site/js/app/excel.js', 'site/js/app/examples.js']) {
  vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
}
const HT = ctx.HT;
const JSZip = ctx.JSZip;
const ex = (id) => JSON.parse(JSON.stringify(HT.EXAMPLES.find((e) => e.id === id).input));

let fail = 0, pass = 0;
const t = async (name, fn) => { try { await fn(); pass++; console.log('  ok  ', name); } catch (e) { fail++; console.log('  NG  ', name); console.log('       ' + e.message); } };

await t('配当表のシート（設例1）', async () => {
  const r = HT.distribute(ex('ex1'));
  const zip = await HT.buildXlsx(r, JSZip);
  const z2 = await JSZip.loadAsync(await zip.generateAsync({ type: 'nodebuffer' }));
  const sheet = await z2.file('xl/worksheets/sheet1.xml').async('string');
  assert.match(sheet, /orientation="landscape"/);
  assert.match(sheet, /paperSize="9"/);
  assert.match(sheet, /<mergeCell ref="A1:B4"\/>/);
  assert.match(sheet, /配　当　表/);
  // 手続費用（6〜9行）の次の抵当権（10〜13行）：配当実施額等は E10
  assert.match(sheet, /<c r="E10" s="10"><v>5400000<\/v>/);
  assert.match(sheet, /<c r="F4" s="9"><v>20000000<\/v>/);
  const html = HT.renderTableHTML(r);
  assert.match(html, /13,000,000/);
  assert.match(html, /極度額13,000,000円/);
});
await t('追加配当表（設例11で仮差押債権者が勝訴）', async () => {
  const input = ex('ex11');
  const a = HT.additionalDistribution(input, HT.distribute(input), { B: { outcome: 'pay' } });
  const zip = await HT.buildXlsx(a.result, JSZip);
  const z2 = await JSZip.loadAsync(await zip.generateAsync({ type: 'nodebuffer' }));
  const sheet = await z2.file('xl/worksheets/sheet1.xml').async('string');
  assert.match(sheet, /追加配当表/);
  assert.match(sheet, /<v>500000<\/v>/);
  const html = HT.renderTableHTML(a.result);
  assert.match(html, /供　託　金/);
  assert.match(html, /400,000/);
});
await t('二重配当表・案分計算結果一覧表・公債権用配当表のシート', async () => {
  for (const [id, names] of [['ex11', ['配当表（甲表）', '配当表（乙表）', '交付と供託の内訳']], ['ex10', ['配当表', '案分計算結果一覧表']], ['ex12', ['配当表', '公債権用配当表']]]) {
    const zip = await HT.buildXlsx(HT.distribute(ex(id)), JSZip);
    const z2 = await JSZip.loadAsync(await zip.generateAsync({ type: 'nodebuffer' }));
    const wb = await z2.file('xl/workbook.xml').async('string');
    for (const n of names) assert.match(wb, new RegExp(`name="${n.replace(/[()（）]/g, '.')}"`), `${id}: ${n}`);
  }
});
await t('手続費用計算書（内訳を入れたとき）', async () => {
  const input = ex('ex1');
  input.costs[0].items = [{ label: '競売申立て', amount: 4000 }, { label: '現況調査料', amount: 396000 }];
  const r = HT.distribute(input);
  assert.equal(r.costStatements.length, 1);
  const html = HT.renderTableHTML(r);
  assert.match(html, /手続費用計算書/);
  assert.match(html, /別紙手続費用計算書のとおり/);
  const zip = await HT.buildXlsx(r, JSZip);
  const z2 = await JSZip.loadAsync(await zip.generateAsync({ type: 'nodebuffer' }));
  assert.match(await z2.file('xl/workbook.xml').async('string'), /手続費用計算書/);
});

await t('次葉の記号（B1、C1…）と改ページ', async () => {
  // 1枚目に A1〜A3、2枚目に B1〜 が載ったものとして記号を改める
  const input = { meta: { procedure: 'security', date: '2026-06-01' }, fund: { price: 10000000 }, costs: [{ label: '手続費用', amount: 300000 }],
    claims: [
      { id: 'A', creditor: 'A', kind: 'SEC', secType: 'MTG', basis: 'applicant', registeredOn: '2015-01-01', principal: 3000000, damages: 2000000, beyond2y: 1000000 },
      { id: 'B', creditor: 'B', kind: 'SEC', secType: 'MTG', registeredOn: '2016-01-01', principal: 3000000, link: { mode: 'sub', to: 'A' } },
      { id: 'C', creditor: 'C', kind: 'SEC', secType: 'MTG', registeredOn: '2017-01-01', principal: 3000000 },
      { id: 'G', creditor: 'G', kind: 'GEN', basis: 'demand', demandOn: '2026-01-01', principal: 9000000 },
    ] };
  const r = HT.distribute(input);
  const codes = HT.tableModel(r).sheets[0].rows.map((x) => x.code);
  const pages = codes.map((c, i) => (i < 3 ? 0 : 1));
  const map = HT.pageCodeMap(codes, pages, r);
  assert.equal(map[codes[0]], 'A1'); assert.equal(map[codes[2]], 'A3'); assert.equal(map[codes[3]], 'B1');
  const rr = HT.recodeResult(r, map);
  rr.pageStarts = { 0: [3] };
  const rows = HT.tableModel(rr).sheets[0].rows;
  assert.deepEqual([...rows.map((x) => x.code)], [...codes.map((c, i) => (i < 3 ? `A${i + 1}` : `B${i - 2}`))]);
  // 行の表示・備考の中の記号も改まる（2年分を超える部分の行は元の抵当権の行を指す）
  const ex = rr.allRows.find((x) => String(x.id).endsWith('#ex'));
  const parentCode = rr.allRows.find((x) => x.id === 'A').code;
  if (ex) assert.ok(ex.label.startsWith(parentCode), ex.label);
  assert.ok(!JSON.stringify(rr.allRows.map((x) => [x.label, x.note])).match(/(^|[^A-Za-z0-9])A([4-9]|\d\d)(?![0-9])/));
  // 金額は変わらない
  assert.deepEqual({ ...rr.paidById }, { ...r.paidById });
  // Excel：改ページ（4行で1件。見出しが5行目、1件目が6行目）と、2ページ目以降の見出し行
  const zip = await HT.buildXlsx(rr, JSZip, { heading: true });
  const out = await JSZip.loadAsync(await zip.generateAsync({ type: 'uint8array' }));
  const sx = await out.file('xl/worksheets/sheet1.xml').async('string');
  assert.ok(sx.includes('<brk id="17" max="16383" man="1"/>'), 'rowBreaks');
  const wb = await out.file('xl/workbook.xml').async('string');
  assert.ok(wb.includes('_xlnm.Print_Titles') && wb.includes('!$5:$5'));
});
console.log(`excel: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
