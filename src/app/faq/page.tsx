import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import SkychaserShell from '@/components/skychaser/SkychaserShell';
import Chapter from '@/components/skychaser/ui/Chapter';
import { TODO } from '@/config/site';

export const metadata: Metadata = {
  title: 'FAQ — Skychaser',
  description: 'Questions about Skychaser cards, capsules, draws and physical items.',
  alternates: { canonical: '/faq' },
};

/** Each answer is TODO until written; `more` points at the page that already covers it. */
const FAQ: { q: string; a: string; more?: ReactNode }[] = [
  { q: 'What is Skychaser?', a: TODO, more: <Link href="/about">About</Link> }, // TODO_REZI: answer
  { q: 'What is inside a capsule?', a: TODO, more: <Link href="/genesis">Genesis</Link> }, // TODO_REZI: answer
  { q: 'Can I buy a card without opening a capsule?', a: TODO, more: <Link href="/genesis#cards">Buy a card directly</Link> }, // TODO_REZI: answer
  { q: 'How do I know a draw is fair?', a: TODO, more: <Link href="/capsules/log">Public log</Link> }, // TODO_REZI: answer
  { q: 'What is on chain?', a: TODO, more: <Link href="/proof">On-chain proof</Link> }, // TODO_REZI: answer
  { q: 'How do physical items reach me?', a: TODO, more: <Link href="/redemption">Redemption</Link> }, // TODO_REZI: answer
  { q: 'How do I pay?', a: TODO }, // TODO_REZI: answer
  { q: 'Are cards an investment?', a: TODO, more: <Link href="/terms">Terms</Link> }, // TODO_REZI: answer
  { q: 'Who can buy?', a: TODO, more: <Link href="/terms">Terms</Link> }, // TODO_REZI: answer
];

export default function FaqPage() {
  return (
    <SkychaserShell title="FAQ">
      <article className="sd-container sd-top sd-legal">
        {FAQ.map((f) => (
          <section key={f.q} className="sd-chapter-block">
            <Chapter title={f.q} />
            <p>{f.a}</p>
            {f.more && <p>See {f.more}.</p>}
          </section>
        ))}
      </article>
    </SkychaserShell>
  );
}
