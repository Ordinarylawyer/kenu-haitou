// 印刷用のページ組み
// ブラウザのヘッダ・フッタ（URL・日時等）を出さないため、@page の余白を0にし、ページの区切りをここで決める。
// 行の高さを印刷と同じ体裁（.pp）で測って A4 横に詰め、ページ番号（開始番号を指定できる）と、
// 2ページ目以降の列の見出しを付けるかどうかを選べるようにする。
(function (g) {
  'use strict';
  const HT = (g.HT = g.HT || {});

  // 用紙と余白（mm）。CSS の .pp-page と合わせる
  const PAGE_H = 210, MARGIN = 12, FOOT = 8, SLACK = 3;

  // 測ってページに割り付ける。pages：[{ blocks: [{ sec, lead, rows, tail }] }]、sections：ブロックごとの情報
  function layout(doc, html, o) {
    const meas = doc.createElement('div');
    meas.className = 'pp pp-measure';
    meas.innerHTML = html + '<div class="pp-mm"></div>';
    doc.body.appendChild(meas);
    const mm = meas.querySelector('.pp-mm').getBoundingClientRect().height / 100;
    const avail = (PAGE_H - MARGIN * 2 - FOOT - SLACK) * mm;
    const h = (el) => el.getBoundingClientRect().height;
    const outer = (el) => { const cs = g.getComputedStyle(el); return h(el) + parseFloat(cs.marginTop) + parseFloat(cs.marginBottom); };

    // 区切りの単位：ブロック（配当表・乙表・一覧表など）ごとに、表の前の見出し、表の見出し行、本文の行、表の後の注記
    const sections = [...meas.querySelectorAll(':scope > .ht-block')].map((blk, i) => {
      const tbl = blk.querySelector('table');
      const kids = [...blk.children];
      const ti = kids.indexOf(tbl);
      const rows = tbl ? [...tbl.rows] : [];
      const head = rows.filter((r) => r.classList.contains('ht-colhead'));
      const top = rows.filter((r) => r.parentElement.tagName === 'THEAD' && !r.classList.contains('ht-colhead'));
      const units = [];
      rows.filter((r) => r.parentElement.tagName === 'TBODY').forEach((r) => {
        if (r.classList.contains('ht-total') && units.length) units[units.length - 1].push(r); else units.push([r]);
      });
      return { index: i, sheet: blk.dataset.sheet == null ? -1 : Number(blk.dataset.sheet), table: tbl, lead: kids.slice(0, ti < 0 ? kids.length : ti), top, head, units, tail: ti < 0 ? [] : kids.slice(ti + 1), newPage: i > 0 && blk.classList.contains('ht-newpage') };
    });

    const pages = [];
    let cur = null;
    const newPage = () => { cur = { blocks: [], used: 0 }; pages.push(cur); };
    const sum = (arr, f) => arr.reduce((s, x) => s + f(x), 0);
    sections.forEach((sec) => {
      if (!cur || sec.newPage) newPage();
      const headH = sum(sec.head, h);
      let blk = { sec, lead: sec.lead, rows: [...sec.top, ...sec.head], tail: [] };
      cur.blocks.push(blk);
      cur.used += sum(sec.lead, outer) + sum(sec.top, h) + headH;
      sec.units.forEach((u) => {
        const uh = sum(u, h);
        const hasBody = blk.rows.length > sec.top.length + sec.head.length;
        if (cur.used + uh > avail && hasBody) {
          newPage();
          blk = { sec, lead: [], rows: o.heading ? [...sec.head] : [], tail: [] };
          cur.blocks.push(blk);
          cur.used = o.heading ? headH : 0;
        }
        blk.rows.push(...u);
        cur.used += uh;
      });
      sec.tail.forEach((t) => {
        const th = outer(t);
        if (cur.used + th > avail) { newPage(); blk = { sec, lead: [], rows: [], tail: [] }; cur.blocks.push(blk); cur.used = 0; }
        blk.tail.push(t);
        cur.used += th;
      });
    });
    return { meas, pages, sections };
  }

  HT.buildPrintPages = function (target, html, opts) {
    const o = Object.assign({ pageNo: true, start: 1, heading: true }, opts || {});
    const doc = target.ownerDocument;
    const { meas, pages } = layout(doc, html, o);
    try {
      const colgroup = (t) => { const c = t && t.querySelector('colgroup'); return c ? c.outerHTML : ''; };
      const start = Math.max(1, Math.floor(Number(o.start) || 1));
      target.innerHTML = pages.map((p, i) => `<section class="pp-page"><div class="pp-body">${p.blocks.map((b) => `${b.lead.map((e) => e.outerHTML).join('')}${b.rows.length ? `<table class="${b.sec.table.className}">${colgroup(b.sec.table)}<tbody>${b.rows.map((r) => r.outerHTML).join('')}</tbody></table>` : ''}${b.tail.map((e) => e.outerHTML).join('')}`).join('')}</div>${o.pageNo ? `<div class="pp-no">- ${start + i} -</div>` : ''}</section>`).join('');
      return pages.length;
    } finally {
      meas.remove();
    }
  };

  // 配当表の各シート（甲表・乙表）の債権者の行が、そのシートの何枚目に載るか（0から）を測る
  function sheetPageOf(doc, html, o) {
    const { meas, pages, sections } = layout(doc, html, o);
    try {
      const out = {};
      for (const sec of sections.filter((x) => x.sheet >= 0)) {
        const arr = [];
        let k = -1;
        for (const p of pages) {
          const bs = p.blocks.filter((b) => b.sec === sec);
          if (!bs.length) continue;
          k++;
          for (const b of bs) for (const r of b.rows) if (r.classList.contains('ht-rec')) arr.push(k);
        }
        out[sec.sheet] = arr;
      }
      return out;
    } finally {
      meas.remove();
    }
  }

  // 配当表が次葉にわたるときは、次葉の記号を B1、C1…と改める（1枚目は A1 から）。
  // 記号は配当表（二重配当表では甲表）の行の並びで決め、他の表・備考・行の表示の中の記号も同じに改める。
  // 改めた結果を印刷と同じ体裁で測り直し、ページの区切りが変わらなくなるまで繰り返す。
  // 返す結果には、シートごとの改ページの位置（行の番号）を pageStarts として付ける（画面の表示と Excel の改ページに使う）
  HT.paginateResult = function (result, opts, doc) {
    doc = doc || g.document;
    if (!result || !doc) return result;
    const o = Object.assign({ heading: true }, opts || {});
    const orig = HT.tableModel(result).sheets.map((s) => s.rows.map((r) => r.code));
    let cur = result, prevKey = '';
    for (let it = 0; it < 5; it++) {
      const pg = sheetPageOf(doc, HT.renderTableHTML(cur), o);
      const key = JSON.stringify(pg);
      if (key === prevKey) break;
      prevKey = key;
      const map = HT.pageCodeMap(orig[0] || [], pg[0] || [], result);
      cur = HT.recodeResult(result, map);
      cur.pageStarts = Object.fromEntries(Object.entries(pg).map(([sh, arr]) => [sh, arr.map((p, i) => (i && p !== arr[i - 1] ? i : -1)).filter((i) => i > 0)]));
    }
    return cur;
  };
})(typeof window !== 'undefined' ? window : globalThis);
