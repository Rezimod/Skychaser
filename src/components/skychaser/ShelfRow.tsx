import AlmanacDate from './AlmanacDate';
import ShopCard from './ShopCard';
import type { Rarity } from '@/lib/rarity';
import { supplyLine } from '@/config/site';

/** One shelf tile as plain data, small enough to send for a hundred cards. */
export type ShelfRowData = {
  designation: string;
  name: string;
  rarity: Rarity;
  family: string;
  remaining: number;
  editionSize: number;
  price: string;
  almanac?: { startUtc: string; endUtc: string };
  tag?: string;
  eager?: boolean;
};

/** A tile on the Genesis shelf, carrying what the filter and the zoom read: data-rarity, data-name, data-zoom. */
export default function ShelfRow({ row }: { row: ShelfRowData }) {
  return (
    <li data-shelf-item data-section={row.family} data-rarity={row.rarity} data-name={`${row.name} ${row.designation}`.toLowerCase()}>
      <ShopCard
        designation={row.designation}
        name={row.name}
        rarity={row.rarity}
        remaining={row.remaining}
        sub={row.almanac ? <AlmanacDate startUtc={row.almanac.startUtc} endUtc={row.almanac.endUtc} countdown short /> : supplyLine(row.remaining, row.editionSize)}
        price={row.price}
        tag={row.tag}
        eager={row.eager}
      />
    </li>
  );
}
