'use client';

import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { ChevronDown, Search, X } from 'lucide-react';
import { RARITIES, rarityInfo, type Rarity } from '@/lib/rarity';
import { TIERS, tierByKey, type Tier } from '@/lib/skychaser/tiers';
import Machine from './Machine';
import PullOdds from './PullOdds';
import PullTile, { type PullRow } from './PullTile';

// The sheet carries the wallet and payment code; it is fetched on first
// intent (a pointer over the button, a touch) rather than with the page.
const loadSheet = () => import('../CapsuleTierSheet');
const CapsuleTierSheet = dynamic(loadSheet, { ssr: false });

const RARITY_CHIPS = [...RARITIES].reverse();
/** Tiles drawn at once; the rest wait behind "Show more". */
const PAGE = 48;

/**
 * Genesis as a machine you play: choose a capsule, see every card it can give
 * with its price, read the odds, open it. On a desk the machine stands beside
 * the shelf; on a phone it comes first, and the capsules and the button stay
 * under the thumb.
 */
export default function PullBoard({ pool, atlas, onSale }: { pool: PullRow[]; atlas: PullRow[]; onSale: Record<string, number> | null }) {
  const [tier, setTier] = useState<Tier>(TIERS[0]);
  const [view, setView] = useState<'pool' | 'atlas'>('pool');
  const [rarity, setRarity] = useState<Rarity | 'all'>('all');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [sheet, setSheetState] = useState(false);

  // The open sheet lives in the address (#iron): a reload, or a link sent on,
  // lands on the same capsule.
  const setSheet = useCallback((t: Tier | null) => {
    if (t) setTier(t);
    setSheetState(t !== null);
    history.replaceState(history.state, '', t ? `#${t.key}` : location.pathname + location.search);
  }, []);
  const closeSheet = useCallback(() => setSheet(null), [setSheet]);
  useEffect(() => {
    // From a card page (?capsule=iron) the capsule is chosen; from a shared link (#iron) it is opened too.
    const asked = tierByKey(new URLSearchParams(location.search).get('capsule'));
    if (asked) setTier(asked);
    const t = tierByKey(location.hash.slice(1));
    if (t) {
      setTier(t);
      setSheetState(true);
    }
  }, []);

  const choose = (t: Tier) => {
    setTier(t);
    setView('pool');
    setLimit(PAGE);
    if (rarity !== 'all' && t.oddsBps[rarity] === 0) setRarity('all');
  };

  const inTier = useMemo(() => (view === 'atlas' ? atlas : pool.filter((r) => tier.oddsBps[r.rarity] > 0)), [view, atlas, pool, tier]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return inTier.filter((r) => (rarity === 'all' || r.rarity === rarity) && (!q || `${r.name} ${r.kind} ${r.designation}`.toLowerCase().includes(q)));
  }, [inTier, rarity, query]);

  const stock = onSale ? (onSale[tier.key] ?? 0) : null;
  const chips = RARITY_CHIPS.filter((r) => inTier.some((c) => c.rarity === r));

  const chooser = (where: string) => (
    <div className="gx-packs" role="group" aria-label="Choose your capsule" data-where={where}>
      {TIERS.map((t) => (
        <button
          key={t.key}
          type="button"
          className="gx-pack"
          aria-pressed={t.key === tier.key}
          style={{ '--tier': rarityInfo(t.lit).color } as CSSProperties}
          onClick={() => choose(t)}
        >
          <img src="/cards/capsule.webp?v=1" alt="" width={695} height={720} loading="lazy" decoding="async" />
          <span>
            <span className="gx-pack__name">{t.name}</span>
            <b>${t.priceUsd}</b>
          </span>
        </button>
      ))}
    </div>
  );

  const open = (
    <button
      type="button"
      className="gx-btn gx-btn--go"
      disabled={stock === 0}
      onPointerEnter={loadSheet}
      onTouchStart={loadSheet}
      onFocus={loadSheet}
      onClick={() => setSheet(tier)}
    >
      {stock === 0 ? 'None on sale right now' : `Open ${tier.name} — $${tier.priceUsd}`}
    </button>
  );

  return (
    <div className="gx gx-board">
      <aside className="gx-side" aria-label="The capsule you are opening">
        <Machine tier={tier} badge="One card inside">
          <div>
            <span className="gx-label">You are opening</span>
            <h2 className="gx-machine__name">{tier.name}</h2>
          </div>
          <strong className="gx-machine__usd">${tier.priceUsd}</strong>
        </Machine>
        <div className="gx-side__play">{open}</div>
        <details className="gx-oddsbox" open>
          <summary>
            Pull odds
            <span>{stock === null ? '' : `${stock} on sale`}</span>
            <ChevronDown size={16} aria-hidden="true" />
          </summary>
          <PullOdds tier={tier} />
        </details>
        <p className="gx-side__note">
          Odds are fixed when a capsule is listed. <Link href="/capsules/log">Check any draw</Link>
        </p>
      </aside>

      <section className="gx-shelf" id="cards" aria-labelledby="gx-title">
        <div className="gx-shelf__choose">
          <span className="gx-label">Choose your capsule</span>
          {chooser('shelf')}
        </div>

        <header className="gx-shelf__head">
          <h1 id="gx-title" className="gx-h2">
            {view === 'pool' ? 'What you can pull' : 'Sky Atlas'}
            <span aria-live="polite">{shown.length} cards</span>
          </h1>
          <div className="gx-views" role="group" aria-label="Which cards">
            <button type="button" aria-pressed={view === 'pool'} onClick={() => { setView('pool'); setLimit(PAGE); }}>
              In capsules
            </button>
            <button type="button" aria-pressed={view === 'atlas'} onClick={() => { setView('atlas'); setRarity('all'); setLimit(PAGE); }}>
              Buy direct
            </button>
          </div>
        </header>

        <div className="gx-tools">
          <label className="gx-search">
            <Search size={16} aria-hidden="true" />
            <input type="search" placeholder="Search cards" aria-label="Search the set" value={query} onChange={(e) => setQuery(e.target.value)} />
            {query && (
              <button type="button" aria-label="Clear the search" onClick={() => setQuery('')}>
                <X size={14} aria-hidden="true" />
              </button>
            )}
          </label>
          <div className="gx-chips" role="group" aria-label="Rarity">
            <button type="button" aria-pressed={rarity === 'all'} onClick={() => setRarity('all')}>
              All
            </button>
            {chips.map((r) => (
              <button key={r} type="button" aria-pressed={rarity === r} style={{ '--r': rarityInfo(r).color } as CSSProperties} onClick={() => setRarity(r)}>
                <i aria-hidden="true" />
                {rarityInfo(r).label}
              </button>
            ))}
          </div>
        </div>

        {view === 'atlas' && <p className="gx-shelf__line">Stars, nebulae, galaxies and the sky’s great events. Never in a capsule: each is bought on its own.</p>}

        {shown.length === 0 ? (
          <p className="gx-empty">No cards match. Try another name or rarity.</p>
        ) : (
          <ul className="gx-grid">
            {shown.slice(0, limit).map((row, i) => (
              <li key={row.designation}>
                <PullTile row={row} eager={i < 4} />
              </li>
            ))}
          </ul>
        )}
        {shown.length > limit && (
          <button type="button" className="gx-btn gx-more" onClick={() => setLimit((n) => n + PAGE)}>
            Show {Math.min(PAGE, shown.length - limit)} more
          </button>
        )}
      </section>

      <div className="gx-dock">
        {chooser('dock')}
        {open}
      </div>

      {sheet && <CapsuleTierSheet tier={tier} onClose={closeSheet} />}
    </div>
  );
}
