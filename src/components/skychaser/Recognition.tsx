import { site } from '@/config/site';

/** The footer's awards and grants, from site.recognition. Nothing at all while the list is empty. */
export default function Recognition({ className }: { className?: string }) {
  if (site.recognition.length === 0) return null;
  return (
    <ul className={className} aria-label="Recognition">
      {site.recognition.map((r) => (
        <li key={r.name}>
          <a href={r.href} target="_blank" rel="noopener noreferrer">
            {r.name}
          </a>
        </li>
      ))}
    </ul>
  );
}
