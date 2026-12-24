/**
 * The Treasures: the shelf added after the Roadster. The Telescopes once sat
 * in front of them (Nos. 108–113) and the Binoculars after the Fleet
 * (Nos. 138–142); both shelves were taken out on 2026-12-24, so the Treasures
 * now follow the Roadster and the Fleet closes the set.
 *
 * The Treasures are metals and stones, from bronze to diamond, several with a
 * line to the sky: moonstone, a glass thrown out by an asteroid strike, metals
 * forged in dying stars. They are kept cards, drawn from capsules like any
 * other, each tier's perk as the perks say.
 */

import { authorKept, type AuthoredCard } from '../build';

const TREASURE = 'A treasure, not a target: it sits in the vault, not the sky; the Live Telescope has nothing to point at.';

export const TREASURE_CARDS: AuthoredCard[] = [
  authorKept(
    {
      designation: 'BRONZE-MIRROR', name: 'Bronze Mirror', objectType: 'Han dynasty bronze', rarity: 'common',
      catalogRef: 'China, 206 BC–AD 220',
      blurb: 'Polished bronze, cast with a star on the back.',
    },
    TREASURE,
    {
      family: 'treasures',
      stats: [['METAL', 'Bronze'], ['MADE OF', 'Copper + tin'], ['AGE', '~2,000 yr']],
      line: 'Polished bronze, cast with a star on the back.',
      story: ['Its face was polished bright enough to see yourself in.', 'The Han cast stars and the four directions on their backs.'],
      glow: '#e0a060',
    },
  ),
  authorKept(
    {
      designation: 'MOUNTAIN-CRYSTAL', name: 'Mountain Crystal', objectType: 'rock crystal', rarity: 'common',
      catalogRef: 'Quartz, SiO₂',
      blurb: 'Clear quartz, once thought to be ice that never melts.',
    },
    TREASURE,
    {
      family: 'treasures',
      stats: [['MINERAL', 'Quartz'], ['HARDNESS', '7 Mohs'], ['CRYSTAL', 'Six-sided']],
      line: 'Clear quartz, once thought to be ice that never melts.',
      story: ['The Greek krystallos meant ice.', 'Its quartz keeps the time in almost every watch.'],
      glow: '#dff2ff',
    },
  ),
  authorKept(
    {
      designation: 'MOONSTONE', name: 'Moonstone', objectType: 'feldspar gem', rarity: 'rare',
      catalogRef: 'Orthoclase and albite',
      blurb: 'Light scatters between thin layers inside it, like moonlight on water.',
    },
    TREASURE,
    {
      family: 'treasures',
      stats: [['MINERAL', 'Feldspar'], ['HARDNESS', '6–6.5 Mohs'], ['GLOW', 'Adularescence']],
      line: 'Light scatters between thin layers inside it, like moonlight on water.',
      story: ['Its blue sheen moves as you turn it.', 'The Romans thought it was moonlight, turned to stone.'],
      glow: '#9fc4ff',
    },
  ),
  authorKept(
    {
      designation: 'SILVER-BAR', name: 'Silver Bar', objectType: 'fine silver', rarity: 'rare',
      catalogRef: '999 fine',
      blurb: 'Every atom of it was forged inside a star.',
    },
    TREASURE,
    {
      family: 'treasures',
      stats: [['METAL', 'Silver'], ['DENSITY', '10.5 g/cm³'], ['MELTS', '962 °C']],
      line: 'Every atom of it was forged inside a star.',
      story: ['Of all metals, it carries electricity and heat best.', 'Before aluminium, every good mirror was backed with it.'],
      glow: '#e6ecf4',
    },
  ),
  authorKept(
    {
      designation: 'AMETHYST', name: 'Amethyst', objectType: 'violet quartz', rarity: 'rare',
      catalogRef: 'Anahí Mine, Bolivia',
      blurb: 'Quartz turned violet by iron and a little natural radiation.',
    },
    TREASURE,
    {
      family: 'treasures',
      stats: [['MINERAL', 'Quartz'], ['HARDNESS', '7 Mohs'], ['COLOUR', 'Iron + radiation']],
      line: 'Quartz turned violet by iron and a little natural radiation.',
      story: ['Its Greek name means not drunk.', 'Heated, it turns yellow, and is sold as citrine.'],
      glow: '#b98cff',
    },
  ),
  authorKept(
    {
      designation: 'RUBY', name: 'Ruby', objectType: 'red corundum', rarity: 'rare',
      catalogRef: 'Al₂O₃ + chromium',
      blurb: 'A trace of chromium turns colourless corundum red.',
    },
    TREASURE,
    {
      family: 'treasures',
      stats: [['MINERAL', 'Corundum'], ['HARDNESS', '9 Mohs'], ['COLOUR', 'Chromium']],
      line: 'A trace of chromium turns colourless corundum red.',
      story: ['The first laser, in 1960, was a rod of ruby.', 'Under ultraviolet light it glows red of its own.'],
      glow: '#ff4d6d',
    },
  ),
  authorKept(
    {
      designation: 'SAPPHIRE', name: 'Sapphire', objectType: 'blue corundum', rarity: 'rare',
      catalogRef: 'Al₂O₃ + iron, titanium',
      blurb: 'The same mineral as ruby, turned blue by iron and titanium.',
    },
    TREASURE,
    {
      family: 'treasures',
      stats: [['MINERAL', 'Corundum'], ['HARDNESS', '9 Mohs'], ['COLOUR', 'Iron + titanium']],
      line: 'The same mineral as ruby, turned blue by iron and titanium.',
      story: ['Only diamond is harder.', 'Watch glass and phone camera covers are made of it.'],
      glow: '#4f7dff',
    },
  ),
  authorKept(
    {
      designation: 'MOLDAVITE', name: 'Moldavite', objectType: 'impact glass', rarity: 'rare',
      catalogRef: 'Ries impact, ~14.8 Myr',
      blurb: 'Green glass thrown across Europe when an asteroid struck Bavaria.',
    },
    TREASURE,
    {
      family: 'treasures',
      stats: [['TYPE', 'Tektite'], ['AGE', '~14.8 Myr'], ['SOURCE', 'Ries crater']],
      line: 'Green glass thrown across Europe when an asteroid struck Bavaria.',
      story: ['Melted rock flew up to 450 km and cooled in flight.', 'It is found mostly in the Czech Republic.'],
      glow: '#8fe36b',
    },
  ),
  authorKept(
    {
      designation: 'EMERALD', name: 'Emerald', objectType: 'green beryl', rarity: 'epic',
      catalogRef: 'Zambia',
      blurb: 'Beryl turned green by chromium and vanadium.',
    },
    TREASURE,
    {
      family: 'treasures',
      stats: [['MINERAL', 'Beryl'], ['HARDNESS', '7.5–8 Mohs'], ['COLOUR', 'Chromium']],
      line: 'Beryl turned green by chromium and vanadium.',
      story: ['Almost every emerald carries tiny flaws, called its garden.', 'Cleopatra kept mines of them in Egypt.'],
      glow: '#2fe39a',
    },
  ),
  authorKept(
    {
      designation: 'GOLD-NUGGET', name: 'Gold Nugget', objectType: 'native gold', rarity: 'epic',
      catalogRef: 'Placer gold',
      blurb: 'Much of the universe’s gold was made when neutron stars collided.',
    },
    TREASURE,
    {
      family: 'treasures',
      stats: [['METAL', 'Gold'], ['DENSITY', '19.3 g/cm³'], ['MELTS', '1,064 °C']],
      line: 'Much of the universe’s gold was made when neutron stars collided.',
      story: ['In 2017 telescopes watched one such collision make gold.', 'All the gold ever mined would fit in a cube 22 m wide.'],
      glow: '#ffc94a',
    },
  ),
  authorKept(
    {
      designation: 'DIAMOND', name: 'Diamond', objectType: 'crystal carbon', rarity: 'epic',
      catalogRef: 'Round brilliant',
      blurb: 'Carbon, pressed into crystal far below the ground.',
    },
    TREASURE,
    {
      family: 'treasures',
      stats: [['ELEMENT', 'Carbon'], ['HARDNESS', '10 Mohs'], ['FORMED', '150+ km deep']],
      line: 'Carbon, pressed into crystal far below the ground.',
      story: ['The hardest natural material known.', 'A dead star 50 light-years away has a core of crystal carbon.'],
      glow: '#e8f6ff',
    },
  ),
];
