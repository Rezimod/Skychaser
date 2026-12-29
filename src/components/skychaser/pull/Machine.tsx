import type { CSSProperties, ReactNode } from 'react';
import { rarityInfo } from '@/lib/rarity';
import type { Tier } from '@/lib/skychaser/tiers';

/**
 * The machine: the chosen capsule hanging in deep space, lit in its tier's
 * colour. Keyed on the tier, so choosing another one drops it in again.
 */
export default function Machine({ tier, badge, children }: { tier: Tier; badge?: string; children?: ReactNode }) {
  return (
    <div className="gx-machine" style={{ '--tier': rarityInfo(tier.lit).color } as CSSProperties}>
      <span className="gx-machine__sky" aria-hidden="true" />
      <span key={tier.key} className="gx-machine__drop" aria-hidden="true">
        <span className="gx-machine__glow" />
        <img src="/cards/capsule.webp?v=1" alt="" width={695} height={720} decoding="async" fetchPriority="high" />
      </span>
      {badge && <span className="gx-machine__badge">{badge}</span>}
      {children && <div className="gx-machine__over">{children}</div>}
    </div>
  );
}
