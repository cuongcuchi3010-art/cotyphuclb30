/**
 * Bot CLB30, 3 mức. Thuần: nhận state, trả về hành động. Server/host tự thêm độ trễ giả.
 * - Dễ: mua khi đủ tiền, ít giữ dự phòng, chọn ngẫu nhiên nhiều hơn.
 * - Vừa: giữ tiền dự phòng, ưu tiên gom nhóm màu và resort.
 * - Khó: thêm chặn đối thủ sắp thắng bằng mua lại, tính dự phòng theo thuê cao nhất trên bàn.
 */
import { ECONOMY } from './economy.js';
import {
  checkWin,
  currentPlayer,
  groupTiles,
  mapOf,
  ownedTiles,
  rentOf,
  stepCost,
  tileDef,
  tileValue,
  upgradeCost,
} from './engine.js';
import type { Action, BotLevel, GameState, Level, PlayerId, PlayerState, Rng } from './types.js';

function maxRentOnBoard(s: GameState, pid: PlayerId): number {
  let m = 0;
  s.tiles.forEach((t, i) => {
    if (t.owner && t.owner !== pid) m = Math.max(m, rentOf(s, i));
  });
  return m;
}

function reserveOf(s: GameState, p: PlayerState, level: BotLevel): number {
  if (level === 'easy') return 0;
  const base = level === 'medium' ? 250 : 300;
  return level === 'hard' ? Math.max(base, Math.round(maxRentOnBoard(s, p.id) * 0.6)) : base;
}

/** Điểm hấp dẫn của một ô với người chơi (cao = nên lấy) */
function tileScore(s: GameState, pid: PlayerId, i: number): number {
  const def = tileDef(s, i);
  let score = (def.price ?? 0) / 100;
  if (def.kind === 'resort') {
    const mine = mapOf(s).tiles.filter(
      (t) => t.kind === 'resort' && s.tiles[t.index]!.owner === pid,
    ).length;
    score += 2 + mine * 2;
  }
  if (def.group) {
    const g = groupTiles(s, def.group);
    const mine = g.filter((x) => s.tiles[x]!.owner === pid).length;
    const others = g.filter((x) => {
      const o = s.tiles[x]!.owner;
      return o !== null && o !== pid;
    }).length;
    if (others === 0) score += 1 + mine * 2;
  }
  return score;
}

/** Ô này có làm người khác thắng nếu họ lấy được không */
function blocksOpponent(s: GameState, pid: PlayerId, i: number): boolean {
  for (const p of s.players) {
    if (p.bankrupt || p.id === pid) continue;
    const t = s.tiles[i]!;
    const saved = t.owner;
    t.owner = p.id;
    const wins = checkWin(s, p.id) !== null;
    t.owner = saved;
    if (wins) return true;
  }
  return false;
}

/** Ô này đang giúp chủ nó tiến gần thắng (thiếu ≤ 1 ô) */
function ownerNearWin(s: GameState, i: number): boolean {
  const t = s.tiles[i]!;
  if (!t.owner) return false;
  const def = tileDef(s, i);
  if (!def.group) return false;
  return groupTiles(s, def.group).every((x) => s.tiles[x]!.owner === t.owner);
}

function bestAffordableLevel(
  s: GameState,
  p: PlayerState,
  i: number,
  from: number,
  max: Level,
  budget: number,
): Level | null {
  const def = tileDef(s, i);
  for (let l = max; l > from; l--) {
    if (upgradeCost(def, from, l as Level) <= budget) return l as Level;
  }
  return null;
}

