import type { Metadata } from 'next';
import Link from 'next/link';
import SkychaserShell from '@/components/skychaser/SkychaserShell';
import Chapter from '@/components/skychaser/ui/Chapter';
import DataRow from '@/components/skychaser/ui/DataRow';
import { site, solscanAccount, TODO } from '@/config/site';

export const metadata: Metadata = {
  title: 'On-chain proof — Skychaser',
  description: 'Where Skychaser cards and payments can be checked on Solana.',
  alternates: { canonical: '/proof' },
};

function Address({ value, href }: { value: string; href: string | null }) {
  return href ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className="sd-link">
      {value}
    </a>
  ) : (
    <>{value}</>
  );
}

export default function ProofPage() {
  const { collectionAddress, sampleCardSolscan, paymentRecipient, onChainSummary } = site.proof;
  return (
    <SkychaserShell title="On-chain proof">
      <article className="sd-container sd-top sd-legal">
        <p className="sd-lede">{onChainSummary}</p>

        <section className="sd-chapter-block">
          <Chapter title="The collection" />
          <DataRow layout="stacked" className="sd-legal__ledger" items={[{ label: 'Collection address', value: <Address value={collectionAddress} href={solscanAccount(collectionAddress)} /> }]} />
        </section>

        <section className="sd-chapter-block">
          <Chapter title="A card, on Solscan" />
          <DataRow
            layout="stacked"
            className="sd-legal__ledger"
            items={[{ label: 'Sample card', value: <Address value={sampleCardSolscan === TODO ? TODO : 'View on Solscan ↗'} href={sampleCardSolscan === TODO ? null : sampleCardSolscan} /> }]}
          />
        </section>

        <section className="sd-chapter-block">
          <Chapter title="Where payments go" />
          <DataRow layout="stacked" className="sd-legal__ledger" items={[{ label: 'Receiving program or wallet', value: <Address value={paymentRecipient} href={solscanAccount(paymentRecipient)} /> }]} />
        </section>

        <section className="sd-chapter-block">
          <Chapter title="Draws" />
          <p>
            Every capsule&rsquo;s draw is committed by hash before it goes on sale and can be recomputed after it is opened: see the{' '}
            <Link href="/capsules/log">public log</Link>.
          </p>
        </section>
      </article>
    </SkychaserShell>
  );
}
