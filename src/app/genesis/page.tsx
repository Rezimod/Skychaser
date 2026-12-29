import type { Metadata } from 'next';
import PullBoard from '@/components/skychaser/pull/PullBoard';
import type { PullRow } from '@/components/skychaser/pull/PullTile';
import SkychaserShell from '@/components/skychaser/SkychaserShell';
import SkychaserView from '@/components/skychaser/SkychaserView';
import { getDb } from '@/lib/db';
import type { Rarity } from '@/lib/rarity';
import { SET_001, SET_001_CARDS } from '@/lib/sets/set-001';
import { cardStatus } from '@/lib/skychaser/almanac';
import { capsulesOnSale, readSetSupply } from '@/lib/skychaser/capsule';
import { cardPriceUsd } from '@/lib/skychaser/economics';
import { TIERS } from '@/lib/skychaser/tiers';

export const revalidate = 60;

export const metadata: Metadata = {
  title: 'Genesis — capsules and cards',
  description:
    `Genesis: real objects of the cosmos, each held as a numbered edition. Opened from sealed capsules, from $${Math.min(...TIERS.map((t) => t.priceUsd))}.`,
  alternates: { canonical: '/genesis' },
};

export default async function FirstLightPage() {
  const db = getDb();

  let remaining = new Map<string, number>();
  let onSale: Record<string, number> | null = null;
  if (db) {
    try {
      const [supply, listed] = await Promise.all([
        readSetSupply(db, SET_001.code),
        capsulesOnSale(db, { limit: 1000 }).catch((err) => {
          console.error('[skychaser] cannot read capsules on sale', err);
          return null;
        }),
      ]);
      if (supply) remaining = new Map(supply.cards.map((c) => [c.designation, c.remaining]));
      if (listed) {
        onSale = {};
        for (const c of listed) if (c.tier) onSale[c.tier] = (onSale[c.tier] ?? 0) + 1;
      }
    } catch (err) {
      console.error('[skychaser] cannot read the set', err);
    }
  }

  const now = new Date();
  const toRow = (c: (typeof SET_001_CARDS)[number]): PullRow => {
    const { seed, record } = c;
    const rarity = seed.rarity as Rarity;
    return {
      designation: seed.designation,
      name: seed.name,
      rarity,
      kind: seed.objectType,
      usd: cardPriceUsd(seed.designation, rarity),
      sealed: cardStatus(c, now) === 'sealed' || undefined,
      left: remaining.get(seed.designation) ?? seed.editionSize,
      mark: record.physical ? 'item' : record.pool === 'capsule' ? 'hunt' : undefined,
    };
  };
  // Dearest first, the way a prize case is dressed; the set's own order between equals.
  const dearest = (a: PullRow, b: PullRow) => b.usd - a.usd;
  const pool = SET_001_CARDS.filter((c) => c.record.pool === 'capsule').map(toRow).sort(dearest);
  const atlas = SET_001_CARDS.filter((c) => c.record.pool === 'atlas').map(toRow).sort(dearest);

  return (
    <SkychaserShell>
      <SkychaserView step="set" />
      <PullBoard pool={pool} atlas={atlas} onSale={onSale} />
    </SkychaserShell>
  );
}
