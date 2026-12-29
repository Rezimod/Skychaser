/**
 * The Fleet: Skychaser's line of metal spacecraft models, added after the
 * Treasures (Nos. 125–137) so every card before them keeps its number.
 *
 * Thirteen models, in the order they first flew, ending on the golden
 * telescope: eight rare, four epic and one legendary (the four commons moved
 * up to rare on 2026-12-19: a model worth about $24 can't sit in a Starter's
 * base odds). Every Fleet
 * card is a card first and a model second: whoever holds an edition can
 * redeem it for the metal model it shows: a Metal Earth kit by Fascinations,
 * named on the card by the maker's item number. Each card's art is the maker's
 * own product photograph of the finished model, cut out and set in front of the
 * sky (2026-12-30, the owner's choice; it replaced studio renders). The maker
 * lets buyers of its models use its pictures only to sell those models, so a
 * Fleet card must ship the kit it names. Item numbers read on metalearth.com
 * on 2026-12-29.
 */

import { authorKept, type AuthoredCard } from '../build';

const MODEL = 'A model, not a target: it stands on a shelf, not in the sky; the Live Telescope has nothing to point at.';

type Model = {
  designation: string;
  name: string;
  objectType: string;
  rarity: 'common' | 'rare' | 'epic' | 'legendary';
  no: number;
  year: string;
  finish: string;
  /** The maker's item number: the exact kit an edition is exchanged for. */
  kit: string;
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
      stats: [['FLEW', m.year], ['FINISH', m.finish], ['REDEEMS FOR', `Metal Earth ${m.kit}`]],
      line: m.line,
      story: m.story,
      glow: m.glow,
    },
  );

