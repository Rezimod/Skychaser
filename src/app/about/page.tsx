import type { Metadata } from 'next';
import Link from 'next/link';
import SkychaserShell from '@/components/skychaser/SkychaserShell';
import DataRow from '@/components/skychaser/ui/DataRow';
import Email from '@/components/skychaser/ui/Email';
import { site } from '@/config/site';

export const metadata: Metadata = {
  title: 'About — Skychaser',
  description: 'Who is behind Skychaser and who operates it.',
  alternates: { canonical: '/about' },
};

export default function AboutPage() {
  return (
    <SkychaserShell title="About">
      <article className="sd-container sd-top sd-legal">
        <p className="sd-lede">
          Skychaser issues real astronomical objects as numbered card editions, sold in sealed capsules.
        </p>
        <p>{site.operatorDisclosure}</p>
        <DataRow
          layout="stacked"
          className="sd-legal__ledger"
          items={[
            {
              label: 'Founder',
              value: (
                <>
                  {site.founder.name} ·{' '}
                  <a href={site.founder.x} target="_blank" rel="noopener noreferrer">
                    {site.founder.handle}
                  </a>
                </>
              ),
            },
            { label: 'Legal entity', value: site.legalEntity },
            { label: 'Email', value: <Email address={site.contactEmail} /> },
            { label: 'Proof', value: <Link href="/proof">On-chain proof</Link> },
          ]}
        />
      </article>
    </SkychaserShell>
  );
}
