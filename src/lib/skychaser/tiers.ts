/**
 * The four capsules on the shelf, cheapest first. Each is named for something
 * brighter in the sky than the last, and the odds climb with the price. The
 * keys keep the meteorite classes they were first listed under.
 *
 * PROVISIONAL (Gate 2). A capsule is listed as one tier and keeps its odds
 * from then on (capsule.odds_bps, and its 'listed' log entry), so changing a
 * row here changes only capsules listed after. Odds are parts per ten
 * thousand and each row sums to exactly 10,000.
 *
 * 2026-12-19: paid capsules hold only real items and the telescope-chase cards
 * (pool 'capsule' in set-001.ts): 21 common / 49 rare / 23 epic / 7 legendary
 * cards. Each tier's odds are set so a capsule returns about 95% of its price in
 * the market value of what it draws (economics.ts, MARKET_VALUE_USD), with the
 * chase cards counted at their direct price. Starter moved from $5 to $8: the
 * cheapest real items are worth $3 to $8, so at $5 a capsule lost money. Voyager
 * and Legend hold no commons. At 25 editions each, the 175 legendary editions
 * last about 850 Legend capsules at 20.7%. A capsule is not sold once a rarity
 * its odds promise has no edition left (goneRarities in capsule.ts), so the
 * published odds are never quietly redistributed at sale.
 */

import type { Rarity } from '@/lib/rarity';

export type Tier = {
  key: 'chondrite' | 'iron' | 'pallasite' | 'lunar';
  name: string;
  priceUsd: number;
  /** One line, under the name. */
  line: string;
  /** The rarity whose colour the capsule is lit in. */
  lit: Rarity;
  oddsBps: Record<Rarity, number>;
};

export const TIERS: readonly Tier[] = [
  {
    key: 'chondrite',
    name: 'Starter',
    priceUsd: 8,
    line: 'Where every collection begins',
    lit: 'common',
    oddsBps: { common: 8468, rare: 1482, epic: 40, legendary: 10 },
  },
  {
    key: 'iron',
    name: 'Explorer',
    priceUsd: 20,
    line: 'Further out, better odds',
    lit: 'rare',
    oddsBps: { common: 3788, rare: 5512, epic: 600, legendary: 100 },
  },
  {
    key: 'pallasite',
    name: 'Voyager',
    priceUsd: 50,
    line: 'Deep space, rarer finds',
    lit: 'epic',
    oddsBps: { common: 0, rare: 4191, epic: 5509, legendary: 300 },
  },
  {
    key: 'lunar',
    name: 'Legend',
    priceUsd: 100,
    line: 'The best odds a star can give',
    lit: 'legendary',
    oddsBps: { common: 0, rare: 1000, epic: 6929, legendary: 2071 },
  },
];

/** One card to a capsule (2026-10-01): it is flown home alone. Was two. */
export const CARDS_PER_TIER = 1;

export function tierByKey(key: unknown): Tier | undefined {
  return TIERS.find((t) => t.key === key);
}

/** A rarity drawn at a tier's odds, from a number in [0, 1). */
export function rarityAt(tier: Tier, u: number): Rarity {
  let at = u * 10_000;
  for (const r of ['legendary', 'epic', 'rare', 'common'] as const) {
    at -= tier.oddsBps[r];
    if (at < 0) return r;
  }
  return 'common';
}

/** Odds in basis points as a percentage, never rounded: 12.5%, 1.4%, 7%. */
export function formatOdds(bps: number): string {
  const p = bps / 100;
  return `${Number.isInteger(p) ? p : Number.isInteger(p * 10) ? p.toFixed(1) : p.toFixed(2)}%`;
}