export const FLEET_CARDS: AuthoredCard[] = [
  fleet({
    designation: 'FLEET-SATURN-V', name: 'Saturn V Model', objectType: 'metal model rocket', rarity: 'epic', no: 1,
    year: '1967', finish: 'Bare steel', kit: 'MMS167',
    line: 'The Moon rocket, standing in its launch tower.',
    story: ['It stood 110 metres tall on the launch pad.', 'It flew thirteen times, and every crew that went to the Moon rode one.'],
    glow: '#e9eef6',
  }),
  fleet({
    designation: 'FLEET-APOLLO-CSM', name: 'Apollo Spacecraft Model', objectType: 'metal model spacecraft', rarity: 'rare', no: 2,
    year: '1968', finish: 'Steel, yellow lander', kit: 'MMS168',
    line: 'The command ship and the lander, docked nose to nose.',
    story: ['Three astronauts rode in the cone-shaped command module.', 'Only the command module came home; the rest was left in space.'],
    glow: '#ffd27a',
  }),
  fleet({
    designation: 'FLEET-LUNAR-MODULE', name: 'Lunar Module Model', objectType: 'metal model lander', rarity: 'rare', no: 3,
    year: '1969', finish: 'Bare steel', kit: 'MMS078',
    line: 'The lander that set two people on the Moon.',
    story: ['Eagle touched down on 20 July 1969.', 'Its base stayed behind as the launch pad for the trip home.'],
    glow: '#e9eef6',
  }),
  fleet({
    designation: 'FLEET-LUNAR-ROVER', name: 'Lunar Rover Model', objectType: 'metal model rover', rarity: 'rare', no: 4,
    year: '1971', finish: 'Bare steel', kit: 'MMS094',
    line: 'The electric car driven on the Moon, dish raised.',
    story: ['Apollo 15, 16 and 17 each took one, folded up on the lander.', 'All three are still parked where the crews left them.'],
    glow: '#e9eef6',
  }),
  fleet({
    designation: 'FLEET-VOYAGER', name: 'Voyager Model', objectType: 'metal model probe', rarity: 'epic', no: 5,
    year: '1977', finish: 'Bare steel', kit: 'MMS122',
    line: 'The probe that left the Solar System, with a golden record on its side.',
    story: ['The record holds sounds and pictures of Earth, for whoever finds it.', 'Voyager 1 crossed into interstellar space in 2012.'],
    glow: '#e9eef6',
  }),
  fleet({
    designation: 'FLEET-SHUTTLE', name: 'Space Shuttle Model', objectType: 'metal model shuttle', rarity: 'rare', no: 6,
    year: '1981', finish: 'Printed steel', kit: 'MMS211',
    line: 'The spaceplane that flew to orbit and landed on a runway.',
    story: ['It first flew on 12 April 1981, twenty years to the day after Gagarin.', 'Five orbiters flew 135 missions before the fleet retired in 2011.'],
    glow: '#e9eef6',
  }),
  fleet({
    designation: 'FLEET-HUBBLE', name: 'Hubble Model', objectType: 'metal model telescope', rarity: 'rare', no: 7,
    year: '1990', finish: 'Bare steel', kit: 'MMS093',
    line: 'The telescope above the air, with its door swung open.',
    story: ['It went up in 1990 with a 2.4 m mirror.', 'Astronauts flew out to repair and upgrade it five times.'],
    glow: '#b9cdf0',
  }),
  fleet({
    designation: 'FLEET-ISS', name: 'Space Station Model', objectType: 'metal model station', rarity: 'epic', no: 8,
    year: 'Since 1998', finish: 'Steel, bronze wings', kit: 'ICX140',
    line: 'The station, wings out, with its modules strung along the truss.',
    story: ['Its first piece went up in November 1998.', 'People have lived aboard without a break since November 2000.'],
    glow: '#c8b8ff',
  }),
  fleet({
    designation: 'FLEET-FALCON-9', name: 'Falcon 9 Model', objectType: 'metal model rocket', rarity: 'rare', no: 9,
    year: '2010', finish: 'Printed steel', kit: 'ME1051',
    line: 'The rocket that lands its own first stage and flies again.',
    story: ['Its first stage came back to land upright in December 2015.', 'Some boosters have now flown more than twenty times.'],
    glow: '#e9eef6',
  }),
  fleet({
    designation: 'FLEET-ROVER', name: 'Mars Rover Model', objectType: 'metal model rover', rarity: 'epic', no: 10,
    year: '2021', finish: 'Printed steel', kit: 'MMS465',
    line: 'A car-sized rover on six wheels, with a small helicopter beside it.',
    story: ['Perseverance landed in Jezero Crater on 18 February 2021.', 'Its helicopter, Ingenuity, made the first powered flight on another world.'],
    glow: '#ffb38a',
  }),
  fleet({
    designation: 'FLEET-ARTEMIS', name: 'Artemis Rocket Model', objectType: 'metal model rocket', rarity: 'rare', no: 11,
    year: '2022', finish: 'Printed steel', kit: 'PS2019',
    line: 'The new Moon rocket, orange core and white boosters, on its tower.',
    story: ['It first flew on 16 November 2022, sending Orion around the Moon.', 'It is the rocket meant to carry people back to the Moon.'],
    glow: '#ffb070',
  }),
  fleet({
    designation: 'FLEET-STARLINER', name: 'Starliner Model', objectType: 'metal model capsule', rarity: 'rare', no: 12,
    year: '2024', finish: 'Printed steel', kit: 'MMS173',
    line: 'A crew capsule built to ferry astronauts to the station.',
    story: ['It carried its first crew to the station in June 2024.', 'Its capsule lands under parachutes and airbags, on the ground.'],
    glow: '#b9cdf0',
  }),
  fleet({
    designation: 'FLEET-WEBB', name: 'James Webb Model', objectType: 'metal model telescope', rarity: 'legendary', no: 13,
    year: '2021', finish: 'Steel, gold mirror', kit: 'MMS497',
    line: 'Eighteen gold mirrors over a sunshield of five layers.',
    story: ['It launched on 25 December 2021 and works 1.5 million km from Earth.', 'Its 6.5 m mirror sees the heat of the first galaxies.'],
    glow: '#ffd27a',
  }),
];
