import { site, TODO } from '@/config/site';

const X_ICON = 'M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z';

/** The brand's profiles from site.social. One whose link is still TODO is left out until it has one. */
export default function SocialLinks({ className }: { className?: string }) {
  return site.social
    .filter((s) => s.href !== TODO)
    .map((s) => (
      <a key={s.name} href={s.href} target="_blank" rel="noopener noreferrer" className={className} aria-label={`Skychaser on ${s.name}`}>
        {s.name === 'X' && (
          <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
            <path d={X_ICON} />
          </svg>
        )}
        {s.handle}
      </a>
    ));
}
