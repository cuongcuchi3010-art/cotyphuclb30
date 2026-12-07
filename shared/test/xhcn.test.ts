import { describe, expect, it } from 'vitest';
import {
  DECKS,
  XHCN,
  XHCN_INFRA,
  XHCN_PROJECTS,
  XHCN_SQUARES,
  botReformAt,
  deckIndices,
  feeAt,
  incomeAt,
  isBalanced,
  missingSectors,
  nextSettlement,
  periodFactor,
  sectorCounts,
  sellValue,
  settlementFor,
  welfareFactor,
  upgradeCost,
  upgradeCostFor,
  xhcnFee,
  buysLeft,
  applyAction,
  seededRng,
  festivalMult,
  rentFor,
  OWNABLE_INDICES,
  ownable,
} from '../src/index.js';
import { act, mkGame, own, pl, topCard } from './helpers.js';

/** Chỉ số thẻ XHCN theo id trong bộ bài */
const card = (deck: 'chance' | 'chest', id: string) => DECKS[deck].findIndex((c) => c.id === id);

const xg = (n = 2) => mkGame(n, { mode: 'xhcn', auctions: false, bankruptcyMode: 'bankBuyout' });

describe('Cờ Chủ tịch: dữ liệu', () => {
  it('24 dự án chia đều 3 ngành, 4 hạ tầng, đúng các ô có thể mua', () => {
    expect(XHCN_PROJECTS).toHaveLength(24);
    const by = { CN: 0, NN: 0, KT: 0 };
    for (const i of XHCN_PROJECTS) by[XHCN_SQUARES[i]!.sector!]++;
    expect(by).toEqual({ CN: 8, NN: 8, KT: 8 });
    expect([...XHCN_PROJECTS, ...XHCN_INFRA].sort((a, b) => a - b)).toEqual([...OWNABLE_INDICES]);
  });

  it('giá nâng cấp khớp xhcn-data.json (bằng houseCost, ô 12/28 là 100)', () => {
    expect(upgradeCost(1)).toBe(50);
    expect(upgradeCost(12)).toBe(100);
    expect(upgradeCost(28)).toBe(100);
    expect(upgradeCost(39)).toBe(200);
    for (const i of XHCN_PROJECTS) {
      const sq = ownable(i);
      if (sq.kind === 'street') expect(upgradeCost(i)).toBe(sq.houseCost);
    }
  });

  it('Chỉ Thị 16 thẻ, Biến Động 17 thẻ XHCN; chế độ khác không thấy thẻ XHCN', () => {
    for (const deck of ['chance', 'chest'] as const) {
      const xi = deckIndices(deck, false, false, true);
      expect(xi).toHaveLength(deck === 'chance' ? 17 : 16);
      expect(xi.every((i) => DECKS[deck][i]!.xhcn)).toBe(true);
      expect(deckIndices(deck, false).some((i) => DECKS[deck][i]!.xhcn)).toBe(false);
      expect(deckIndices(deck, true, true).some((i) => DECKS[deck][i]!.xhcn)).toBe(false);
    }
  });
});

describe('Cờ Chủ tịch: thu nhập, phí, đủ 3 ngành', () => {
  it('thu nhập và phí theo cấp', () => {
    // Ô 39 giá 400
    expect([0, 1, 2, 3].map((L) => incomeAt(39, L))).toEqual([80, 160, 260, 360]);
    expect([0, 1, 2, 3].map((L) => feeAt(39, L))).toEqual([200, 600, 1200, 1800]);
  });

  it('phí: dự án theo cấp, hạ tầng 25 × số hạ tầng, ô thế chấp miễn phí', () => {
    const s = xg();
    own(s, 'p1', 39, 5, 15);
    s.properties[39]!.houses = 2;
    expect(xhcnFee(s, 39)).toBe(1200);
    expect(xhcnFee(s, 5)).toBe(50);
    s.properties[15]!.mortgaged = true;
    expect(xhcnFee(s, 5)).toBe(25);
    expect(xhcnFee(s, 15)).toBe(0);
    expect(xhcnFee(s, 1)).toBe(0);
  });

  it('đủ 3 ngành chỉ tính dự án không thế chấp', () => {
    const s = xg();
    own(s, 'p1', 1, 6, 11); // NN, CN, KT
    expect(sectorCounts(s, 'p1')).toEqual({ CN: 1, NN: 1, KT: 1 });
    expect(isBalanced(s, 'p1')).toBe(true);
    s.properties[11]!.mortgaged = true;
    expect(isBalanced(s, 'p1')).toBe(false);
    expect(missingSectors(s, 'p1')).toEqual(['KT']);
  });
});

