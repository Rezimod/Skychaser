import type { CSSProperties } from 'react';
import { RARITIES, rarityInfo } from '@/lib/rarity';
import { PRICE_SPAN } from '@/lib/skychaser/pool';
import { formatOdds, type Tier } from '@/lib/skychaser/tiers';

const SCARCEST_FIRST = [...RARITIES].reverse();

/** A capsule's odds as four boxes: the rarity, what its cards are priced at, and the chance of one. */
export default function PullOdds({ tier }: { tier: Tier }) {
  return (
    <ul className="gx-odds">
      {SCARCEST_FIRST.map((r) => (
        <li key={r} data-none={tier.oddsBps[r] === 0 || undefined} style={{ '--r': rarityInfo(r).color } as CSSProperties}>
          <span className="gx-odds__name">
            <i aria-hidden="true" />
            {rarityInfo(r).label}
          </span>
          <span className="gx-odds__span">
            ${PRICE_SPAN[r].min} – ${PRICE_SPAN[r].max}
          </span>
          <b>{tier.oddsBps[r] === 0 ? 'None' : formatOdds(tier.oddsBps[r])}</b>
        </li>
      ))}
    </ul>
  );
}
