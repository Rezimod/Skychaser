import { describe, expect, it } from 'vitest';
import { RARITY_ODDS_BPS } from '@/lib/skychaser/economics';
import { SET_001_CARDS } from '@/lib/sets/set-001';
import { perkFor, votePower } from '@/lib/skychaser/perks';
import { RARITIES, type Rarity } from '@/lib/rarity';

const VAULT = new Set(['instruments', 'binoculars', 'treasures']);
/** The sky's own cards; the Telescopes, the Binoculars, the Treasures and the Fleet take their rarity as a collector's call, not from the telescope. */
const SKY = SET_001_CARDS.filter((c) => !VAULT.has(c.record.family) && c.record.family !== 'fleet');
const FLEET = SET_001_CARDS.filter((c) => c.record.family === 'fleet');
const of = (r: Rarity) => SKY.filter((c) => c.seed.rarity === r).map((c) => c.seed.designation);

describe('the perk tiers', () => {
  it('makes the meteorites and the moon rock, and only they, legendary', () => {
    expect(of('legendary')).toEqual(SKY.filter((c) => c.record.physical).map((c) => c.seed.designation));
    expect(of('legendary')).toHaveLength(7);
  });

  it('makes the eight planets epic, and beside them Phobos, the one special moon, and the limited Roadster', () => {
    expect(of('epic').sort()).toEqual(['EARTH', 'JUPITER', 'MARS', 'MERCURY', 'NEPTUNE', 'PHOBOS', 'ROADSTER', 'SATURN', 'URANUS', 'VENUS']);
  });

  it('makes rare what the telescope will point at beyond the planets, and leaves nothing it can photograph common', () => {
    for (const c of SKY.filter((x) => x.seed.rarity === 'rare')) {
      const pointed = c.seed.observationStatus !== 'not_available' || (c.record.section === 'almanac' && c.seed.designation !== 'GREAT-ECLIPSE');
      expect(pointed, c.seed.designation).toBe(true);
    }
    const photographableCommons = SET_001_CARDS.filter((x) => x.seed.observationStatus !== 'not_available' && x.seed.rarity === 'common');
    expect(photographableCommons.map((c) => c.seed.designation)).toEqual([]);
    expect(of('rare')).toHaveLength(18);
  });

  it('never makes a telescope, a pair of binoculars or a treasure legendary: that tier is the real meteorites', () => {
    const vault = SET_001_CARDS.filter((c) => VAULT.has(c.record.family));
    expect(vault).toHaveLength(22);
    for (const c of vault) expect(c.seed.rarity, c.seed.designation).not.toBe('legendary');
    expect(vault.filter((c) => c.seed.rarity === 'epic').map((c) => c.seed.designation)).toEqual(['NEXSTAR-6', 'EMERALD', 'GOLD-NUGGET', 'DIAMOND', 'LANDSCOUT-8X40']);
  });

  it('makes the Fleet thirteen models, four common, four rare, four epic and one legendary, each redeemable for its metal model', () => {
    expect(FLEET).toHaveLength(13);
    const count = (r: Rarity) => FLEET.filter((c) => c.seed.rarity === r).length;
    expect([count('common'), count('rare'), count('epic'), count('legendary')]).toEqual([4, 4, 4, 1]);
    expect(FLEET.filter((c) => c.seed.rarity === 'legendary').map((c) => c.seed.designation)).toEqual(['FLEET-WEBB']);
    for (const c of FLEET) {
      expect(c.record.physical, c.seed.designation).toBe(true);
      expect(c.record.directOnly, c.seed.designation).toBe(false);
      expect(perkFor(c.seed.designation, c.seed.rarity as Rarity).short).toBe('Metal model');
    }
  });

  it('gives every card a perk and every edition a vote', () => {
    for (const c of SET_001_CARDS) {
      const r = c.seed.rarity as Rarity;
      expect(perkFor(c.seed.designation, r).short.length, c.seed.designation).toBeGreaterThan(3);
      expect(votePower(c.seed.designation, r)).toBeGreaterThanOrEqual(1);
    }
  });

  it('lets the former headliners vote harder among the commons, and never past a rare', () => {
    const powers = of('common').map((d) => votePower(d, 'common'));
    expect(new Set(powers)).toEqual(new Set([1, 2, 3]));
    expect(votePower('HALLEY', 'common')).toBe(3);
    expect(votePower('M31', 'common')).toBe(2);
    expect(votePower('VEGA', 'common')).toBe(1);
    expect(Math.max(...powers)).toBeLessThan(votePower('MOON', 'rare'));
    expect(perkFor('HALLEY', 'common').short).toBe('Vote ×3');
  });

  it('draws each tier at about its share of what capsules can draw (limited cards are never drawn)', () => {
    const supply = (r: Rarity) => SET_001_CARDS.filter((c) => c.seed.rarity === r && !c.record.directOnly).reduce((s, c) => s + c.seed.editionSize, 0);
    const total = RARITIES.reduce((s, r) => s + supply(r), 0);
    for (const r of RARITIES) expect(Math.abs(RARITY_ODDS_BPS[r] - (supply(r) / total) * 10_000), r).toBeLessThan(2);
  });
});
