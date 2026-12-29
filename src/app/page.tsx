import type { Metadata } from 'next';
import Link from 'next/link';
import type { CSSProperties } from 'react';
import CardFront from '@/components/skychaser/card/CardFront';
import '@/components/skychaser/card/skychaser-card.css';
import PullOdds from '@/components/skychaser/pull/PullOdds';
import PullTile, { type PullRow } from '@/components/skychaser/pull/PullTile';
import SkychaserShell from '@/components/skychaser/SkychaserShell';
import SkychaserView from '@/components/skychaser/SkychaserView';
import { RARITIES, rarityInfo, type Rarity } from '@/lib/rarity';
import { SET_001_CARDS } from '@/lib/sets/set-001';
import { cardPriceUsd } from '@/lib/skychaser/economics';
import { plateFor } from '@/lib/skychaser/plate';
import { topPrize } from '@/lib/skychaser/pool';
import { TIERS } from '@/lib/skychaser/tiers';

const STARTER = TIERS[0];
const FROM = `$${Math.min(...TIERS.map((t) => t.priceUsd))}`;
const TO = `$${Math.max(...TIERS.map((t) => t.priceUsd))}`;
const POOL = SET_001_CARDS.filter((c) => c.record.pool === 'capsule');
const REAL = POOL.filter((c) => c.record.physical).length;

export const metadata: Metadata = {
  title: 'Skychaser — Collect the cosmos',
  description: `Open a capsule from ${FROM}: ${REAL} real items, from metal spacecraft to meteorites and gems, plus telescope hunts. Odds published before you pay.`,
  alternates: { canonical: '/' },
};

const row = (c: (typeof SET_001_CARDS)[number]): PullRow => {
  const rarity = c.seed.rarity as Rarity;
  return {
    designation: c.seed.designation,
    name: c.seed.name,
    rarity,
    kind: c.seed.objectType,
    usd: cardPriceUsd(c.seed.designation, rarity),
    left: c.seed.editionSize ?? 1,
    mark: c.record.physical ? 'item' : 'hunt',
  };
};

/** The prize case: the dearest cards a capsule can give. */
const TOP = POOL.map(row)
  .sort((a, b) => b.usd - a.usd)
  .slice(0, 5);

/** The three cards fanned behind the capsule. */
const FAN = ['GOLD-NUGGET', 'LUNAR-FRAGMENT', 'SATURN'];

const STEPS = [
  { title: 'Pick your capsule', line: `Four capsules, ${FROM} to ${TO}. Each shows every card it can give, and the odds, before you pay.` },
  { title: 'Detonate the star', line: 'One capsule, one numbered card. You see its rarity and its value the moment it lands.' },
  { title: 'Keep it or ship it', line: 'The card stays in your Collection. If it stands for a real item, swap it and we send the item.' },
];

export default function HomePage() {
  return (
    <SkychaserShell>
      <SkychaserView step="landing" />
      <div className="gx gx-home">
        <section className="gx-hero" aria-labelledby="hero-title">
          <div className="gx-hero__copy">
            <h1 id="hero-title" className="gx-hero__title">
              Open the capsule. <em>Hold the cosmos.</em>
            </h1>
            <p>Moon rock, meteorites, metal spacecraft and gems, each on a numbered card. Keep what you pull, or have the real thing sent to you.</p>
            <Link className="gx-btn gx-btn--go" href="/genesis">
              Open a capsule — from {FROM}
            </Link>
            <dl className="gx-stats">
              <div>
                <dt>Cards to pull</dt>
                <dd>{POOL.length}</dd>
              </div>
              <div>
                <dt>Real items</dt>
                <dd>{REAL}</dd>
              </div>
              <div>
                <dt>Top card</dt>
                <dd>${topPrize(STARTER)}</dd>
              </div>
            </dl>
          </div>
          <div className="gx-hero__stage" aria-hidden="true">
            {FAN.map((d, i) => (
              <span key={d} className="gx-hero__card" data-i={i}>
                <CardFront plate={plateFor(d)!} priority small u={`h${i}`} />
              </span>
            ))}
            <img className="gx-hero__pod" src="/cards/capsule.webp?v=1" alt="" width={695} height={720} fetchPriority="high" decoding="async" />
          </div>
        </section>

        <section className="gx-sec" aria-labelledby="how-title">
          <h2 id="how-title" className="gx-h2">
            From {FROM} to your shelf
          </h2>
          <ol className="gx-steps">
            {STEPS.map((s) => (
              <li key={s.title}>
                <h3>{s.title}</h3>
                <p>{s.line}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="gx-sec" aria-labelledby="top-title">
          <div className="gx-sec__head">
            <h2 id="top-title" className="gx-h2">
              Top of the pool
            </h2>
            <Link href="/genesis">See every card</Link>
          </div>
          <ul className="gx-grid gx-grid--five">
            {TOP.map((r) => (
              <li key={r.designation}>
                <PullTile row={r} />
              </li>
            ))}
          </ul>
        </section>

        <section className="gx-sec gx-fair" aria-labelledby="fair-title">
          <div>
            <h2 id="fair-title" className="gx-h2">
              The odds come first
            </h2>
            <ul className="gx-fair__list">
              <li>
                <b>Published before you pay</b>
                Odds are fixed when a capsule is listed and can’t change after.
              </li>
              <li>
                <b>Every draw can be checked</b>
                Each capsule is sealed with a public fingerprint, and the <Link href="/capsules/log">log</Link> shows what came out.
              </li>
              <li>
                <b>Or skip the draw</b>
                See a card you want? You can buy it on its own, at the price printed on it.
              </li>
            </ul>
          </div>
          <div className="gx-fair__odds">
            <div className="gx-fair__cap">
              <span className="gx-label">{STARTER.name} capsule</span>
              <b>${STARTER.priceUsd}</b>
            </div>
            <div className="gx-bar" aria-hidden="true">
              {[...RARITIES].reverse().map((r) => (
                <i key={r} style={{ flexGrow: STARTER.oddsBps[r], '--r': rarityInfo(r).color } as CSSProperties} />
              ))}
            </div>
            <PullOdds tier={STARTER} />
          </div>
        </section>

        <section className="gx-close" aria-labelledby="close-title">
          <h2 id="close-title" className="gx-h1">
            One capsule away from the Moon
          </h2>
          <p>Capsules start at {FROM}, and any of them can hold a piece of the Moon.</p>
          <Link className="gx-btn gx-btn--go" href="/genesis">
            Open a capsule
          </Link>
        </section>
      </div>
    </SkychaserShell>
  );
}
