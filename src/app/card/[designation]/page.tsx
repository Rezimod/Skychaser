import type { Metadata } from 'next';
import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';
import { BadgeCheck, Hash, PackageOpen, Scale, Telescope } from 'lucide-react';
import { notFound } from 'next/navigation';
import AlmanacDate from '@/components/skychaser/AlmanacDate';
import CardStage from '@/components/skychaser/pull/CardStage';
import PullTile from '@/components/skychaser/pull/PullTile';
import SkychaserBuyCard from '@/components/skychaser/SkychaserBuyCard';
import SkychaserShell from '@/components/skychaser/SkychaserShell';
import SkychaserView from '@/components/skychaser/SkychaserView';
import { getDb } from '@/lib/db';
import { formatDec, formatRa } from '@/lib/observatory/telescope-targets';
import { rarityInfo, type Rarity } from '@/lib/rarity';
import { SET_001_CARD_BY_DESIGNATION, SET_001_CARDS } from '@/lib/sets/set-001';
import { cardStatus } from '@/lib/skychaser/almanac';
import { cardPriceUsd } from '@/lib/skychaser/economics';
import { isFleet, perkFor } from '@/lib/skychaser/perks';
import { cardAvailability } from '@/lib/skychaser/orders';
import { photoFor } from '@/lib/skychaser/photos';
import { capsulesFor } from '@/lib/skychaser/pool';
import { readCardMoves, type CardMove } from '@/lib/skychaser/repo';
import { formatOdds } from '@/lib/skychaser/tiers';
import { site, supplyLine } from '@/config/site';
import CardBuyBar from '@/components/skychaser/CardBuyBar';
import ShareCard from '@/components/skychaser/ShareCard';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ designation: string }>;
}): Promise<Metadata> {
  const { designation } = await params;
  const card = SET_001_CARD_BY_DESIGNATION.get(designation.toUpperCase());
  if (!card || card.record.pool === 'retired') return { title: 'Card not found — Skychaser' };
  return { title: `${card.seed.name} — Genesis · Skychaser`, description: card.seed.blurb, alternates: { canonical: `/card/${card.seed.designation}` } };
}

/** A selenographic degree, with a real minus sign rather than a hyphen. */
const degrees = (v: number) => `${v < 0 ? '−' : ''}${Math.abs(v).toFixed(2)}°`;

