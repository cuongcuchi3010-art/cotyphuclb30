import { describe, expect, it } from 'vitest';
import {
  applyAction,
  buybackPrice,
  rentOf,
  taxOf,
  timeoutAction,
  tileValue,
} from '../src/engine.js';
import { ECONOMY } from '../src/economy.js';
import { SAIGON } from '../src/maps/saigon.js';
import { Play, newGame, own } from './helpers.js';

const T = SAIGON.tiles;
const idx = (name: string) => T.find((t) => t.name === name)!.index;

describe('bản đồ', () => {
  it('32 ô, 4 góc, 20 thành phố, 8 nhóm, 4 resort, 3 Vận may, 1 thuế, mỗi cạnh 6 ô mua được', () => {
    expect(T).toHaveLength(32);
    expect(T.filter((t) => t.kind === 'city')).toHaveLength(20);
    expect(SAIGON.groups).toHaveLength(8);
    expect(T.filter((t) => t.kind === 'resort')).toHaveLength(4);
    expect(T.filter((t) => t.kind === 'chance')).toHaveLength(3);
    expect(T.filter((t) => t.kind === 'tax')).toHaveLength(1);
    expect([0, 8, 16, 24].map((i) => T[i]!.kind)).toEqual(['start', 'jail', 'cup', 'travel']);
    for (let side = 0; side < 4; side++)
      expect(
        T.filter((t) => t.side === side && (t.kind === 'city' || t.kind === 'resort')),
      ).toHaveLength(6);
  });
});

describe('một lượt', () => {
  it('ra đôi được tung tiếp, không đôi thì sang người sau', () => {
    const g = new Play(newGame());
    g.roll(1, 1); // tới ô 2 (Hóc Môn): bảng mua
    expect(g.s.phase.kind).toBe('buy');
    g.do({ type: 'PASS' });
    expect(g.s.phase.kind).toBe('roll');
    expect(g.p.id).toBe('A');
    g.roll(1, 2); // ô 5
    g.do({ type: 'PASS' });
    expect(g.p.id).toBe('B');
  });

  it('ra đôi 3 lần liền thì vào ô kẹt, không đi', () => {
    const g = new Play(newGame());
    g.roll(1, 1).do({ type: 'PASS' }); // ô 2
    g.roll(1, 1); // ô 4 Bình Tân
    g.do({ type: 'PASS' });
    g.roll(2, 2);
    expect(g.player('A').pos).toBe(8);
    expect(g.player('A').inJail).toBe(true);
    expect(g.p.id).toBe('B');
  });

  it('qua Xuất phát +300k, tăng vòng', () => {
    const s = newGame();
    s.players[0]!.pos = 30;
    const g = new Play(s);
    const cash = g.p.cash;
    g.roll(1, 3); // 30 + 4 = 2 (Hóc Môn)
    expect(g.player('A').cash).toBe(cash + 300);
    expect(g.player('A').laps).toBe(1);
  });

  it('dừng đúng Xuất phát: lương + chọn tung thêm hoặc nâng 1 cấp (không lên Hotel)', () => {
    const s = newGame();
    s.players[0]!.pos = 28;
    own(s, 'A', [idx('Củ Chi')], 3);
    own(s, 'A', [idx('Hóc Môn')], 1);
    const g = new Play(s);
    const cash = g.p.cash;
    g.roll(1, 3);
    expect(g.player('A').cash).toBe(cash + 300);
    expect(g.s.phase).toMatchObject({ kind: 'startBonus', upgradable: [idx('Hóc Môn')] });
  });
});

describe('thưởng dừng đúng Xuất phát', () => {
  it('nâng ô lên 1 cấp, trả giá nâng', () => {
    const s = newGame();
    s.players[0]!.pos = 28;
    own(s, 'A', [idx('Hóc Môn')], 1);
    const g = new Play(s);
    g.roll(1, 3);
    const cash = g.p.cash;
    g.do({ type: 'UPGRADE', tile: idx('Hóc Môn') });
    expect(g.s.tiles[idx('Hóc Môn')]!.level).toBe(2);
    expect(g.player('A').cash).toBe(cash - 40);
    expect(g.p.id).toBe('B');
  });
  it('không nâng ô đã Nhà 3 lên Hotel', () => {
    const s = newGame();
    s.players[0]!.pos = 28;
    own(s, 'A', [idx('Củ Chi')], 3);
    const g = new Play(s);
    g.roll(1, 3);
    expect(() => g.do({ type: 'UPGRADE', tile: idx('Củ Chi') })).toThrow();
  });
  it('tung thêm một lần', () => {
    const s = newGame();
    s.players[0]!.pos = 28;
    const g = new Play(s).roll(1, 3).do({ type: 'EXTRA_ROLL' });
    expect(g.s.phase.kind).toBe('roll');
    expect(g.p.id).toBe('A');
  });
});