describe('Cờ Chủ tịch: quyết toán', () => {
  it('chưa có gì: trợ cấp − an sinh', () => {
    const s = xg();
    const r = settlementFor(s, pl(s, 'p1'), 1);
    expect(r.net).toBe(XHCN.subsidy - XHCN.welfare);
    expect(settlementFor(s, pl(s, 'p1'), 3).welfare).toBe(3 * XHCN.welfare);
  });

  it('đủ 3 ngành ×1,5, hạ tầng +40, Tự Chủ Tài Chính ×1,6 và mất trợ cấp', () => {
    const s = xg();
    own(s, 'p1', 1, 6, 11, 5); // 60, 100, 140 → thu 12 + 20 + 28 = 60
    const p = pl(s, 'p1');
    const plan = settlementFor(s, p, 2);
    expect(plan.projectBase).toBe(60);
    expect(plan.projectIncome).toBe(90);
    expect(plan.infraIncome).toBe(40);
    // 3 dự án: hệ số an sinh 1 + 3 × 10% = 1,3 → kỳ 2: 60 × 2 × 1,3 = 156
    expect(plan.welfareFactor).toBe(1.3);
    expect(plan.net).toBe(90 + 40 + 150 - 156);
    const reform = settlementFor(s, p, 2, true);
    expect(reform.projectIncome).toBeCloseTo(144);
    expect(reform.subsidy).toBe(0);
    expect(reform.net).toBe(144 + 40 - 156);
  });

  it('hệ số an sinh: +10% mỗi dự án, +7% mỗi cấp nâng cấp (không xét cân đối ngành)', () => {
    const s = xg();
    expect(welfareFactor(s, 'p1').factor).toBe(1); // chưa có dự án
    own(s, 'p1', 1, 3, 6); // lệch ngành cũng không bị tăng thêm
    expect(welfareFactor(s, 'p1')).toMatchObject({ projects: 3, factor: 1.3 });
    own(s, 'p1', 11, 13, 8); // 2/2/2 cũng không được giảm
    expect(welfareFactor(s, 'p1').factor).toBe(1.6);
    s.properties[1]!.houses = 3;
    expect(welfareFactor(s, 'p1').factor).toBe(1.81); // 1 + 60% + 3 × 7%
  });

  it('nextSettlement dùng số kỳ tiếp theo', () => {
    const s = xg();
    const p = pl(s, 'p1');
    p.settlements = 4;
    expect(nextSettlement(s, p).k).toBe(5);
  });

  it('qua Kho Bạc: quyết toán thay lương Khởi Hành, số kỳ tăng', () => {
    let s = xg();
    pl(s, 'p1').position = 36;
    own(s, 'p1', 1, 6, 11); // đủ 3 ngành, thu gốc 60
    ({ state: s } = act(s, 'p1', { type: 'roll' }, [2, 3])); // 36 → 1 (dự án của mình)
    const p = pl(s, 'p1');
    expect(p.settlements).toBe(1);
    expect(p.cash).toBe(1500 + 90 + 150 - 78); // an sinh 60 × 1,3 = 78
  });

  it('quyết toán âm thành nợ ngân hàng, thiếu tiền thì vào Gom tiền', () => {
    let s = xg();
    const p0 = pl(s, 'p1');
    Object.assign(p0, { position: 36, settlements: 4, cash: 100 });
    ({ state: s } = act(s, 'p1', { type: 'roll' }, [1, 3])); // 36 → 0, kỳ 5: 150 − 300 = −150
    expect(s.phase).toEqual({ kind: 'raiseFunds', debtor: 'p1' });
    expect(s.debts[0]).toMatchObject({ to: 'bank', amount: 150, reason: 'settlement' });
  });
});

