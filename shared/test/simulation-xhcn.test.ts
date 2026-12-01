import { describe, expect, it } from 'vitest';
import { runXhcnBotGames, runXhcnSimulation } from './sim.js';

const TOTAL = Number(process.env.SIM_GAMES ?? 500);
const median = (xs: number[]) => xs.slice().sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;

describe('Cờ Chủ tịch: mô phỏng', () => {
  // 500 ván hành động ngẫu nhiên (2–6 tỉnh, có giao dịch, vay, thế chấp): giữ invariant, không kẹt
  for (let from = 0; from < TOTAL; from += 50) {
    const count = Math.min(50, TOTAL - from);
    it(`ván ngẫu nhiên ${from}–${from + count - 1}: giữ invariant`, () => {
      const r = runXhcnSimulation(from, count);
      expect(r.finished + r.capped).toBe(count);
    }, 180_000);
  }

  it('bot của game: độ dài ván và Tự Chủ Tài Chính công bằng', () => {
    const games = Math.max(40, Math.round(TOTAL / 2));
    const four = runXhcnBotGames(4, games, 1);
    const two = runXhcnBotGames(2, Math.round(games / 2), 2);
    const six = runXhcnBotGames(6, Math.round(games / 2), 3);
    const m4 = median(four.rounds);
    console.log(
      `XHCN bot: 4 tỉnh ${m4} vòng (tỉnh đầu sụp ở vòng ${median(four.firstOut)}), 2 tỉnh ${median(two.rounds)}, 6 tỉnh ${median(six.rounds)}; tỉnh Tự Chủ Tài Chính thắng ${four.reformWins}/${four.wins}`,
    );
    expect(four.wins).toBe(games);
    // An sinh 4–5 người tăng 0,5 mỗi kỳ, 6 người 0,3: ván dài hơn (bot ~90 vòng ở 4 tỉnh), thường dừng bằng giới hạn thời gian
    expect(m4).toBeGreaterThan(25);
    expect(m4).toBeLessThan(250);
  }, 300_000);
});