describe('mua và xây', () => {
  it('vòng đầu tối đa Nhà 2, trả một lần', () => {
    const g = new Play(newGame()).roll(1, 3); // ô 4 Bình Tân 100k
    expect(g.s.phase).toMatchObject({ kind: 'buy', tile: 4, maxLevel: 2 });
    expect(() => g.do({ type: 'BUY', level: 3 })).toThrow();
    const cash = g.p.cash;
    g.do({ type: 'BUY', level: 2 });
    expect(g.s.tiles[4]).toMatchObject({ owner: 'A', level: 2 });
    expect(g.player('A').cash).toBe(cash - 200);
  });

  it('từ vòng 2 xây được Nhà 3; đủ Nhà 3 mới lên Hotel', () => {
    const s = newGame();
    s.players[0]!.laps = 1;
    const g = new Play(s).roll(1, 3);
    expect(g.s.phase).toMatchObject({ kind: 'buy', maxLevel: 3 });
    g.do({ type: 'BUY', level: 3 });
    // quay lại ô của mình
    const s2 = g.s;
    s2.current = 0;
    s2.players[0]!.pos = 1;
    s2.phase = { kind: 'roll' };
    const g2 = new Play(s2).roll(1, 2);
    expect(g2.s.phase).toMatchObject({ kind: 'build', tile: 4, maxLevel: 4 });
    g2.do({ type: 'BUILD', level: 4 });
    expect(g2.s.tiles[4]!.level).toBe(4);
  });

  it('quay lại ô của mình: xây nhiều cấp một lần, chưa có Nhà 3 thì không lên Hotel', () => {
    const s = newGame();
    s.players[0]!.laps = 1;
    own(s, 'A', [4], 0);
    const g = new Play(s).roll(1, 3);
    expect(g.s.phase).toMatchObject({ kind: 'build', maxLevel: 3 });
    expect(() => g.do({ type: 'BUILD', level: 4 })).toThrow();
    g.do({ type: 'BUILD', level: 3 });
    expect(g.s.tiles[4]!.level).toBe(3);
  });

  it('resort chỉ mua, không xây', () => {
    const s = newGame();
    s.players[0]!.pos = 2;
    const g = new Play(s).roll(1, 3); // ô 6 Cần Giờ
    expect(g.s.phase).toMatchObject({ kind: 'buy', tile: 6, maxLevel: 0 });
    g.do({ type: 'BUY', level: 0 });
    expect(g.s.tiles[6]!.owner).toBe('A');
  });
});

describe('thuê và mua lại', () => {
  it('thuê theo cấp, trọn nhóm ×2, Tiệc ×1,5, Cúp theo thang', () => {
    const s = newGame();
    own(s, 'B', [4], 2);
    expect(rentOf(s, 4)).toBe(120);
    own(s, 'B', [5, 7], 0);
    expect(rentOf(s, 4)).toBe(240);
    s.tiles[4]!.festival = true;
    expect(rentOf(s, 4)).toBe(360);
    s.cup = { tile: 4, step: 1 };
    expect(rentOf(s, 4)).toBe(720);
    s.cup = { tile: 4, step: 9 };
    expect(rentOf(s, 4)).toBe(360 * 12);
  });

  it('resort thuê theo số resort chủ giữ', () => {
    const s = newGame();
    own(s, 'B', [6]);
    expect(rentOf(s, 6)).toBe(ECONOMY.resortRent[0]);
    own(s, 'B', [12, 19]);
    expect(rentOf(s, 6)).toBe(ECONOMY.resortRent[2]);
  });

  it('trả thuê rồi được mua lại giá ×2 tổng đầu tư, giữ nguyên nhà', () => {
    const s = newGame();
    own(s, 'B', [4], 2);
    const g = new Play(s);
    const a0 = g.p.cash;
    const b0 = g.player('B').cash;
    g.roll(1, 3);
    expect(g.player('A').cash).toBe(a0 - 120);
    expect(g.s.phase).toMatchObject({ kind: 'buyback', tile: 4, price: 400 });
    expect(buybackPrice(g.s, 4)).toBe(2 * tileValue(g.s, 4));
    g.do({ type: 'BUYBACK' });
    expect(g.s.tiles[4]).toMatchObject({ owner: 'A', level: 2 });
    expect(g.player('B').cash).toBe(b0 + 120 + 400);
  });

  it('không mua lại Hotel và resort', () => {
    const s = newGame();
    own(s, 'B', [4], 4);
    const g = new Play(s).roll(1, 3);
    expect(g.s.phase.kind).not.toBe('buyback');
    const s2 = newGame();
    s2.players[0]!.pos = 2;
    own(s2, 'B', [6]);
    const g2 = new Play(s2).roll(1, 3);
    expect(g2.s.phase.kind).not.toBe('buyback');
  });

  it('tắt mua lại trong luật bàn', () => {
    const s = newGame(2, { buyback: false });
    own(s, 'B', [4], 1);
    expect(new Play(s).roll(1, 3).s.phase.kind).not.toBe('buyback');
  });

  it('Cúp: một nơi đăng cai, đăng cai mới thì chuyển, hệ số tăng theo thang', () => {
    const s = newGame();
    s.players[0]!.pos = 12;
    own(s, 'A', [4]);
    own(s, 'B', [5]);
    const g = new Play(s).roll(1, 3); // ô 16
    expect(g.s.phase).toMatchObject({ kind: 'cupHost', targets: [4] });
    g.do({ type: 'HOST_CUP', tile: 4 });
    expect(g.s.cup).toEqual({ tile: 4, step: 1 });
    g.s.players[1]!.pos = 12;
    g.roll(1, 3).do({ type: 'HOST_CUP', tile: 5 });
    expect(g.s.cup).toEqual({ tile: 5, step: 2 });
    // thuê làm tròn lên 10k: 15 → 20, 15 × 3 = 45 → 50
    expect(rentOf(g.s, 4)).toBe(20);
    expect(rentOf(g.s, 5)).toBe(50);
  });
});

