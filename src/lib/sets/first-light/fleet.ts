/**
 * The Fleet: Skychaser's own line of die-cast spacecraft, added after the
 * Treasures (Nos. 125–137) so every card before them keeps its number.
 *
 * Thirteen models, in the order they flew, from the first satellite to the
 * golden telescope: four common, four rare, four epic and one legendary.
 * Every Fleet card is a card first and a model second: whoever holds an
 * edition can redeem it for the metal model it shows. The models carry no
 * agency insignia, flags or lettering; the art is drawn for Skychaser
 * (scripts/skychaser-plates/fleet.py), not taken from any maker's photographs.
 */

import { authorKept, type AuthoredCard } from '../build';

const MODEL = 'A model, not a target: it stands on a shelf, not in the sky; the Live Telescope has nothing to point at.';

/** The third figure on every Fleet card: what an edition can be exchanged for. */
const REDEEMS: [string, string] = ['REDEEMS FOR', 'Metal model'];

type Model = {
  designation: string;
  name: string;
  objectType: string;
  rarity: 'common' | 'rare' | 'epic' | 'legendary';
  no: number;
  year: string;
  finish: string;
  line: string;
  story: [string, string];
  glow: string;
};

const fleet = (m: Model): AuthoredCard =>
  authorKept(
    {
      designation: m.designation, name: m.name, objectType: m.objectType, rarity: m.rarity,
      catalogRef: `Fleet No. ${m.no}`,
      blurb: m.line,
    },
    MODEL,
    {
      family: 'fleet',
      physical: true,
      stats: [['FLEW', m.year], ['FINISH', m.finish], REDEEMS],
      line: m.line,
      story: m.story,
      glow: m.glow,
    },
  );

export const FLEET_CARDS: AuthoredCard[] = [
  fleet({
    designation: 'FLEET-SPUTNIK', name: 'Sputnik 1 Model', objectType: 'die-cast satellite', rarity: 'common', no: 1,
    year: '1957', finish: 'Chrome',
    line: 'The first satellite: a polished ball with four long antennas.',
    story: ['It went up on 4 October 1957 and beeped for three weeks.', 'Anyone with a shortwave radio could hear it pass.'],
    glow: '#e9eef6',
  }),
  fleet({
    designation: 'FLEET-VOSTOK', name: 'Vostok 1 Model', objectType: 'die-cast capsule', rarity: 'common', no: 2,
    year: '1961', finish: 'Cream',
    line: 'The ball that carried the first person into space.',
    story: ['Yuri Gagarin flew once around the Earth on 12 April 1961.', 'The whole flight took 108 minutes.'],
    glow: '#f3e7cc',
  }),
  fleet({
    designation: 'FLEET-MERCURY', name: 'Mercury Capsule Model', objectType: 'die-cast capsule', rarity: 'common', no: 3,
    year: '1961', finish: 'Charcoal',
    line: 'A one-seat capsule with a rocket tower on its nose.',
    story: ['Alan Shepard rode one on 5 May 1961, the first American in space.', 'The red tower could pull the capsule clear of a failing rocket.'],
    glow: '#ffb3a8',
  }),
  fleet({
    designation: 'FLEET-GEMINI', name: 'Gemini Capsule Model', objectType: 'die-cast capsule', rarity: 'common', no: 4,
    year: '1965', finish: 'White',
    line: 'Two seats, and the first American walk in space.',
    story: ['Ed White stepped out of Gemini 4 on 3 June 1965.', 'Gemini crews learned to meet and dock in orbit, as the Moon flights would need.'],
    glow: '#e9eef6',
  }),
  fleet({
    designation: 'FLEET-SOYUZ', name: 'Soyuz Rocket Model', objectType: 'die-cast rocket', rarity: 'rare', no: 5,
    year: 'Since 1967', finish: 'Cream',
    line: 'The longest-serving rocket that carries people.',
    story: ['It has flown crews since 1967 and still does.', 'Its four side boosters fall away in a shape called the Korolev cross.'],
    glow: '#ffc896',
  }),
  fleet({
    designation: 'FLEET-LUNAR-MODULE', name: 'Lunar Module Model', objectType: 'die-cast lander', rarity: 'rare', no: 6,
    year: '1969', finish: 'Gold foil',
    line: 'The lander that set two people on the Moon.',
    story: ['Eagle touched down on 20 July 1969.', 'Its gold base stayed behind as the launch pad for the trip home.'],
    glow: '#ffd27a',
  }),
  fleet({
    designation: 'FLEET-SHUTTLE', name: 'Space Shuttle Model', objectType: 'die-cast orbiter', rarity: 'rare', no: 7,
    year: '1981', finish: 'White',
    line: 'The spaceplane that flew to orbit and landed on a runway.',
    story: ['It first flew on 12 April 1981, twenty years to the day after Gagarin.', 'Five orbiters flew 135 missions before the fleet retired in 2011.'],
    glow: '#e9eef6',
  }),
  fleet({
    designation: 'FLEET-HUBBLE', name: 'Hubble Model', objectType: 'die-cast telescope', rarity: 'rare', no: 8,
    year: '1990', finish: 'Silver',
    line: 'The telescope above the air, with its door swung open.',
    story: ['It went up in 1990 with a 2.4 m mirror.', 'Astronauts flew out to repair and upgrade it five times.'],
    glow: '#b9cdf0',
  }),
  fleet({
    designation: 'FLEET-SATURN-V', name: 'Saturn V Model', objectType: 'die-cast rocket', rarity: 'epic', no: 9,
    year: '1967', finish: 'White',
    line: 'The Moon rocket, its stages made to come apart.',
    story: ['It stood 110 metres tall on the launch pad.', 'It flew thirteen times, and every crew that went to the Moon rode one.'],
    glow: '#ffb3a8',
  }),
  fleet({
    designation: 'FLEET-VOYAGER', name: 'Voyager Model', objectType: 'die-cast probe', rarity: 'epic', no: 10,
    year: '1977', finish: 'White, gold',
    line: 'The probe that left the Solar System, with a golden record on its side.',
    story: ['The record holds sounds and pictures of Earth, for whoever finds it.', 'Voyager 1 crossed into interstellar space in 2012.'],
    glow: '#ffd27a',
  }),
  fleet({
    designation: 'FLEET-ROVER', name: 'Mars Rover Model', objectType: 'die-cast rover', rarity: 'epic', no: 11,
    year: '2012', finish: 'White',
    line: 'A car-sized rover on six wheels, built in the style of Curiosity.',
    story: ['Curiosity landed in Gale Crater on 6 August 2012.', 'It found that the crater once held a lake that could have supported life.'],
    glow: '#ffb38a',
  }),
  fleet({
    designation: 'FLEET-ISS', name: 'Space Station Model', objectType: 'die-cast station', rarity: 'epic', no: 12,
    year: 'Since 1998', finish: 'Gold arrays',
    line: 'The station, wings out, with its modules strung along the truss.',
    story: ['Its first piece went up in November 1998.', 'People have lived aboard without a break since November 2000.'],
    glow: '#ffcf8a',
  }),
  fleet({
    designation: 'FLEET-WEBB', name: 'James Webb Model', objectType: 'die-cast telescope', rarity: 'legendary', no: 13,
    year: '2021', finish: 'Gold',
    line: 'Eighteen gold mirrors over a sunshield of five layers.',
    story: ['It launched on 25 December 2021 and works 1.5 million km from Earth.', 'Its 6.5 m mirror sees the heat of the first galaxies.'],
    glow: '#ffd27a',
  }),
];
