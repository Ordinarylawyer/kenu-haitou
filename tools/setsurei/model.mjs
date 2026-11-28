// 設例の計算過程の文書（Markdown 版・PDF 版）の中身を作る。
// 金額の表は、設例（site/js/app/examples.js）を計算エンジンで計算した結果から作るので、アプリの結果と必ず一致する。
// 計算の過程の説明は tools/setsurei/narrative.mjs に書く。
import path from 'node:path';
import { loadHT, root } from '../../tests/load.mjs';
import { NARRATIVE } from './narrative.mjs';

export { root };
export const HT = loadHT([path.join(root, 'site/js/app/examples.js')]);

export const yen = (n) => (n == null || n === '' ? '' : Number(n).toLocaleString('ja-JP'));
const PROC = { security: '担保不動産競売', compulsory: '強制競売', formal: '形式的競売', rentSecurity: '担保不動産収益執行', rentCompulsory: '強制管理' };

export const TITLE = '設例の計算過程';
export const INTRO = [
  'アプリに入っている設例（「テンプレート・設例」→「設例から選ぶ」）について、配当額がどのような順序と考え方で決まるかを、設例ごとに説明する。',
];
export const NOTES = [
  '「計算の過程」は、計算の順序と、そこで使う規則の根拠を書いたもの。規則の結論と根拠の詳細は論点整理（docs/論点整理.md）にあり、各設例の「論点整理」の番号はその論点の番号である。',
  '「結果」の表は、設例をこのアプリの計算エンジンで計算した結果をそのまま載せたもの（tools/setsurei/gen.mjs・pdf.mjs で作る）。アプリの画面・印刷・Excel の配当表と同じ値になる。',
  '設例の当事者・金額は、説明のために作ったもので、実在の事件とは関係がない（判決の事案の数値を使ったものは、その旨を書いている）。',
  '金額は円。按分で生じる1円未満の端数は、初期値の設定（小数点以下の大きい者から1円ずつ配る）による。',
];

// 設例1件分の中身
export function exampleModel(e) {
  const r = HT.distribute(JSON.parse(JSON.stringify(e.input)));
  const meta = e.input.meta || {};
  const steps = NARRATIVE[e.id];
  if (!steps || !steps.length) throw new Error(`${e.id}: 計算の過程の説明がありません（tools/setsurei/narrative.mjs）`);
  const facts = [
    ['論点整理', (e.ronten || []).join('、')],
    ['手続', PROC[meta.procedure] || PROC.security],
    ['書面', r.additional ? '追加配当表' : r.type],
    r.rent ? ['配当等に充てるべき金銭', `${yen(r.fund.total)}円（期間内の収益から公租公課・管理人の報酬・費用等を引いた額）`] : ['売却代金', `${yen(r.fund.total)}円`],
  ];
  const dual = !!r.dual;
  const head = dual
    ? ['記号', '債権者', '債権の種類', '債権額（円）', '甲表（円）', '乙表（円）', '交付する額（円）', '備考']
    : ['記号', '債権者', '債権の種類', '債権額（円）', '配当額等（円）', '備考'];
  const numCols = dual ? [3, 4, 5, 6] : [3, 4];
  const rows = (dual ? r.allRows : r.rows).map((x) => {
    const total = x.type === 'surplus' ? '―' : x.omit ? '（記載省略）' : yen(x.total);
    return dual
      ? [x.code || '', x.payee || '', x.label || '', total, yen(x.paid), yen(x.otsu), yen(x.payNow), x.note || '']
      : [x.code || '', x.payee || '', x.label || '', total, yen(x.paid), x.note || ''];
  });
  const extras = [];
  if (r.excluded && r.excluded.length) extras.push({ title: '配当表に載せない債権者', items: r.excluded.map((x) => `${x.payee}：${x.reason}`) });
  if (r.deposits && r.deposits.length) extras.push({ title: '供託する額', items: r.deposits.map((d) => `${d.code ? `${d.code}　` : ''}${yen(d.amount)}円（${d.reason}）`) });
  if (r.publicGroup && r.publicGroup.rows && r.publicGroup.rows.length) {
    extras.push({ title: '公債権用配当表', items: [`公債権に充てる額 ${yen(r.publicGroup.pool)}円（${r.publicGroup.rows.map((x) => `${x.payee} ${yen(x.paid)}円`).join('、')}）`] });
  }
  return { id: e.id, title: e.title, short: e.title.replace(/^(設例\d+).*$/, '$1'), facts, note: e.note, steps, table: { head, rows, numCols }, extras };
}

export function documentModel() {
  const groups = (HT.EXAMPLE_GROUPS || []).map(([g, ids]) => ({ name: g, items: ids.map((id) => HT.EXAMPLES.find((x) => x.id === id)).filter(Boolean).map((e) => ({ id: e.id, short: e.title.replace(/^(設例\d+).*$/, '$1') })) }));
  return { title: TITLE, intro: INTRO, notes: NOTES, groups, examples: HT.EXAMPLES.map(exampleModel) };
}
