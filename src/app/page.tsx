import type { Metadata } from 'next';
import localFont from 'next/font/local';
import EditorialHome, { type FeatureCard, type NightStep, type RarityRow, type ShipItem, type TelescopeScenes } from '@/components/skychaser/home/EditorialHome';
import SkychaserShell from '@/components/skychaser/SkychaserShell';
import SkychaserView from '@/components/skychaser/SkychaserView';
import { getNode } from '@/lib/observatory/nodes';
import { RARITIES, type Rarity } from '@/lib/rarity';
import { SET_001_CARDS } from '@/lib/sets/set-001';
import { cardPriceUsd } from '@/lib/skychaser/economics';
import { nightSky } from '@/lib/skychaser/night-sky';
import { perkFor, SESSION_MINUTES } from '@/lib/skychaser/perks';
import { TIERS } from '@/lib/skychaser/tiers';
import { site } from '@/config/site';
import '@/styles/skychaser-editorial.css';

// Archivo, the family the Skychaser wordmark is drawn in, over its width axis:
// the headlines are set expanded and light. Latin subset from Google Fonts (OFL).
const archivo = localFont({
  src: './fonts/archivo-latin.woff2',
  weight: '100 900',
  variable: '--font-archivo',
  display: 'swap',
  declarations: [{ prop: 'font-stretch', value: '62% 125%' }],
});

const FROM_USD = Math.min(...TIERS.map((t) => t.priceUsd));
/** Cards on the shelf: the set less the ones retired on 2026-12-19. */
const SHOWN = SET_001_CARDS.filter((c) => c.record.pool !== 'retired').length;

export const metadata: Metadata = {
  title: 'Skychaser — Collect the cosmos',
  description: `Metal spacecraft and planet models, meteorites, gems and space vintage, and telescope hunts: ${SHOWN} numbered cards, sealed in capsules from $${FROM_USD}.`,
  alternates: { canonical: '/' },
};

const NUMBER = new Map(SET_001_CARDS.map((c, i) => [c.seed.designation, i + 1]));
const CARD = new Map(SET_001_CARDS.map((c) => [c.seed.designation, c]));
const RARITY_NAME: Record<Rarity, string> = { common: 'Common', rare: 'Rare', epic: 'Epic', legendary: 'Legendary' };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function facts(designation: string) {
  const c = CARD.get(designation);
  const no = NUMBER.get(designation);
  if (!c || !no) throw new Error(`Home: ${designation} is not in Genesis`);
  const rarity = c.seed.rarity as Rarity;
  return {
    no,
    name: c.seed.name,
    rarity,
    type: cap(c.seed.objectType),
    editions: c.seed.editionSize,
    perk: perkFor(designation, rarity),
    price: `$${cardPriceUsd(designation, rarity)}`,
  };
}

/** The shelf: the things you can hold first, then one of the sky they point at, each lit in the colour its art is printed in, with one field note. */
const FEATURE: { d: string; word: string; note: string; rgb: [number, number, number] }[] = [
  { d: 'FLEET-WEBB', word: 'Webb', note: 'Eighteen gold mirrors. Redeems for the metal model.', rgb: [150, 112, 30] },
  { d: 'FLEET-SATURN-V', word: 'Saturn V', note: 'The Moon rocket in metal, its stages made to come apart.', rgb: [140, 60, 50] },
  { d: 'CANYON-DIABLO', word: 'Diablo', note: 'Comes with a real piece of the meteorite.', rgb: [88, 84, 80] },
  { d: 'MOLDAVITE', word: 'Moldavite', note: 'Green glass thrown out by an asteroid strike.', rgb: [44, 110, 52] },
  { d: 'LUNAR-FRAGMENT', word: 'Moon', note: 'A real piece of the Moon, fallen to Earth as a meteorite.', rgb: [110, 108, 104] },
  { d: 'GOLD-NUGGET', word: 'Gold', note: 'Native gold, every atom of it made in a collision of stars.', rgb: [150, 112, 30] },
  { d: 'SATURN', word: 'Saturn', note: 'Pull it, then hunt it on the Live Telescope: ice as small as sand, as big as houses.', rgb: [150, 108, 52] },
];

/** Each rarity in Genesis: how many cards, how many editions, and its chance in the Starter capsule. */
const STARTER = TIERS[0];
const RARITY_LINE: Record<Rarity, string> = {
  common: 'Polished stones and crystals, meteorite shards, a wrist compass and a Gagarin pin. In capsules, every common is a real item.',
  rare: 'Every Fleet model, the planet models, gems, iron meteorites, impact glass, brass optics and the telescope hunts for the Moon and the brightest nebulae.',
  epic: 'Saturn V, Voyager, the rover and the station, Jupiter and Saturn in metal, pallasites, Vesta, gold, diamond and the planet hunts.',
  legendary: 'Moon rock, Mars rock, a Brenham pallasite slice, a whole Sikhote-Alin iron, the gold Webb, the orrery and a cockpit compass.',
};
const RARITY_ROWS: RarityRow[] = RARITIES.map((rarity) => {
  const cards = SET_001_CARDS.filter((c) => c.seed.rarity === rarity && c.record.pool !== 'retired');
  return {
    rarity,
    name: RARITY_NAME[rarity],
    cards: cards.length,
    editions: cards.reduce((n, c) => n + (c.seed.editionSize ?? 0), 0),
    odds: `${(STARTER.oddsBps[rarity] / 100).toLocaleString('en-US', { maximumFractionDigits: 1 })}%`,
    line: RARITY_LINE[rarity],
  };
});

