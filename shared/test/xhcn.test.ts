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
  sectorCounts,
  settlementFor,
  upgradeCost,
  xhcnFee,
  OWNABLE_INDICES,
  ownable,
} from '../src/index.js';
import { mkGame, own, pl } from './helpers.js';

const xg = (n = 2) => mkGame(n, { mode: 'xhcn', auctions: false, bankruptcyMode: 'bankBuyout' });

describe('Cờ XHCN: dữ liệu', () => {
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

  it('mỗi bộ bài có đúng 16 thẻ XHCN, chế độ khác không thấy thẻ XHCN', () => {
    for (const deck of ['chance', 'chest'] as const) {
      const xi = deckIndices(deck, false, false, true);
      expect(xi).toHaveLength(16);
      expect(xi.every((i) => DECKS[deck][i]!.xhcn)).toBe(true);
      expect(deckIndices(deck, false).some((i) => DECKS[deck][i]!.xhcn)).toBe(false);
      expect(deckIndices(deck, true, true).some((i) => DECKS[deck][i]!.xhcn)).toBe(false);
    }
  });
});

describe('Cờ XHCN: thu nhập, phí, đủ 3 ngành', () => {
  it('thu nhập và phí theo cấp', () => {
    // Ô 39 giá 400
    expect([0, 1, 2, 3].map((L) => incomeAt(39, L))).toEqual([80, 160, 260, 360]);
    expect([0, 1, 2, 3].map((L) => feeAt(39, L))).toEqual([40, 140, 280, 440]);
  });

  it('phí: dự án theo cấp, hạ tầng 25 × số hạ tầng, ô thế chấp miễn phí', () => {
    const s = xg();
    own(s, 'p1', 39, 5, 15);
    s.properties[39]!.houses = 2;
    expect(xhcnFee(s, 39)).toBe(280);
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

describe('Cờ XHCN: quyết toán', () => {
  it('chưa có gì: trợ cấp − an sinh', () => {
    const s = xg();
    const r = settlementFor(s, pl(s, 'p1'), 1);
    expect(r.net).toBe(XHCN.subsidy - XHCN.welfare);
    expect(settlementFor(s, pl(s, 'p1'), 3).welfare).toBe(450);
  });

  it('đủ 3 ngành ×1,5, hạ tầng +40, Đổi Mới ×1,6 và mất trợ cấp', () => {
    const s = xg();
    own(s, 'p1', 1, 6, 11, 5); // 60, 100, 140 → thu 12 + 20 + 28 = 60
    const p = pl(s, 'p1');
    const plan = settlementFor(s, p, 2);
    expect(plan.projectBase).toBe(60);
    expect(plan.projectIncome).toBe(90);
    expect(plan.infraIncome).toBe(40);
    expect(plan.net).toBe(90 + 40 + 150 - 300);
    const reform = settlementFor(s, p, 2, true);
    expect(reform.projectIncome).toBeCloseTo(144);
    expect(reform.subsidy).toBe(0);
    expect(reform.net).toBe(144 + 40 - 300);
  });

  it('nextSettlement dùng số kỳ tiếp theo', () => {
    const s = xg();
    const p = pl(s, 'p1');
    p.settlements = 4;
    expect(nextSettlement(s, p).k).toBe(5);
  });

  it('kỳ Đổi Mới của bot nằm trong 3–6', () => {
    for (const id of ['a', 'b', 'bot-1', 'xyz', 'p6']) {
      const k = botReformAt(id);
      expect(k).toBeGreaterThanOrEqual(3);
      expect(k).toBeLessThanOrEqual(6);
    }
  });
});
