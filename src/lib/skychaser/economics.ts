/**
 * The numbers that decide what a card is worth to hold.
 *
 * One file on purpose: edition sizes, price and odds move together and are
 * argued about together. Rarer means fewer.
 *
 * PROVISIONAL. Everything below EDITION_SIZE is a placeholder until Gate 2
 * (docs/skychaser/gate-2-economics.md) is decided on real cost numbers. Change
 * them here and nowhere else. A capsule's log entry records the odds and draw
 * count it was opened under, so changing them later does not break the
 * verification of capsules already opened.
 */

import { RARITIES, type Rarity } from '@/lib/rarity';

/** How many numbered editions of one card exist, by rarity. */
export const EDITION_SIZE: Record<Rarity, number> = {
  common: 300,
  rare: 100,
  epic: 30,
  legendary: 5,
};

/**
 * Editions of a card that carries a real item (record.physical), by rarity (2026-12-19). Items can be
 * bought again, so they run longer than a sky card: at the sizes above, five Legendaries a card would
 * be gone after about 3,000 pulls and the Voyager and Legend capsules would stop selling.
 */
export const PHYSICAL_EDITION_SIZE: Record<Rarity, number> = {
  common: 500,
  rare: 100,
  epic: 80,
  legendary: 25,
};

/** PROVISIONAL (Gate 2). Cards drawn when one capsule is opened. One since 2026-10-01; was two. */
export const CARDS_PER_CAPSULE = 1;

/**
 * PROVISIONAL (Gate 2). Chance of each rarity on a single draw, in parts per
 * ten thousand. Integers so the draw is exact arithmetic that any verifier,
 * in any language, reproduces bit for bit. Set to Genesis's supply mix:
 * 24,600 common / 3,300 rare / 540 epic / 40 legendary editions since the
 * Binoculars joined (2026-12-18; was 24,000 / 3,100 / 510 / 40 and
 * 8679/1121/184/16 after the Fleet joined on 2026-12-17), nudged by a part in
 * ten thousand so the fractions sum to exactly one in floating point.
 */
export const RARITY_ODDS_BPS: Record<Rarity, number> = {
  common: 8637,
  rare: 1159,
  epic: 190,
  legendary: 14,
};

/** The same odds as fractions of one. They sum to exactly 1. */
export const RARITY_ODDS: Record<Rarity, number> = {
  common: RARITY_ODDS_BPS.common / 10_000,
  rare: RARITY_ODDS_BPS.rare / 10_000,
  epic: RARITY_ODDS_BPS.epic / 10_000,
  legendary: RARITY_ODDS_BPS.legendary / 10_000,
};

/**
 * How long a Skychaser order's quote stands. A payment whose block time is later
 * than this is not accepted as payment: it is recorded as a refund due. A
 * capsule bought and left unpaid this long is released.
 */
export const ORDER_WINDOW_MINUTES = 15;

/** PROVISIONAL (Gate 2). What one capsule costs, in US dollars. Paid in SOL at the live rate. */
export const CAPSULE_PRICE_USD = 15;

/** PROVISIONAL (Gate 2). What one card costs bought on its own, in US dollars. */
export const DIRECT_CARD_PRICE_USD: Record<Rarity, number> = {
  common: 3,
  rare: 8,
  epic: 22,
  legendary: 95,
};

/**
 * What the real item behind a card sells for, in US dollars: its market value, and its price bought
 * on its own. Rounded from public listings and dealer prices (meteorites October 2026, the rest
 * December 2026), at the size printed on the card; Fleet and planet models at Skychaser's own store
 * price. PROVISIONAL: check against sold listings before launch, and tie the metals to the day's spot.
 */
