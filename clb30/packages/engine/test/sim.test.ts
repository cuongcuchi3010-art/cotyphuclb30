import { describe, expect, it } from 'vitest';
import { botDecision } from '../src/bot.js';
import { applyAction, createGame, currentPlayer, ownedTiles } from '../src/engine.js';
import { seededRng } from '../src/rng.js';
import type { BotLevel, GameState } from '../src/types.js';

const GAMES = Number(process.env.SIM_GAMES ?? 1000);
/** Giả lập giới hạn thời gian ván: quá số lượt này thì báo hết giờ */
const MAX_TURNS = 400;
const LEVELS: BotLevel[] = ['easy', 'medium', 'hard'];

function checkInvariants(s: GameState): void {
  for (const p of s.players) {
    expect(p.cash).toBeGreaterThanOrEqual(0);
    if (p.bankrupt) expect(ownedTiles(s, p.id)).toHaveLength(0);
    expect(s.tiles.filter((t) => t.owner === p.id && t.festival).length).toBeLessThanOrEqual(1);
  }
  for (const t of s.tiles) if (t.owner) expect(t.level).toBeGreaterThanOrEqual(0);
  if (s.cup.tile !== null) expect(s.tiles[s.cup.tile]!.owner).not.toBeNull();
}

describe(`mô phỏng ${GAMES} ván bot`, () => {
  it('ván nào cũng kết thúc, không lỗi, giữ bất biến', () => {
    const reasons: Record<string, number> = {};
    let totalTurns = 0;
    for (let g = 0; g < GAMES; g++) {
      const rng = seededRng(1000 + g);
      const n = 2 + (g % 3);
      const players = Array.from({ length: n }, (_, i) => ({
        id: `P${i}`,
        name: `P${i}`,
        color: '#000',
        bot: LEVELS[(g + i) % 3],
      }));
      let s = createGame('saigon', players, {}, rng).state;
      let steps = 0;
      while (s.phase.kind !== 'gameOver') {
        if (++steps > 20000) throw new Error(`Ván ${g} treo ở ${JSON.stringify(s.phase)}`);
        if (s.turn > MAX_TURNS) {
          s = applyAction(s, 'system', { type: 'TIME_UP' }, rng).state;
          break;
        }
        const p = currentPlayer(s);
        const action = botDecision(s, p.id, p.bot!, rng);
        if (!action) throw new Error(`Bot không quyết ở ${s.phase.kind}`);
        s = applyAction(s, p.id, action, rng).state;
        if (steps % 50 === 0) checkInvariants(s);
      }
      checkInvariants(s);
      expect(s.winner).not.toBeNull();
      reasons[s.winner!.reason] = (reasons[s.winner!.reason] ?? 0) + 1;
      totalTurns += s.turn;
    }
    console.log('Lý do thắng:', reasons, 'Lượt trung bình:', Math.round(totalTurns / GAMES));
  }, 300_000);
});