/** What ships today, each shown by a card from the set that stands for it. */
const SHIPS: ShipItem[] = [
  { designation: 'FLEET-SATURN-V', title: 'Spaceship models', text: 'Thirteen metal models, Saturn V to James Webb. Each Fleet card redeems for its model.' },
  { designation: 'CANYON-DIABLO', title: 'Meteorites and stones', text: 'Pieces of real meteorites, moon and Mars rock, and stones from obsidian to diamond.' },
  { designation: 'GOLD-NUGGET', title: 'Gems and metals', text: 'Native gold, silver, emerald, aquamarine and tanzanite, each the real piece.' },
  { designation: 'SATURN', title: 'Telescope hunts', text: 'Fifteen cards to hunt on the Live Telescope. Find the object and the frame is yours.' },
];

/**
 * One night on the roof, in minutes after 20:00 Tbilisi time (the telescope works until 02:00),
 * on 14 November 2026. Every position and time below is that night's real sky, computed with
 * astronomy-engine: the crescent Moon sets at 21:27, Saturn crosses the meridian at 22:00,
 * Andromeda passes nearly overhead, the Orion Nebula rises after 21:00, Jupiter and Mars rise together at 00:25.
 */
const NIGHT_START = new Date(Date.UTC(2026, 10, 14, 16));
const NIGHT: { at: number; title: string; text: string; d: string; aim: string }[] = [
  { at: 0, title: 'Set up on the roof.', text: 'A thin crescent Moon, low in the south-west. It sets at 17:27 UTC.', d: 'MOON', aim: 'Moon' },
  { at: 30, title: 'Saturn, climbing south.', text: `It is highest at 18:00 UTC. Epic holders take the first ${SESSION_MINUTES}-minute sessions.`, d: 'SATURN', aim: 'Saturn' },
  { at: 100, title: 'Andromeda, nearly overhead.', text: 'A galaxy 2.5 million light years away, almost straight up.', d: 'M31', aim: 'M31' },
  { at: 180, title: 'Orion clears the rooftops.', text: 'Holders voted for its nebula. Clear of the roofs, it is high enough to start.', d: 'M42', aim: 'M42' },
  { at: 240, title: '120-second exposures.', text: 'The camera stacks the nebula frame by frame. Rare holders drawn for a seat watch live.', d: 'M42', aim: 'M42' },
  { at: 300, title: 'Jupiter and Mars rise together.', text: 'Just over a degree apart, low in the east.', d: 'JUPITER', aim: 'Jupiter' },
  { at: 330, title: 'The night’s picture.', text: 'Every holder of the Orion Nebula card gets the stacked image.', d: 'M42', aim: 'M42' },
];

export default function HomePage() {
  const node = getNode('tbilisi-01')!;
  const hours = node.availability!;

  const feature: FeatureCard[] = FEATURE.map((f) => {
    const c = facts(f.d);
    return {
      designation: f.d,
      name: c.name,
      word: f.word,
      no: c.no,
      rarity: c.rarity,
      type: c.type,
      perk: c.perk.short,
      editions: c.editions,
      price: c.price,
      note: f.note,
      rgb: f.rgb,
    };
  });
  const telescope: TelescopeScenes | null = site.telescope.live
    ? {
        night: NIGHT.map((n): NightStep => {
          const c = facts(n.d);
          return { at: n.at, aim: n.aim, title: n.title, text: n.text, designation: n.d, card: `${c.name} · No. ${c.no}`, perk: `${RARITY_NAME[c.rarity]} · ${c.perk.short}` };
        }),
        nightFrom: hours.fromHourLocal,
        nightTo: hours.toHourLocal,
        utcOffset: hours.fromHourLocal - NIGHT_START.getUTCHours(),
        nightDate: NIGHT_START.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: node.timezone }),
        sky: nightSky(NIGHT_START, node.lat, node.lon),
        scope: {
          site: node.site,
          model: site.telescope.model,
          camera: site.telescope.camera,
          minutes: SESSION_MINUTES,
        },
      }
    : null;

  return (
    <SkychaserShell bare>
      <SkychaserView step="landing" />
      <EditorialHome
        fontClass={archivo.variable}
        setSize={SHOWN}
        fromPrice={`$${FROM_USD}`}
        feature={feature}
        rarities={RARITY_ROWS}
        starterName={STARTER.name}
        ships={SHIPS}
        telescope={telescope}
      />
    </SkychaserShell>
  );
}
