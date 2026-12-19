import { describe, expect, it } from 'vitest';
import { cardPriceUsd } from '@/lib/skychaser/economics';
import { TIERS } from '@/lib/skychaser/tiers';
import { SET_001_CARDS } from '@/lib/sets/set-001';
import { perkFor, votePower } from '@/lib/skychaser/perks';
import { RARITIES, type Rarity } from '@/lib/rarity';

/** The sky's own cards, outside the paid capsules; real items and retired cards take their rarity by value, not from the telescope. */
const SKY = SET_001_CARDS.filter((c) => !c.record.physical && c.record.pool !== 'retired');
const ITEMS = SET_001_CARDS.filter((c) => c.record.physical && c.record.pool === 'capsule');
const FLEET = SET_001_CARDS.filter((c) => c.record.family === 'fleet');
const of = (r: Rarity) => SKY.filter((c) => c.seed.rarity === r).map((c) => c.seed.designation);

describe('the perk tiers', () => {
  it('leaves no sky card legendary: that tier is grail items only', () => {
    expect(of('legendary')).toEqual([]);
    expect(ITEMS.filter((c) => c.seed.rarity === 'legendary').map((c) => c.seed.designation).sort()).toEqual(
      ['BRENHAM', 'FLEET-WEBB', 'LUNAR-FRAGMENT', 'MARTIAN-METEORITE', 'MODEL-ORRERY', 'SIKHOTE-INDIVIDUAL', 'VINTAGE-KI-13'],
    );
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

  it('gives every real item a redemption, and every chase card the hunt', () => {
    for (const c of ITEMS) expect(perkFor(c.seed.designation, c.seed.rarity as Rarity).line, c.seed.designation).toMatch(/^Redeems for/);
    for (const c of SET_001_CARDS.filter((x) => x.record.pool === 'capsule' && !x.record.physical)) {
      expect(perkFor(c.seed.designation, c.seed.rarity as Rarity).short).toBe('Telescope hunt');
    }
  });

  it('makes the Fleet thirteen models, eight rare, four epic and one legendary, each redeemable for its metal model', () => {
    expect(FLEET).toHaveLength(13);
    const count = (r: Rarity) => FLEET.filter((c) => c.seed.rarity === r).length;
    expect([count('common'), count('rare'), count('epic'), count('legendary')]).toEqual([0, 8, 4, 1]);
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

  it('sets each capsule to return about 95% of its price in the value of what it draws', () => {
    const pool = SET_001_CARDS.filter((c) => c.record.pool === 'capsule');
    const avg = (r: Rarity) => {
      const cards = pool.filter((c) => c.seed.rarity === r);
      return cards.reduce((s, c) => s + cardPriceUsd(c.seed.designation, r), 0) / cards.length;
    };
    for (const t of TIERS) {
      expect(RARITIES.reduce((s, r) => s + t.oddsBps[r], 0), t.name).toBe(10_000);
      const ev = RARITIES.reduce((s, r) => s + (t.oddsBps[r] / 10_000) * avg(r), 0);
      expect(Math.abs(ev / t.priceUsd - 0.95), t.name).toBeLessThan(0.005);
    }
    expect(TIERS[0].priceUsd).toBe(8);
  });
});
