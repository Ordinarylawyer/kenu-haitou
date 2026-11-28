// docs/設例の計算過程.pdf（PDF 版。設例ごとに改ページ、目次・しおり・ページ番号付き）を作る。
// 中身は Markdown 版と同じ（tools/setsurei/model.mjs）。
// 使い方：node tools/setsurei/pdf.mjs
// 必要なもの：Google Chrome（または Chromium。場所は環境変数 CHROME で指定できる）と、pdftotext（poppler。目次のページ番号を求めるのに使う）
// 作った PDF の元になった HTML のハッシュを tools/setsurei/pdf.sha256 に書き、テストで PDF が最新かを確かめる。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { documentModel, root } from './model.mjs';

export const OUT = path.join(root, 'docs/設例の計算過程.pdf');
export const SHA = path.join(root, 'tools/setsurei/pdf.sha256');

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const CSS = `
@page { size: A4; margin: 16mm 14mm 18mm; @bottom-center { content: counter(page); font-size: 9pt; color: #555; } }
@page :first { @bottom-center { content: none; } }
* { box-sizing: border-box; }
body { font-family: "Noto Sans CJK JP", "Noto Sans JP", "Yu Gothic", "Hiragino Sans", sans-serif; font-size: 10pt; line-height: 1.6; color: #111; margin: 0; }
h1 { font-size: 22pt; margin: 40mm 0 10mm; color: #0b3a5b; }
h2 { font-size: 14pt; color: #0b3a5b; border-bottom: 2px solid #0b3a5b; padding-bottom: 2px; margin: 0 0 6mm; }
h3 { font-size: 13pt; color: #0b3a5b; border-bottom: 1.5px solid #0b3a5b; padding-bottom: 2px; margin: 0 0 3mm; }
.cover p { font-size: 11pt; }
.cover ul { padding-left: 1.2em; font-size: 9.5pt; color: #333; }
.newpage { break-before: page; }
.toc { list-style: none; padding: 0; margin: 0; font-size: 9.5pt; }
.toc li { display: flex; align-items: baseline; gap: 4px; line-height: 1.75; }
.toc a { color: #111; text-decoration: none; }
.toc .dots { flex: 1; border-bottom: 1px dotted #999; transform: translateY(-3px); }
.toc .pg { min-width: 2.2em; text-align: right; }
.groups { font-size: 9.5pt; padding-left: 1.2em; }
.groups li { margin-bottom: 2mm; }
.groups a { color: #0b3a5b; }
.facts { display: flex; flex-wrap: wrap; gap: 1mm 6mm; font-size: 9pt; color: #333; margin: 0 0 3mm; padding: 0; list-style: none; }
.facts b { font-weight: 700; color: #0b3a5b; margin-right: 1mm; }
.label { font-weight: 700; color: #0b3a5b; margin: 3mm 0 1mm; }
.note { margin: 0; }
ol.steps { list-style: none; padding: 0; margin: 0; counter-reset: s; }
ol.steps li { counter-increment: s; padding-left: 2.2em; text-indent: -2.2em; margin-bottom: 1.2mm; }
ol.steps li::before { content: "(" counter(s) ")"; display: inline-block; width: 2.2em; text-indent: 0; }
table { width: 100%; table-layout: fixed; border-collapse: collapse; font-size: 8.3pt; line-height: 1.4; margin-top: 1mm; }
th, td { border: 0.6pt solid #666; padding: 1mm 1.2mm; vertical-align: top; }
th { background: #eef3f7; font-weight: 700; text-align: center; }
td.n { text-align: right; white-space: nowrap; }
td { overflow-wrap: anywhere; }
td.c { white-space: nowrap; text-align: center; }
tr { break-inside: avoid; }
.extra { font-size: 9pt; margin: 2mm 0 0; }
.extra ul { margin: 0.5mm 0 0; padding-left: 1.2em; }
`;

// 列の幅（記号・債権者・債権の種類・金額…・備考）
function colgroup(n) {
  const w = n === 8 ? [5, 12, 17, 10, 10, 10, 10, 26] : [5, 14, 21, 12, 12, 36];
  return `<colgroup>${w.map((x) => `<col style="width:${x}%">`).join('')}</colgroup>`;
}