export default async function CardPage({ params }: { params: Promise<{ designation: string }> }) {
  const { designation } = await params;
  const card = SET_001_CARD_BY_DESIGNATION.get(designation.toUpperCase());
  // A retired card (the Telescopes, the Binoculars, the Bronze Mirror) is off the site: none was ever drawn.
  if (!card || card.record.pool === 'retired') notFound();

  const { seed, record } = card;
  const rarity = seed.rarity as Rarity;
  const priceUsd = cardPriceUsd(seed.designation, rarity);
  const perk = perkFor(seed.designation, rarity);
  const almanac = record.section === 'almanac';
  const sealed = cardStatus(card) === 'sealed';
  const pair = record.pairsWith ? SET_001_CARD_BY_DESIGNATION.get(record.pairsWith) : null;
  const capsules = sealed ? [] : capsulesFor(seed.designation);
  const photo = photoFor(seed.designation);

  const db = getDb();
  let allocated: number | null = null;
  let available = false;
  let released = false;
  let moves: CardMove[] = [];
  if (db) {
    try {
      const [a, m] = await Promise.all([cardAvailability(db, seed.designation), readCardMoves(db, seed.designation)]);
      moves = m;
      if (a) {
        allocated = a.allocated;
        available = a.available;
        released = a.released;
      }
    } catch (err) {
      console.error('[skychaser] cannot read card availability', err);
    }
  }

  const position: { label: string; value: string }[] = almanac
    ? []
    : seed.raHours !== null && seed.raHours !== undefined && seed.decDeg !== null && seed.decDeg !== undefined
      ? [
          { label: 'RA', value: formatRa(seed.raHours) },
          { label: 'Dec', value: formatDec(seed.decDeg) },
        ]
      : seed.surfaceLat !== null && seed.surfaceLat !== undefined && seed.surfaceLon !== null && seed.surfaceLon !== undefined
        ? [
            { label: 'Lat', value: degrees(seed.surfaceLat) },
            { label: 'Lon', value: degrees(seed.surfaceLon) },
          ]
        : seed.targetId === 'kept'
          ? []
          : [{ label: 'Position', value: 'Moves — computed for the night' }];

  // The picture is a drawing of the item until a photograph of it is taken: say so on the picture itself.
  const drawn = record.physical && photo?.kind === 'impression';
  const promises: { icon: ReactNode; title: string; line: string; href?: string }[] = [
    record.physical
      ? { icon: <PackageOpen size={18} />, title: 'Ships to you', line: site.redemption.shippingOpens === 'now' ? 'Swap the card for the item' : `From ${site.redemption.shippingOpens}`, href: '/redemption' }
      : { icon: <Telescope size={18} />, title: perk.short, line: perk.soon ? 'Opens with the telescope' : 'Comes with the card' },
    { icon: <Hash size={18} />, title: 'Numbered', line: `One of ${seed.editionSize} editions` },
    { icon: <Scale size={18} />, title: 'Fair draw', line: 'Check any capsule', href: '/capsules/log' },
    { icon: <BadgeCheck size={18} />, title: 'Yours to keep', line: 'Held in your Collection', href: '/collection' },
  ];
  const spec: { label: string; value: string }[] = [
    { label: 'Card', value: `No. ${SET_001_CARDS.indexOf(card) + 1}` },
    { label: 'Series', value: seed.catalogRef },
    { label: 'Type', value: seed.objectType },
    { label: 'Rarity', value: rarityInfo(rarity).label },
    ...position,
    ...record.stats.map(([label, value]) => ({ label: label.charAt(0) + label.slice(1).toLowerCase(), value })),
    ...(site.hideEditionTotals ? [] : [{ label: 'Found so far', value: `${allocated ?? 0} of ${seed.editionSize}` }]),
  ];
  const more = SET_001_CARDS.filter((c) => c !== card && c.record.pool === record.pool && c.record.family === record.family)
    .sort((a, b) => cardPriceUsd(b.seed.designation, b.seed.rarity as Rarity) - cardPriceUsd(a.seed.designation, a.seed.rarity as Rarity))
    .slice(0, 4);

  return (
    <SkychaserShell>
      <SkychaserView step="card" />
      <article className="gx gx-card" data-rarity={rarity} style={{ '--r': rarityInfo(rarity).color } as CSSProperties}>
        <nav aria-label="Breadcrumb" className="gx-crumb">
          <Link href="/genesis">All cards</Link>
          <span aria-hidden="true">/</span>
          <span>{seed.name}</span>
        </nav>

        <div className="gx-card__top">
          <CardStage
            designation={seed.designation}
            name={seed.name}
            itemCaption={drawn ? 'Studio render' : isFleet(seed.designation) ? 'Metal Earth model, shown built' : undefined}
            photo={photo && !drawn ? { file: photo.file, alt: photo.kind === 'impression' ? `An artist’s impression of ${seed.name}` : `${seed.name}, photographed by ${photo.source}`, caption: `${photo.kind === 'impression' ? 'Artist’s impression' : 'Photograph'} · ${photo.credit}`, url: photo.url || undefined } : undefined}
          />

          <div className="gx-card__info">
            <header className="gx-card__head">
              <b className="gx-pill">{rarityInfo(rarity).label}</b>
              <h1 className="gx-h1">{seed.name}</h1>
              <p>{record.line}</p>
            </header>

            <section className="gx-value" aria-label="Price">
              <div>
                <span className="gx-label">Price</span>
                <strong>{sealed ? 'Sealed' : `$${priceUsd}`}</strong>
              </div>
              <span className="gx-value__left">
                <i aria-hidden="true" />
                {sealed ? 'Event over' : supplyLine(seed.editionSize - (allocated ?? 0), seed.editionSize)}
              </span>
            </section>

            {almanac && (
              <p className="gx-note">
                <AlmanacDate startUtc={record.eventStartUtc!} endUtc={record.eventEndUtc!} countdown />
              </p>
            )}

            {sealed ? (
              <p className="gx-note">The event has passed. The editions that were held are the editions there are.</p>
            ) : (
              <div className="gx-buy" id="buy">
                <SkychaserBuyCard designation={seed.designation} name={seed.name} rarity={rarity} priceUsd={priceUsd} available={available} released={released} />
              </div>
            )}

            {capsules.length > 0 && (
              <section className="gx-from" aria-labelledby="from-title">
                <h2 id="from-title" className="gx-label">Or pull it from a capsule</h2>
                <ul>
                  {capsules.map((t) => (
                    <li key={t.key}>
                      <Link href={`/genesis?capsule=${t.key}`} style={{ '--tier': rarityInfo(t.lit).color } as CSSProperties}>
                        <img src="/cards/capsule.webp?v=1" alt="" width={695} height={720} loading="lazy" decoding="async" />
                        <span>
                          {t.name}
                          <b>${t.priceUsd}</b>
                        </span>
                        <small>
                          {formatOdds(t.oddsBps[rarity])} {rarityInfo(rarity).label.toLowerCase()}
                        </small>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <ul className="gx-promises">
              {promises.map((p) => {
                const inner = (
                  <>
                    <i aria-hidden="true">{p.icon}</i>
                    <span>
                      <b>{p.title}</b>
                      {p.line}
                    </span>
                  </>
                );
                return <li key={p.title}>{p.href ? <Link href={p.href}>{inner}</Link> : <div>{inner}</div>}</li>;
              })}
            </ul>
            <p className="gx-note">{perk.line}</p>
            {almanac && !sealed && <p className="gx-note">If clouds cover the night, there is no capture; the card still seals when the event ends.</p>}
            {pair && (
              <p className="gx-note">
                Pairs with <Link href={`/card/${pair.seed.designation}`}>{pair.seed.name}</Link>.
              </p>
            )}
            <div className="gx-share">
              <ShareCard title={`${seed.name} — Skychaser`} text={`${seed.name} — a Genesis card on Skychaser. ${record.line}`} url={`https://skychaser.io/card/${seed.designation}`} />
            </div>
          </div>
        </div>

        <section className="gx-sec" aria-labelledby="spec-title">
          <h2 id="spec-title" className="gx-h2">Specification</h2>
          <dl className="gx-spec">
            {spec.map((d) => (
              <div key={d.label}>
                <dt>{d.label}</dt>
                <dd>{d.value}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="gx-sec" aria-labelledby="moves-title">
          <h2 id="moves-title" className="gx-h2">Activity</h2>
          {moves.length === 0 ? (
            <p className="gx-empty">{allocated === 0 ? 'Nobody has found this card yet. Edition No. 1 is still out there.' : 'The record can’t be read right now.'}</p>
          ) : (
            <table className="gx-moves">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Edition</th>
                  <th scope="col">Found in</th>
                </tr>
              </thead>
              <tbody>
                {moves.map((m) => (
                  <tr key={m.editionNumber}>
                    <td>{new Date(m.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}</td>
                    <td>
                      <Link href={`/edition/${seed.designation}/${m.editionNumber}`}>
                        No. {m.editionNumber} of {seed.editionSize}
                      </Link>
                    </td>
                    <td>{m.kind === 'capsule' && m.capsuleId ? <Link href={`/capsule/${m.capsuleId}`}>Capsule {m.sequence ?? ''}</Link> : m.kind === 'outright' ? 'Bought direct' : 'Given'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        {more.length > 0 && (
          <section className="gx-sec" aria-labelledby="more-title">
            <h2 id="more-title" className="gx-h2">More like this</h2>
            <ul className="gx-grid gx-grid--four">
              {more.map((c) => (
                <li key={c.seed.designation}>
                  <PullTile
                    row={{
                      designation: c.seed.designation,
                      name: c.seed.name,
                      rarity: c.seed.rarity as Rarity,
                      kind: c.seed.objectType,
                      usd: cardPriceUsd(c.seed.designation, c.seed.rarity as Rarity),
                      sealed: cardStatus(c) === 'sealed' || undefined,
                      left: 1,
                    }}
                  />
                </li>
              ))}
            </ul>
          </section>
        )}
      </article>
      {!sealed && available && (
        <CardBuyBar name={seed.name} priceUsd={priceUsd} left={supplyLine(seed.editionSize - (allocated ?? 0), seed.editionSize)} target="buy" />
      )}
    </SkychaserShell>
  );
}
