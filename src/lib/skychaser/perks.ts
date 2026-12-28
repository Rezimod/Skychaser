/**
 * What holding a card gives, by its rarity. One rule per tier:
 *
 * - Legendary: the meteorites and the moon rock. The card carries the piece of
 *   it that it shows.
 * - Epic: the planets. Each edition is a 30-minute session on Live Telescope V1.
 * - Rare: everything else Live Telescope V1 will point at: the objects it can
 *   photograph and the dated night-sky events. Each edition is an entry in the
 *   draw for a visitor's seat at a live session.
 * - Common: the rest. Each edition votes on the night's target, and the cards
 *   that were the set's headliners vote harder.
 *
 * The Telescopes, the Binoculars and the Treasures sit in the tiers by a
 * collector's call, not by the telescope, and are never legendary: they take
 * the tier's perk.
 *
 * The Fleet (designations FLEET-*) is the exception to all of it: every Fleet
 * card, whatever its tier, redeems for the metal model it shows.
 *
 * 2026-12-19: everything in a paid capsule is a real item or a telescope hunt.
 * A card that carries an item (record.physical) redeems for it whatever its
 * tier; a telescope-chase card is a ticket to hunt its object. The tier rules
 * above stay for the Sky Atlas, sold on its own.
 *
 * Every edition votes; the tiers above common vote with a fixed weight.
 * PROVISIONAL (Gate 4): sessions and visitor seats open with the telescope,
 * which is commissioning.
 */

import type { Rarity } from '@/lib/rarity';
import { PRIZE_WORDING, site } from '@/config/site';
import { SHELF_BY_DESIGNATION } from '@/lib/sets/shelf';

/** The common perk is a vote, and voting is off until the vote page is switched on. */
const VOTE_SOON = !site.features.vote;

/** How long one Epic session lasts. */
export const SESSION_MINUTES = 30;

/** Commons that vote three times: the set's former headliners. */
const VOTE_3 = new Set(['APOLLO-11', 'AURORA', 'CARTWHEEL', 'CMB', 'EARTHRISE', 'ETA-CARINAE', 'FIRST-LIGHT', 'GREAT-ECLIPSE', 'HALLEY', 'HUBBLE-DEEP-FIELD', 'M1', 'M87', 'MILKY-WAY', 'PLUTO', 'TON-618', 'TOTAL-ECLIPSE', 'VENUS-TRANSIT']);

/** Commons that vote twice. */
const VOTE_2 = new Set(['ALPHA-CEN', 'ANTARES', 'BLOOD-MOON', 'CARINA', 'CEN-A', 'CHICXULUB', 'ENCELADUS', 'HALE-BOPP', 'HELIX', 'HORSEHEAD', 'IO', 'JWST', 'LEONIDS', 'M104', 'M31', 'M51', 'OMEGA-CEN', 'OUMUAMUA', 'RING-OF-FIRE', 'SL9', 'SN-1987A', 'SUN', 'TARANTULA', 'TRAPPIST-1']);

/** What one edition adds to its holder's vote for the night's target. */
export function votePower(designation: string, rarity: Rarity): number {
  if (rarity === 'common') return VOTE_3.has(designation) ? 3 : VOTE_2.has(designation) ? 2 : 1;
  return rarity === 'rare' ? 4 : 5;
}

export type Perk = {
  /** A few words, for a list or the card page: "30-min session". */
  short: string;
  /** Fewer still, for a shelf tile: "Session". */
  tile: string;
  /** The reason band on the card's face, role then gift: "Pilot · 30-min session". */
  reason: string;
  /** What it is, in one sentence. */
  line: string;
  /** Not open yet: the telescope perks wait for Live Telescope V1, which is commissioning. */
  soon: boolean;
};

/** A Fleet card: one of Skychaser's metal spacecraft models, redeemable for the metal model. */
export const isFleet = (designation: string) => designation.startsWith('FLEET-');

/** The Fleet's one line: what every Fleet card redeems for. */
const FLEET_LINE =
  site.redemption.shippingOpens === 'now'
    ? 'Redeems for the metal model it shows. Reserved model, ready to ship now.'
    : `Redeems for the metal model it shows. Reserved model, shipping opens ${site.redemption.shippingOpens}.`;

/** A card that carries a real item: a stone, a meteorite, a metal model or a piece of space vintage. */
export const isItem = (designation: string) => SHELF_BY_DESIGNATION.get(designation)?.record.physical ?? false;