describe('ô đặc biệt', () => {
  it('ô kẹt: dừng thì kẹt; trả 200k ra ngay', () => {
    const s = newGame();
    s.players[0]!.pos = 4;
    const g = new Play(s).roll(1, 3); // 8
    expect(g.player('A').inJail).toBe(true);
    g.roll(1, 3).do({ type: 'PASS' }); // B tới ô 4
    expect(g.s.phase.kind).toBe('jail');
    const cash = g.p.cash;
    g.do({ type: 'PAY_JAIL' });
    expect(g.player('A').cash).toBe(cash - 200);
    expect(g.s.phase.kind).toBe('roll');
  });

  it('ô kẹt: tung ra đôi thì ra và đi, không tung tiếp; trượt 3 lần thì tự ra', () => {
    const s = newGame();
    s.players[0]!.inJail = true;
    s.players[0]!.pos = 8;
    s.phase = { kind: 'jail' };
    const g = new Play(s).roll(2, 2);
    expect(g.player('A').pos).toBe(12);
    g.do({ type: 'PASS' });
    expect(g.p.id).toBe('B');

    const s2 = newGame();
    s2.players[0]!.inJail = true;
    s2.players[0]!.pos = 8;
    s2.players[1]!.pos = 1;
    s2.phase = { kind: 'jail' };
    const h = new Play(s2);
    for (let k = 0; k < 2; k++) {
      h.roll(1, 2);
      expect(h.player('A').inJail).toBe(true);
      h.roll(2, 3).do({ type: 'PASS' }); // B đi ô 6 resort
      h.s.players[1]!.pos = 1;
    }
    h.roll(1, 2);
    expect(h.player('A').inJail).toBe(false);
    expect(h.player('A').pos).toBe(11);
  });

  it('ô bay: hết lượt ngay kể cả ra đôi; lượt sau bay tới ô trống, phí 50k, rồi tung tiếp', () => {
    const s = newGame();
    s.players[0]!.pos = 20;
    const g = new Play(s).roll(2, 2);
    expect(g.player('A').pos).toBe(24);
    expect(g.p.id).toBe('B');
    own(g.s, 'B', [9]);
    g.roll(1, 3).do({ type: 'PASS' });
    expect(g.s.phase.kind).toBe('travel');
    expect(() => g.do({ type: 'TRAVEL_TO', tile: 9 })).toThrow();
    const cash = g.p.cash;
    g.do({ type: 'TRAVEL_TO', tile: 4 });
    expect(g.player('A').pos).toBe(4);
    expect(g.player('A').cash).toBe(cash - 50 + 300);
    g.do({ type: 'PASS' });
    expect(g.s.phase.kind).toBe('roll');
    expect(g.p.id).toBe('A');
  });

  it('thuế 10% tổng giá trị đất + nhà', () => {
    const s = newGame();
    own(s, 'A', [4], 2); // 200
    own(s, 'A', [6]); // 200
    expect(taxOf(s, 'A')).toBe(40);
    s.players[0]!.pos = 25;
    const g = new Play(s);
    const cash = g.p.cash;
    g.roll(1, 3); // 29
    expect(T[29]!.kind).toBe('tax');
    expect(g.player('A').cash).toBe(cash - 40);
  });
});

