/**
 * What each capsule can give, read off the set itself: the cards in the paid
 * pool, the span of prices at each rarity, and which capsules can draw a card.
 * The shelf, the machine's odds and the card page all read it here, so the
 * three can't disagree.
 */

import { RARITIES, type Rarity } from '@/lib/rarity';
import { SHELF_CARDS, SHELF_BY_DESIGNATION } from '@/lib/sets/shelf';
import { cardPriceUsd } from './economics';
import { TIERS, type Tier } from './tiers';

const POOL = SHELF_CARDS.filter((c) => c.record.pool === 'capsule').map((c) => {
  const rarity = c.seed.rarity as Rarity;
  return { designation: c.seed.designation, rarity, usd: cardPriceUsd(c.seed.designation, rarity) };
});

export type PriceSpan = { min: number; max: number; cards: number };

/** The cheapest and dearest card at each rarity, and how many cards share its odds. */
export const PRICE_SPAN = Object.fromEntries(
  RARITIES.map((r) => {
    const usd = POOL.filter((c) => c.rarity === r).map((c) => c.usd);
    return [r, { min: Math.min(...usd), max: Math.max(...usd), cards: usd.length }];
  }),
) as Record<Rarity, PriceSpan>;

/** The dearest card a capsule can hold. */
export const topPrize = (tier: Tier) => Math.max(...POOL.filter((c) => tier.oddsBps[c.rarity] > 0).map((c) => c.usd));

/** The capsules that can draw a card, cheapest first; none for a card sold only on its own. */
export function capsulesFor(designation: string): Tier[] {
  const c = SHELF_BY_DESIGNATION.get(designation);
  if (!c || c.record.pool !== 'capsule') return [];
  return TIERS.filter((t) => t.oddsBps[c.seed.rarity as Rarity] > 0);
}