describe('Cờ Chủ tịch: dừng ô', () => {
  it('5 kỳ đầu: mỗi kỳ mua tối đa 2 ô, giao dịch bớt ô thì mua tiếp; quyết toán đếm lại; từ kỳ 6 không giới hạn', () => {
    let s = xg();
    const p = pl(s, 'p1');
    p.periodBuys = 2;
    expect(buysLeft(s, p)).toBe(0);
    own(s, 'p1', 1, 3);
    // Dừng ô trống (ô 6): vẫn có đề nghị mua, báo đủ 2/2, bấm mua thì bị chặn
    const r = act(s, 'p1', { type: 'roll' }, [2, 4]);
    expect(r.events).toContainEqual(expect.objectContaining({ t: 'buyLimit', pos: 6 }));
    expect(r.state.phase.kind).toBe('awaitBuy');
    expect(() => act(r.state, 'p1', { type: 'buy' })).toThrow('2/2');
    // Giao 1 ô cho tỉnh khác: số ô đã mua giảm xuống, mua được
    let t = r.state;
    const offer = act(t, 'p1', {
      type: 'proposeTrade',
      to: 'p2',
      give: { cash: 0, properties: [1], jailCards: 0 },
      take: { cash: 50, properties: [], jailCards: 0 },
    });
    t = offer.state;
    ({ state: t } = act(t, 'p2', { type: 'acceptTrade', id: t.trades[0]!.id }));
    expect(pl(t, 'p1').periodBuys).toBe(1);
    expect(pl(t, 'p2').periodBuys).toBe(1); // nhận ô qua giao dịch cũng tính 1 lượt
    // Tỉnh đã đủ 2/2 thì không nhận thêm ô qua giao dịch được
    pl(t, 'p2').periodBuys = 2;
    expect(() =>
      act(t, 'p1', {
        type: 'proposeTrade',
        to: 'p2',
        give: { cash: 0, properties: [3], jailCards: 0 },
        take: { cash: 50, properties: [], jailCards: 0 },
      }),
    ).toThrow('không nhận thêm');
    pl(t, 'p2').periodBuys = 1;
    ({ state: t } = act(t, 'p1', { type: 'buy' }));
    expect(t.properties[6]!.owner).toBe('p1');
    expect(buysLeft(t, pl(t, 'p1'))).toBe(0);
    // Mua được: đếm lên
    s = xg();
    ({ state: s } = act(s, 'p1', { type: 'roll' }, [2, 4]));
    expect(s.phase.kind).toBe('awaitBuy');
    ({ state: s } = act(s, 'p1', { type: 'buy' }));
    expect(pl(s, 'p1').periodBuys).toBe(1);
    expect(buysLeft(s, pl(s, 'p1'))).toBe(1);
    // Quyết toán: đếm lại
    const q = pl(s, 'p1');
    Object.assign(q, { position: 36 });
    s.phase = { kind: 'awaitRoll' };
    s.rolled = false;
    s.current = 0;
    ({ state: s } = act(s, 'p1', { type: 'roll' }, [1, 3])); // → 0
    expect(pl(s, 'p1').periodBuys).toBe(0);
    // Đã quyết toán 5 kỳ: không giới hạn
    pl(s, 'p1').settlements = 5;
    pl(s, 'p1').periodBuys = 9;
    expect(buysLeft(s, pl(s, 'p1'))).toBeNull();
    expect(buysLeft(mkGame(2), pl(mkGame(2), 'p1'))).toBeNull();
  });

  it('dừng lại dự án của mình: nâng đúng 1 cấp, tối đa cấp 3', () => {
    let s = xg();
    own(s, 'p1', 6);
    ({ state: s } = act(s, 'p1', { type: 'roll' }, [2, 4])); // → 6
    expect(s.buildPass).toBe(6);
    ({ state: s } = act(s, 'p1', { type: 'build', pos: 6 }));
    expect(s.properties[6]!.houses).toBe(1);
    expect(pl(s, 'p1').cash).toBe(1450);
    expect(() => act(s, 'p1', { type: 'build', pos: 6 })).toThrow('Mỗi lần dừng chỉ nâng 1 cấp');
    s.properties[6]!.houses = 3;
    s.buildPassCap = 4;
    expect(() => act(s, 'p1', { type: 'build', pos: 6 })).toThrow('cấp tối đa');
  });

  it('ô 12 (tiện ích cũ) là dự án Công nghiệp, nâng cấp giá 100', () => {
    let s = xg();
    own(s, 'p1', 12);
    pl(s, 'p1').position = 6;
    ({ state: s } = act(s, 'p1', { type: 'roll' }, [2, 4])); // → 12
    ({ state: s } = act(s, 'p1', { type: 'build', pos: 12 }));
    expect(s.properties[12]!.houses).toBe(1);
    expect(pl(s, 'p1').cash).toBe(1400);
  });

  it('dừng dự án tỉnh khác: trả phí theo cấp', () => {
    let s = xg();
    own(s, 'p2', 6);
    s.properties[6]!.houses = 2; // 100 × 3
    ({ state: s } = act(s, 'p1', { type: 'roll' }, [2, 4]));
    expect(pl(s, 'p1').cash).toBe(1200);
    expect(pl(s, 'p2').cash).toBe(1800);
  });

  it('ô 4 nộp 10% tiền mặt, ô 38 nộp 100', () => {
    let s = xg();
    pl(s, 'p1').cash = 1234;
    ({ state: s } = act(s, 'p1', { type: 'roll' }, [1, 3])); // → 4
    expect(pl(s, 'p1').cash).toBe(1234 - 123);
    let t = xg();
    pl(t, 'p1').position = 34;
    ({ state: t } = act(t, 'p1', { type: 'roll' }, [1, 3])); // → 38
    expect(pl(t, 'p1').cash).toBe(1400);
  });

  it('Dự Án Trọng Điểm: chọn 1 ô của mình, phí ghé thăm ×2–×3', () => {
    let s = xg();
    own(s, 'p1', 6);
    pl(s, 'p1').position = 16;
    ({ state: s } = act(s, 'p1', { type: 'roll' }, [1, 3])); // → 20
    expect(s.phase).toEqual({ kind: 'cardChoice', choice: 'festival' });
    ({ state: s } = act(s, 'p1', { type: 'chooseFestival', pos: 6 }, [3]));
    expect(festivalMult(s, 6)).toBe(3);
    expect(rentFor(s, 6, { diceTotal: 7 })).toBe(xhcnFee(s, 6) * 3);
    // Hệ số ngẫu nhiên thật: chỉ ×2 hoặc ×3
    const seen = new Set<number>();
    for (let seed = 0; seed < 40; seed++) {
      const g = xg();
      own(g, 'p1', 6);
      g.phase = { kind: 'cardChoice', choice: 'festival' };
      const r = applyAction(g, 'p1', { type: 'chooseFestival', pos: 6 }, seededRng(seed));
      seen.add(festivalMult(r.state, 6));
    }
    expect([...seen].sort()).toEqual([2, 3]);
    // Chưa có ô nào thì không có gì để chọn
    let t = xg();
    pl(t, 'p1').position = 16;
    ({ state: t } = act(t, 'p1', { type: 'roll' }, [1, 3]));
    expect(t.phase.kind).not.toBe('cardChoice');
  });
});

