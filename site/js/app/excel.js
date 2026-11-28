// 配当表を Excel（.xlsx）にする。JSZip で OOXML を直接組み立てる（ひな形ファイルは使わない）
// 書式は画面の配当表と同じ（園部厚「書式 不動産執行の実務〔全訂12版〕」の書式88）。A4 横・1ページ幅
// 1件の債権を4行（費用・利息・損害金・元本）で表す
(function (g) {
  'use strict';
  const HT = (g.HT = g.HT || {});

  const x = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const COL = (c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[c] || ('A' + 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[c - 26]);
  const ref = (c, r) => `${COL(c)}${r}`;

  // 罫線：0 なし 1 四方 2 左右上 3 左右 4 左右下 5 左右上＋下は点線
  // スタイル番号（cellXfs の並び）
  const S = {
    plain: 0,
    box: 1, boxC: 2, boxTop: 3, boxR: 4,           // 文字（四方罫線）：左寄せ・中央・上寄せ・右寄せ
    title: 5,                                      // 表題
    numTop: 6, numMid: 7, numBot: 8,               // 数値（縦に4段）
    numBox: 9, numBoxBottom: 10,                   // 数値（四方・下寄せ）
    whoTop: 11, whoBot: 12,                        // 債権者（上段・下段）
    note: 13, head: 14, headStack: 15,
  };
  const XF = [
    ['0', 0, 0, ''],
    ['0', 0, 1, '<alignment vertical="center" wrapText="1"/>'],
    ['0', 0, 1, '<alignment horizontal="center" vertical="center" wrapText="1"/>'],
    ['0', 0, 1, '<alignment vertical="top" wrapText="1"/>'],
    ['0', 0, 1, '<alignment horizontal="right" vertical="center" wrapText="1"/>'],
    ['0', 1, 1, '<alignment horizontal="center" vertical="center"/>'],
    ['164', 0, 2, '<alignment vertical="center"/>'],
    ['164', 0, 3, '<alignment vertical="center"/>'],
    ['164', 0, 4, '<alignment vertical="center"/>'],
    ['164', 0, 1, '<alignment vertical="center"/>'],
    ['164', 0, 1, '<alignment vertical="bottom"/>'],
    ['0', 0, 5, '<alignment vertical="center" wrapText="1"/>'],
    ['0', 0, 4, '<alignment vertical="top" wrapText="1"/>'],
    ['0', 2, 1, '<alignment vertical="top" wrapText="1"/>'],
    ['0', 0, 1, '<alignment horizontal="center" vertical="bottom" wrapText="1"/>'],
    ['0', 2, 1, '<alignment horizontal="left" vertical="center" wrapText="1"/>'],
  ];
  const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0"/></numFmts>
<fonts count="3">
<font><sz val="10.5"/><name val="ＭＳ 明朝"/><family val="1"/><charset val="128"/></font>
<font><sz val="16"/><name val="ＭＳ 明朝"/><family val="1"/><charset val="128"/></font>
<font><sz val="9"/><name val="ＭＳ 明朝"/><family val="1"/><charset val="128"/></font>
</fonts>
<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>
<borders count="6">
<border><left/><right/><top/><bottom/><diagonal/></border>
<border><left style="thin"/><right style="thin"/><top style="thin"/><bottom style="thin"/><diagonal/></border>
<border><left style="thin"/><right style="thin"/><top style="thin"/><bottom/><diagonal/></border>
<border><left style="thin"/><right style="thin"/><top/><bottom/><diagonal/></border>
<border><left style="thin"/><right style="thin"/><top/><bottom style="thin"/><diagonal/></border>
<border><left style="thin"/><right style="thin"/><top style="thin"/><bottom style="hair"/><diagonal/></border>
</borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="${XF.length}">
${XF.map(([nf, font, border, al]) => `<xf numFmtId="${nf}" fontId="${font}" fillId="0" borderId="${border}" xfId="0"${nf !== '0' ? ' applyNumberFormat="1"' : ''}${font ? ' applyFont="1"' : ''}${border ? ' applyBorder="1"' : ''}${al ? ' applyAlignment="1"' : ''}>${al}</xf>`).join('\n')}
</cellXfs>
<cellStyles count="1"><cellStyle name="標準" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

  // シートを組み立てる小道具
  function Sheet() {
    const cells = new Map(); // "r:c" -> {v, s, n}
    const merges = [];
    const heights = {};
    const put = (r, c, v, s, n) => cells.set(`${r}:${c}`, { r, c, v, s, n });
    const box = (r1, c1, r2, c2, v, s, n) => {
      for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) put(r, c, r === r1 && c === c1 ? v : null, s, n);
      if (r1 !== r2 || c1 !== c2) merges.push(`${ref(c1, r1)}:${ref(c2, r2)}`);
    };
    const xml = (widths, opt = {}) => {
      const byRow = {};
      for (const cell of cells.values()) (byRow[cell.r] = byRow[cell.r] || []).push(cell);
      const rowsXml = Object.keys(byRow).map(Number).sort((a, b) => a - b).map((r) => {
        const cs = byRow[r].sort((a, b) => a.c - b.c).map((cell) => {
          const a = ref(cell.c, r);
          if (cell.v == null || cell.v === '') return `<c r="${a}" s="${cell.s}"/>`;
          if (cell.n) return `<c r="${a}" s="${cell.s}"><v>${Number(cell.v)}</v></c>`;
          return `<c r="${a}" s="${cell.s}" t="inlineStr"><is><t xml:space="preserve">${x(cell.v)}</t></is></c>`;
        }).join('');
        const h = heights[r];
        return `<row r="${r}"${h ? ` ht="${h}" customHeight="1"` : ''}>${cs}</row>`;
      }).join('');
      const lastRow = Math.max(...[...cells.values()].map((c) => c.r));
      return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>
<dimension ref="A1:${COL(widths.length - 1)}${lastRow}"/>
<sheetViews><sheetView workbookViewId="0" showGridLines="0"/></sheetViews>
<sheetFormatPr defaultRowHeight="16"/>
<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>
<sheetData>${rowsXml}</sheetData>
${merges.length ? `<mergeCells count="${merges.length}">${merges.map((mm) => `<mergeCell ref="${mm}"/>`).join('')}</mergeCells>` : ''}
<printOptions horizontalCentered="1"/>
<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/>
<pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>
${opt.footer ? `<headerFooter><oddFooter>${x(opt.footer)}</oddFooter></headerFooter>` : ''}
${opt.breaks && opt.breaks.length ? `<rowBreaks count="${opt.breaks.length}" manualBreakCount="${opt.breaks.length}">${opt.breaks.map((b) => `<brk id="${b}" max="16383" man="1"/>`).join('')}</rowBreaks>` : ''}
</worksheet>`;
    };
    return { put, box, heights, xml };
  }

  // 配当表（甲表・乙表を含む）のシート
  HT.buildSheetXml = function (m, s) {
    const sh = Sheet();
    const { put, box, heights } = sh;
    const f = m.fund;
    box(1, 0, 4, 1, [m.date, m.court, '', `${m.signerTitle}　${m.signer}`].join('\n'), S.boxTop);
    box(1, 2, 1, 3, m.caseNos.join('\n'), S.boxR);
    box(2, 2, 2, 3, m.property, S.boxR);
    box(3, 2, 4, 3, [s.title.split('').join('　'), s.subtitle, s.agreeNote, s.attach ? `（${s.attach}）` : ''].filter(Boolean).join('\n'), S.title);
    m.fundRows.forEach(([l, v], i) => {
      put(1 + i, 4, l, S.box);
      put(1 + i, 5, v, S.numBox, true);
    });
    for (let r = 1; r <= 4; r++) heights[r] = 22;
    if (s.subtitle || s.attach) heights[3] = 30;
    put(5, 0, '順位', S.boxC);
    put(5, 1, '債　権　者\n―――――――――――\n債権の種類', S.headStack);
    put(5, 2, '費　　用（円）\n利　　息（円）\n損 害 金（円）\n元　　本（円）', S.headStack);
    put(5, 3, '合　計（円）', S.head);
    put(5, 4, '配当実施額等（円）', S.head);
    put(5, 5, '備　　　考', S.head);
    heights[5] = 66;
    let r = 6;
    for (const row of s.rows) {
      box(r, 0, r + 3, 0, row.rank, S.boxC);
      box(r, 1, r + 1, 1, row.payee, S.whoTop);
      box(r + 2, 1, r + 3, 1, [row.label, row.code].filter(Boolean).join('\n'), S.whoBot);
      row.stack.forEach((v, i) => put(r + i, 2, v, i === 0 ? S.numTop : i === 3 ? S.numBot : S.numMid, v != null));
      box(r, 3, r + 3, 3, row.omitText || row.total, row.omitText ? S.boxR : S.numBoxBottom, !row.omitText);
      box(r, 4, r + 3, 4, row.paid, S.numBoxBottom, true);
      box(r, 5, r + 3, 5, row.note, S.note);
      for (let k = 0; k < 4; k++) heights[r + k] = 15;
      r += 4;
    }
    put(r, 0, '', S.box); put(r, 1, '合　　　　計', S.boxC); put(r, 2, '', S.box);
    put(r, 3, '', S.box); put(r, 4, s.paidTotal, S.numBox, true); put(r, 5, '', S.box);
    heights[r] = 20;
    s.footnotes.forEach((n, i) => put(r + 1 + i, 0, n, S.plain));
    // 印刷と同じ位置で改ページする（次葉の記号 B1、C1…と合わせる）。行の高さが違うため、ずれることがある
    const breaks = (s.pageStarts || []).map((i) => 5 + 4 * i);
    return sh.xml([6, 34, 15, 15, 17, 34], { breaks });
  };

  // 案分計算結果一覧表
  HT.buildUnitTableXml = function (m) {
    const t = m.unitTable;
    const us = t.units;
    const sh = Sheet();
    const { put, box, heights } = sh;
    box(1, 0, 1, us.length + 1, '案分計算結果一覧表', S.title);
    heights[1] = 26;
    put(2, 0, m.caseNos.join('　'), S.plain);
    put(3, 0, '項　　目', S.boxC);
    us.forEach((u, i) => put(3, 1 + i, [u.name, u.owner ? `${u.owner}${u.share ? `（持分${u.share}）` : ''}` : ''].filter(Boolean).join('\n'), S.boxC));
    put(3, us.length + 1, '合　　計', S.boxC);
    heights[3] = 32;
    let r = 4;
    if (us.some((u) => u.basePrice)) {
      put(r, 0, '売却基準価額（内訳価額）', S.box);
      us.forEach((u, i) => put(r, 1 + i, u.basePrice || '', S.numBox, !!u.basePrice));
      put(r, us.length + 1, us.reduce((s, u) => s + u.basePrice, 0), S.numBox, true); r++;
    }
    put(r, 0, '売却代金', S.box);
    us.forEach((u, i) => put(r, 1 + i, u.price, S.numBox, true));
    put(r, us.length + 1, us.reduce((s, u) => s + u.price, 0), S.numBox, true); r++;
    for (const row of t.rows) {
      put(r, 0, `${row.payee}　${row.code}`, S.box);
      us.forEach((u, i) => { const v = row.byUnit ? row.byUnit[u.id] : null; put(r, 1 + i, v == null ? '―' : v, v == null ? S.boxC : S.numBox, v != null); });
      put(r, us.length + 1, row.total, S.numBox, true); r++;
    }
    put(r, 0, '配当額等合計', S.box);
    us.forEach((u, i) => put(r, 1 + i, t.rows.reduce((s, x) => s + ((x.byUnit || {})[u.id] || 0), 0), S.numBox, true));
    put(r, us.length + 1, t.rows.reduce((s, x) => s + x.total, 0), S.numBox, true);
    put(r + 1, 0, '（注）―は、その物件に権利を有しないことを示す。共通の手続費用は各物件の売却代金に応じて割り付けた。', S.plain);
    return sh.xml([34, ...us.map(() => 16), 16]);
  };

  // 公債権用配当表
  HT.buildPublicGroupXml = function (m) {
    const p = m.publicGroup;
    const sh = Sheet();
    const { put, box, heights } = sh;
    box(1, 0, 1, 4, '公債権用配当表', S.title);
    heights[1] = 26;
    put(2, 0, `${m.caseNos.join('　')}　　公債権の配当財団　${p.pool.toLocaleString('ja-JP')}円`, S.plain);
    put(3, 0, '債　権　者\n―――――――――――\n法定納期限等／公租・公課', S.headStack);
    put(3, 1, '費　　用（円）\n加算税等（円）\n延滞税等（円）\n本　　税（円）', S.headStack);
    put(3, 2, '合　計（円）', S.head); put(3, 3, '配当実施額等（円）', S.head); put(3, 4, '備　　考', S.head);
    heights[3] = 66;
    let r = 4;
    for (const row of p.rows) {
      box(r, 0, r + 1, 0, row.payee, S.whoTop);
      box(r + 2, 0, r + 3, 0, `${row.label}\n${row.kindLabel}`, S.whoBot);
      [row.cost, row.interest, row.damages, row.principal].forEach((v, i) => put(r + i, 1, v, i === 0 ? S.numTop : i === 3 ? S.numBot : S.numMid, true));
      box(r, 2, r + 3, 2, row.total, S.numBoxBottom, true);
      box(r, 3, r + 3, 3, row.paid, S.numBoxBottom, true);
      box(r, 4, r + 3, 4, row.note, S.note);
      for (let k = 0; k < 4; k++) heights[r + k] = 15;
      r += 4;
    }
    put(r, 0, '合　　計', S.boxC); put(r, 1, '', S.box); put(r, 2, '', S.box); put(r, 3, p.rows.reduce((s, x) => s + x.paid, 0), S.numBox, true); put(r, 4, '', S.box);
    if (p.note) put(r + 1, 0, p.note, S.plain);
    return sh.xml([34, 15, 15, 17, 30]);
  };

  // 配当金の交付と供託の内訳
  HT.buildDeliveryXml = function (m) {
    const d = m.delivery;
    const sh = Sheet();
    const { put, box, heights } = sh;
    box(1, 0, 1, 4, '配当金の交付と供託の内訳', S.title);
    heights[1] = 26;
    const off = !!d.offset;
    const heads = ['記号', '債権者・債権の種類', '交付する額（円）', ...(off ? ['差引額（円）'] : []), '供託する額（円）', '供託の事由'];
    heads.forEach((v, i) => put(2, i, v, S.boxC));
    const k = off ? 1 : 0;
    let r = 3;
    for (const row of d.rows) {
      put(r, 0, row.code, S.boxC); put(r, 1, `${row.payee}\n${row.label}`, S.box); put(r, 2, row.now, S.numBox, true);
      if (off) put(r, 3, row.offset || '', S.numBox, !!row.offset);
      put(r, 3 + k, row.held || '', S.numBox, !!row.held); put(r, 4 + k, row.reason, S.box);
      heights[r] = 30; r++;
    }
    if (d.dual && d.dual.dep6) { put(r, 0, '', S.box); put(r, 1, '仮差押えの本案の結果により配当額が変動する部分', S.box); put(r, 2, '', S.box); put(r, 3, d.dual.dep6, S.numBox, true); put(r, 4, HT.HOLD_LABEL.dual, S.box); r++; }
    if (off) put(r + 1, 0, `差引納付（民執法78条4項）：代金 ${m.fund.price.toLocaleString('ja-JP')}円 ＝ 買受申出保証金 ${d.offset.guarantee.toLocaleString('ja-JP')}円 ＋ 配当期日に納付する額 ${d.offset.pay.toLocaleString('ja-JP')}円 ＋ 差引額 ${d.offset.offsetTotal.toLocaleString('ja-JP')}円`, S.plain);
    put(r + 2, 0, '（注）この表は計算の内訳であり、配当表の一部ではない。', S.plain);
    return sh.xml(off ? [7, 46, 16, 16, 16, 40] : [7, 46, 16, 16, 40]);
  };

  // 手続費用計算書（書式90。番号・項目・金額・備考）
  HT.buildCostStatementXml = function (m, cs) {
    const sh = Sheet();
    const { put, box, heights } = sh;
    box(1, 0, 1, 1, '手続費用計算書', S.title);
    put(1, 3, `事件番号：${m.caseNos.join('　')}`, S.plain);
    put(2, 3, `債　権　者：${cs.payee}`, S.plain);
    heights[1] = 24;
    put(3, 0, '番号', S.boxC); put(3, 1, '項　　　　目', S.boxC); put(3, 2, '金　額（円）', S.boxC); put(3, 3, '備　　　　考', S.boxC);
    const rows = cs.items.slice();
    while (rows.length < HT.COST_STATEMENT_MIN_ROWS) rows.push(null);
    let r = 4;
    rows.forEach((it, i) => {
      put(r, 0, it ? i + 1 : '', S.boxC, !!it); put(r, 1, it ? it.label : '', S.box); put(r, 2, it ? it.amount : '', S.numBox, !!it); put(r, 3, it ? it.note : '', S.box);
      heights[r] = 20; r++;
    });
    put(r, 0, '', S.box); put(r, 1, '合　　　　計', S.boxC); put(r, 2, cs.amount, S.numBox, true); put(r, 3, '', S.box);
    heights[r] = 20;
    return sh.xml([7, 46, 16, 40]);
  };

  HT.buildXlsx = async function (result, JSZip, opts) {
    const o = Object.assign({ heading: true }, opts || {});
    const m = HT.tableModel(result);
    const sheets = m.sheets.map((s, i) => ({ name: m.sheets.length > 1 ? (i ? '配当表（乙表）' : '配当表（甲表）') : s.title, xml: HT.buildSheetXml(m, s) }));
    if (m.unitTable) sheets.push({ name: '案分計算結果一覧表', xml: HT.buildUnitTableXml(m) });
    if (m.publicGroup) sheets.push({ name: '公債権用配当表', xml: HT.buildPublicGroupXml(m) });
    if (m.delivery) sheets.push({ name: '交付と供託の内訳', xml: HT.buildDeliveryXml(m) });
    m.costStatements.forEach((cs, i, all) => sheets.push({ name: all.length > 1 ? `手続費用計算書${i + 1}` : '手続費用計算書', xml: HT.buildCostStatementXml(m, cs) }));
    const zip = new JSZip();
    zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
${sheets.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('\n')}
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`);
    zip.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`);
    zip.file('xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets>${sheets.map((s, i) => `<sheet name="${x(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>
${o.heading ? `<definedNames>${m.sheets.map((s, i) => `<definedName name="_xlnm.Print_Titles" localSheetId="${i}">'${x(sheets[i].name)}'!$5:$5</definedName>`).join('')}</definedNames>` : ''}
</workbook>`);
    zip.file('xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${sheets.map((s, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('\n')}
<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`);
    zip.file('xl/styles.xml', STYLES);
    sheets.forEach((s, i) => zip.file(`xl/worksheets/sheet${i + 1}.xml`, s.xml));
    return zip;
  };
})(typeof window !== 'undefined' ? window : globalThis);
