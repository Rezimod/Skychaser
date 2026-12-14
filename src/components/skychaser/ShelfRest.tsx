'use client';

import { useEffect, useState } from 'react';
import ShelfRow, { type ShelfRowData } from './ShelfRow';

/**
 * The shelf below the first screens, drawn in the browser from plain data so the
 * page's HTML carries a few dozen tiles rather than every one. It renders as soon
 * as the page hydrates, before anyone can reach the filter.
 */
export default function ShelfRest({ rows }: { rows: ShelfRowData[] }) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return ready ? rows.map((row) => <ShelfRow key={row.designation} row={row} />) : null;
}