describe('Cờ Chủ tịch: thẻ', () => {
  it('Hoán đổi danh phận: đổi cả tỉnh với một tỉnh khác chọn ngẫu nhiên', () => {
    let s = xg();
    own(s, 'p1', 6);
    own(s, 'p2', 11, 5);
    Object.assign(pl(s, 'p1'), { cash: 900, reformed: true, tax: 'high', settlements: 3 });
    Object.assign(pl(s, 'p2'), { cash: 2000, tax: 'low', settlements: 1 });
    s.current = 1;
    ({ state: s } = act(s, 'p2', { type: 'bankLoan', amount: 300 }));
    s.current = 0;
    pl(s, 'p1').position = 15;
    topCard(s, 'chance', card('chance', 'xb17'));
    ({ state: s } = act(s, 'p1', { type: 'roll' }, [3, 4])); // 15 → 22
    const a = pl(s, 'p1');
    const b = pl(s, 'p2');
    expect([a.cash, b.cash]).toEqual([2300, 900]);
    expect(s.properties[11]!.owner).toBe('p1');
    expect(s.properties[5]!.owner).toBe('p1');
    expect(s.properties[6]!.owner).toBe('p2');
    expect([!!a.reformed, !!b.reformed]).toEqual([false, true]);
    expect([a.tax, b.tax]).toEqual(['low', 'high']);
    expect([a.settlements, b.settlements]).toEqual([1, 3]);
    expect(s.loans[0]!.borrower).toBe('p1');
  });

  it('perSector, perProject, ifBalanced, ifUnbalanced, shareOfCash', () => {
    // Chỉ Thị ở ô 2 (từ 0 tung 1+1), Biến Động ở ô 22 (từ 15 tung 3+4)
    const chest = (id: string, setup: (s: ReturnType<typeof xg>) => void) => {
      let s = xg();
      setup(s);
      topCard(s, 'chest', card('chest', id));
      ({ state: s } = act(s, 'p1', { type: 'roll' }, [1, 1]));
      return s;
    };
    const chance = (id: string, setup: (s: ReturnType<typeof xg>) => void) => {
      let s = xg();
      setup(s);
      pl(s, 'p1').position = 15;
      topCard(s, 'chance', card('chance', id));
      ({ state: s } = act(s, 'p1', { type: 'roll' }, [3, 4])); // 15 → 22
      return s;
    };
    // xc02: mỗi dự án NN +30
    expect(
      pl(
        chest('xc02', (s) => own(s, 'p1', 16, 18)),
        'p1',
      ).cash,
    ).toBe(1560);
    // xb06: mỗi dự án −15
    expect(
      pl(
        chance('xb06', (s) => own(s, 'p1', 16, 18, 21)),
        'p1',
      ).cash,
    ).toBe(1455);
    // xc08: đủ 3 ngành +200
    expect(
      pl(
        chest('xc08', (s) => own(s, 'p1', 16, 21, 26)),
        'p1',
      ).cash,
    ).toBe(1700);
    expect(
      pl(
        chest('xc08', (s) => own(s, 'p1', 16)),
        'p1',
      ).cash,
    ).toBe(1500);
    // xb16: chưa đủ 3 ngành −120
    expect(
      pl(
        chance('xb16', (s) => own(s, 'p1', 16)),
        'p1',
      ).cash,
    ).toBe(1380);
    expect(
      pl(
        chance('xb16', (s) => own(s, 'p1', 16, 21, 26)),
        'p1',
      ).cash,
    ).toBe(1500);
    // xc14: nộp 10% tiền mặt
    expect(
      pl(
        chest('xc14', (s) => (pl(s, 'p1').cash = 999)),
        'p1',
      ).cash,
    ).toBe(899);
  });

  it('thẻ Miễn kiểm điểm XHCN trả về đúng bộ bài XHCN', () => {
    let s = xg();
    topCard(s, 'chest', card('chest', 'xc06'));
    ({ state: s } = act(s, 'p1', { type: 'roll' }, [1, 1]));
    expect(pl(s, 'p1').jailCards).toEqual(['chest']);
    expect(s.decks.chest).not.toContain(card('chest', 'xc06'));
    Object.assign(pl(s, 'p1'), { inJail: true, position: 10 });
    s.current = 0;
    s.phase = { kind: 'awaitRoll' };
    s.rolled = false;
    ({ state: s } = act(s, 'p1', { type: 'useJailCard' }));
    expect(s.decks.chest.at(-1)).toBe(card('chest', 'xc06'));
  });
});

