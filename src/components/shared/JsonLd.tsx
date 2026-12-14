import { site, telescopeSentence, TODO } from '@/config/site';

/**
 * Site-wide structured data (JSON-LD), rendered once in the root layout.
 */
export default function JsonLd() {
  const graph = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': 'https://skychaser.io/#organization',
        name: 'Skychaser',
        url: 'https://skychaser.io',
        logo: 'https://skychaser.io/apple-touch-icon.png',
        sameAs: site.social.map((s) => s.href).filter((href) => href !== TODO),
        description: `Skychaser issues real astronomical objects as numbered card editions, sold in sealed capsules. ${telescopeSentence()}`,
      },
      {
        '@type': 'WebSite',
        '@id': 'https://skychaser.io/#website',
        name: 'Skychaser',
        url: 'https://skychaser.io',
        publisher: { '@id': 'https://skychaser.io/#organization' },
      },
    ],
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(graph) }}
    />
  );
}
