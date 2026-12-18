import type { Metadata } from 'next';
import { eq } from 'drizzle-orm';
import CapsuleCounter from '@/components/skychaser/CapsuleCounter';
import ShelfFilter from '@/components/skychaser/ShelfFilter';
import ShelfRest from '@/components/skychaser/ShelfRest';
import ShelfRow, { type ShelfRowData } from '@/components/skychaser/ShelfRow';
import SkychaserShell from '@/components/skychaser/SkychaserShell';
import SkychaserView from '@/components/skychaser/SkychaserView';
import { getDb } from '@/lib/db';
import { getNode } from '@/lib/observatory/nodes';
import { RARITIES, type Rarity } from '@/lib/rarity';
import { card } from '@/lib/schema';
import { SET_001, SET_001_CARDS } from '@/lib/sets/set-001';
import { cardStatus } from '@/lib/skychaser/almanac';
import { capsulesOnSale, readSetSupply } from '@/lib/skychaser/capsule';
import { cardPriceUsd } from '@/lib/skychaser/economics';
import { TIERS } from '@/lib/skychaser/tiers';
import { nightRow } from '@/lib/skychaser/night';
import { siteNightDate } from '@/lib/skychaser/target';

export const revalidate = 60;

/** Tiles in the page's HTML; the rest are drawn in the browser (ShelfRest). */
const FIRST_ROWS = 24;

type Shelf = 'fleet' | 'stones' | 'telescopes' | 'binoculars' | 'sky';

/** The shelves, in the order the page shows them: the things you can hold, then the sky. */
const SHELVES: { key: Shelf; title: string; line: string }[] = [
  { key: 'fleet', title: 'Spaceship models', line: 'Metal spacecraft models. Each card redeems for the metal model it shows.' },
  { key: 'stones', title: 'Meteorites and stones', line: 'Real meteorites, moon rock, gems and metals.' },
  { key: 'telescopes', title: 'Telescopes', line: 'Instruments from the Astroman shop, from a first refractor to a GoTo.' },
  { key: 'binoculars', title: 'Binoculars', line: 'From a pocket pair to the classic 10x50 for the night sky.' },
  { key: 'sky', title: 'What the telescope sees', line: 'Planets, stars, nebulae and galaxies: the sky these instruments point at.' },
];

function shelfOf(c: (typeof SET_001_CARDS)[number]): Shelf {
  const { family, physical } = c.record;
  if (family === 'fleet') return 'fleet';
  if (family === 'treasures' || physical) return 'stones';
  if (family === 'instruments') return 'telescopes';
  if (family === 'binoculars') return 'binoculars';
  return 'sky';
}

export const metadata: Metadata = {
  title: 'Genesis — capsules and cards',
  description:
    `Genesis: real objects of the cosmos, each held as a numbered edition. Opened from sealed capsules, from $${Math.min(...TIERS.map((t) => t.priceUsd))}.`,
  alternates: { canonical: '/genesis' },
};

export default async function FirstLightPage() {
  const node = getNode('tbilisi-01')!;
  const db = getDb();

  let remaining = new Map<string, number>();
  let status: string = SET_001.status;
  let tonight: string | null = null;
  let onSale: Record<string, number> | null = null;
  if (db) {
    try {
      const [supply, night, listed] = await Promise.all([
        readSetSupply(db, SET_001.code),
        nightRow(db, siteNightDate(node.timezone, new Date())),
        capsulesOnSale(db, { limit: 1000 }).catch((err) => {
          console.error('[skychaser] cannot read capsules on sale', err);
          return null;
        }),
      ]);
      if (supply) {
        status = supply.status;
        remaining = new Map(supply.cards.map((c) => [c.designation, c.remaining]));
      }
      if (listed) {
        onSale = {};
        for (const c of listed) if (c.tier) onSale[c.tier] = (onSale[c.tier] ?? 0) + 1;
      }
      if (night) {
        const [row] = await db.select({ designation: card.designation }).from(card).where(eq(card.id, night.cardId));
        tonight = row?.designation ?? null;
      }
    } catch (err) {
      console.error('[skychaser] cannot read the set', err);
    }
  }

  // Things you can hold first, then what the telescope sees. In each shelf the scarcest come first,
  // the way a shelf puts its best stock at eye level; the set's own order within a rarity.
  const now = new Date();
  const toRow = (c: (typeof SET_001_CARDS)[number], i: number): ShelfRowData => {
    const { seed, record } = c;
    const rarity = seed.rarity as Rarity;
    const sealed = cardStatus(c, now) === 'sealed';
    return {
      designation: seed.designation,
      name: seed.name,
      rarity,
      family: record.family,
      remaining: remaining.get(seed.designation) ?? seed.editionSize,
      editionSize: seed.editionSize,
      price: sealed ? 'Sealed' : `$${cardPriceUsd(seed.designation, rarity)}`,
      almanac: record.section === 'almanac' ? { startUtc: record.eventStartUtc!, endUtc: record.eventEndUtc! } : undefined,
      tag: seed.designation === tonight ? 'Tonight' : undefined,
      eager: i < 8,
    };
  };
  const rarest = (cards: typeof SET_001_CARDS) =>
    [...cards].sort((a, b) => RARITIES.indexOf(b.seed.rarity as Rarity) - RARITIES.indexOf(a.seed.rarity as Rarity));
  let at = 0;
  const groups = SHELVES.map((g) => {
    const rows = rarest(SET_001_CARDS.filter((c) => shelfOf(c) === g.key)).map((c) => toRow(c, at++));
    return { ...g, rows };
  });
  const holdable = groups.filter((g) => g.key !== 'sky').reduce((n, g) => n + g.rows.length, 0);
  let served = 0;

  return (
    <SkychaserShell>
      <SkychaserView step="set" />
      <div className="sd-fl">
        <CapsuleCounter onSale={onSale} />

        <section className="sd-fl__set" id="cards" aria-labelledby="fl-title">
          <ShelfFilter
            title="In this set"
            meta={`${SET_001_CARDS.length} cards · ${holdable} you can hold${status !== 'released' ? ' · Pre-release' : ''}`}
            total={SET_001_CARDS.length}
          />

          {groups.map((g) => {
            const inHtml = Math.max(0, Math.min(g.rows.length, FIRST_ROWS - served));
            served += inHtml;
            return (
              <section key={g.key} className="sd-fl__group" data-shelf={g.key} aria-labelledby={`fl-${g.key}`}>
                <header className="sd-fl__ghead">
                  <h2 id={`fl-${g.key}`}>{g.title}</h2>
                  <p>{g.line}</p>
                  <span>{g.rows.length} cards</span>
                </header>
                <ul className="sd-fl__grid">
                  {g.rows.slice(0, inHtml).map((row) => (
                    <ShelfRow key={row.designation} row={row} />
                  ))}
                  <ShelfRest rows={g.rows.slice(inHtml)} />
                </ul>
              </section>
            );
          })}
        </section>
      </div>
    </SkychaserShell>
  );
}