export const MARKET_VALUE_USD: Record<string, number> = {
  // Meteorites
  'LUNAR-FRAGMENT': 575, // 8.5 g lunar slice (FossilEra, Oued el Hamim 001, 8.47 g)
  IMILAC: 125, // 4.6 g pallasite (FossilEra, 4.55 g)
  MUONIONALUSTA: 129, // 46 g etched slice (Galactic Stone)
  ALLENDE: 85, // 1.5 g crusted fragment (1.48 g listing)
  'CANYON-DIABLO': 57, // 81 g individual (Meteorite Market, CD80-6, 80.6 g)
  'CAMPO-DEL-CIELO': 43, // 15 g specimen with certificate
  GIBEON: 42, // 7.7 g piece (FossilEra, 7.69 g)
  'BRENHAM': 300, 'MARTIAN-METEORITE': 250, 'SIKHOTE-INDIVIDUAL': 180, SEYMCHAN: 90, 'NWA-EUCRITE': 70,
  'CHONDRITE-SLICE': 35, 'SIKHOTE-SHRAPNEL': 30, AGOUDAL: 25, ALETAI: 20, CHELYABINSK: 20,
  'SAHARA-CHONDRITE': 8, 'CAMPO-SHARD': 8, 'STARDUST-VIAL': 4,
  // Impact glass
  MOLDAVITE: 30, 'DARWIN-GLASS': 30, 'LIBYAN-GLASS': 25, TEKTITE: 5,
  // Stones and metals
  DIAMOND: 80, 'GOLD-NUGGET': 60, AQUAMARINE: 55, EMERALD: 50, 'SILVER-BAR': 25, TANZANITE: 25,
  RUBY: 20, SAPPHIRE: 20, PERIDOT: 20, 'ETHIOPIAN-OPAL': 20, 'BLACK-STAR-DIOPSIDE': 20, 'BLUE-TOPAZ': 18, MOONSTONE: 15,
  AMETHYST: 5, FLUORITE: 5, GARNET: 5, LABRADORITE: 5, MALACHITE: 5,
  'MOUNTAIN-CRYSTAL': 4, 'BLACK-TOURMALINE': 4, CARNELIAN: 4, 'LAPIS-NIGHT-SKY': 4, 'PYRITE-CUBE': 4, RHODONITE: 4,
  'ROSE-QUARTZ': 4, 'TIGERS-EYE': 4, 'CAUCASUS-OBSIDIAN': 3, HEMATITE: 3,
  // The Fleet
  'FLEET-WEBB': 150,
  'FLEET-SATURN-V': 40, 'FLEET-VOYAGER': 40, 'FLEET-ISS': 40, 'FLEET-ROVER': 40,
  'FLEET-LUNAR-MODULE': 30, 'FLEET-SHUTTLE': 30, 'FLEET-HUBBLE': 30, 'FLEET-ARTEMIS': 30,
  'FLEET-APOLLO-CSM': 24, 'FLEET-LUNAR-ROVER': 24, 'FLEET-FALCON-9': 24, 'FLEET-STARLINER': 24,
  // Die-cast planets
  'MODEL-ORRERY': 160, 'MODEL-MOON-BASE': 50, 'MODEL-SATURN': 45, 'MODEL-JUPITER': 40, 'MODEL-EARTH': 18,
  'MODEL-MERCURY': 15, 'MODEL-VENUS': 15, 'MODEL-MOON': 15, 'MODEL-MARS': 15, 'MODEL-URANUS': 15, 'MODEL-NEPTUNE': 15, 'MODEL-PLUTO': 15,
  // Space vintage
  'VINTAGE-KI-13': 200, 'VINTAGE-KOMZ-MONOCULAR': 70, 'VINTAGE-SOKOL': 50, 'VINTAGE-ADRIANOV': 35,
  'VINTAGE-BRASS-MONOCULAR': 25, 'VINTAGE-TOURIST-2': 22, 'VINTAGE-TOURIST-COMPASS': 8, 'VINTAGE-GAGARIN-BADGE': 6,
};

/** The share of market value Skychaser offers to buy an item back for. PROVISIONAL: not offered yet. */
export const BUYBACK_RATE = 0.9;

/** PROVISIONAL. Limited cards are priced on their own, not by their rarity. */
export const LIMITED_PRICE_USD: Record<string, number> = {
  ROADSTER: 55,
};

/** What one card costs bought on its own: its item's market value, a limited card's own price, or its rarity's. */
export function cardPriceUsd(designation: string, rarity: Rarity): number {
  return MARKET_VALUE_USD[designation] ?? LIMITED_PRICE_USD[designation] ?? DIRECT_CARD_PRICE_USD[rarity];
}

/** The market value of the real item behind a card, or null for a card with no item. */
export function marketValueUsd(designation: string): number | null {
  return MARKET_VALUE_USD[designation] ?? null;
}

/** The cost base Gate 2 needs, per capsule sold, in US dollars. Unknowns are zero until supplied. */
export type CapsuleCosts = {
  /** Payment processing, as a fraction of the price (0.029 for 2.9%). */
  paymentFeeRate: number;
  /** Fixed per-payment fee. */
  paymentFeeFixedUsd: number;
  /** Producing one card's contents (a printed card, if physical; 0 if digital only). */
  contentsCostPerCardUsd: number;
  fulfilmentUsd: number;
  packagingUsd: number;
  /** Expected refunds and returns, as a fraction of the price. */
  returnsRate: number;
  supportUsd: number;
  /** Live Telescope V1's running cost, spread over the capsules sold in the same period. */
  telescopeOperatingUsd: number;
};

export const UNKNOWN_COSTS: CapsuleCosts = {
  paymentFeeRate: 0,
  paymentFeeFixedUsd: 0,
  contentsCostPerCardUsd: 0,
  fulfilmentUsd: 0,
  packagingUsd: 0,
  returnsRate: 0,
  supportUsd: 0,
  telescopeOperatingUsd: 0,
};

/**
 * Gate 2's arithmetic. Contents value is what the capsule's cards would cost
 * bought one at a time; contribution margin is what one capsule leaves after
 * the costs that scale with it.
 */
export function capsuleEconomics(costs: CapsuleCosts, price = CAPSULE_PRICE_USD) {
  const valuePerDraw = RARITIES.reduce((sum, r) => sum + RARITY_ODDS[r] * DIRECT_CARD_PRICE_USD[r], 0);
  const expectedContentsValueUsd = CARDS_PER_CAPSULE * valuePerDraw;
  const variableCostUsd =
    price * (costs.paymentFeeRate + costs.returnsRate) +
    costs.paymentFeeFixedUsd +
    CARDS_PER_CAPSULE * costs.contentsCostPerCardUsd +
    costs.fulfilmentUsd +
    costs.packagingUsd +
    costs.supportUsd +
    costs.telescopeOperatingUsd;
  const contributionMarginUsd = price - variableCostUsd;
  return {
    priceUsd: price,
    expectedContentsValueUsd,
    /** Contents value over price: above 1, a capsule is cheaper than its cards bought one by one. */
    contentsValueRatio: expectedContentsValueUsd / price,
    variableCostUsd,
    contributionMarginUsd,
    contributionMarginRate: contributionMarginUsd / price,
  };
}

