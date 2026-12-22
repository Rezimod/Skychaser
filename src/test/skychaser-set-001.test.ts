import { describe, expect, it } from 'vitest';
import { getNode } from '@/lib/observatory/nodes';
import { DEEP_SKY_BY_ID } from '@/lib/observatory/sky-field';
import { SIM_TARGET_BY_ID } from '@/lib/observatory/sim-targets';
import { isRarity, RARITIES, rarityInfo } from '@/lib/rarity';
import { JUDGING_NODE_ID, subjectOf } from '@/lib/sets/build';
import { SET_GROUPS, groupCards } from '@/lib/sets/groups';
import { RETIRED, SET_001, SET_001_CARD_BY_DESIGNATION, SET_001_CARDS } from '@/lib/sets/set-001';
import { cardStatus, eventLabel, isDirectOnly, isSealed } from '@/lib/skychaser/almanac';
import { EDITION_SIZE, MARKET_VALUE_USD, PHYSICAL_EDITION_SIZE } from '@/lib/skychaser/economics';
import { observability } from '@/lib/skychaser/observability';
import { plateFor } from '@/lib/skychaser/plate';

const node = getNode(JUDGING_NODE_ID)!;
const seeds = SET_001_CARDS.map((c) => c.seed);
const byDesignation = (d: string) => SET_001_CARD_BY_DESIGNATION.get(d)!.seed;
const objects = SET_001_CARDS.filter((c) => c.record.section === 'object');
const almanac = SET_001_CARDS.filter((c) => c.record.section === 'almanac');
const pointable = objects.filter((c) => c.seed.targetId !== 'kept' && c.seed.targetId !== 'sight');
const FLEET = ['FLEET-SATURN-V', 'FLEET-APOLLO-CSM', 'FLEET-LUNAR-MODULE', 'FLEET-LUNAR-ROVER', 'FLEET-VOYAGER', 'FLEET-SHUTTLE', 'FLEET-HUBBLE', 'FLEET-ISS', 'FLEET-FALCON-9', 'FLEET-ROVER', 'FLEET-ARTEMIS', 'FLEET-STARLINER', 'FLEET-WEBB'];
const MOVING = new Set(['moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'halley']);

describe('First Light', () => {
  it('is a hundred and ninety-five cards in thirteen families, the Almanac after the objects, then Phobos, the Roadster, the Telescopes, the Treasures, the Fleet, the Binoculars and the Genesis items, each filed under its own designation', () => {
    expect(SET_001.name).toBe('Genesis');
    expect(seeds.length).toBe(195);
    expect(objects).toHaveLength(187);
    expect(almanac).toHaveLength(8);
    // The original 105 keep their numbers: 97 objects, then the Almanac; Phobos was added after, as No. 106.
    expect(SET_001_CARDS.slice(0, 97)).toEqual(objects.slice(0, 97));
    expect(SET_001_CARDS.slice(97, 105)).toEqual(almanac);
    expect(SET_001_CARDS[105].seed.designation).toBe('PHOBOS');
    expect(plateFor('PHOBOS')!.num).toBe('106');
    expect(SET_001_CARDS[106].seed.designation).toBe('ROADSTER');
    expect(plateFor('ROADSTER')!.num).toBe('107');
    // The Telescopes and the Treasures came after, as Nos. 108–124.
    expect(SET_001_CARDS[107].seed.designation).toBe('FORESEEN-70');
    expect(plateFor('FORESEEN-70')!.num).toBe('108');
    expect(SET_001_CARDS[123].seed.designation).toBe('DIAMOND');
    expect(plateFor('DIAMOND')!.num).toBe('124');
    // The Fleet came after them, as Nos. 125–137.
    expect(SET_001_CARDS[124].seed.designation).toBe('FLEET-SATURN-V');
    expect(plateFor('FLEET-SATURN-V')!.num).toBe('125');
    expect(SET_001_CARDS[136].seed.designation).toBe('FLEET-WEBB');
    expect(plateFor('FLEET-WEBB')!.num).toBe('137');
    // The Binoculars came last, as Nos. 138–142.
    expect(SET_001_CARDS[137].seed.designation).toBe('BINO-8X21');
    expect(plateFor('BINO-8X21')!.num).toBe('138');
    expect(SET_001_CARDS[141].seed.designation).toBe('LANDSCOUT-8X40');
    expect(plateFor('LANDSCOUT-8X40')!.num).toBe('142');
    // The Genesis items came after, as Nos. 143–195: stones and meteorites, planet models, vintage.
    expect(SET_001_CARDS[142].seed.designation).toBe('CAUCASUS-OBSIDIAN');
    expect(plateFor('CAUCASUS-OBSIDIAN')!.num).toBe('143');
    expect(SET_001_CARDS[194].seed.designation).toBe('VINTAGE-KI-13');
    expect(plateFor('VINTAGE-KI-13')!.num).toBe('195');
    // Shown things-you-can-hold first: Fleet, planet models, Treasures, vintage, Telescopes, Binoculars, then the sky.
    const families = SET_GROUPS.map((g) => groupCards(SET_001_CARDS, g.key).length);
    expect(families).toEqual([13, 12, 46, 6, 6, 5, 41, 16, 17, 12, 5, 8, 8]);
    expect(SET_GROUPS.flatMap((g) => groupCards(SET_001_CARDS, g.key))).toHaveLength(195);
    expect(new Set(seeds.map((c) => c.designation)).size).toBe(seeds.length);
    for (const c of seeds) expect(c.designation).toMatch(/^[A-Z0-9-]+$/);
  });

  it('takes every observation status from the helper, recomputed here', () => {
    for (const { seed, subject } of pointable) {
      const { resolveArcsec, magnitude, sizeArcmin } = subject;
      const recomputed = observability(subjectOf(seed, { resolveArcsec, magnitude, sizeArcmin }), node);
      expect(seed.observationStatus, seed.designation).toBe(recomputed.status);
    }
  });

  it('keeps the first twenty-four in the tiers the perks give them', () => {
    const statuses = Object.fromEntries(seeds.map((c) => [c.designation, `${c.rarity} ${c.observationStatus}`]));
    expect(statuses).toMatchObject({
      'FIRST-LIGHT': 'common not_available',
      IMILAC: 'epic not_available',
      'LUNAR-FRAGMENT': 'legendary not_available',
      TYCHO: 'rare eligible',
      'OLYMPUS-MONS': 'common not_available',
      JUPITER: 'epic eligible',
      EUROPA: 'common not_available',
      SATURN: 'epic eligible',
      HALLEY: 'common not_available',
      'VOYAGER-1': 'common not_available',
      M45: 'rare eligible',
      M42: 'rare eligible',
      M1: 'common not_available',
      'SGR-A': 'common not_available',
      M31: 'common not_available',
      ORIONIDS: 'rare not_available',
      'HUNTERS-MOON': 'rare not_available',
      'PLEIADES-OCCULTATION': 'rare not_available',
      GEMINIDS: 'rare not_available',
      'CHRISTMAS-SUPERMOON': 'rare not_available',
      'DOUBLE-OPPOSITION': 'rare not_available',
      'SNOW-MOON-ECLIPSE': 'rare not_available',
      'GREAT-ECLIPSE': 'common not_available',
    });
  });

  it('counts the tiers: 7 legendary, 30 epic, 60 rare, 98 common in the set; 7, 22, 48 and 21 in the paid capsules', () => {
    const count = (cards: typeof SET_001_CARDS, r: string) => cards.filter((c) => c.seed.rarity === r).length;
    expect(RARITIES.map((r) => count(SET_001_CARDS, r)).reverse()).toEqual([7, 30, 60, 98]);
    const pool = SET_001_CARDS.filter((c) => c.record.pool === 'capsule');
    expect(RARITIES.map((r) => count(pool, r)).reverse()).toEqual([7, 22, 48, 21]);
  });

  it('fills the paid capsules with real items and the fifteen telescope-chase cards, and nothing else', () => {
    const pool = SET_001_CARDS.filter((c) => c.record.pool === 'capsule');
    expect(pool).toHaveLength(98);
    expect(pool.filter((c) => c.record.physical)).toHaveLength(83);
    // No telescopes, binoculars or monoculars in a capsule (Rezi, 2026-12-22): only stones, meteorites,
    // metal models, small vintage and the telescope-chase tickets.
    for (const c of pool) {
      expect(['instruments', 'binoculars'], c.seed.designation).not.toContain(c.record.family);
      expect(c.seed.objectType, c.seed.designation).not.toMatch(/telescope(?! *$)|refractor|reflector|newtonian|binocular|monocular|spyglass|cassegrain|maksutov/i);
    }
    const chase = pool.filter((c) => !c.record.physical);
    expect(chase.map((c) => c.seed.designation).sort()).toEqual(
      ['BETELGEUSE', 'JUPITER', 'M13', 'M16', 'M42', 'M45', 'M57', 'MARS', 'MOON', 'POLARIS', 'SATURN', 'SIRIUS', 'TYCHO', 'VALLES-MARINERIS', 'VENUS'],
    );
    for (const c of chase) expect(c.seed.observationStatus, c.seed.designation).toBe('eligible');
    for (const c of pool) {
      expect(c.record.directOnly, c.seed.designation).toBe(false);
      if (c.record.physical) expect(MARKET_VALUE_USD[c.seed.designation], c.seed.designation).toBeGreaterThan(0);
    }
    // Everything else is the Sky Atlas, never drawn, or retired, never sold.
    for (const c of SET_001_CARDS.filter((x) => x.record.pool !== 'capsule')) expect(c.record.directOnly, c.seed.designation).toBe(true);
    expect(SET_001_CARDS.filter((c) => c.record.pool === 'atlas')).toHaveLength(85);
    expect(SET_001_CARDS.filter((c) => c.record.pool === 'retired').map((c) => c.seed.designation).sort()).toEqual([...RETIRED].sort());
  });

  it('never offers the telescope what it cannot point at, and says why', () => {
    for (const c of SET_001_CARDS.filter((x) => ['kept', 'event', 'fiction'].includes(x.seed.targetId))) {
      expect(c.seed.observationStatus).toBe('not_available');
      expect(c.observability.reason.length).toBeGreaterThan(20);
    }
    for (const c of almanac) expect(c.seed.targetId).toBe('event');
  });

  it('only offers the night picker targets the node can actually capture', () => {
    for (const c of seeds.filter((s) => s.observationStatus !== 'not_available')) {
      expect(SIM_TARGET_BY_ID.has(c.targetId), c.designation).toBe(true);
    }
  });

  it('sizes editions from the one economics constant, rarer being fewer; a limited card sets its own, smaller', () => {
    for (const { seed: c, record } of SET_001_CARDS) {
      expect(isRarity(c.rarity)).toBe(true);
      const r = c.rarity as keyof typeof EDITION_SIZE;
      if (c.designation === 'ROADSTER') expect(c.editionSize).toBeLessThan(EDITION_SIZE[r]);
      else if (record.physical && record.pool !== 'retired') expect(c.editionSize, c.designation).toBe(PHYSICAL_EDITION_SIZE[r]);
      else expect(c.editionSize, c.designation).toBe(EDITION_SIZE[r]);
    }
    expect(byDesignation('ROADSTER').editionSize).toBe(25);
    const sizes = RARITIES.map((r) => EDITION_SIZE[r]);
    expect([...sizes].sort((a, b) => b - a)).toEqual(sizes);
  });

  it('has a fixed J2000 position for fixed objects and none for the moving ones', () => {
    for (const c of pointable.map((x) => x.seed)) {
      const moving = MOVING.has(c.targetId);
      if (moving) {
        expect(c.raHours, c.designation).toBeNull();
        expect(c.decDeg, c.designation).toBeNull();
      } else {
        expect(c.raHours, c.designation).toBeGreaterThanOrEqual(0);
        expect(c.raHours, c.designation).toBeLessThan(24);
        expect(Math.abs(c.decDeg!), c.designation).toBeLessThanOrEqual(90);
      }
      const onMoon = c.surfaceLat !== null && c.surfaceLat !== undefined;
      expect(onMoon, c.designation).toBe(c.designation === 'TYCHO' || c.designation === 'APOLLO-11');
    }
  });

  it('takes deep-sky positions from the catalogue the node already uses', () => {
    for (const id of ['m42', 'm45', 'm31', 'm1']) {
      const d = DEEP_SKY_BY_ID.get(id)!;
      expect(byDesignation(id.toUpperCase())).toMatchObject({ raHours: d.ra, decDeg: d.dec });
    }
  });

  it('pairs cards both ways, and only with cards in the set', () => {
    for (const c of SET_001_CARDS) {
      const p = c.record.pairsWith;
      if (p === null) continue;
      const other = SET_001_CARD_BY_DESIGNATION.get(p);
      expect(other, `${c.seed.designation} pairs with ${p}`).toBeDefined();
      expect(other!.record.pairsWith).toBe(c.seed.designation);
    }
    const physical = SET_001_CARDS.filter((c) => c.record.physical && c.record.pool !== 'retired').map((c) => c.seed.designation);
    expect(physical.slice(0, 7)).toEqual(['IMILAC', 'LUNAR-FRAGMENT', 'CANYON-DIABLO', 'GIBEON', 'CAMPO-DEL-CIELO', 'MUONIONALUSTA', 'ALLENDE']);
    expect(physical.filter((d) => d.startsWith('FLEET-'))).toEqual(FLEET);
    expect(physical).toHaveLength(83);
  });

  it('prints three figures and a line on every card, in the logbook’s voice', () => {
    const banned = /\b(nfts?|mint(ed|ing|s)?|drops?|payload|manifest|registry|airdrops?)\b/i;
    for (const c of SET_001_CARDS) {
      expect(c.record.stats).toHaveLength(3);
      expect(c.record.line, c.seed.designation).not.toMatch(banned);
      expect(c.record.line).not.toContain('!');
      expect(c.seed.blurb).toBe(c.record.line);
      expect(c.seed.artUrl).toMatch(/^\/cards\//);
      const plate = plateFor(c.seed.designation)!;
      expect(plate.des.length, plate.des).toBeLessThanOrEqual(60);
      for (const [, value] of plate.data) expect(value.length, value).toBeLessThanOrEqual(17);
    }
  });

  it('lists the Almanac by date, every event with a window', () => {
    const dated = groupCards(SET_001_CARDS, 'almanac');
    expect(dated.map((c) => c.seed.designation)).toEqual([
      'ORIONIDS', 'HUNTERS-MOON', 'PLEIADES-OCCULTATION', 'GEMINIDS', 'CHRISTMAS-SUPERMOON', 'DOUBLE-OPPOSITION', 'SNOW-MOON-ECLIPSE', 'GREAT-ECLIPSE',
    ]);
    for (const c of dated) expect(Date.parse(c.record.eventEndUtc!)).toBeGreaterThan(Date.parse(c.record.eventStartUtc!));
    // An object card has no event; only a limited card has a date, when its sale closes, and a retired card, when it left the shelf.
    for (const c of objects) expect(c.record.eventStartUtc).toBeNull();
    expect(objects.filter((c) => c.record.eventEndUtc !== null).map((c) => c.seed.designation)).toEqual(['ROADSTER', ...RETIRED].sort((a, b) => SET_001_CARDS.findIndex((c) => c.seed.designation === a) - SET_001_CARDS.findIndex((c) => c.seed.designation === b)));
  });
});

describe('sealing', () => {
  it('seals a limited card when its sale closes, and keeps it out of capsules', () => {
    const roadster = SET_001_CARD_BY_DESIGNATION.get('ROADSTER')!;
    const closes = Date.parse(roadster.record.eventEndUtc!);
    expect(cardStatus(roadster, new Date(closes - 60_000))).toBe('open');
    expect(cardStatus(roadster, new Date(closes))).toBe('sealed');
    expect(isDirectOnly('ROADSTER')).toBe(true);
    expect(isDirectOnly('MARS')).toBe(false);
    expect(isDirectOnly('M31')).toBe(true);
    expect(isSealed('NEXSTAR-6')).toBe(true);
    expect(isDirectOnly('NOT-A-CARD')).toBe(false);
  });

  const orionids = SET_001_CARD_BY_DESIGNATION.get('ORIONIDS')!;
  const before = new Date('2026-09-26T12:00:00Z');
  const during = new Date('2026-10-21T20:00:00Z');
  const after = new Date('2026-10-23T00:00:00Z');

  it('is open before the event ends and sealed from the moment it does', () => {
    expect(cardStatus(orionids, before)).toBe('open');
    expect(cardStatus(orionids, during)).toBe('open');
    expect(cardStatus(orionids, after)).toBe('sealed');
    expect(isSealed('ORIONIDS', after)).toBe(true);
    expect(isSealed('JUPITER', new Date('2099-01-01T00:00:00Z'))).toBe(false);
    expect(isSealed('NOT-A-CARD', after)).toBe(false);
  });

  it('counts down in days, then says under way, then sealed', () => {
    const { eventStartUtc: s, eventEndUtc: e } = orionids.record;
    expect(eventLabel(s!, e!, before)).toBe('In 25 days');
    expect(eventLabel(s!, e!, new Date('2026-10-20T12:00:00Z'))).toBe('Tonight');
    expect(eventLabel(s!, e!, during)).toBe('Under way');
    expect(eventLabel(s!, e!, after)).toBe('Sealed');
  });
});

describe('rarity', () => {
  it('orders the four card tiers by scarcity', () => {
    expect(RARITIES.map((r) => rarityInfo(r).rank)).toEqual([0, 1, 2, 3]);
    expect(rarityInfo('legendary')).toMatchObject({ label: 'Legendary', glyph: '✦' });
    expect(isRarity('Stellar')).toBe(false);
  });
});
