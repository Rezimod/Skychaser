import { mailto } from '@/config/site';

/** An email address as a mailto link, or the bare placeholder while it is still TODO. */
export default function Email({ address }: { address: string }) {
  const href = mailto(address);
  return href ? <a href={href}>{address}</a> : <>{address}</>;
}