describe('Cờ Chủ tịch: Tự Chủ Tài Chính và sụp đổ', () => {
  it('Tự Chủ Tài Chính: trừ 200, một chiều, chỉ trước khi tung', () => {
    let s = xg();
    ({ state: s } = act(s, 'p1', { type: 'reform' }));
    expect(pl(s, 'p1')).toMatchObject({ reformed: true, cash: 1300 });
    expect(() => act(s, 'p1', { type: 'reform' })).toThrow('Tự Chủ Tài Chính rồi');
    expect(() => act(s, 'p2', { type: 'reform' })).toThrow();
    expect(() => act(mkGame(), 'p1', { type: 'reform' })).toThrow('Cờ Chủ tịch');
  });

  it('sụp đổ: tài sản về trống, không đấu giá', () => {
    let s = xg(3);
    own(s, 'p1', 6, 8);
    s.properties[6]!.houses = 2;
    Object.assign(pl(s, 'p1'), { position: 36, settlements: 9, cash: 0 });
    ({ state: s } = act(s, 'p1', { type: 'roll' }, [1, 3])); // kỳ 10: thâm hụt lớn
    ({ state: s } = act(s, 'system', { type: 'autoLiquidate' }));
    expect(pl(s, 'p1').bankrupt).toBe(true);
    expect(s.properties[6]).toEqual({ owner: null, houses: 0, mortgaged: false });
    expect(s.properties[8]!.owner).toBeNull();
    expect(s.auctionQueue).toEqual([]);
  });
});