export function buildHtml(pages) {
  const m = documentModel();
  const pg = (id) => (pages && pages[id] ? String(pages[id]) : '');
  const parts = [];
  parts.push(`<section class="cover"><h1>${esc(m.title)}</h1>${m.intro.map((p) => `<p>${esc(p)}</p>`).join('')}<ul>${m.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul><p style="font-size:9pt;color:#555">不動産執行 配当計算（kenu-haitou）　https://ordinarylawyer.github.io/kenu-haitou/</p></section>`);
  parts.push(`<section class="newpage"><h2>目次</h2><ul class="toc">${m.examples.map((x) => `<li><a href="#${x.id}">${esc(x.title)}</a><span class="dots"></span><span class="pg">${pg(x.id)}</span></li>`).join('')}</ul></section>`);
  parts.push(`<section class="newpage"><h2>論点の分類</h2><p style="font-size:9pt">複数の論点にわたる設例は、関係する分類のそれぞれに挙げている。</p><ul class="groups">${m.groups.map((g) => `<li><b>${esc(g.name)}</b><br>${g.items.map((it) => `<a href="#${it.id}">${esc(it.short)}</a>${pg(it.id) ? `（${pg(it.id)}頁）` : ''}`).join('、')}</li>`).join('')}</ul></section>`);
  for (const x of m.examples) {
    const { head, rows, numCols } = x.table;
    parts.push(`<section class="newpage ex" id="${x.id}"><h3>${esc(x.title)}</h3>
<ul class="facts">${x.facts.map(([k, v]) => `<li><b>${esc(k)}</b>${esc(v)}</li>`).join('')}</ul>
<div class="label">事案</div><p class="note">${esc(x.note)}</p>
<div class="label">計算の過程</div><ol class="steps">${x.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
<div class="label">結果</div>
<table>${colgroup(head.length)}<thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((v, i) => `<td class="${numCols.includes(i) ? 'n' : i === 0 ? 'c' : ''}">${esc(v).replace(/\n/g, '<br>')}</td>`).join('')}</tr>`).join('')}</tbody></table>
${x.extras.map((e) => `<div class="extra"><b>${esc(e.title)}</b><ul>${e.items.map((it) => `<li>${esc(it)}</li>`).join('')}</ul></div>`).join('')}
</section>`);
  }
  return `<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8"><title>${esc(m.title)}</title><style>${CSS}</style></head><body>${parts.join('\n')}</body></html>`;
}

// 目次のページ番号を入れる前の HTML（ページ番号に依らない）のハッシュ。PDF が最新かの確認に使う
export function sourceHash() {
  return crypto.createHash('sha256').update(buildHtml(null)).digest('hex');
}

function chromePath() {
  const cands = [process.env.CHROME, '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'].filter(Boolean);
  const p = cands.find((c) => fs.existsSync(c));
  if (!p) throw new Error('Chrome が見つかりません。環境変数 CHROME に場所を指定してください。');
  return p;
}

function render(html, pdf) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'setsurei-'));
  const src = path.join(dir, 'index.html');
  fs.writeFileSync(src, html);
  const r = spawnSync(chromePath(), ['--headless', '--disable-gpu', '--no-sandbox', `--user-data-dir=${path.join(dir, 'profile')}`, '--no-pdf-header-footer',
    '--generate-pdf-document-outline', `--print-to-pdf=${pdf}`, `file://${src}`], { encoding: 'utf8' });
  if (r.status !== 0 || !fs.existsSync(pdf)) throw new Error(`PDF を作れませんでした：${r.stderr}`);
  fs.rmSync(dir, { recursive: true, force: true });
}

// 各設例の見出しが何ページ目にあるか（pdftotext で各ページの最初の行を見る）
function findPages(pdf) {
  const r = spawnSync('pdftotext', ['-layout', pdf, '-'], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error('pdftotext（poppler）が必要です。');
  const pages = {};
  r.stdout.split('\f').forEach((t, i) => {
    const first = t.split('\n').map((s) => s.trim()).find(Boolean) || '';
    const mm = first.match(/^設例(\d+)\s/);
    // 目次の続きのページも「設例N」で始まるので、設例の本文（「計算の過程」）があるページに限る
    if (mm && t.includes('計算の過程') && !pages[`ex${mm[1]}`]) pages[`ex${mm[1]}`] = i + 1;
  });
  return pages;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const tmp = path.join(os.tmpdir(), `setsurei-${process.pid}.pdf`);
  render(buildHtml(null), tmp);
  let pages = findPages(tmp);
  // 目次にページ番号を入れて作り直す（目次の長さは変わらないので、ページ番号はずれない）
  render(buildHtml(pages), OUT);
  const again = findPages(OUT);
  const ids = documentModel().examples.map((x) => x.id);
  const missing = ids.filter((id) => !again[id]);
  if (missing.length) throw new Error(`見出しのページが見つからない設例があります：${missing.join(', ')}`);
  if (ids.some((id) => again[id] !== pages[id])) throw new Error('目次を入れた後にページがずれました。');
  fs.writeFileSync(SHA, `${sourceHash()}\n`);
  fs.rmSync(tmp, { force: true });
  console.log(`書き出しました：${path.relative(root, OUT)}（${Math.max(...Object.values(again))}ページ以上、設例 ${ids.length} 件）`);
}
