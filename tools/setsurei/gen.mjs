// docs/設例の計算過程.md（Markdown 版）を作る。中身は tools/setsurei/model.mjs、説明文は narrative.mjs。
// 使い方：node tools/setsurei/gen.mjs            … 書き出す
//         node tools/setsurei/gen.mjs --check    … 書き出した文書が最新かを確かめる（違えば終了コード1）
// PDF 版は node tools/setsurei/pdf.mjs で作る。
import fs from 'node:fs';
import path from 'node:path';
import { documentModel, root } from './model.mjs';

const OUT = path.join(root, 'docs/設例の計算過程.md');
const cell = (s) => String(s == null ? '' : s).replace(/\|/g, '｜').replace(/\r?\n/g, '／');

function section(x) {
  const out = [`<a id="${x.id}"></a>`, '', `### ${x.title}`, ''];
  out.push(`- ${x.facts[0][0]}：${x.facts[0][1]}`);
  out.push(`- ${x.facts[1][0]}：${x.facts[1][1]}　${x.facts[2][0]}：${x.facts[2][1]}`);
  out.push(`- ${x.facts[3][0]}：${x.facts[3][1]}`);
  out.push('', `**事案**　${x.note}`, '', '**計算の過程**', '');
  x.steps.forEach((s, i) => out.push(`(${i + 1}) ${s}`, ''));
  out.push('**結果**', '');
  const { head, rows, numCols } = x.table;
  out.push(`| ${head.join(' | ')} |`, `|${head.map((_, i) => (numCols.includes(i) ? '--:' : '---')).join('|')}|`);
  for (const r of rows) out.push(`| ${r.map(cell).join(' | ')} |`);
  out.push('');
  for (const ex of x.extras) {
    if (ex.items.length === 1 && ex.title === '公債権用配当表') { out.push(`${ex.title}：${cell(ex.items[0])}`, ''); continue; }
    out.push(`${ex.title}：`, '');
    for (const it of ex.items) out.push(`- ${cell(it)}`);
    out.push('');
  }
  return out.join('\n');
}

export function buildMarkdown() {
  const m = documentModel();
  const head = [`# ${m.title}`, '', ...m.intro, '', ...m.notes.map((n) => `- ${n.replace('論点整理（docs/論点整理.md）', '[論点整理](論点整理.md)').replace('（tools/setsurei/gen.mjs・pdf.mjs で作る）', '（`node tools/setsurei/gen.mjs` で作る）')}`),
    '- PDF 版（設例ごとに改ページ、目次付き）：[設例の計算過程.pdf](設例の計算過程.pdf)',
    '', '## 目次（論点の分類）', '', '複数の論点にわたる設例は、関係する分類のそれぞれに挙げている。', ''];
  for (const g of m.groups) head.push(`- ${g.name}：${g.items.map((it) => `[${it.short}](#${it.id})`).join('、')}`);
  head.push('', '## 設例', '');
  return `${head.join('\n')}\n${m.examples.map(section).join('\n')}`.replace(/\n{3,}/g, '\n\n').replace(/\n*$/, '\n');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const text = buildMarkdown();
  if (process.argv.includes('--check')) {
    const cur = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
    if (cur !== text) { console.error('docs/設例の計算過程.md が最新ではありません。node tools/setsurei/gen.mjs で作り直してください。'); process.exit(1); }
    console.log('docs/設例の計算過程.md は最新です。');
  } else {
    fs.writeFileSync(OUT, text);
    console.log(`書き出しました：${path.relative(root, OUT)}`);
  }
}