export function botDecision(
  s: GameState,
  botId: PlayerId,
  level: BotLevel,
  rng: Rng,
): Action | null {
  const ph = s.phase;
  if (ph.kind === 'gameOver') return null;
  const p = currentPlayer(s);
  if (p.id !== botId) return null;
  const reserve = reserveOf(s, p, level);
  const spend = Math.max(0, p.cash - reserve);
  const sloppy = level === 'easy' && rng.next() < 0.3;

  switch (ph.kind) {
    case 'roll':
      return { type: 'ROLL' };

    case 'jail':
      if (p.jailCards > 0) return { type: 'USE_JAIL_CARD' };
      if (p.cash - ECONOMY.jailFine > reserve + 300 && level !== 'easy')
        return { type: 'PAY_JAIL' };
      return { type: 'ROLL' };

    case 'travel': {
      if (p.cash - ECONOMY.travelFee < reserve) return { type: 'ROLL' };
      const scored = ph.targets
        .map((i) => {
          const t = s.tiles[i]!;
          const def = tileDef(s, i);
          let v = 0;
          if (t.owner === null && (def.kind === 'city' || def.kind === 'resort')) {
            if ((def.price ?? 0) <= spend) v = 5 + tileScore(s, p.id, i);
            if (blocksOpponent(s, p.id, i)) v += 20;
          } else if (t.owner === p.id && def.kind === 'city' && t.level < 4) {
            v = 2 + t.level;
          } else if (def.kind === 'chance') {
            v = 1;
          }
          return { i, v };
        })
        .sort((a, b) => b.v - a.v);
      const best = scored[0];
      if (!best || best.v <= 0 || sloppy) return { type: 'ROLL' };
      return { type: 'TRAVEL_TO', tile: best.i };
    }

    case 'buy': {
      const def = tileDef(s, ph.tile);
      const block = level === 'hard' && blocksOpponent(s, p.id, ph.tile);
      const budget = block ? p.cash : spend;
      if (def.kind === 'resort')
        return (def.price ?? 0) <= budget ? { type: 'BUY', level: 0 } : { type: 'PASS' };
      const lvl = bestAffordableLevel(s, p, ph.tile, -1, ph.maxLevel, budget);
      if (lvl === null) {
        // Đất trống rẻ: vẫn mua nếu còn tiền sau khi mua (không giữ dự phòng ở mức dễ)
        return (def.price ?? 0) <= p.cash - reserve / 2
          ? { type: 'BUY', level: 0 }
          : { type: 'PASS' };
      }
      return { type: 'BUY', level: lvl };
    }

    case 'build': {
      const t = s.tiles[ph.tile]!;
      const lvl = bestAffordableLevel(s, p, ph.tile, t.level, ph.maxLevel, spend);
      return lvl === null ? { type: 'PASS' } : { type: 'BUILD', level: lvl };
    }

    case 'buyback': {
      if (sloppy) return { type: 'PASS' };
      const block =
        level !== 'easy' && (blocksOpponent(s, p.id, ph.tile) || ownerNearWin(s, ph.tile));
      const helps = tileScore(s, p.id, ph.tile) >= 4;
      if (block && ph.price <= p.cash - 50) return { type: 'BUYBACK' };
      if (helps && ph.price <= spend) return { type: 'BUYBACK' };
      if (level === 'easy' && ph.price <= p.cash / 2) return { type: 'BUYBACK' };
      return { type: 'PASS' };
    }

    case 'startBonus': {
      const opts = ph.upgradable
        .filter((i) => stepCost(tileDef(s, i), (s.tiles[i]!.level + 1) as Level) <= spend)
        .sort((a, b) => rentOf(s, b) - rentOf(s, a));
      return opts[0] !== undefined ? { type: 'UPGRADE', tile: opts[0] } : { type: 'EXTRA_ROLL' };
    }

    case 'cupHost': {
      if (p.cash - ECONOMY.cupFee < reserve / 2) return { type: 'PASS' };
      const best = [...ph.targets].sort((a, b) => tileValue(s, b) - tileValue(s, a))[0];
      return best === undefined ? { type: 'PASS' } : { type: 'HOST_CUP', tile: best };
    }

    case 'cardTarget': {
      const sorted = [...ph.targets];
      if (ph.card === 'moveAny') {
        const pick = sorted
          .map((i) => {
            const def = tileDef(s, i);
            const t = s.tiles[i]!;
            let v = -1;
            if (
              t.owner === null &&
              (def.kind === 'city' || def.kind === 'resort') &&
              (def.price ?? 0) <= spend
            )
              v = tileScore(s, p.id, i);
            else if (t.owner === p.id) v = 0.5;
            else if (def.kind === 'start') v = 1;
            return { i, v };
          })
          .sort((a, b) => b.v - a.v)[0];
        return pick ? { type: 'CHOOSE_TARGET', tile: pick.i } : { type: 'PASS' };
      }
      if (level === 'easy')
        return { type: 'CHOOSE_TARGET', tile: sorted[Math.floor(rng.next() * sorted.length)]! };
      sorted.sort((a, b) => rentOf(s, b) - rentOf(s, a));
      return { type: 'CHOOSE_TARGET', tile: sorted[0]! };
    }

    case 'debt': {
      const mine = ownedTiles(s, p.id).sort((a, b) => tileValue(s, a) - tileValue(s, b));
      // Bán ô nhỏ nhất đủ trả; nếu không có thì bán ô rẻ nhất
      const need = ph.amount - p.cash;
      const enough = mine.find((i) => tileValue(s, i) >= need);
      const tile = level === 'easy' ? mine[0] : (enough ?? mine[mine.length - 1]);
      return tile === undefined ? { type: 'PASS' } : { type: 'SELL', tile };
    }
  }
}
