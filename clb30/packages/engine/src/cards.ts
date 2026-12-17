/** Bộ thẻ Vận may: mã thẻ và số lá. Hiệu ứng ở engine.ts (applyCard). */
import type { CardId } from './types.js';

export const CARD_COUNTS: Record<CardId, number> = {
  bonus100: 1,
  bonus200: 1,
  fine100: 1,
  fine150: 1,
  quake: 1,
  shield: 2,
  blackout: 1,
  gift: 1,
  moveAny: 1,
  toStart: 1,
  toJail: 1,
  jailFree: 1,
  festival: 2,
  tax: 1,
};

/** Thẻ tấn công: tắt được bằng luật bàn */
export const ATTACK_CARDS: readonly CardId[] = ['quake', 'blackout', 'shield'];

export function buildDeck(attackCards: boolean): CardId[] {
  const deck: CardId[] = [];
  for (const [id, n] of Object.entries(CARD_COUNTS) as [CardId, number][]) {
    if (!attackCards && ATTACK_CARDS.includes(id)) continue;
    for (let i = 0; i < n; i++) deck.push(id);
  }
  return deck;
}