describe('hết tiền và phá sản', () => {
  it('thiếu tiền: bán ô hoàn đủ đầu tư, đủ thì trả', () => {
    const s = newGame();
    own(s, 'B', [4], 3);
    own(s, 'A', [2], 2);
    s.players[0]!.cash = 100;
    const g = new Play(s).roll(1, 3);
    const rent = 240;
    expect(g.s.phase).toMatchObject({ kind: 'debt', amount: rent });
    g.do({ type: 'SELL', tile: 2 }); // Hóc Môn N2 = 70+40+40 = 150
    expect(g.s.tiles[2]!.owner).toBeNull();
    expect(g.player('A').cash).toBe(100 + 150 - rent);
  });

  it('bán hết vẫn thiếu: phá sản, tiền về chủ nợ, ô thành trống, người cuối thắng', () => {
    const s = newGame();
    own(s, 'B', [4], 4);
    own(s, 'A', [2]);
    s.players[0]!.cash = 10;
    const b0 = s.players[1]!.cash;
    const g = new Play(s).roll(1, 3);
    expect(g.player('A').bankrupt).toBe(true);
    expect(g.s.tiles[2]!.owner).toBeNull();
    expect(g.player('B').cash).toBe(b0 + 10 + 70);
    expect(g.s.winner).toEqual({ ids: ['B'], reason: 'lastStanding' });
  });
});

describe('thắng', () => {
  it('trọn một cạnh', () => {
    const s = newGame();
    own(s, 'A', [1, 2, 4, 5, 6]);
    const g = new Play(s).roll(3, 4); // ô 7
    g.do({ type: 'BUY', level: 0 });
    expect(g.s.winner).toEqual({ ids: ['A'], reason: 'side' });
  });
  it('3 nhóm màu', () => {
    const s = newGame();
    own(s, 'A', [1, 2, 9, 11, 4, 5]);
    const g = new Play(s).roll(3, 4);
    g.do({ type: 'BUY', level: 0 });
    expect(g.s.winner?.reason).toBe('groups');
    const s2 = newGame(2, { winSide: false });
    own(s2, 'A', [1, 2, 9, 11, 4, 5]);
    const g2 = new Play(s2).roll(3, 4).do({ type: 'BUY', level: 0 });
    expect(g2.s.winner?.reason).toBe('groups');
    const s3 = newGame(2, { winGroups: false });
    own(s3, 'A', [1, 2, 9, 11, 4, 5]);
    const g3 = new Play(s3).roll(3, 4).do({ type: 'BUY', level: 0 });
    expect(g3.s.winner).toBeNull();
  });
  it('4 resort', () => {
    const s = newGame();
    own(s, 'A', [12, 19, 27]);
    s.players[0]!.pos = 2;
    const g = new Play(s).roll(1, 3).do({ type: 'BUY', level: 0 });
    expect(g.s.winner?.reason).toBe('resorts');
  });
  it('hết giờ: tổng tài sản cao nhất thắng', () => {
    const s = newGame(3);
    own(s, 'C', [4], 2);
    const r = applyAction(s, 'system', { type: 'TIME_UP' }, { next: () => 0 });
    expect(r.state.winner).toEqual({ ids: ['C'], reason: 'timeUp' });
    expect(() => applyAction(s, 'A', { type: 'TIME_UP' }, { next: () => 0 })).toThrow();
  });
});

describe('thẻ', () => {
  it('Động đất hạ 1 cấp; Khiên chặn', () => {
    const s = newGame();
    own(s, 'B', [4], 3);
    s.phase = { kind: 'cardTarget', card: 'quake', targets: [4] };
    const g = new Play(s).do({ type: 'CHOOSE_TARGET', tile: 4 });
    expect(g.s.tiles[4]!.level).toBe(2);
    const s2 = newGame();
    own(s2, 'B', [4], 3);
    s2.players[1]!.shields = 1;
    s2.phase = { kind: 'cardTarget', card: 'quake', targets: [4] };
    const g2 = new Play(s2).do({ type: 'CHOOSE_TARGET', tile: 4 });
    expect(g2.s.tiles[4]!.level).toBe(3);
    expect(g2.player('B').shields).toBe(0);
  });
  it('Cúp điện: ô không thu thuê', () => {
    const s = newGame();
    own(s, 'B', [4], 2);
    s.tiles[4]!.blackout = 2;
    const g = new Play(s);
    const cash = g.p.cash;
    g.roll(1, 3);
    expect(g.player('A').cash).toBe(cash);
  });
});

describe('hết giờ lượt', () => {
  it('máy làm thay theo từng bước', () => {
    const s = newGame();
    expect(timeoutAction(s)).toEqual({ type: 'ROLL' });
    s.phase = { kind: 'buy', tile: 4, maxLevel: 2 };
    expect(timeoutAction(s)).toEqual({ type: 'PASS' });
    own(s, 'A', [2, 4], 1);
    s.phase = {
      kind: 'debt',
      amount: 999,
      creditor: null,
      reason: 'fine',
      resume: { kind: 'finish' },
    };
    expect(timeoutAction(s)).toEqual({ type: 'SELL', tile: 2 });
  });
});
