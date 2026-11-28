// すべてのテストを順に実行する: node tests/run.mjs
import { spawnSync } from 'node:child_process';
let ok = true;
for (const t of ['engine.mjs', 'excel.mjs', 'privacy.mjs']) {
  const r = spawnSync(process.execPath, [new URL(t, import.meta.url).pathname], { stdio: 'inherit', env: process.env });
  if (r.status !== 0) ok = false;
}
// 設例の計算過程（docs/設例の計算過程.md・.pdf）が設例と計算エンジンの結果に合っているか
{
  const r = spawnSync(process.execPath, [new URL('../tools/setsurei/gen.mjs', import.meta.url).pathname, '--check'], { stdio: 'inherit', env: process.env });
  if (r.status !== 0) ok = false;
  const { sourceHash, SHA } = await import('../tools/setsurei/pdf.mjs');
  const fs = await import('node:fs');
  const saved = fs.existsSync(SHA) ? fs.readFileSync(SHA, 'utf8').trim() : '';
  if (saved !== sourceHash()) { console.error('docs/設例の計算過程.pdf が最新ではありません。node tools/setsurei/pdf.mjs で作り直してください。'); ok = false; }
  else console.log('docs/設例の計算過程.pdf は最新です。');
}
console.log(ok ? 'ALL PASS' : 'FAILED');
process.exit(ok ? 0 : 1);