describe('Cờ Chủ tịch: bot', () => {
  it('kỳ Tự Chủ Tài Chính của bot nằm trong 3–6', () => {
    for (const id of ['a', 'b', 'bot-1', 'xyz', 'p6']) {
      const k = botReformAt(id);
      expect(k).toBeGreaterThanOrEqual(3);
      expect(k).toBeLessThanOrEqual(6);
    }
  });
});

describe('Cờ Chủ tịch: vốn vay ODA', () => {
  /** p1 đi từ ô 36 qua Kho Bạc (quyết toán) rồi tới ô 2 (Chỉ Thị) */
  const settle = (s: ReturnType<typeof xg>) => {
    pl(s, 'p1').position = 36;
    s.phase = { kind: 'awaitRoll' };
    s.rolled = false;
    s.current = 0;
    return act(s, 'p1', { type: 'roll' }, [1, 3]).state; // 36 → 0 (dừng Kho Bạc)
  };

  it('vay ODA: không có hạn trả, lãi 10% trừ ở mỗi kỳ quyết toán', () => {
    let s = xg();
    ({ state: s } = act(s, 'p1', { type: 'bankLoan', amount: 400 }));
    const l = s.loans[0]!;
    expect(l.oda).toEqual({ infraBase: 0, deadline: 3, met: false });
    expect(l.repay).toBe(400);
    expect(settlementFor(s, pl(s, 'p1'), 1).odaInterest).toBe(40);
    const before = pl(s, 'p1').cash;
    s = settle(s);
    // Kỳ 1: trợ cấp 150 − an sinh 60 − lãi ODA 40
    expect(pl(s, 'p1').cash).toBe(before + 50);
    // Khoản ODA không tự đến hạn theo lượt
    expect(s.loans).toHaveLength(1);
  });

  it('có thêm ô dự án (không cần hạ tầng) trong 3 kỳ: đạt cam kết', () => {
    let s = xg();
    ({ state: s } = act(s, 'p1', { type: 'bankLoan', amount: 400 }));
    own(s, 'p1', 1); // thêm 1 dự án (HTX Nông Nghiệp)
    s = settle(s);
    expect(s.loans[0]!.oda!.met).toBe(true);
  });

  it('có thêm hạ tầng trong 3 kỳ: đạt cam kết, giữ khoản vay', () => {
    let s = xg();
    ({ state: s } = act(s, 'p1', { type: 'bankLoan', amount: 400 }));
    own(s, 'p1', 5); // thêm 1 hạ tầng (Cảng Biển)
    s = settle(s);
    expect(s.loans[0]!.oda!.met).toBe(true);
    s = settle(s);
    s = settle(s);
    expect(s.loans).toHaveLength(1);
  });

  it('quá 3 kỳ chưa thêm hạ tầng: ODA bị thu hồi, trả gốc ngay', () => {
    let s = xg();
    ({ state: s } = act(s, 'p1', { type: 'bankLoan', amount: 400 }));
    s = settle(s);
    s = settle(s);
    expect(s.loans).toHaveLength(1);
    s = settle(s);
    expect(s.loans).toHaveLength(0);
    // Kỳ 1: 150 − 60 − 40 · kỳ 2: 150 − 120 − 40 · kỳ 3: 150 − 180 − 40 · thu hồi −400
    expect(pl(s, 'p1').cash).toBe(1500 + 400 + 50 - 10 - 70 - 400);
  });
});

