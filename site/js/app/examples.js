// 設例（画面の「設例から選ぶ」とテストの両方が使う）
// expect: 債権の id ごとの配当実施額等（円）、type: 書面の種類、surplus: 剰余金・分配金（名前 → 額）、
// unit: 物件ごとの配当額（id → { 物件 id: 額 }）、dual: 二重配当表の交付額・供託額
// 名前・事件番号はすべて架空。文献・判例の数値を使ったものは、金額・日付をそのままにして名前を変えている
(function (g) {
  'use strict';
  const HT = (g.HT = g.HT || {});
  const meta = (o) => Object.assign({ procedure: 'security', date: '2026-12-10', court: '○○地方裁判所第○民事部', signer: '', caseNos: '令和7年（ケ）第100号', propertyLabel: '物件1', debtor: '債務者甲', owner: '所有者甲', cutoff: '2026-03-31', seizureRegOn: '2025-12-01' }, o || {});

  HT.EXAMPLES = [
    {
      id: 'ex1', title: '設例1 抵当権・根抵当権の配当（極度額）', ronten: ['4-3', '5-2'],
      note: '手続費用40万円、抵当権（損害金は最後の2年分）、根抵当権（極度額1300万円）、後順位の抵当権。売却代金2000万円',
      input: {
        meta: meta({ date: '2026-12-10' }),
        fund: { price: 20000000 },
        costs: [{ payee: '申立債権者 H債権回収株式会社', label: '手続費用', amount: 400000 }],
        claims: [
          { id: 'a', creditor: 'H債権回収株式会社（委託者 T信用保証株式会社）', kind: 'SEC', secType: 'MTG', basis: 'applicant', registeredOn: '1988-04-04', damages: 400000, principal: 5000000 },
          { id: 'b', creditor: '株式会社K銀行', kind: 'SEC', secType: 'RMTG', registeredOn: '1993-08-04', maxAmount: 13000000, interest: 10000000, principal: 12000000 },
          { id: 'c', creditor: '株式会社Sクレジット', kind: 'SEC', secType: 'MTG', registeredOn: '2004-07-16', damages: 600000, principal: 3000000 },
        ],
      },
      expect: { type: '配当表', paid: { a: 5400000, b: 13000000, c: 1200000 } },
    },
    {
      id: 'ex2', title: '設例2 抵当権と租税（交付要求先着手）', ronten: ['4-4', '4-6'],
      note: '法定納期限等が抵当権の設定登記より後の国税と市税。交付要求の先後で国税が先',
      input: {
        meta: meta(),
        fund: { price: 15000000 },
        costs: [{ payee: '申立債権者 V信用金庫', label: '手続費用', amount: 500000 }],
        claims: [
          { id: 'a', creditor: 'V信用金庫', kind: 'SEC', secType: 'MTG', basis: 'applicant', registeredOn: '1990-05-15', damages: 2800000, principal: 10000000 },
          { id: 't1', creditor: '○○税務署', kind: 'TAX', legalDue: '1998-05-08', legalDueTo: '2004-07-31', demandAt: '2026-02-01', damages: 100000, principal: 1500000 },
          { id: 't2', creditor: '○○市', kind: 'TAX', legalDue: '2001-04-01', legalDueTo: '2004-03-31', demandAt: '2026-02-05', damages: 100000, principal: 1000000 },
        ],
      },
      expect: { type: '配当表', paid: { a: 12800000, t1: 1600000, t2: 100000 } },
    },
    {
      id: 'ex3', title: '設例3 売却代金交付計算書（剰余金あり）', ronten: ['1-1'],
      note: '全債権者の債権と手続費用を弁済できるので弁済金交付。剰余金は所有者へ',
      input: {
        meta: meta({ owner: '所有者乙山', debtor: '所有者乙山' }),
        fund: { price: 13000000 },
        costs: [{ payee: '申立債権者 T信用保証株式会社', label: '手続費用', amount: 400000 }],
        claims: [
          { id: 'a', creditor: 'T信用保証株式会社', kind: 'SEC', secType: 'MTG', basis: 'applicant', registeredOn: '1988-04-04', damages: 600000, principal: 10000000 },
          { id: 't', creditor: '○○市', kind: 'TAX', legalDue: '1996-04-30', legalDueTo: '2002-05-31', demandAt: '2026-01-20', cost: 1000, damages: 100000, principal: 500000 },
        ],
      },
      expect: { type: '売却代金交付計算書', paid: { a: 10600000, t: 601000 }, surplus: { 所有者乙山: 1399000 } },
    },
    {
      id: 'ex4', title: '設例4 共同抵当の同時配当（民法392条1項）', ronten: ['6-1'],
      note: '甲（600万円）・乙（400万円）に共同抵当（500万円）、甲に後順位の抵当権（400万円）、乙に後順位の抵当権（300万円）。いずれも債務者所有',
      input: {
        meta: meta({ debtor: '債務者丁原', owner: '債務者丁原', propertyLabel: '物件1、2' }),
        fund: { price: 10000000 },
        units: [{ id: 'u1', name: '物件1（甲）', owner: '債務者丁原', price: 6000000 }, { id: 'u2', name: '物件2（乙）', owner: '債務者丁原', price: 4000000 }],
        claims: [
          { id: 'A', creditor: 'A', kind: 'SEC', secType: 'MTG', basis: 'applicant', registeredOn: '2010-01-01', principal: 5000000, units: ['u1', 'u2'], debtorName: '債務者丁原' },
          { id: 'B', creditor: 'B', kind: 'SEC', secType: 'MTG', registeredOn: '2011-01-01', principal: 4000000, units: ['u1'] },
          { id: 'C', creditor: 'C', kind: 'SEC', secType: 'MTG', registeredOn: '2011-01-01', principal: 3000000, units: ['u2'] },
        ],
      },
      expect: { type: '配当表', paid: { A: 5000000, B: 3000000, C: 2000000 }, unit: { A: { u1: 3000000, u2: 2000000 } } },
    },
    {
      id: 'ex5', title: '設例5 債務者所有物件と物上保証人所有物件の共同抵当', ronten: ['6-2'],
      note: '甲（債務者C所有・250万円）、乙（物上保証人D所有・300万円）に共同抵当（400万円）、甲に後順位の抵当権（300万円）。債務者所有物件から先に割り付ける',
      input: {
        meta: meta({ debtor: 'C', owner: 'C', propertyLabel: '物件1、2' }),
        fund: { price: 5500000 },
        units: [{ id: 'u1', name: '物件1（甲）', owner: 'C', price: 2500000 }, { id: 'u2', name: '物件2（乙）', owner: 'D', price: 3000000 }],
        claims: [
          { id: 'A', creditor: 'A', kind: 'SEC', secType: 'MTG', basis: 'applicant', registeredOn: '2010-01-01', principal: 4000000, units: ['u1', 'u2'], debtorName: 'C' },
          { id: 'B', creditor: 'B', kind: 'SEC', secType: 'MTG', registeredOn: '2011-01-01', principal: 3000000, units: ['u1'] },
        ],
      },
      expect: { paid: { A: 4000000, B: 0 }, unit: { A: { u1: 2500000, u2: 1500000 } }, surplus: { D: 1500000 } },
    },
    {
      id: 'ex6', title: '設例6 物上保証人所有物件の後順位抵当権者', ronten: ['6-2'],
      note: '甲（債務者D所有・400万円）、乙（物上保証人E所有・250万円）に共同抵当（350万円）、甲に後順位B（300万円）、乙に後順位C（150万円。債務者E）',
      input: {
        meta: meta({ debtor: 'D', owner: 'D', propertyLabel: '物件1、2' }),
        fund: { price: 6500000 },
        units: [{ id: 'u1', name: '物件1（甲）', owner: 'D', price: 4000000 }, { id: 'u2', name: '物件2（乙）', owner: 'E', price: 2500000 }],
        claims: [
          { id: 'A', creditor: 'A', kind: 'SEC', secType: 'MTG', basis: 'applicant', registeredOn: '2010-01-01', principal: 3500000, units: ['u1', 'u2'], debtorName: 'D' },
          { id: 'B', creditor: 'B', kind: 'SEC', secType: 'MTG', registeredOn: '2011-01-01', principal: 3000000, units: ['u1'] },
          { id: 'C', creditor: 'C', kind: 'SEC', secType: 'MTG', registeredOn: '2011-01-01', principal: 1500000, units: ['u2'] },
        ],
      },
      expect: { paid: { A: 3500000, B: 500000, C: 1500000 }, unit: { A: { u1: 3500000, u2: 0 } }, surplus: { E: 1000000 } },
    },
    {
      id: 'ex7', title: '設例7 異なる物上保証人の所有物件の共同抵当', ronten: ['6-2'],
      note: '債務者Cの債務のため、D所有の甲（600万円）とE所有の乙（400万円）に共同抵当（500万円）、甲に後順位の抵当権（400万円）。価額に応じて割り付ける（民法501条3項3号）',
      input: {
        meta: meta({ debtor: 'C', owner: 'D', propertyLabel: '物件1、2' }),
        fund: { price: 10000000 },
        units: [{ id: 'u1', name: '物件1（甲）', owner: 'D', price: 6000000 }, { id: 'u2', name: '物件2（乙）', owner: 'E', price: 4000000 }],
        claims: [
          { id: 'A', creditor: 'A', kind: 'SEC', secType: 'MTG', basis: 'applicant', registeredOn: '2010-01-01', principal: 5000000, units: ['u1', 'u2'], debtorName: 'C' },
          { id: 'B', creditor: 'B', kind: 'SEC', secType: 'MTG', registeredOn: '2011-01-01', principal: 4000000, units: ['u1'] },
        ],
      },
      expect: { paid: { A: 5000000, B: 3000000 }, unit: { A: { u1: 3000000, u2: 2000000 } }, surplus: { E: 2000000 } },
    },
    {
      id: 'ex8', title: '設例8 共同抵当の順位が入れ違う場合（たすきがけ・全額を受けられる）', ronten: ['6-3'],
      note: '甲（1100万円）でA（900万円）・B（400万円）、乙（1000万円）でB・Aの順。Bが先に共同担保となった。Bにだけ民法392条1項を当てる。甲の後順位C（500万円）、乙の後順位D（300万円）',
      input: {
        meta: meta({ propertyLabel: '物件1、2' }),
        fund: { price: 21000000 },
        units: [{ id: 'u1', name: '物件1（甲）', owner: '所有者甲', price: 11000000 }, { id: 'u2', name: '物件2（乙）', owner: '所有者甲', price: 10000000 }],
        claims: [
          { id: 'A', creditor: 'A', kind: 'SEC', secType: 'MTG', basis: 'applicant', registeredOn: '2010-01-01', principal: 9000000, units: ['u1', 'u2'], unitReg: { u2: { registeredOn: '2012-01-01' } }, jointSince: '2012-01-01' },
          { id: 'B', creditor: 'B', kind: 'SEC', secType: 'MTG', registeredOn: '2011-01-01', principal: 4000000, units: ['u1', 'u2'], unitReg: { u2: { registeredOn: '2009-01-01' } }, jointSince: '2011-01-01' },
          { id: 'C', creditor: 'C', kind: 'SEC', secType: 'MTG', registeredOn: '2013-01-01', principal: 5000000, units: ['u1'] },
          { id: 'D', creditor: 'D', kind: 'SEC', secType: 'MTG', registeredOn: '2013-01-01', principal: 3000000, units: ['u2'] },
        ],
      },
      expect: { paid: { A: 9000000, B: 4000000, C: 1333333, D: 3000000 }, unit: { B: { u1: 666667, u2: 3333333 } } },
    },
    {
      id: 'ex9', title: '設例9 共同抵当の順位が入れ違う場合（たすきがけ・全額を受けられない）', ronten: ['6-3'],
      note: '甲（900万円）でA（1100万円）・B（700万円）、乙（600万円）でB・Aの順。甲の後順位C（400万円）、乙の後順位D（300万円）',
      input: {
        meta: meta({ propertyLabel: '物件1、2' }),
        fund: { price: 15000000 },
        units: [{ id: 'u1', name: '物件1（甲）', owner: '所有者甲', price: 9000000 }, { id: 'u2', name: '物件2（乙）', owner: '所有者甲', price: 6000000 }],
        claims: [
          { id: 'A', creditor: 'A', kind: 'SEC', secType: 'MTG', basis: 'applicant', registeredOn: '2010-01-01', principal: 11000000, units: ['u1', 'u2'], unitReg: { u2: { registeredOn: '2012-01-01' } }, jointSince: '2012-01-01' },
          { id: 'B', creditor: 'B', kind: 'SEC', secType: 'MTG', registeredOn: '2011-01-01', principal: 7000000, units: ['u1', 'u2'], unitReg: { u2: { registeredOn: '2009-01-01' } }, jointSince: '2011-01-01' },
          { id: 'C', creditor: 'C', kind: 'SEC', secType: 'MTG', registeredOn: '2013-01-01', principal: 4000000, units: ['u1'] },
          { id: 'D', creditor: 'D', kind: 'SEC', secType: 'MTG', registeredOn: '2013-01-01', principal: 3000000, units: ['u2'] },
        ],
      },
      expect: { paid: { A: 9000000, B: 6000000, C: 0, D: 0 } },
    },
    {
      id: 'ex10', title: '設例10 共同根抵当と同順位の根抵当権（最判平14.10.22）', ronten: ['6-4'],
      note: '判決の事案の数値。乙の上で同順位の根抵当権がある。乙の価額を被担保債権額で案分してから392条1項で割り付ける',
      input: {
        meta: meta({ debtor: '株式会社D商事', owner: 'E', propertyLabel: '物件1〜3' }),
        fund: { price: 26983794 },
        units: [{ id: 'u1', name: '物件1（甲）', owner: 'E', price: 4907199 }, { id: 'u2', name: '物件2（乙）', owner: 'F', price: 8167064 }, { id: 'u3', name: '物件3（丙）', owner: 'E', price: 13909531 }],
        claims: [
          { id: 'X', creditor: 'X', kind: 'SEC', secType: 'RMTG', basis: 'applicant', registeredOn: '1990-01-01', maxAmount: 130000000, principal: 84890710, units: ['u1', 'u2', 'u3'], unitReg: { u2: { rankNo: 1 } }, debtorName: '株式会社D商事' },
          { id: 'Y', creditor: 'Y', kind: 'SEC', secType: 'RMTG', registeredOn: '1991-01-01', maxAmount: 29000000, principal: 20038071, units: ['u2'], rankNo: 1, rankChangedOn: '1996-07-18' },
        ],
      },
      expect: { paid: { X: 25424144, Y: 1559650 }, unit: { X: { u1: 4907199, u2: 6607414, u3: 13909531 } } },
    },
    {
      id: 'ex11', title: '設例11 仮差押えに後れる抵当権（二重配当表）', ronten: ['2-5', '7-3'],
      note: '売却代金200万円。A抵当権120万円、B仮差押え40万円、C抵当権50万円（仮差押えの後）、D差押債権者40万円',
      input: {
        meta: meta({ procedure: 'compulsory', caseNos: '令和7年（ヌ）第50号' }),
        fund: { price: 2000000 },
        claims: [
          { id: 'A', creditor: 'A', kind: 'SEC', secType: 'MTG', registeredOn: '2015-01-01', principal: 1200000 },
          { id: 'B', creditor: 'B', kind: 'PRV', registeredOn: '2016-01-01', principal: 400000 },
          { id: 'C', creditor: 'C', kind: 'SEC', secType: 'MTG', registeredOn: '2017-01-01', principal: 500000 },
          { id: 'D', creditor: 'D', kind: 'GEN', basis: 'applicant', registeredOn: '2025-12-01', principal: 400000 },
        ],
      },
      expect: { type: '配当表', paid: { A: 1200000, B: 400000, D: 400000 }, dual: { payNow: { A: 1200000, D: 300000 }, dep2: 400000, dep6: 100000, otsu: { A: 1200000, C: 500000, D: 300000 } } },
    },
    {
      id: 'ex12', title: '設例12 担保権と租税の優劣が循環する場合（国税徴収法26条）', ronten: ['4-5'],
      note: '抵当権50万円、国税30万円（法定納期限等が登記前）、地方税40万円（登記後。交付要求が国税より先）。原資100万円',
      input: {
        meta: meta(),
        fund: { price: 1000000 },
        claims: [
          { id: 'M', creditor: '抵当権者', kind: 'SEC', secType: 'MTG', basis: 'applicant', registeredOn: '2020-06-01', principal: 500000 },
          { id: 'N', creditor: '○○税務署', kind: 'TAX', legalDue: '2020-01-01', demandAt: '2026-02-01', principal: 300000 },
          { id: 'L', creditor: '○○県', kind: 'TAX', legalDue: '2021-01-01', demandAt: '2026-01-10', principal: 400000 },
        ],
      },
      expect: { paid: { M: 500000, N: 100000, L: 400000 }, publicGroup: true },
    },
    {
      id: 'ex13', title: '設例13 順位変更と公租公課（国税徴収法26条）', ronten: ['4-7'],
      note: '1番抵当権M1（60万円）と2番抵当権M2（50万円）の順位を入れ替えた。間に法定納期限等がある租税30万円。原資100万円',
      input: {
        meta: meta(),
        fund: { price: 1000000 },
        claims: [
          { id: 'M1', creditor: 'M1', kind: 'SEC', secType: 'MTG', basis: 'applicant', registeredOn: '2019-01-01', rankNo: 2, rankChangedOn: '2022-01-01', principal: 600000 },
          { id: 'M2', creditor: 'M2', kind: 'SEC', secType: 'MTG', registeredOn: '2021-01-01', rankNo: 1, rankChangedOn: '2022-01-01', principal: 500000 },
          { id: 'T', creditor: '○○市', kind: 'TAX', legalDue: '2020-01-01', demandAt: '2026-02-01', principal: 300000 },
        ],
      },
      expect: { paid: { M1: 200000, M2: 500000, T: 300000 } },
    },
    {
      id: 'ex14', title: '設例14 極度額の増額の付記登記と租税（国税徴収法18条2項）', ronten: ['4-8'],
      note: '根抵当権A（極度額500万円→800万円に増額）、その間に抵当権B（300万円）と租税（100万円）。原資900万円',
      input: {
        meta: meta(),
        fund: { price: 9000000 },
        claims: [
          { id: 'A', creditor: 'A', kind: 'SEC', secType: 'RMTG', basis: 'applicant', registeredOn: '2018-01-01', maxAmount: 8000000, increaseFrom: 5000000, increaseOn: '2021-01-01', principal: 8000000 },
          { id: 'B', creditor: 'B', kind: 'SEC', secType: 'MTG', registeredOn: '2019-01-01', principal: 3000000 },
          { id: 'T', creditor: '○○市', kind: 'TAX', legalDue: '2020-01-01', demandAt: '2026-02-01', principal: 1000000 },
        ],
      },
      expect: { paid: { A: 8000000, B: 0, T: 1000000 } },
    },
    {
      id: 'ex15', title: '設例15 区分所有法7条の先取特権と子の監護の費用の先取特権', ronten: ['8-1', '8-2', '8-3'],
      note: '管理組合の先取特権（共益の費用とみなす）、養育費（月10万円・子1人、6か月分。先取特権は月8万円）、一般債権',
      input: {
        meta: meta({ procedure: 'compulsory', caseNos: '令和7年（ヌ）第70号', date: '2027-03-01', cutoff: '2026-12-31', seizureRegOn: '2026-05-01' }),
        fund: { price: 5000000 },
        costs: [{ payee: '申立債権者 一般債権者乙', label: '手続費用', amount: 200000 }],
        claims: [
          { id: 'M', creditor: '株式会社K銀行', kind: 'SEC', secType: 'MTG', registeredOn: '2015-04-01', principal: 3000000 },
          { id: 'T', creditor: '○○市', kind: 'TAX', legalDue: '2025-04-30', demandAt: '2026-06-01', principal: 300000 },
          { id: 'K', creditor: '○○マンション管理組合', kind: 'GPP', gppClass: 1, condoLien: true, proven: true, basis: 'demand', demandOn: '2026-06-15', principal: 500000 },
          { id: 'S', creditor: '養育費の債権者丙', kind: 'SUP', basis: 'demand', demandOn: '2026-10-15', lienAsserted: true, hasTitle: true, agreedOn: '2025-01-01',
            installments: ['2026-04-30', '2026-05-31', '2026-06-30', '2026-07-31', '2026-08-31', '2026-09-30'].map((due) => ({ due, amount: 100000, children: 1 })) },
          { id: 'G', creditor: '一般債権者乙', kind: 'GEN', basis: 'applicant', registeredOn: '2026-05-01', principal: 1000000 },
        ],
      },
      expect: { paid: { M: 3000000, T: 300000, K: 500000, S: 480000, 'S#gen': 55714, G: 464286 } },
    },
    {
      id: 'ex16', title: '設例16 転抵当', ronten: ['7-1'],
      note: '1番抵当権A（200万円）にBの転抵当（150万円）。2番抵当権C（200万円）。原資300万円',
      input: {
        meta: meta(),
        fund: { price: 3000000 },
        claims: [
          { id: 'A', creditor: 'A', kind: 'SEC', secType: 'MTG', basis: 'applicant', registeredOn: '2015-01-01', principal: 2000000 },
          { id: 'B', creditor: 'B', kind: 'SEC', secType: 'MTG', principal: 1500000, link: { to: 'A', mode: 'sub', on: '2016-03-01', what: '転抵当' } },
          { id: 'C', creditor: 'C', kind: 'SEC', secType: 'MTG', registeredOn: '2016-01-01', principal: 2000000 },
        ],
      },
      expect: { paid: { A: 500000, B: 1500000, C: 1000000 } },
    },
    {
      id: 'ex17', title: '設例17 一部代位弁済による抵当権の一部移転', ronten: ['7-2'],
      note: '抵当権A（残300万円）、保証人Gが100万円を代位弁済して一部移転。原抵当権者が優先（民法502条3項）。後順位C（100万円）。原資350万円',
      input: {
        meta: meta(),
        fund: { price: 3500000 },
        claims: [
          { id: 'A', creditor: 'A', kind: 'SEC', secType: 'MTG', basis: 'applicant', registeredOn: '2015-01-01', principal: 3000000 },
          { id: 'G', creditor: 'G信用保証協会', kind: 'SEC', secType: 'MTG', principal: 1000000, link: { to: 'A', mode: 'after', on: '2020-05-01', what: '一部移転（一部代位弁済）' } },
          { id: 'C', creditor: 'C', kind: 'SEC', secType: 'MTG', registeredOn: '2016-01-01', principal: 1000000 },
        ],
      },
      expect: { paid: { A: 3000000, G: 500000, C: 0 } },
    },
    {
      id: 'ex18', title: '設例18 抵当権の順位の譲渡', ronten: ['7-1'],
      note: '1番A（100万円）から3番C（100万円）へ順位の譲渡。2番B（80万円）。原資150万円',
      input: {
        meta: meta(),
        fund: { price: 1500000 },
        claims: [
          { id: 'A', creditor: 'A', kind: 'SEC', secType: 'MTG', basis: 'applicant', registeredOn: '2015-01-01', principal: 1000000 },
          { id: 'B', creditor: 'B', kind: 'SEC', secType: 'MTG', registeredOn: '2016-01-01', principal: 800000 },
          { id: 'C', creditor: 'C', kind: 'SEC', secType: 'MTG', registeredOn: '2017-01-01', principal: 1000000, link: { to: 'A', mode: 'rankTransfer', on: '2018-01-01' } },
        ],
      },
      expect: { paid: { A: 0, B: 500000, C: 1000000 } },
    },
    {
      id: 'ex19', title: '設例19 最後の2年分（弁済金交付では制限なし）', ronten: ['1-1', '5-4'],
      note: '抵当権300万円・損害金年14％（4年分）。債権者1人なので弁済金交付。2年分を超える損害金も含めて交付し、剰余金は所有者へ',
      input: {
        meta: meta({ date: '2026-03-31', cutoff: '2025-12-31', seizureRegOn: '2025-09-01' }),
        fund: { price: 5000000 },
        costs: [{ payee: '申立債権者 A', label: '手続費用', amount: 100000 }],
        claims: [
          { id: 'A', creditor: 'A', kind: 'SEC', secType: 'MTG', basis: 'applicant', registeredOn: '2015-01-01', principal: 3000000,
            calcs: [{ target: 'damages', base: 3000000, rate: '14', from: '2022-04-01', to: '', basis: '365' }] },
        ],
      },
      expect: { type: '売却代金交付計算書', paid: { A: 4681150 }, surplus: { 所有者甲: 218850 } },
    },
    {
      id: 'ex20', title: '設例20 最後の2年分を超える部分（一般債権と同順位）', ronten: ['5-1'],
      note: '設例19に配当要求の一般債権100万円を加えた。2年分を超える損害金841,150円は一般債権と按分',
      input: {
        meta: meta({ date: '2026-03-31', cutoff: '2025-12-31', seizureRegOn: '2025-09-01' }),
        fund: { price: 5000000 },
        costs: [{ payee: '申立債権者 A', label: '手続費用', amount: 100000 }],
        claims: [
          { id: 'A', creditor: 'A', kind: 'SEC', secType: 'MTG', basis: 'applicant', registeredOn: '2015-01-01', principal: 3000000,
            calcs: [{ target: 'damages', base: 3000000, rate: '14', from: '2022-04-01', to: '', basis: '365' }] },
          { id: 'G', creditor: 'G', kind: 'GEN', basis: 'demand', demandOn: '2025-11-01', principal: 1000000 },
        ],
      },
      expect: { type: '配当表', paid: { A: 3840000, 'A#ex': 484273, G: 575727 } },
    },
    {
      id: 'ex21', title: '設例21 共有物分割のための形式的競売（持分抵当・交付要求）', ronten: ['3-1', '3-2', '6-6'],
      note: 'X・Yの各持分2分の1。Yの持分に抵当権、Xを滞納者とする交付要求。残りを各共有者に分配',
      input: {
        meta: meta({ procedure: 'formal', caseNos: '令和7年（ケ）第300号', debtor: '', owner: '' }),
        fund: { price: 10000000 },
        units: [{ id: 'u1', name: 'X持分', owner: 'X', share: '1/2' }, { id: 'u2', name: 'Y持分', owner: 'Y', share: '1/2' }],
        costs: [{ payee: '申立人 X', label: '手続費用', amount: 300000 }],
        claims: [
          { id: 'M', creditor: 'M', kind: 'SEC', secType: 'MTG', registeredOn: '2015-01-01', principal: 2000000, units: ['u2'] },
          { id: 'T', creditor: '○○市', kind: 'TAX', legalDue: '2024-04-30', demandAt: '2026-02-01', principal: 500000, units: ['u1'], obligor: 'X' },
        ],
      },
      expect: { type: '売却代金交付計算書', paid: { M: 2000000, T: 500000 }, surplus: { X: 4350000, Y: 2850000 } },
    },
    {
      id: 'ex22', title: '設例22 形式的競売の分配金交付計算書', ronten: ['3-2'],
      note: '担保権者・交付要求のない換価のための競売。手続費用を除いた残りを持分（3分の2・3分の1）で分配',
      input: {
        meta: meta({ procedure: 'formal', caseNos: '令和7年（ケ）第301号', debtor: '', owner: '' }),
        fund: { price: 6000000 },
        costs: [{ payee: '申立人 P', label: '手続費用', amount: 200000 }],
        claims: [],
        distributees: [{ name: 'P', share: '2/3' }, { name: 'Q', share: '1/3' }],
      },
      expect: { type: '分配金交付計算書', surplus: { P: 3866667, Q: 1933333 } },
    },
    {
      id: 'ex23', title: '設例23 期限未到来の無利息債権（民執法88条2項）', ronten: ['5-6'],
      note: '弁済期が配当期日の5年後の無利息債権100万円。法定利率年3％で中間利息を控除して869,565円とし、一般債権100万円と按分。原資100万円',
      input: {
        meta: meta({ procedure: 'compulsory', caseNos: '令和7年（ヌ）第80号', date: '2026-06-01', cutoff: '2026-01-31', seizureRegOn: '2025-11-01' }),
        fund: { price: 1000000 },
        claims: [
          { id: 'U', creditor: 'U', kind: 'GEN', basis: 'demand', demandOn: '2026-01-10', principal: 1000000, unmaturedDue: '2031-06-01' },
          { id: 'G', creditor: 'G', kind: 'GEN', basis: 'applicant', registeredOn: '2025-11-01', principal: 1000000 },
        ],
      },
      expect: { paid: { U: 465116, G: 534884 } },
    },
    {
      id: 'ex24', title: '設例24 配当を受けられない債権者（終期後・差押え後の登記）', ronten: ['2-1', '2-2', '2-3'],
      note: '終期後の配当要求・交付要求、差押えの登記後の抵当権は除かれる',
      input: {
        meta: meta({ procedure: 'compulsory', caseNos: '令和7年（ヌ）第90号', cutoff: '2026-03-31', seizureRegOn: '2025-12-01' }),
        fund: { price: 2000000 },
        claims: [
          { id: 'G', creditor: 'G', kind: 'GEN', basis: 'applicant', registeredOn: '2025-12-01', principal: 1000000 },
          { id: 'L', creditor: 'L', kind: 'GEN', basis: 'demand', demandOn: '2026-04-10', principal: 1000000 },
          { id: 'T', creditor: '○○市', kind: 'TAX', legalDue: '2024-04-30', demandAt: '2026-04-05', principal: 300000 },
          { id: 'M', creditor: 'M', kind: 'SEC', secType: 'MTG', registeredOn: '2026-01-15', principal: 1000000 },
        ],
      },
      expect: { type: '売却代金交付計算書', paid: { G: 1000000 }, excluded: ['L', 'T', 'M'], surplus: { 所有者甲: 1000000 } },
    },
    {
      id: 'ex25', title: '設例25 仮差押債権者が本案の債務名義を得た場合', ronten: ['2-5'],
      note: '仮差押え（本案債務名義あり）に後れる抵当権は配当を受けられない（民執法87条2項）。仮差押債権者には供託せずに配当',
      input: {
        meta: meta({ procedure: 'compulsory', caseNos: '令和7年（ヌ）第91号' }),
        fund: { price: 1500000 },
        claims: [
          { id: 'A', creditor: 'A', kind: 'SEC', secType: 'MTG', registeredOn: '2015-01-01', principal: 1000000 },
          { id: 'B', creditor: 'B', kind: 'PRV', registeredOn: '2016-01-01', principal: 250000, merits: true },
          { id: 'C', creditor: 'C', kind: 'SEC', secType: 'MTG', registeredOn: '2017-01-01', principal: 400000 },
          { id: 'D', creditor: 'D', kind: 'GEN', basis: 'applicant', registeredOn: '2025-12-01', principal: 250000 },
        ],
      },
      expect: { paid: { A: 1000000, B: 250000, D: 250000 }, excluded: ['C'] },
    },
    {
      id: 'ex26', title: '設例26 合意配当', ronten: ['1-5'],
      note: '設例1と同じ事件で、配当期日に全債権者が合意した額（抵当権500万円、根抵当権1300万円、後順位160万円）で配る',
      input: {
        meta: meta({ date: '2026-12-10' }),
        fund: { price: 20000000 },
        costs: [{ payee: '申立債権者 H債権回収株式会社', label: '手続費用', amount: 400000 }],
        claims: [
          { id: 'a', creditor: 'H債権回収株式会社', kind: 'SEC', secType: 'MTG', basis: 'applicant', registeredOn: '1988-04-04', damages: 400000, principal: 5000000 },
          { id: 'b', creditor: '株式会社K銀行', kind: 'SEC', secType: 'RMTG', registeredOn: '1993-08-04', maxAmount: 13000000, interest: 10000000, principal: 12000000 },
          { id: 'c', creditor: '株式会社Sクレジット', kind: 'SEC', secType: 'MTG', registeredOn: '2004-07-16', damages: 600000, principal: 3000000 },
        ],
        agreement: { enabled: true, amounts: { a: 5000000, b: 13000000, c: 1600000 } },
      },
      expect: { type: '配当表', paid: { a: 5000000, b: 13000000, c: 1600000 } },
    },
    {
      id: 'ex27', title: '設例27 差引納付', ronten: ['1-6'],
      note: '1番抵当権者X（申立債権者）が買受人となり差引納付を申し出た。代金2300万円、保証金300万円。他の債権者の配当500万円は現金で、Xの配当は代金から差し引く',
      input: {
        meta: meta(),
        fund: { price: 23000000, offset: { enabled: true, guaranteeAmount: 3000000 } },
        costs: [{ payee: '申立債権者 X', label: '手続費用', amount: 1200000, offsetBuyer: true }],
        claims: [
          { id: 'A', creditor: 'J公庫', kind: 'SEC', secType: 'RMTG', registeredOn: '2001-03-03', maxAmount: 5000000, damages: 400000, principal: 5000000 },
          { id: 'X', creditor: 'X', kind: 'SEC', secType: 'MTG', basis: 'applicant', registeredOn: '2004-10-06', damages: 1490000, principal: 23333000, offsetBuyer: true },
        ],
      },
      expect: { type: '配当表', paid: { A: 5000000, X: 16800000 }, offset: { pay: 2000000, offsetTotal: 18000000 } },
    },
    {
      id: 'ex28', title: '設例28 不動産工事の先取特権（現存増価額）', ronten: ['4-2', '5-8'],
      note: '工事費用300万円、登記した予算額250万円、鑑定による現存増価額200万円、鑑定費用20万円。先に登記された抵当権（900万円）に先立つ。代金1000万円',
      input: {
        meta: meta(),
        fund: { price: 10000000 },
        claims: [
          { id: 'M', creditor: 'M', kind: 'SEC', secType: 'MTG', basis: 'applicant', registeredOn: '2015-01-01', principal: 9000000 },
          { id: 'W', creditor: '工務店W', kind: 'SPP', sppType: 'work', registeredOn: '2018-04-01', budget: 2500000, increaseValue: 2000000, cost: 200000, principal: 3000000 },
        ],
      },
      expect: { paid: { W: 2200000, M: 7800000 } },
    },
    {
      id: 'ex29', title: '設例29 抵当権の被担保債権の差押え', ronten: ['7-5'],
      note: '1番抵当権M（200万円）の被担保債権をZが150万円で差し押さえ、取立権がある。Mへの配当200万円のうち150万円をZに交付。2番抵当権N（100万円）',
      input: {
        meta: meta(),
        fund: { price: 3000000 },
        claims: [
          { id: 'M', creditor: 'M', kind: 'SEC', secType: 'MTG', basis: 'applicant', registeredOn: '2015-01-01', principal: 2000000, claimSeizure: { kind: 'seize', creditor: 'Z', amount: 1500000, collectable: true } },
          { id: 'N', creditor: 'N', kind: 'SEC', secType: 'MTG', registeredOn: '2016-01-01', principal: 1000000 },
        ],
      },
      expect: { paid: { M: 2000000, N: 1000000 }, redirect: { M: 1500000 } },
    },
    {
      id: 'ex30', title: '設例30 異時配当と後順位抵当権者の代位（限度額の計算）', ronten: ['6-5'],
      note: '甲（600万円）・乙（400万円）に共同抵当A（500万円）。先に甲が売却され、Aは甲の代価から全額を受けた。甲の後順位B（400万円）は、Aが同時配当なら乙から受けたはずの200万円の限度でAに代位する。乙の後順位C（300万円）。乙の代金400万円',
      input: {
        meta: meta(),
        fund: { price: 4000000 },
        units: [
          { id: 'k', name: '甲（先に配当済み）', owner: '債務者D', sold: true, price: 6000000 },
          { id: 'o', name: '乙', owner: '債務者D' },
        ],
        claims: [
          { id: 'A', creditor: 'A', kind: 'SEC', secType: 'MTG', basis: 'applicant', registeredOn: '2010-04-01', units: ['k', 'o'], principal: 0, priorPaid: 5000000 },
          { id: 'B', creditor: 'B', kind: 'SEC', secType: 'MTG', registeredOn: '2012-04-01', units: ['k'], principal: 4000000, link: { mode: 'after', to: 'A', limitAuto: true, what: '代位（民法392条2項後段）' } },
          { id: 'C', creditor: 'C', kind: 'SEC', secType: 'MTG', registeredOn: '2013-04-01', units: ['o'], principal: 3000000 },
        ],
      },
      expect: { paid: { B: 2000000, C: 2000000 } },
    },
    {
      id: 'ex31', title: '設例31 担保権付財産が譲渡された場合の国税（国税徴収法22条）', ronten: ['4-11'],
      note: 'Xが国税の法定納期限等の後に抵当権M（800万円）を設定し、不動産をYに譲渡。Yが抵当権N（500万円）を設定。代金850万円。税務署長が同条5項によりMから徴収する額50万円で交付要求。Mの配当800万円のうち50万円を国税に交付し、他の債権者の配当は変わらない',
      input: {
        meta: meta({ debtor: 'Y', owner: 'Y' }),
        fund: { price: 8500000 },
        claims: [
          { id: 'M', creditor: 'M', kind: 'SEC', secType: 'MTG', basis: 'applicant', registeredOn: '2019-01-01', principal: 8000000 },
          { id: 'N', creditor: 'N', kind: 'SEC', secType: 'MTG', registeredOn: '2021-01-01', principal: 5000000 },
          { id: 'T', creditor: '○○税務署', kind: 'TAX', legalDue: '2018-03-31', demandAt: '2026-02-01', obligor: 'X', art22: true, art22Mortgage: 'M', principal: 500000 },
        ],
      },
      expect: { paid: { M: 7500000, T: 500000, N: 500000 } },
    },
    {
      id: 'ex32', title: '設例32 譲渡担保財産からの国税の徴収（国税徴収法24条）', ronten: ['4-12'],
      note: 'XがYに不動産を譲渡担保として移転（令和2年6月1日登記）。Xの国税（本来の法定納期限等 令和2年3月31日、500万円）について、Yへの告知書を令和7年10月1日に発した。Yが設定した抵当権M（令和4年、700万円）が先。代金1000万円',
      input: {
        meta: meta({ debtor: 'Y', owner: 'Y' }),
        fund: { price: 10000000 },
        claims: [
          { id: 'M', creditor: 'M', kind: 'SEC', secType: 'MTG', basis: 'applicant', registeredOn: '2022-01-01', principal: 7000000 },
          { id: 'T', creditor: '○○税務署', kind: 'TAX', demandAt: '2026-02-01', obligor: 'X', art24: true, noticeOn: '2025-10-01', transferRegOn: '2020-06-01', origLegalDue: '2020-03-31', principal: 5000000 },
        ],
      },
      expect: { paid: { M: 7000000, T: 3000000 } },
    },
    {
      id: 'ex33', title: '設例33 債務者が複数の根抵当権（共用根抵当）の案分（最判平9.1.20の数値）', ronten: ['5-9'],
      note: '債務者を会社Dと個人A1とする根抵当権への配当1億1677万7228円を、各債務者についての被担保債権額（D 6320万1332円、A1 1億6440万8220円。連帯保証債権も全額算入）で案分する',
      input: {
        meta: meta(),
        fund: { price: 116777228 },
        claims: [
          { id: 'R', creditor: 'R信用金庫', kind: 'SEC', secType: 'RMTG', basis: 'applicant', registeredOn: '1991-02-25', maxAmount: 200000000, principal: 164408220,
            debtorParts: [{ name: '会社D', amount: 63201332 }, { name: 'A1', amount: 164408220 }] },
        ],
      },
      expect: { type: '売却代金交付計算書', paid: { R: 116777228 } },
    },
    {
      id: 'ex34', title: '設例34 養育費の先取特権：施行日前の取決めと各期の範囲', ronten: ['8-2', '8-3', '8-4'],
      note: '令和6年6月の公正証書による養育費（月12万円・子2人）。令和8年1月〜9月の9期分を、先取特権を証する文書で配当要求。施行日（令和8年4月1日）前の取決めなので、先取特権は4月以降の6期分72万円（各期16万円が上限）。1〜3月分36万円は債務名義による一般債権。差押債権者の一般債権100万円',
      input: {
        meta: meta({ procedure: 'compulsory', caseNos: '令和8年（ヌ）第30号', date: '2027-02-15', cutoff: '2026-12-31', seizureRegOn: '2026-06-01', debtor: '債務者甲', owner: '債務者甲' }),
        fund: { price: 2000000 },
        costs: [{ payee: '申立債権者 一般債権者乙', label: '手続費用', amount: 100000 }],
        claims: [
          { id: 'G', creditor: '一般債権者乙', kind: 'GEN', basis: 'applicant', registeredOn: '2026-06-01', principal: 1000000 },
          { id: 'S', creditor: '養育費の債権者丙', kind: 'SUP', basis: 'demand', demandOn: '2026-10-10', lienAsserted: true, hasTitle: true, agreedOn: '2024-06-01',
            installments: ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30', '2026-05-31', '2026-06-30', '2026-07-31', '2026-08-31', '2026-09-30'].map((due) => ({ due, amount: 120000, children: 2 })) },
        ],
      },
      expect: { type: '配当表', paid: { S: 720000, 'S#gen': 312353, G: 867647 } },
    },
    {
      id: 'ex35', title: '設例35 養育費の先取特権を行使しない場合', ronten: ['8-3'],
      note: '設例34と同じ養育費を、先取特権を証する文書によらず、債務名義（公正証書）による配当要求だけでした場合。全額が一般債権となり、差押債権者と按分する',
      input: {
        meta: meta({ procedure: 'compulsory', caseNos: '令和8年（ヌ）第30号', date: '2027-02-15', cutoff: '2026-12-31', seizureRegOn: '2026-06-01', debtor: '債務者甲', owner: '債務者甲' }),
        fund: { price: 2000000 },
        costs: [{ payee: '申立債権者 一般債権者乙', label: '手続費用', amount: 100000 }],
        claims: [
          { id: 'G', creditor: '一般債権者乙', kind: 'GEN', basis: 'applicant', registeredOn: '2026-06-01', principal: 1000000 },
          { id: 'S', creditor: '養育費の債権者丙', kind: 'SUP', basis: 'demand', demandOn: '2026-10-10', lienAsserted: false, hasTitle: true, agreedOn: '2024-06-01',
            installments: ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30', '2026-05-31', '2026-06-30', '2026-07-31', '2026-08-31', '2026-09-30'].map((due) => ({ due, amount: 120000, children: 2 })) },
        ],
      },
      expect: { type: '配当表', paid: { 'S#gen': 986538, G: 913462 } },
    },
    {
      id: 'ex36', title: '設例36 法定養育費の先取特権と抵当権・管理費', ronten: ['8-1', '8-2', '8-5'],
      note: '令和8年4月に離婚し、取決めのない法定養育費（子1人につき月2万円。民法766条の3）、子2人の6期分24万円の全額が先取特権。登記した抵当権に劣後し、管理費の先取特権（共益の費用）に次ぐ。区分所有建物の代金300万円',
      input: {
        meta: meta({ procedure: 'compulsory', caseNos: '令和8年（ヌ）第45号', date: '2027-02-15', cutoff: '2026-12-31', seizureRegOn: '2026-06-01', debtor: '債務者甲', owner: '債務者甲' }),
        fund: { price: 3000000 },
        costs: [{ payee: '申立債権者 一般債権者乙', label: '手続費用', amount: 150000 }],
        claims: [
          { id: 'M', creditor: '株式会社K銀行', kind: 'SEC', secType: 'MTG', registeredOn: '2018-04-01', principal: 2400000 },
          { id: 'K', creditor: '○○マンション管理組合', kind: 'GPP', gppClass: 1, condoLien: true, proven: true, basis: 'demand', demandOn: '2026-07-01', principal: 300000 },
          { id: 'S', creditor: '養育費の債権者丙', kind: 'SUP', basis: 'demand', demandOn: '2026-10-10', lienAsserted: true, statutory: true,
            installments: ['2026-04-30', '2026-05-31', '2026-06-30', '2026-07-31', '2026-08-31', '2026-09-30'].map((due) => ({ due, amount: 40000, children: 2 })) },
          { id: 'G', creditor: '一般債権者乙', kind: 'GEN', basis: 'applicant', registeredOn: '2026-06-01', principal: 1000000 },
        ],
      },
      expect: { type: '配当表', paid: { M: 2400000, K: 300000, S: 150000, G: 0 } },
    },
    {
      id: 'ex37', title: '設例37 異時配当：物上保証人所有の物件が先に配当された場合', ronten: ['6-5'],
      note: '債務者D所有の甲（今回、代金800万円）と物上保証人E所有の乙に共同抵当A（500万円）。乙が先に売却され、Aは500万円全額を受け、乙の後順位F（300万円）は100万円を受けた。EはAの甲の抵当権に500万円全額で代位するが、Fはその抵当権からEに優先する（残り200万円）。甲の後順位B（400万円）',
      input: {
        meta: meta({ debtor: 'D', owner: 'D' }),
        fund: { price: 8000000 },
        units: [
          { id: 'o', name: '乙（E所有・先に配当済み）', owner: 'E', sold: true, price: 6000000 },
          { id: 'k', name: '甲（D所有）', owner: 'D' },
        ],
        claims: [
          { id: 'A', creditor: 'A', kind: 'SEC', secType: 'MTG', basis: 'applicant', registeredOn: '2010-04-01', units: ['k', 'o'], debtorName: 'D', principal: 0, priorPaid: 5000000 },
          { id: 'F', creditor: 'F', kind: 'SEC', secType: 'MTG', registeredOn: '2012-04-01', units: ['o'], principal: 2000000, link: { mode: 'after', to: 'A', role: 'guarantorJunior', limitAuto: true, what: '物上保証人に移転した抵当権からの優先弁済' } },
          { id: 'E', creditor: '物上保証人E', kind: 'SEC', secType: 'MTG', registeredOn: '2010-04-01', units: ['k'], principal: 5000000, link: { mode: 'after', to: 'A', role: 'guarantor', limitAuto: true, on: '2025-09-01', what: '代位（物上保証人の求償権）' } },
          { id: 'B', creditor: 'B', kind: 'SEC', secType: 'MTG', registeredOn: '2014-04-01', units: ['k'], principal: 4000000 },
        ],
      },
      expect: { paid: { A: 0, F: 2000000, E: 3000000, B: 3000000 } },
    },
    {
      id: 'ex38', title: '設例38 異時配当：債務者所有の物件が先に配当された場合（物上保証人所有の物件への代位なし）', ronten: ['6-5'],
      note: '債務者D所有の甲と物上保証人E所有の乙（今回、代金400万円）に共同抵当A（500万円）。甲が先に売却され、Aは全額を受けた。甲の後順位Bは乙について代位できない。乙の後順位C（300万円）が受け、残り100万円はEに',
      input: {
        meta: meta({ debtor: 'D', owner: 'E' }),
        fund: { price: 4000000 },
        units: [
          { id: 'k', name: '甲（D所有・先に配当済み）', owner: 'D', sold: true, price: 7000000 },
          { id: 'o', name: '乙（E所有）', owner: 'E' },
        ],
        claims: [
          { id: 'A', creditor: 'A', kind: 'SEC', secType: 'MTG', basis: 'applicant', registeredOn: '2010-04-01', units: ['k', 'o'], debtorName: 'D', principal: 0, priorPaid: 5000000 },
          { id: 'B', creditor: 'B', kind: 'SEC', secType: 'MTG', registeredOn: '2012-04-01', units: ['k'], principal: 3000000, link: { mode: 'after', to: 'A', role: 'junior', limitAuto: true, what: '代位（民法392条2項後段）' } },
          { id: 'C', creditor: 'C', kind: 'SEC', secType: 'MTG', registeredOn: '2013-04-01', units: ['o'], principal: 3000000 },
        ],
      },
      expect: { paid: { A: 0, B: 0, C: 3000000 }, surplus: { E: 1000000 } },
    },
    {
      id: 'ex39', title: '設例39 異時配当：共同抵当権者が先の配当で全額を受けていない場合', ronten: ['6-5', '6-8'],
      note: '債務者D所有の甲・乙に共同抵当A（1000万円）。甲が先に売却され、Aは600万円だけ受けた（甲の後順位B 500万円は0）。乙（代金800万円）の後順位C（600万円）。同時配当なら甲428万5714円・乙571万4286円の割付け。Aの残り400万円を先に配り、Bの代位は571万4286円から400万円を引いた171万4286円まで',
      input: {
        meta: meta({ debtor: 'D', owner: 'D' }),
        fund: { price: 8000000 },
        units: [
          { id: 'k', name: '甲（先に配当済み）', owner: 'D', sold: true, price: 6000000 },
          { id: 'o', name: '乙', owner: 'D' },
        ],
        claims: [
          { id: 'A', creditor: 'A', kind: 'SEC', secType: 'MTG', basis: 'applicant', registeredOn: '2010-04-01', units: ['k', 'o'], principal: 4000000, priorPaid: 6000000 },
          { id: 'B', creditor: 'B', kind: 'SEC', secType: 'MTG', registeredOn: '2012-04-01', units: ['k'], principal: 5000000, link: { mode: 'after', to: 'A', role: 'junior', limitAuto: true, what: '代位（民法392条2項後段）' } },
          { id: 'C', creditor: 'C', kind: 'SEC', secType: 'MTG', registeredOn: '2013-04-01', units: ['o'], principal: 6000000 },
        ],
      },
      expect: { paid: { A: 4000000, B: 1714286, C: 2285714 } },
    },
    {
      id: 'ex40', title: '設例40 根抵当権：利息・損害金も極度額まで（最後の2年分の制限なし）', ronten: ['5-1', '5-2'],
      note: '根抵当権A（極度額600万円。元本400万円・損害金3年分250万円）と抵当権B（元本400万円・損害金150万円、うち最後の2年分を超える部分60万円）。代金1100万円。Aは損害金も極度額まで受け、Bの2年分を超える部分は一般債権と同順位で残りの10万円だけ受ける',
      input: {
        meta: meta(),
        fund: { price: 11000000 },
        claims: [
          { id: 'A', creditor: '株式会社K銀行', kind: 'SEC', secType: 'RMTG', basis: 'applicant', registeredOn: '2012-04-02', maxAmount: 6000000, damages: 2500000, principal: 4000000 },
          { id: 'B', creditor: 'B', kind: 'SEC', secType: 'MTG', registeredOn: '2014-06-02', damages: 1500000, beyond2y: 600000, principal: 4000000 },
        ],
      },
      expect: { type: '配当表', paid: { A: 6000000, B: 4900000, 'B#ex': 100000 } },
    },
    {
      id: 'ex41', title: '設例41 根抵当権：極度額を超える部分の配当要求', ronten: ['5-2'],
      note: '強制競売。根抵当権A（極度額600万円・債権800万円）。Aは極度額を超える200万円について債務名義で配当要求。差押債権者G（300万円）。代金1000万円。Aの配当要求分と差押債権者で残り400万円を按分',
      input: {
        meta: meta({ procedure: 'compulsory', caseNos: '令和7年（ヌ）第80号' }),
        fund: { price: 10000000 },
        claims: [
          { id: 'A', creditor: '株式会社K銀行', kind: 'SEC', secType: 'RMTG', registeredOn: '2012-04-02', maxAmount: 6000000, principal: 8000000 },
          { id: 'A2', creditor: '株式会社K銀行', kind: 'GEN', basis: 'demand', demandOn: '2026-02-10', principal: 2000000, label: '令和8年2月10日付配当要求（根抵当権の極度額を超える部分）' },
          { id: 'G', creditor: '一般債権者乙', kind: 'GEN', basis: 'applicant', registeredOn: '2025-12-01', principal: 3000000 },
        ],
      },
      expect: { type: '配当表', paid: { A: 6000000, A2: 1600000, G: 2400000 } },
    },
    {
      id: 'ex42', title: '設例42 累積根抵当（民法398条の18）', ronten: ['5-10'],
      note: '甲（代金800万円）と乙（代金1000万円）に、共同担保の登記のない根抵当権（各極度額1000万円）。債権1500万円の届出の内訳は甲600万円・乙900万円。甲の後順位B（400万円）、乙の後順位C（300万円）。各物件で各極度額まで受けるので、合計で1000万円を超えて受ける',
      input: {
        meta: meta(),
        fund: { price: 18000000 },
        units: [{ id: 'k', name: '甲', owner: '所有者甲', price: 8000000 }, { id: 'o', name: '乙', owner: '所有者甲', price: 10000000 }],
        claims: [
          { id: 'A1', creditor: 'A', kind: 'SEC', secType: 'RMTG', basis: 'applicant', registeredOn: '2012-04-02', receiptNo: '1001', maxAmount: 10000000, units: ['k'], principal: 6000000, note: '累積根抵当（甲分の内訳）' },
          { id: 'A2', creditor: 'A', kind: 'SEC', secType: 'RMTG', registeredOn: '2012-04-02', receiptNo: '1002', maxAmount: 10000000, units: ['o'], principal: 9000000, note: '累積根抵当（乙分の内訳）' },
          { id: 'B', creditor: 'B', kind: 'SEC', secType: 'MTG', registeredOn: '2015-04-01', units: ['k'], principal: 4000000 },
          { id: 'C', creditor: 'C', kind: 'SEC', secType: 'MTG', registeredOn: '2015-05-01', units: ['o'], principal: 3000000 },
        ],
      },
      expect: { paid: { A1: 6000000, A2: 9000000, B: 2000000, C: 1000000 } },
    },
    {
      id: 'ex43', title: '設例43 転根抵当（民法398条の11第1項ただし書）', ronten: ['7-1'],
      note: '根抵当権A（極度額1000万円・債権900万円）を目的とするTの転根抵当（500万円）。後順位の抵当権B（600万円）。代金1200万円',
      input: {
        meta: meta(),
        fund: { price: 12000000 },
        claims: [
          { id: 'A', creditor: 'A', kind: 'SEC', secType: 'RMTG', basis: 'applicant', registeredOn: '2012-04-02', maxAmount: 10000000, principal: 9000000 },
          { id: 'T', creditor: 'T', kind: 'SEC', secType: 'MTG', registeredOn: '2016-03-01', principal: 5000000, link: { mode: 'sub', to: 'A', on: '2016-03-01', what: '転根抵当' } },
          { id: 'B', creditor: 'B', kind: 'SEC', secType: 'MTG', registeredOn: '2014-04-01', principal: 6000000 },
        ],
      },
      expect: { paid: { T: 5000000, A: 4000000, B: 3000000 } },
    },
    {
      id: 'ex44', title: '設例44 根抵当権の分割譲渡（民法398条の12第2項）', ronten: ['4-3', '5-2'],
      note: '極度額1500万円の根抵当権を、Aの極度額1000万円とBの極度額500万円の2個に分割してBに譲渡（同順位）。A債権1200万円、B債権800万円。後順位C（500万円）。代金1200万円。極度額の範囲の額（1000万円・500万円）で按分',
      input: {
        meta: meta(),
        fund: { price: 12000000 },
        claims: [
          { id: 'A', creditor: 'A', kind: 'SEC', secType: 'RMTG', basis: 'applicant', registeredOn: '2012-04-02', receiptNo: '1001', maxAmount: 10000000, principal: 12000000 },
          { id: 'B', creditor: 'B', kind: 'SEC', secType: 'RMTG', registeredOn: '2012-04-02', receiptNo: '1001', maxAmount: 5000000, principal: 8000000, note: '令和3年4月1日分割譲渡' },
          { id: 'C', creditor: 'C', kind: 'SEC', secType: 'MTG', registeredOn: '2015-04-01', principal: 5000000 },
        ],
      },
      expect: { paid: { A: 8000000, B: 4000000, C: 0 } },
    },
    {
      id: 'ex45', title: '設例45 根抵当権の一部譲渡（準共有。民法398条の13・398条の14）', ronten: ['7-4'],
      note: '根抵当権A（極度額1000万円・債権900万円）の一部譲渡を受けたB（債権600万円）。後順位C（500万円）。代金1200万円。極度額1000万円を債権額の割合（9：6）で分ける',
      input: {
        meta: meta(),
        fund: { price: 12000000 },
        claims: [
          { id: 'A', creditor: 'A', kind: 'SEC', secType: 'RMTG', basis: 'applicant', registeredOn: '2012-04-02', maxAmount: 10000000, principal: 9000000 },
          { id: 'B', creditor: 'B', kind: 'SEC', secType: 'MTG', registeredOn: '2016-03-01', principal: 6000000, link: { mode: 'share', to: 'A', on: '2016-03-01', what: '一部譲渡（準共有）' } },
          { id: 'C', creditor: 'C', kind: 'SEC', secType: 'MTG', registeredOn: '2014-04-01', principal: 5000000 },
        ],
      },
      expect: { paid: { A: 6000000, B: 4000000, C: 2000000 } },
    },
    {
      id: 'ex46', title: '設例46 根抵当権の共有者間の優先の定め（民法398条の14第1項ただし書）', ronten: ['7-4'],
      note: '設例45で、元本の確定前に、Bが先に弁済を受ける定めをしていた場合。Bが600万円、Aが残り400万円',
      input: {
        meta: meta(),
        fund: { price: 12000000 },
        claims: [
          { id: 'A', creditor: 'A', kind: 'SEC', secType: 'RMTG', basis: 'applicant', registeredOn: '2012-04-02', maxAmount: 10000000, principal: 9000000 },
          { id: 'B', creditor: 'B', kind: 'SEC', secType: 'MTG', registeredOn: '2016-03-01', principal: 6000000, link: { mode: 'shareFirst', to: 'A', on: '2016-03-01', what: '一部譲渡（準共有。優先の定め）' } },
          { id: 'C', creditor: 'C', kind: 'SEC', secType: 'MTG', registeredOn: '2014-04-01', principal: 5000000 },
        ],
      },
      expect: { paid: { A: 4000000, B: 6000000, C: 2000000 } },
    },
    {
      id: 'ex47', title: '設例47 共同根抵当の異時配当（極度額から先の配当額を引く）', ronten: ['6-9'],
      note: '甲・乙に共同根抵当A（極度額1000万円、民法398条の16の登記あり）。甲が先に売却され、Aは800万円を受けた（残債権700万円）。乙（代金1000万円）の後順位C（600万円）。Aは乙から極度額の残り200万円まで',
      input: {
        meta: meta(),
        fund: { price: 10000000 },
        units: [{ id: 'k', name: '甲（先に配当済み）', owner: '所有者甲', sold: true, price: 8000000 }, { id: 'o', name: '乙', owner: '所有者甲' }],
        claims: [
          { id: 'A', creditor: 'A', kind: 'SEC', secType: 'RMTG', basis: 'applicant', registeredOn: '2012-04-02', maxAmount: 10000000, units: ['k', 'o'], principal: 7000000, priorPaid: 8000000 },
          { id: 'C', creditor: 'C', kind: 'SEC', secType: 'MTG', registeredOn: '2015-04-01', units: ['o'], principal: 6000000 },
        ],
      },
      expect: { paid: { A: 2000000, C: 6000000 }, surplus: { 所有者甲: 2000000 } },
    },
    {
      id: 'ex48', title: '設例48 根抵当権の一部請求と同順位の根抵当権（最判平17.11.24）', ronten: ['5-3'],
      note: '同順位の根抵当権X・Y（各極度額2000万円・債権1000万円）。Xは600万円の一部請求（一部実行の明示なし）。代金1500万円。債権全額（1000万円：1000万円）で按分して750万円ずつとし、Xの請求限度額を超える150万円をYに',
      input: {
        meta: meta(),
        fund: { price: 15000000 },
        claims: [
          { id: 'X', creditor: 'X', kind: 'SEC', secType: 'RMTG', basis: 'applicant', registeredOn: '2012-04-02', receiptNo: '1001', maxAmount: 20000000, principal: 10000000, requestCap: 6000000 },
          { id: 'Y', creditor: 'Y', kind: 'SEC', secType: 'RMTG', registeredOn: '2012-04-02', receiptNo: '1001', maxAmount: 20000000, principal: 10000000 },
        ],
      },
      expect: { paid: { X: 6000000, Y: 9000000 } },
    },
    {
      id: 'ex49', title: '設例49 仮登記担保：順位と最後の2年分（仮登記担保法13条）', ronten: ['2-6', '5-1'],
      note: '代物弁済予約による所有権移転請求権の仮登記K（平成27年）。配当要求の終期までに担保仮登記である旨と債権（元本500万円・損害金300万円、うち2年分を超える部分100万円）を届け出た。後の抵当権A（400万円）。代金1000万円。Kは仮登記の時に抵当権の設定登記がされたものとして先に受ける',
      input: {
        meta: meta(),
        fund: { price: 10000000 },
        claims: [
          { id: 'K', creditor: 'K', kind: 'SEC', secType: 'KARI', registeredOn: '2015-06-01', notifiedOn: '2026-03-10', damages: 3000000, beyond2y: 1000000, principal: 5000000 },
          { id: 'A', creditor: 'A', kind: 'SEC', secType: 'MTG', basis: 'applicant', registeredOn: '2016-06-01', principal: 4000000 },
        ],
      },
      expect: { type: '配当表', paid: { K: 7000000, A: 3000000 } },
    },
    {
      id: 'ex50', title: '設例50 仮登記担保：配当を受けられないもの', ronten: ['2-6'],
      note: '担保仮登記の届出をしなかったK1、根担保仮登記のK2、抵当権と併用の担保仮登記で被担保債権が抵当権と同じK3は、いずれも配当表に載せない。抵当権A（500万円）。代金600万円',
      input: {
        meta: meta(),
        fund: { price: 6000000 },
        claims: [
          { id: 'K1', creditor: 'K1', kind: 'SEC', secType: 'KARI', registeredOn: '2014-06-01', principal: 3000000 },
          { id: 'K2', creditor: 'K2', kind: 'SEC', secType: 'KARI', registeredOn: '2014-07-01', notifiedOn: '2026-03-10', rootKari: true, principal: 3000000 },
          { id: 'K3', creditor: '株式会社K銀行', kind: 'SEC', secType: 'KARI', registeredOn: '2015-04-01', notifiedOn: '2026-03-10', withMortgage: true, principal: 5000000 },
          { id: 'A', creditor: '株式会社K銀行', kind: 'SEC', secType: 'MTG', basis: 'applicant', registeredOn: '2015-04-01', principal: 5000000 },
        ],
      },
      expect: { paid: { A: 5000000 }, excluded: ['K1', 'K2', 'K3'], surplus: { 所有者甲: 1000000 } },
    },
    {
      id: 'ex51', title: '設例51 仮登記担保：実行禁止の仮処分と供託', ronten: ['7-3'],
      note: '届出をした担保仮登記K（500万円）について、担保権の実行を禁止する仮処分の決定謄本が出ている。Kへの配当額500万円を供託する（民執法91条1項4号の類推）。後の抵当権A（400万円）。代金1000万円',
      input: {
        meta: meta(),
        fund: { price: 10000000 },
        claims: [
          { id: 'K', creditor: 'K', kind: 'SEC', secType: 'KARI', registeredOn: '2015-06-01', notifiedOn: '2026-03-10', principal: 5000000, hold: 'ban' },
          { id: 'A', creditor: 'A', kind: 'SEC', secType: 'MTG', basis: 'applicant', registeredOn: '2016-06-01', principal: 4000000 },
        ],
      },
      expect: { paid: { K: 5000000, A: 4000000 }, surplus: { 所有者甲: 1000000 } },
    },
    {
      id: 'ex52', title: '設例52 担保不動産収益執行：配当計算書（申立てをした担保権者・交付要求）', ronten: ['11-1', '11-2', '11-3'],
      note: '配当期間 令和8年7月〜10月。収益300万円から公租公課30万円・管理人の報酬20万円・必要費10万円を引いた240万円を配当する。申立債権者A（1番抵当権150万円）、期間内に収益執行を申し立てたB（2番抵当権300万円）、Bより前に法定納期限等の来た租税の交付要求50万円。申立てをしていない3番抵当権者C、期間の満了後の交付要求Dは加わらない',
      input: {
        meta: meta({ procedure: 'rentSecurity', caseNos: '令和8年（ケ）第5号', propertyLabel: '物件1', date: '2026-11-14', periodFrom: '2026-07-01', periodTo: '2026-10-31', cutoff: '', seizureRegOn: '2026-06-01' }),
        rent: { income: 3000000, taxes: 300000, fee: 200000, expenses: 100000 },
        claims: [
          { id: 'A', creditor: 'A', kind: 'SEC', secType: 'MTG', basis: 'applicant', registeredOn: '2015-04-01', principal: 1500000 },
          { id: 'T', creditor: '○○市', kind: 'TAX', legalDue: '2016-05-31', demandAt: '2026-09-01', principal: 500000 },
          { id: 'B', creditor: 'B', kind: 'SEC', secType: 'MTG', basis: 'rentApplicant', filedOn: '2026-08-01', registeredOn: '2017-04-01', principal: 3000000 },
          { id: 'C', creditor: 'C', kind: 'SEC', secType: 'MTG', basis: 'registered', registeredOn: '2018-04-01', principal: 2000000 },
          { id: 'D', creditor: '○○税務署', kind: 'TAX', legalDue: '2019-03-15', demandAt: '2026-11-05', principal: 800000 },
        ],
      },
      expect: { type: '配当計算書', paid: { A: 1500000, T: 500000, B: 400000 }, excluded: ['C', 'D'] },
    },
    {
      id: 'ex53', title: '設例53 強制管理：弁済金交付（剰余金は債務者へ）', ronten: ['11-1', '11-3'],
      note: '強制管理。収益100万円から管理人の報酬15万円・必要費5万円を引いた80万円。差押債権者G（50万円）と手続費用5万円を払い、残り25万円を債務者に交付する（民執法107条2項）',
      input: {
        meta: meta({ procedure: 'rentCompulsory', caseNos: '令和8年（ヌ）第7号', date: '2026-11-14', periodFrom: '2026-07-01', periodTo: '2026-10-31', cutoff: '', seizureRegOn: '2026-06-01', debtor: '債務者甲', owner: '債務者甲' }),
        rent: { income: 1000000, fee: 150000, expenses: 50000 },
        costs: [{ payee: '申立債権者 G', label: '手続費用', amount: 50000 }],
        claims: [
          { id: 'G', creditor: 'G', kind: 'GEN', basis: 'applicant', registeredOn: '2026-06-01', principal: 500000 },
        ],
      },
      expect: { type: '弁済金交付計算書', paid: { G: 500000 }, surplus: { 債務者甲: 250000 } },
    },
    {
      id: 'ex54', title: '設例54 担保不動産収益執行：配当協議が調わない場合（執行裁判所の配当表）', ronten: ['11-3'],
      note: '設例52で配当協議が調わず、管理人が執行裁判所に届け出た場合。執行裁判所が配当表を作成して配当を実施する（民執法107条5項・109条・111条）',
      input: {
        meta: meta({ procedure: 'rentSecurity', caseNos: '令和8年（ケ）第5号', date: '2026-12-10', periodFrom: '2026-07-01', periodTo: '2026-10-31', cutoff: '', seizureRegOn: '2026-06-01', courtDistribution: true }),
        rent: { income: 3000000, taxes: 300000, fee: 200000, expenses: 100000 },
        claims: [
          { id: 'A', creditor: 'A', kind: 'SEC', secType: 'MTG', basis: 'applicant', registeredOn: '2015-04-01', principal: 1500000 },
          { id: 'T', creditor: '○○市', kind: 'TAX', legalDue: '2016-05-31', demandAt: '2026-09-01', principal: 500000 },
          { id: 'B', creditor: 'B', kind: 'SEC', secType: 'MTG', basis: 'rentApplicant', filedOn: '2026-08-01', registeredOn: '2017-04-01', principal: 3000000 },
        ],
      },
      expect: { type: '配当表', paid: { A: 1500000, T: 500000, B: 400000 } },
    },
    {
      id: 'ex55', title: '設例55 求償債権を担保する抵当権：事前求償債権', ronten: ['5-11'],
      note: '保証会社Tの抵当権（債権額1000万円、被担保債権は保証委託契約による求償債権）。配当時までに代位弁済はない。事前求償債権として、原債権の元本800万円・利息30万円・損害金250万円の合計1080万円を元本とし、登記債権額1000万円を限度とする（2年分の制限はかからない）。後順位B（500万円）。代金1200万円',
      input: {
        meta: meta(),
        fund: { price: 12000000 },
        claims: [
          { id: 'T', creditor: 'T信用保証株式会社', kind: 'SEC', secType: 'MTG', basis: 'applicant', registeredOn: '2018-04-02', reimb: 'pre', regAmount: 10000000, interest: 300000, damages: 2500000, principal: 8000000 },
          { id: 'B', creditor: 'B', kind: 'SEC', secType: 'MTG', registeredOn: '2019-04-01', principal: 5000000 },
        ],
      },
      expect: { paid: { T: 10000000, B: 2000000 } },
    },
    {
      id: 'ex56', title: '設例56 求償債権を担保する抵当権：事後求償債権', ronten: ['5-11'],
      note: '設例55で、令和7年12月10日に保証会社が850万円を代位弁済した。元本は代位弁済額850万円、損害金は代位弁済日の翌日から配当期日まで年14%（119万円）',
      input: {
        meta: meta(),
        fund: { price: 12000000 },
        claims: [
          { id: 'T', creditor: 'T信用保証株式会社', kind: 'SEC', secType: 'MTG', basis: 'applicant', registeredOn: '2018-04-02', reimb: 'post', regAmount: 10000000, subrogatedOn: '2025-12-10', subrogatedAmount: 8500000, reimbRate: '14' },
          { id: 'B', creditor: 'B', kind: 'SEC', secType: 'MTG', registeredOn: '2019-04-01', principal: 5000000 },
        ],
      },
      expect: { paid: { T: 9690000, B: 2310000 } },
    },
    {
      id: 'ex57', title: '設例57 事前求償債権の一部請求の後に代位弁済があった場合', ronten: ['5-11', '5-3'],
      note: '設例56で、申立ては事前求償債権の一部請求（一部実行の明示なし）で、事前求償債権のままなら受けられた額が700万円だった場合。債権額は事後求償債権の全額（969万円）を記載し、配当は700万円まで',
      input: {
        meta: meta(),
        fund: { price: 12000000 },
        claims: [
          { id: 'T', creditor: 'T信用保証株式会社', kind: 'SEC', secType: 'MTG', basis: 'applicant', registeredOn: '2018-04-02', reimb: 'post', regAmount: 10000000, subrogatedOn: '2025-12-10', subrogatedAmount: 8500000, reimbRate: '14', requestCap: 7000000, note: '申立て時は事前求償債権の一部請求' },
          { id: 'B', creditor: 'B', kind: 'SEC', secType: 'MTG', registeredOn: '2019-04-01', principal: 5000000 },
        ],
      },
      expect: { paid: { T: 7000000, B: 5000000 } },
    },
    {
      id: 'ex58', title: '設例58 代位弁済による抵当権の移転（原債権を求償権の範囲内で行使）', ronten: ['5-11', '7-2'],
      note: '銀行の1番抵当権を、全額を代位弁済したG信用保証協会が代位により取得（付記登記）。原債権の計算は元本800万円・損害金140万円（2年分の範囲内）の940万円、求償権の計算は890万円。低い方の890万円の範囲で配当する。後順位B（500万円）。代金1200万円',
      input: {
        meta: meta(),
        fund: { price: 12000000 },
        claims: [
          { id: 'G', creditor: 'G信用保証協会', kind: 'SEC', secType: 'MTG', basis: 'applicant', registeredOn: '2018-04-02', reimb: 'transfer', reimbCap: 8900000, damages: 1400000, principal: 8000000, label: '平成30年4月2日付 抵当権（令和7年12月10日代位弁済による移転）' },
          { id: 'B', creditor: 'B', kind: 'SEC', secType: 'MTG', registeredOn: '2019-04-01', principal: 5000000 },
        ],
      },
      expect: { paid: { G: 8900000, B: 3100000 } },
    },
    {
      id: 'ex59', title: '設例59 代位弁済前の求償債権（停止条件付として供託）', ronten: ['5-11', '7-3'],
      note: '保証会社Tの抵当権は将来の求償債権を担保するもので、事前求償権の行使もなく、配当時までに代位弁済がない。配当時の主債務の残高600万円を記載し、停止条件付債権として配当額を供託する（民執法91条1項1号）。後順位B（500万円）。代金1200万円',
      input: {
        meta: meta(),
        fund: { price: 12000000 },
        claims: [
          { id: 'T', creditor: 'T信用保証株式会社', kind: 'SEC', secType: 'MTG', basis: 'registered', registeredOn: '2018-04-02', reimb: 'future', principal: 6000000 },
          { id: 'B', creditor: 'B', kind: 'SEC', secType: 'MTG', basis: 'applicant', registeredOn: '2019-04-01', principal: 5000000 },
        ],
      },
      expect: { paid: { T: 6000000, B: 5000000 }, surplus: { 所有者甲: 1000000 } },
    },
    {
      id: 'ex60', title: '設例60 1個の抵当権で事前求償債権と事後求償債権を担保し、事後求償債権の回収を委託した場合', ronten: ['5-11'],
      note: '保証会社Tの抵当権（債権額1000万円）。Tの事前求償債権300万円と、令和8年6月10日に代位弁済した400万円の事後求償債権（年14%の損害金）があり、事後求償債権の回収をH債権回収株式会社に委託した。配当表に2つの欄を設ける。後順位C（500万円）。代金1000万円',
      input: {
        meta: meta(),
        fund: { price: 10000000 },
        claims: [
          { id: 'A', creditor: 'T信用保証株式会社', kind: 'SEC', secType: 'MTG', basis: 'applicant', registeredOn: '2018-04-02', reimb: 'pre', regAmount: 10000000, principal: 3000000, label: '平成30年4月2日付 抵当権（事前求償債権）' },
          { id: 'B', creditor: 'H債権回収株式会社（委託者 T信用保証株式会社）', kind: 'SEC', secType: 'MTG', registeredOn: '2018-04-02', reimb: 'post', subrogatedOn: '2026-06-10', subrogatedAmount: 4000000, reimbRate: '14', label: '平成30年4月2日付 抵当権（事後求償債権）', link: { mode: 'share', to: 'A', what: '同一の抵当権（事後求償債権）' } },
          { id: 'C', creditor: 'C', kind: 'SEC', secType: 'MTG', registeredOn: '2019-04-01', principal: 5000000 },
        ],
      },
      expect: { paid: { A: 3000000, B: 4280767, C: 2719233 } },
    },
    {
      id: 'ex61', title: '設例61 異時配当：先の配当で最後の2年分の損害金を受けていた場合', ronten: ['6-10'],
      note: '甲・乙に共同抵当A。甲が先に売却され、Aは元本の一部と最後の2年分の損害金60万円を受けた。乙（代金250万円）の配当では、Aの残元本100万円と、その後の損害金60万円（今回の配当期日から遡る2年の範囲内）について、先に受けた60万円の分は優先しない。乙の後順位B（200万円）',
      input: {
        meta: meta(),
        fund: { price: 2500000 },
        units: [{ id: 'k', name: '甲（先に配当済み）', owner: '所有者甲', sold: true, price: 4000000 }, { id: 'o', name: '乙', owner: '所有者甲' }],
        claims: [
          { id: 'A', creditor: 'A', kind: 'SEC', secType: 'MTG', basis: 'applicant', registeredOn: '2015-04-01', units: ['k', 'o'], damages: 600000, principal: 1000000, priorPaid: 4000000, priorTwoYearPaid: 600000 },
          { id: 'B', creditor: 'B', kind: 'SEC', secType: 'MTG', registeredOn: '2017-04-01', units: ['o'], principal: 2000000 },
        ],
      },
      expect: { paid: { A: 1000000, B: 1500000 } },
    },
    {
      id: 'ex62', title: '設例62 被担保債権の一部について担保権を実行する旨の明示がある場合', ronten: ['5-3'],
      note: '設例48と同じ同順位の根抵当権X・Y（各債権1000万円）で、Xの申立書に被担保債権のうち600万円について担保権を実行する旨の明示がある場合（民事執行規則170条1項4号）。Xの債権額は600万円として按分する（600万円：1000万円）。代金1500万円',
      input: {
        meta: meta(),
        fund: { price: 15000000 },
        claims: [
          { id: 'X', creditor: 'X', kind: 'SEC', secType: 'RMTG', basis: 'applicant', registeredOn: '2012-04-02', receiptNo: '1001', maxAmount: 20000000, principal: 10000000, requestCap: 6000000, partialExec: true },
          { id: 'Y', creditor: 'Y', kind: 'SEC', secType: 'RMTG', registeredOn: '2012-04-02', receiptNo: '1001', maxAmount: 20000000, principal: 10000000 },
        ],
      },
      expect: { paid: { X: 5625000, Y: 9375000 } },
    },
  ];

  // 設例の分類（画面の「設例から選ぶ」で使う）。複数の論点にわたる設例は、関係する分類のそれぞれに載せる
  HT.EXAMPLE_GROUPS = [
    ['書面と配当期日の処理（弁済金交付・除外・合意配当・差引納付）', ['ex3', 'ex19', 'ex22', 'ex24', 'ex26', 'ex27', 'ex29']],
    ['抵当権の債権額（最後の2年分・期限未到来・一部請求）', ['ex19', 'ex20', 'ex23', 'ex40', 'ex48', 'ex62', 'ex49', 'ex61']],
    ['根抵当権', ['ex1', 'ex40', 'ex41', 'ex42', 'ex43', 'ex44', 'ex45', 'ex46', 'ex47', 'ex48', 'ex62', 'ex10', 'ex14', 'ex33']],
    ['共同抵当・物上保証（同時配当）', ['ex4', 'ex5', 'ex6', 'ex7', 'ex8', 'ex9', 'ex10']],
    ['異時配当と代位', ['ex30', 'ex37', 'ex38', 'ex39', 'ex47', 'ex61']],
    ['担保権の処分・一部代位・被担保債権の差押え', ['ex16', 'ex17', 'ex18', 'ex29', 'ex43', 'ex44', 'ex45', 'ex46']],
    ['仮差押え・仮登記担保', ['ex11', 'ex25', 'ex49', 'ex50', 'ex51']],
    ['公租公課', ['ex2', 'ex12', 'ex13', 'ex14', 'ex31', 'ex32', 'ex52']],
    ['先取特権（工事・管理費）と子の監護の費用', ['ex28', 'ex15', 'ex34', 'ex35', 'ex36']],
    ['形式的競売', ['ex21', 'ex22']],
    ['保証・求償債権（求償債権を担保する抵当権・代位弁済・物上保証人）', ['ex55', 'ex56', 'ex57', 'ex58', 'ex59', 'ex60', 'ex17', 'ex37']],
    ['担保不動産収益執行・強制管理', ['ex52', 'ex53', 'ex54']],
  ];
  for (const [g, ids] of HT.EXAMPLE_GROUPS) for (const id of ids) { const e = HT.EXAMPLES.find((x) => x.id === id); if (e) (e.groups = e.groups || []).push(g); }
})(typeof window !== 'undefined' ? window : globalThis);
