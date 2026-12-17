import { applyAction, createGame } from '../src/engine.js';
import { seededRng } from '../src/rng.js';
import type { Action, GameEvent, GameState, Rng, Rules } from '../src/types.js';

/** RNG trả theo hàng đợi xúc xắc; hết hàng đợi thì dùng seed */
export function diceRng(dice: number[], fallbackSeed = 1): Rng {
  const q = [...dice];
  const fb = seededRng(fallbackSeed);
  return {
    next() {
      const d = q.shift();
      return d === undefined ? fb.next() : (d - 1) / 6 + 0.01;
    },
  };
}

export function newGame(n = 2, rules: Partial<Rules> = {}): GameState {
  const players = ['A', 'B', 'C', 'D'].slice(0, n).map((id) => ({ id, name: id, color: '#000' }));
  return createGame('saigon', players, rules, seededRng(42)).state;
}

export class Play {
  events: GameEvent[] = [];
  constructor(public s: GameState) {}
  do(action: Action, dice: number[] = [], by?: string): this {
    const r = applyAction(this.s, by ?? this.s.players[this.s.current]!.id, action, diceRng(dice));
    this.s = r.state;
    this.events.push(...r.events);
    return this;
  }
  roll(a: number, b: number): this {
    return this.do({ type: 'ROLL' }, [a, b]);
  }
  get p() {
    return this.s.players[this.s.current]!;
  }
  player(id: string) {
    return this.s.players.find((x) => x.id === id)!;
  }
}

/** Gán chủ cho ô (không qua luật) */
export function own(s: GameState, id: string, tiles: number[], level = 0): void {
  for (const i of tiles)
    s.tiles[i] = { owner: id, level: level as 0, festival: false, blackout: 0 };
}
