import Link from 'next/link';
import type { CSSProperties } from 'react';
import FadeImg from '../FadeImg';
import { artFor } from '../card/CardFront';
import { rarityInfo, type Rarity } from '@/lib/rarity';

/** One card on the shelf as plain data, small enough to send for the whole pool. */
export type PullRow = {
  designation: string;
  name: string;
  rarity: Rarity;
  /** What it is, under the name: "metal model rocket". */
  kind: string;
  usd: number;
  /** Its event has passed: nothing to buy. */
  sealed?: boolean;
  /** Editions still to be found. */
  left: number;
  /** The small mark beside the rarity: a real item, or a telescope hunt. */
  mark?: 'item' | 'hunt';
};

const MARK = { item: 'Real item', hunt: 'Telescope hunt' } as const;

/**
 * A card on the shelf: its picture lit in its rarity's colour, then its name,
 * kind and value. Pressing it opens the card's own page.
 */
export default function PullTile({ row, eager = false }: { row: PullRow; eager?: boolean }) {
  return (
    <Link href={`/card/${row.designation}`} className="gx-tile" data-rarity={row.rarity} style={{ '--r': rarityInfo(row.rarity).color } as CSSProperties}>
      <span className="gx-tile__stage">
        <FadeImg src={artFor(row.designation, true)} alt="" width={440} height={584} priority={eager} />
        <span className="gx-tile__pills">
          <b className="gx-pill">{rarityInfo(row.rarity).label}</b>
          {row.mark && <span className="gx-mark">{MARK[row.mark]}</span>}
        </span>
      </span>
      <span className="gx-tile__text">
        <strong className="gx-tile__name">{row.name}</strong>
        <span className="gx-tile__row">
          <span className="gx-tile__kind">{row.left === 0 ? 'All found' : row.kind}</span>
          <span className="gx-tile__usd">{row.sealed ? 'Sealed' : `$${row.usd}`}</span>
        </span>
      </span>
    </Link>
  );
}
