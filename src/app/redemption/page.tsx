import type { Metadata } from 'next';
import Link from 'next/link';
import SkychaserShell from '@/components/skychaser/SkychaserShell';
import Chapter from '@/components/skychaser/ui/Chapter';
import Email from '@/components/skychaser/ui/Email';
import { PRIZE_WORDING, site } from '@/config/site';

export const metadata: Metadata = {
  title: 'Redemption — Skychaser',
  description: 'How a card that carries a physical item is redeemed, and where the item can be sent.',
  alternates: { canonical: '/redemption' },
};

export default function RedemptionPage() {
  const r = site.redemption;
  return (
    <SkychaserShell title="Redemption">
      <article className="sd-container sd-top sd-legal">
        <p className="sd-lede">{PRIZE_WORDING}.</p>

        <section className="sd-chapter-block">
          <Chapter title="What redeeming means" />
          <p>{r.meaning}</p>
        </section>

        <section className="sd-chapter-block">
          <Chapter title="Where items can be sent" />
          <p>{r.regions}</p>
        </section>

        <section className="sd-chapter-block">
          <Chapter title="Shipping and duties" />
          <p>{r.shippingAndDuties}</p>
        </section>

        <section className="sd-chapter-block">
          <Chapter title="Timeline" />
          <p>{r.timeline}</p>
        </section>

        <section className="sd-chapter-block">
          <Chapter title="Questions" />
          <p>
            Write to <Email address={site.contactEmail} />. The <Link href="/terms">Terms</Link> apply.
          </p>
        </section>
      </article>
    </SkychaserShell>
  );
}