/** A telescope-chase card: in the paid capsules, with no item, its object one the Live Telescope can photograph. */
export const isChase = (designation: string) => {
  const c = SHELF_BY_DESIGNATION.get(designation);
  return !!c && c.record.pool === 'capsule' && !c.record.physical;
};

const SHIPPING =
  site.redemption.shippingOpens === 'now' ? 'Ready to ship now.' : `Shipping opens ${site.redemption.shippingOpens}.`;

const CHASE_LINE = 'A ticket to hunt this object on the Live Telescope: find it, and the frame becomes your own Capture card, plus a bonus capsule. Opens with the telescope.';

export function perkFor(designation: string, rarity: Rarity): Perk {
  if (isFleet(designation)) return { short: 'Metal model', tile: 'Metal model', reason: 'Redeem · Metal model', line: FLEET_LINE, soon: false };
  if (designation.startsWith('MODEL-')) return { short: 'Metal model', tile: 'Metal model', reason: 'Redeem · Metal model', line: `Redeems for the die-cast model it shows. ${SHIPPING}`, soon: false };
  if (isItem(designation)) {
    const vintage = designation.startsWith('VINTAGE-');
    return {
      short: vintage ? 'Real vintage' : 'Real specimen',
      tile: vintage ? 'Real vintage' : 'Real specimen',
      reason: vintage ? 'Redeem · Real vintage' : 'Redeem · Real specimen',
      line: `Redeems for the real ${vintage ? 'piece' : 'specimen'} it shows. ${SHIPPING}`,
      soon: false,
    };
  }
  if (isChase(designation)) return { short: 'Telescope hunt', tile: 'Hunt', reason: 'Chase · Telescope hunt', line: CHASE_LINE, soon: true };
  switch (rarity) {
    case 'legendary':
      return { short: 'Real specimen', tile: 'Real specimen', reason: 'Redeem · Real specimen', line: `Carries a real piece of the meteorite it shows. ${PRIZE_WORDING}.`, soon: false };
    case 'epic':
      return { short: `${SESSION_MINUTES}-min session`, tile: 'Session', reason: `Pilot · ${SESSION_MINUTES}-min session`, line: `Each edition is a ${SESSION_MINUTES}-minute session on the Live Telescope.`, soon: true };
    case 'rare':
      return { short: 'Visitor seat', tile: 'Visitor seat', reason: 'Visitor · Live seat', line: 'Each edition enters the draw for a visitor’s seat at a live session.', soon: true };
    default: {
      const v = votePower(designation, rarity);
      return { short: `Vote ×${v}`, tile: `Vote ×${v}`, reason: `Vote ×${v} · Tonight’s target`, line: `Each edition adds ${v} to its holder’s vote on the night’s target.`, soon: VOTE_SOON };
    }
  }
}

/**
 * What a card unlocks, in one line: under the card after the reveal, and on the
 * Genesis tier tiles. The telescope perks always wait for first light.
 */
export function perkLine(rarity: Rarity, name = 'the stone it shows', designation = ''): string {
  if (isFleet(designation)) return FLEET_LINE;
  if (designation && (isItem(designation) || isChase(designation))) return perkFor(designation, rarity).line;
  switch (rarity) {
    case 'legendary':
      return `A real piece of ${name}. ${PRIZE_WORDING}.`;
    case 'epic':
      return `A ${SESSION_MINUTES}-minute session at the telescope — yours to book after first light.`;
    case 'rare':
      return 'You’re in the draw for a seat at a live session — after first light.';
    default:
      return 'Your vote on the night — counts ×1 to ×3.';
  }
}

/** What each tier gives, for the guide under the odds, from common up to legendary. */
export const TIER_PERKS: { rarity: Rarity; title: string; line: string; soon: boolean }[] = [
  { rarity: 'common', title: 'A real stone', line: 'A polished stone, a crystal, a meteorite shard or a small vintage piece, yours to ship.', soon: false },
  { rarity: 'rare', title: 'Gems, irons, models', line: 'A gem, a meteorite, a metal spacecraft or planet model, or a telescope hunt.', soon: false },
  { rarity: 'epic', title: 'Rare meteorites', line: 'A pallasite, a piece of Vesta, a large model, a Soviet compass or a planet hunt.', soon: false },
  { rarity: 'legendary', title: 'Grail pieces', line: 'Moon rock, Mars rock, a Brenham slice, the gold Webb, the orrery or a cockpit compass.', soon: false },
];
