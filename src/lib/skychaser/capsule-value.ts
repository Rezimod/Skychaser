/**
 * What a capsule is worth in the cards it draws, using each card's own price.
 * A draw picks a rarity at the given odds, then one card of that rarity at
 * random among the cards a capsule can still draw. Limited cards are left out.
 */

import { RARITIES, type Rarity } from '@/lib/rarity';
import { SET_001_CARDS } from '@/lib/sets/set-001';
import { cardPriceUsd } from './economics';

export function meanCapsuleCardPriceUsd(rarity: Rarity): number {
  const cards = SET_001_CARDS.filter((c) => c.seed.rarity === rarity && !c.record.directOnly);
  if (cards.length === 0) return 0;
  const sum = cards.reduce((s, c) => s + cardPriceUsd(c.seed.designation, rarity), 0);
  return sum / cards.length;
}

/** Expected list price of one drawn card, at odds in basis points. */
export function expectedCapsuleValueUsd(oddsBps: Record<Rarity, number>): number {
  return RARITIES.reduce((sum, r) => sum + (oddsBps[r] / 10_000) * meanCapsuleCardPriceUsd(r), 0);
}