describe('Cờ Chủ tịch: bán lại dự án cho Trung Ương', () => {
  it('nhận 50% giá ô + 50% tiền nâng cấp, ô về trống', () => {
    let s = xg();
    own(s, 'p1', 6);
    s.properties[6]!.houses = 2;
    const v = sellValue(s, 6);
    expect(v).toBe(Math.round((100 + 2 * upgradeCost(6)) * 0.5));
    const cash = pl(s, 'p1').cash;
    ({ state: s } = act(s, 'p1', { type: 'sellProject', pos: 6 }));
    expect(pl(s, 'p1').cash).toBe(cash + v);
    expect(s.properties[6]).toEqual({ owner: null, houses: 0, mortgaged: false });
    expect(() => act(s, 'p1', { type: 'sellProject', pos: 6 })).toThrow('không phải của bạn');
  });

  it('chế độ khác không bán được', () => {
    const s = mkGame(2);
    own(s, 'p1', 1);
    expect(() => act(s, 'p1', { type: 'sellProject', pos: 1 })).toThrow('Cờ Chủ tịch');
  });
});

describe('Cờ Chủ tịch: hệ số kỳ của an sinh theo số người chơi', () => {
  it('mọi số người chơi: +1 mỗi kỳ', () => {
    for (const n of [2, 3, 4, 5, 6]) expect(periodFactor(xg(n), 3)).toBe(3);
    const s = xg(4);
    expect(settlementFor(s, pl(s, 'p1'), 2).welfare).toBe(120); // 60 × 2 (chưa có dự án)
  });
});

describe('Cờ Chủ tịch: mức thuế', () => {
  const settle = (s: ReturnType<typeof xg>) => {
    pl(s, 'p1').position = 36;
    s.phase = { kind: 'awaitRoll' };
    s.rolled = false;
    s.current = 0;
    return act(s, 'p1', { type: 'roll' }, [1, 3]).state;
  };

  it('chọn thuế: chỉ có hiệu lực từ lần quyết toán sau', () => {
    let s = xg();
    ({ state: s } = act(s, 'p1', { type: 'setTax', level: 'high' }));
    expect(pl(s, 'p1').tax ?? 'mid').toBe('mid');
    expect(pl(s, 'p1').taxNext).toBe('high');
    s = settle(s);
    expect(pl(s, 'p1').tax).toBe('high');
    expect(() => act(mkGame(2), 'p1', { type: 'setTax', level: 'low' })).toThrow('Cờ Chủ tịch');
  });

  it('thuế nhân thu nhập dự án, phí ghé thăm, an sinh, giá nâng cấp', () => {
    const s = xg();
    own(s, 'p1', 1, 6, 11);
    const p = pl(s, 'p1');
    const mid = settlementFor(s, p, 1);
    p.tax = 'high';
    const high = settlementFor(s, p, 1);
    expect(high.projectIncome).toBeCloseTo(mid.projectIncome * 1.3);
    expect(high.welfare).toBe(Math.round(XHCN.welfare * mid.welfareFactor * 1.2));
    expect(xhcnFee(s, 6)).toBe(Math.round(feeAt(6, 0) * 1.2));
    expect(upgradeCostFor(s, 6)).toBe(Math.round(upgradeCost(6) * 1.2));
    p.tax = 'low';
    expect(settlementFor(s, p, 1).projectIncome).toBeCloseTo(mid.projectIncome * 0.8);
    expect(upgradeCostFor(s, 6)).toBe(Math.round(upgradeCost(6) * 0.8));
  });

  it('giữ thuế cao kỳ thứ 2 liên tiếp: dân bất bình, an sinh ×1,35', () => {
    let s = xg();
    pl(s, 'p1').tax = 'high';
    s = settle(s);
    expect(pl(s, 'p1').taxHighStreak).toBe(1);
    const r = settlementFor(s, pl(s, 'p1'), 2);
    expect(r.unrest).toBe(true);
    expect(r.taxWelfare).toBe(1.35);
    ({ state: s } = act(s, 'p1', { type: 'setTax', level: 'mid' }));
    s = settle(s);
    expect(pl(s, 'p1').taxHighStreak).toBe(2);
    expect(pl(s, 'p1').tax).toBe('mid');
    s = settle(s);
    expect(pl(s, 'p1').taxHighStreak).toBe(0);
  });
});
