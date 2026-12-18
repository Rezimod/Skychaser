/**
 * The Genesis items added on 2026-12-19, after the Binoculars (Nos. 143–197),
 * so every card before them keeps its number: thirty-five more stones and
 * meteorites, a line of twelve die-cast planet models beside the Fleet, and
 * eight small pieces of space vintage. Every one is a real thing that fits in
 * a padded envelope or a small box, and every edition redeems for it.
 *
 * Market values (economics.ts, MARKET_VALUE_USD) are rounded from public
 * listings and dealer prices, December 2026, and need a sold-listings check
 * before launch.
 */

import { authorKept, type AuthoredCard, type Family } from '../build';
import type { Rarity } from '@/lib/rarity';

const ITEM = 'A real item, not a target: it ships to you in a box; the Live Telescope has nothing to point at.';

type Item = {
  designation: string;
  name: string;
  objectType: string;
  rarity: Rarity;
  catalogRef: string;
  stats: [[string, string], [string, string], [string, string]];
  line: string;
  story: [string, string];
  glow: string;
};

const item = (family: Family) => (i: Item): AuthoredCard =>
  authorKept(
    { designation: i.designation, name: i.name, objectType: i.objectType, rarity: i.rarity, catalogRef: i.catalogRef, blurb: i.line },
    ITEM,
    { family, physical: true, stats: i.stats, line: i.line, story: i.story, glow: i.glow },
  );

const stone = item('treasures');
const model = item('models');
const vintage = item('vintage');

export const NEW_STONE_CARDS: AuthoredCard[] = [
  // Common
  stone({
    designation: 'CAUCASUS-OBSIDIAN', name: 'Caucasus Obsidian', objectType: 'volcanic glass', rarity: 'common',
    catalogRef: 'Javakheti, Georgia',
    stats: [['TYPE', 'Volcanic glass'], ['FROM', 'Javakheti'], ['HARDNESS', '5.5 Mohs']],
    line: 'Lava that cooled too fast to grow a single crystal.',
    story: ['Stone Age toolmakers in the Caucasus prized it for its edge.', 'A fresh flake is sharper than a steel blade.'],
    glow: '#8a8f99',
  }),
  stone({
    designation: 'HEMATITE', name: 'Hematite Mars Iron', objectType: 'iron oxide', rarity: 'common',
    catalogRef: 'Fe₂O₃',
    stats: [['MINERAL', 'Hematite'], ['IRON', '~70%'], ['ON MARS', 'Yes']],
    line: 'The iron oxide that paints Mars red.',
    story: ['The rover Opportunity found tiny hematite spheres on Mars.', 'On Earth they form in water, so they hinted Mars was once wet.'],
    glow: '#b5524a',
  }),
  stone({
    designation: 'BLACK-TOURMALINE', name: 'Black Tourmaline', objectType: 'schorl crystal', rarity: 'common',
    catalogRef: 'Schorl',
    stats: [['MINERAL', 'Tourmaline'], ['HARDNESS', '7–7.5 Mohs'], ['CRYSTAL', 'Striated']],
    line: 'A black crystal that holds a charge when warmed.',
    story: ['Heat it and one end turns positive, the other negative.', 'Dutch traders used it to pull ash out of their pipes.'],
    glow: '#6c6f78',
  }),
  stone({
    designation: 'CARNELIAN', name: 'Carnelian', objectType: 'red chalcedony', rarity: 'common',
    catalogRef: 'Chalcedony, SiO₂',
    stats: [['MINERAL', 'Chalcedony'], ['COLOUR', 'Iron oxide'], ['HARDNESS', '7 Mohs']],
    line: 'Quartz the colour of a sunset, warmed by a trace of iron.',
    story: ['Seal rings were cut from it, since hot wax will not stick to it.', 'It has been carved into beads for nine thousand years.'],
    glow: '#e2683a',
  }),
  stone({
    designation: 'LAPIS-NIGHT-SKY', name: 'Lapis Night Sky', objectType: 'lapis lazuli', rarity: 'common',
    catalogRef: 'Badakhshan, Afghanistan',
    stats: [['ROCK', 'Lapis lazuli'], ['STARS', 'Pyrite flecks'], ['MINED', '6,000+ yr']],
    line: 'Deep blue stone with flecks of gold, like a clear night.',
    story: ['Ground to powder, it was the painters’ ultramarine.', 'It cost more than gold in the age of Vermeer.'],
    glow: '#2c4fb8',
  }),
  stone({
    designation: 'PYRITE-CUBE', name: 'Pyrite Cube', objectType: 'iron sulphide', rarity: 'common',
    catalogRef: 'Navajún, Spain',
    stats: [['MINERAL', 'Pyrite'], ['NAME', 'Fool’s gold'], ['CRYSTAL', 'Natural cube']],
    line: 'A cube no one cut: it grew this way.',
    story: ['Struck with steel, it throws sparks, hence its Greek name, fire.', 'Its perfect cubes grow in clay, atom by atom.'],
    glow: '#d6b85a',
  }),
  stone({
    designation: 'RHODONITE', name: 'Rhodonite', objectType: 'manganese silicate', rarity: 'common',
    catalogRef: 'MnSiO₃',
    stats: [['MINERAL', 'Rhodonite'], ['VEINS', 'Manganese oxide'], ['HARDNESS', '6 Mohs']],
    line: 'Rose-pink stone, laced with black veins.',
    story: ['Its name comes from the Greek for rose.', 'The Russian tsars lined rooms and sarcophagi with it.'],
    glow: '#d0727e',
  }),
  stone({
    designation: 'ROSE-QUARTZ', name: 'Rose Quartz', objectType: 'pink quartz', rarity: 'common',
    catalogRef: 'Quartz, SiO₂',
    stats: [['MINERAL', 'Quartz'], ['COLOUR', 'Fibres of dumortierite'], ['HARDNESS', '7 Mohs']],
    line: 'Quartz turned pink by fibres finer than a hair.',
    story: ['The colour comes from microscopic fibres inside the crystal.', 'Polished, some pieces show a six-rayed star.'],
    glow: '#f0b3bd',
  }),
  stone({
    designation: 'STARDUST-VIAL', name: 'Stardust Vial', objectType: 'meteorite grains', rarity: 'common',
    catalogRef: 'NWA chondrite grains',
    stats: [['CONTENTS', 'Meteorite grains'], ['AGE', '4.56 Gyr'], ['VIAL', 'Glass, sealed']],
    line: 'A sealed glass vial of real meteorite grains.',
    story: ['Each grain fell to Earth from the asteroid belt.', 'They are older than every rock on our planet.'],
    glow: '#c9b38a',
  }),
  stone({
    designation: 'TIGERS-EYE', name: 'Tiger’s Eye', objectType: 'chatoyant quartz', rarity: 'common',
    catalogRef: 'Northern Cape, South Africa',
    stats: [['MINERAL', 'Quartz'], ['SHEEN', 'Chatoyant'], ['HARDNESS', '7 Mohs']],
    line: 'A band of light slides across it as you turn it.',
    story: ['Quartz replaced fibres of another mineral, keeping their shape.', 'The fibres catch the light like a cat’s eye.'],
    glow: '#c08a3a',
  }),
  stone({
    designation: 'FLUORITE', name: 'Fluorite Octahedron', objectType: 'fluorite crystal', rarity: 'common',
    catalogRef: 'CaF₂',
    stats: [['MINERAL', 'Fluorite'], ['SHAPE', 'Octahedron'], ['GLOWS', 'Under UV']],
    line: 'The stone that gave its name to fluorescence.',
    story: ['Under ultraviolet light it glows blue.', 'Its clearest crystals once made lenses for telescopes.'],
    glow: '#9b7fd8',
  }),
  stone({
    designation: 'GARNET', name: 'Garnet Crystal', objectType: 'almandine garnet', rarity: 'common',
    catalogRef: 'Almandine',
    stats: [['MINERAL', 'Garnet'], ['HARDNESS', '7.5 Mohs'], ['CRYSTAL', '12 faces']],
    line: 'A deep red crystal that grows with twelve faces.',
    story: ['Its name comes from the pomegranate, for its seed-red colour.', 'Grit of crushed garnet cuts steel with water jets.'],
    glow: '#8f2233',
  }),
  stone({
    designation: 'LABRADORITE', name: 'Labradorite Aurora', objectType: 'feldspar', rarity: 'common',
    catalogRef: 'Labrador, Canada',
    stats: [['MINERAL', 'Feldspar'], ['FLASH', 'Labradorescence'], ['HARDNESS', '6 Mohs']],
    line: 'Grey stone that flashes blue and green, like an aurora.',
    story: ['Thin layers inside it split light the way a soap bubble does.', 'An Inuit story says the northern lights were trapped in it.'],
    glow: '#3e8fa8',
  }),
  stone({
    designation: 'MALACHITE', name: 'Malachite', objectType: 'copper carbonate', rarity: 'common',
    catalogRef: 'Katanga, Congo',
    stats: [['MINERAL', 'Malachite'], ['METAL', 'Copper'], ['BANDS', 'Grown in layers']],
    line: 'Green bands of copper, grown ring by ring.',
    story: ['It was ground into green eye paint in ancient Egypt.', 'Each band is a new layer, laid down in water.'],
    glow: '#1f9a6a',
  }),
  stone({
    designation: 'TEKTITE', name: 'Tektite Drop', objectType: 'impact glass', rarity: 'common',
    catalogRef: 'Indochinite, ~790,000 yr',
    stats: [['TYPE', 'Impact glass'], ['AGE', '~790,000 yr'], ['FIELD', 'Southeast Asia']],
    line: 'Rock melted by an asteroid strike and flung into the sky.',
    story: ['The impact threw molten rock above the atmosphere.', 'It cooled as it fell, into drops and dumbbells of black glass.'],
    glow: '#55504a',
  }),
  stone({
    designation: 'CAMPO-SHARD', name: 'Campo del Cielo Shard', objectType: 'iron meteorite', rarity: 'common',
    catalogRef: 'Chaco, Argentina',
    stats: [['TYPE', 'Iron, IAB'], ['FELL', '4,000+ yr ago'], ['SPECIMEN', '~5 g']],
    line: 'A small shard of the iron that fell on the Field of the Sky.',
    story: ['The strewn field is named for the sky the iron came from.', 'Pull a magnet across the card’s box and you’ll feel it.'],
    glow: '#9aa1a8',
  }),
  stone({
    designation: 'SAHARA-CHONDRITE', name: 'Sahara Chondrite', objectType: 'stony meteorite', rarity: 'common',
    catalogRef: 'NWA, unclassified',
    stats: [['TYPE', 'Ordinary chondrite'], ['FOUND', 'Sahara'], ['SPECIMEN', '~3 g']],
    line: 'A stone from the asteroid belt, found on desert sand.',
    story: ['Its round grains, chondrules, melted before the planets formed.', 'The Sahara keeps meteorites dry and easy to see.'],
    glow: '#8c6b4c',
  }),
  // Rare
  stone({
    designation: 'BLUE-TOPAZ', name: 'Blue Topaz', objectType: 'faceted topaz', rarity: 'rare',
    catalogRef: 'Al₂SiO₄(F,OH)₂',
    stats: [['MINERAL', 'Topaz'], ['HARDNESS', '8 Mohs'], ['CUT', 'Faceted']],
    line: 'A clear blue gem, as hard as anything but corundum and diamond.',
    story: ['Topaz sits at 8 on the scale of hardness.', 'Its sky-blue is brought out by gentle heat and light.'],
    glow: '#4fb2e8',
  }),
  stone({
    designation: 'ALETAI', name: 'Aletai Iron', objectType: 'iron meteorite', rarity: 'rare',
    catalogRef: 'Xinjiang, China, 1898',
    stats: [['TYPE', 'Iron, IIIE-an'], ['FOUND', '1898'], ['SPECIMEN', '~10 g']],
    line: 'Iron from a strewn field that runs over 400 km.',
    story: ['Its main mass weighs about 28 tonnes.', 'Herders found the first pieces in the Altai foothills.'],
    glow: '#a3a7ad',
  }),
  stone({
    designation: 'BLACK-STAR-DIOPSIDE', name: 'Black Star Diopside', objectType: 'star diopside', rarity: 'rare',
    catalogRef: 'Tamil Nadu, India',
    stats: [['MINERAL', 'Diopside'], ['STAR', 'Four rays'], ['CUT', 'Cabochon']],
    line: 'A black gem with a four-rayed star that moves with the light.',
    story: ['Needles of magnetite inside it reflect light into a cross.', 'The star slides across the dome as you tilt it.'],
    glow: '#3b3d42',
  }),
  stone({
    designation: 'CHELYABINSK', name: 'Chelyabinsk Fragment', objectType: 'stony meteorite', rarity: 'rare',
    catalogRef: 'Fell 15 Feb 2013',
    stats: [['TYPE', 'LL5 chondrite'], ['FELL', '15 Feb 2013'], ['SPECIMEN', '~3 g']],
    line: 'From the fireball that lit up a Russian city at sunrise.',
    story: ['It entered at about 19 km a second and burst in the air.', 'Dashcams across the city filmed it falling.'],
    glow: '#4a4744',
  }),
  stone({
    designation: 'ETHIOPIAN-OPAL', name: 'Ethiopian Opal', objectType: 'precious opal', rarity: 'rare',
    catalogRef: 'Wollo, Ethiopia',
    stats: [['MINERAL', 'Opal'], ['FIRE', 'Play of colour'], ['WATER', '~6–10%']],
    line: 'A stone full of colour that shifts like a nebula.',
    story: ['Tiny spheres of silica inside it split light into colours.', 'Opal has also been found on Mars by orbiting spacecraft.'],
    glow: '#f3c37a',
  }),
  stone({
    designation: 'PERIDOT', name: 'Peridot', objectType: 'gem olivine', rarity: 'rare',
    catalogRef: 'Olivine, (Mg,Fe)₂SiO₄',
    stats: [['MINERAL', 'Olivine'], ['IN SPACE', 'Pallasites, comets'], ['CUT', 'Faceted']],
    line: 'The green gem that also falls from space inside pallasites.',
    story: ['Olivine crystals sit in the iron of pallasite meteorites.', 'NASA’s Stardust probe found it in a comet’s dust.'],
    glow: '#9cc23a',
  }),
  stone({
    designation: 'AGOUDAL', name: 'Agoudal Iron', objectType: 'iron meteorite', rarity: 'rare',
    catalogRef: 'High Atlas, Morocco',
    stats: [['TYPE', 'Iron, IIAB'], ['FOUND', '2000'], ['SPECIMEN', '~12 g']],
    line: 'Iron from a small crater in the Atlas mountains.',
    story: ['Shepherds found the first pieces in the High Atlas.', 'The impact shattered and folded the rock around it.'],
    glow: '#9fa4aa',
  }),
  stone({
    designation: 'LIBYAN-GLASS', name: 'Libyan Desert Glass', objectType: 'impact glass', rarity: 'rare',
    catalogRef: 'Great Sand Sea, Egypt',
    stats: [['TYPE', 'Impact glass'], ['AGE', '~29 Myr'], ['SILICA', '~98%']],
    line: 'Yellow glass melted from the desert by a blast from space.',
    story: ['It formed in heat above 1,700 °C, 29 million years ago.', 'A carved piece sits in Tutankhamun’s scarab pectoral.'],
    glow: '#e9d27a',
  }),
  stone({
    designation: 'TANZANITE', name: 'Tanzanite', objectType: 'blue zoisite', rarity: 'rare',
    catalogRef: 'Merelani Hills, Tanzania',
    stats: [['MINERAL', 'Zoisite'], ['SOURCE', 'One hill range'], ['CUT', 'Faceted']],
    line: 'A violet-blue gem found in only one place on Earth.',
    story: ['All of it comes from a few square kilometres near Kilimanjaro.', 'Turn it and it shifts from blue to violet.'],
    glow: '#5a55d6',
  }),
  stone({
    designation: 'DARWIN-GLASS', name: 'Darwin Glass', objectType: 'impact glass', rarity: 'rare',
    catalogRef: 'Tasmania, ~816,000 yr',
    stats: [['TYPE', 'Impact glass'], ['AGE', '~816,000 yr'], ['CRATER', 'Darwin, 1.2 km']],
    line: 'Green glass from a crater hidden in the Tasmanian rainforest.',
    story: ['An impact melted the ground and sprayed it across the hills.', 'Aboriginal Tasmanians made tools from it.'],
    glow: '#6f9a54',
  }),
  stone({
    designation: 'SIKHOTE-SHRAPNEL', name: 'Sikhote-Alin Shrapnel', objectType: 'iron meteorite', rarity: 'rare',
    catalogRef: 'Fell 12 Feb 1947',
    stats: [['TYPE', 'Iron, IIAB'], ['FELL', '12 Feb 1947'], ['SPECIMEN', '~15 g']],
    line: 'A jagged piece of iron torn apart as it fell over Siberia.',
    story: ['About 70 tonnes of iron fell in broad daylight.', 'The blast in the air tore it into twisted shrapnel.'],
    glow: '#8e9196',
  }),
  stone({
    designation: 'CHONDRITE-SLICE', name: 'Chondrite Window Slice', objectType: 'polished meteorite slice', rarity: 'rare',
    catalogRef: 'NWA ordinary chondrite',
    stats: [['TYPE', 'Chondrite slice'], ['FACE', 'Cut and polished'], ['SPECIMEN', '~10 g']],
    line: 'A polished window into rock older than the planets.',
    story: ['The cut shows round chondrules and bright flecks of metal.', 'Each chondrule was a molten drop in the early Solar System.'],
    glow: '#9d8a72',
  }),
  // Epic
  stone({
    designation: 'AQUAMARINE', name: 'Aquamarine', objectType: 'blue beryl', rarity: 'epic',
    catalogRef: 'Beryl, Be₃Al₂Si₆O₁₈',
    stats: [['MINERAL', 'Beryl'], ['HARDNESS', '7.5–8 Mohs'], ['CRYSTAL', 'Six-sided']],
    line: 'Emerald’s sister, the colour of shallow sea.',
    story: ['Its name is Latin for seawater.', 'The same mineral as emerald, coloured by iron instead of chromium.'],
    glow: '#7fd0e6',
  }),
  stone({
    designation: 'NWA-EUCRITE', name: 'NWA Eucrite (Vesta)', objectType: 'achondrite meteorite', rarity: 'epic',
    catalogRef: 'From the asteroid Vesta',
    stats: [['TYPE', 'Eucrite'], ['PARENT', '4 Vesta'], ['SPECIMEN', '~10 g']],
    line: 'A piece of the asteroid Vesta, knocked off by an ancient impact.',
    story: ['NASA’s Dawn probe orbited Vesta and matched its rock.', 'It is lava from a small world that melted and cooled.'],
    glow: '#b5a68e',
  }),
  stone({
    designation: 'SEYMCHAN', name: 'Seymchan Pallasite Slice', objectType: 'pallasite meteorite', rarity: 'epic',
    catalogRef: 'Magadan, Russia, 1967',
    stats: [['TYPE', 'Pallasite'], ['FOUND', '1967'], ['SPECIMEN', '~8 g slice']],
    line: 'Olivine gems set in iron, cut thin so the light comes through.',
    story: ['Pallasites come from where an asteroid’s core met its mantle.', 'Held to the light, the crystals glow like stained glass.'],
    glow: '#d0a034',
  }),
  // Legendary
  stone({
    designation: 'SIKHOTE-INDIVIDUAL', name: 'Sikhote-Alin Individual', objectType: 'iron meteorite', rarity: 'legendary',
    catalogRef: 'Fell 12 Feb 1947',
    stats: [['TYPE', 'Iron, IIAB'], ['SHAPE', 'Thumbprinted'], ['SPECIMEN', '~40 g']],
    line: 'A whole piece, its surface pressed with thumbprints by the air.',
    story: ['The thumbprints, regmaglypts, were melted in by its fall.', 'Complete pieces like this flew alone, not as shrapnel.'],
    glow: '#7c8086',
  }),
  stone({
    designation: 'MARTIAN-METEORITE', name: 'Martian Meteorite', objectType: 'shergottite', rarity: 'legendary',
    catalogRef: 'NWA shergottite',
    stats: [['TYPE', 'Shergottite'], ['ORIGIN', 'Mars'], ['SPECIMEN', '~1 g']],
    line: 'Rock blasted off Mars, matched to it by the air trapped inside.',
    story: ['Gas in its glass matches the air measured by Viking on Mars.', 'Fewer than four hundred Martian meteorites are known.'],
    glow: '#a5553c',
  }),
  stone({
    designation: 'BRENHAM', name: 'Brenham Pallasite Slice', objectType: 'pallasite meteorite', rarity: 'legendary',
    catalogRef: 'Kansas, USA, 1882',
    stats: [['TYPE', 'Pallasite'], ['FOUND', '1882'], ['SPECIMEN', '~20 g slice']],
    line: 'A slice of the Kansas pallasite, olivine in a lattice of iron.',
    story: ['A farmer’s wife gathered the pieces from her fields.', 'Its crater was found later, under the Kansas prairie.'],
    glow: '#c99a3e',
  }),
];

export const MODEL_CARDS: AuthoredCard[] = [
  model({
    designation: 'MODEL-MERCURY', name: 'Mercury Model', objectType: 'die-cast planet', rarity: 'rare',
    catalogRef: 'Planet line No. 1',
    stats: [['PLANET', 'Mercury'], ['SIZE', '4 cm on a stand'], ['REDEEMS FOR', 'Metal model']],
    line: 'The smallest planet, cast in metal, cratered like the Moon.',
    story: ['A year on Mercury lasts 88 Earth days.', 'Its days burn at 430 °C and its nights fall to −180 °C.'],
    glow: '#a8a29a',
  }),
  model({
    designation: 'MODEL-VENUS', name: 'Venus Model', objectType: 'die-cast planet', rarity: 'rare',
    catalogRef: 'Planet line No. 2',
    stats: [['PLANET', 'Venus'], ['SIZE', '4 cm on a stand'], ['REDEEMS FOR', 'Metal model']],
    line: 'Earth’s twin in size, wrapped in yellow cloud.',
    story: ['Its thick air keeps the ground hotter than Mercury’s.', 'It turns backwards, so the Sun rises in the west.'],
    glow: '#e6c88a',
  }),
  model({
    designation: 'MODEL-EARTH', name: 'Earth Model', objectType: 'die-cast planet', rarity: 'rare',
    catalogRef: 'Planet line No. 3',
    stats: [['PLANET', 'Earth'], ['SIZE', '4.5 cm on a stand'], ['REDEEMS FOR', 'Metal model']],
    line: 'Home, in enamel blue and white on a metal stand.',
    story: ['Seen from the Moon, it is four times wider than the Moon from here.', 'The only world we know with oceans on its surface.'],
    glow: '#4f8fd8',
  }),
  model({
    designation: 'MODEL-MOON', name: 'Moon Model', objectType: 'die-cast moon', rarity: 'rare',
    catalogRef: 'Planet line No. 4',
    stats: [['WORLD', 'The Moon'], ['SIZE', '4 cm on a stand'], ['REDEEMS FOR', 'Metal model']],
    line: 'Every sea and crater of the near side, cast in metal.',
    story: ['It always shows us the same face.', 'Twelve people have walked on it.'],
    glow: '#c9c6bf',
  }),
  model({
    designation: 'MODEL-MARS', name: 'Mars Model', objectType: 'die-cast planet', rarity: 'rare',
    catalogRef: 'Planet line No. 5',
    stats: [['PLANET', 'Mars'], ['SIZE', '4 cm on a stand'], ['REDEEMS FOR', 'Metal model']],
    line: 'The red planet, with Valles Marineris cut across it.',
    story: ['Its canyon would stretch across the United States.', 'Its red is rust: iron oxide in the dust.'],
    glow: '#c4623d',
  }),
  model({
    designation: 'MODEL-URANUS', name: 'Uranus Model', objectType: 'die-cast planet', rarity: 'rare',
    catalogRef: 'Planet line No. 7',
    stats: [['PLANET', 'Uranus'], ['SIZE', '4 cm on a stand'], ['REDEEMS FOR', 'Metal model']],
    line: 'The planet that rolls around the Sun on its side.',
    story: ['Its axis is tipped over by 98 degrees.', 'Each pole gets 42 years of sunlight, then 42 of night.'],
    glow: '#9fd8dc',
  }),
  model({
    designation: 'MODEL-NEPTUNE', name: 'Neptune Model', objectType: 'die-cast planet', rarity: 'rare',
    catalogRef: 'Planet line No. 8',
    stats: [['PLANET', 'Neptune'], ['SIZE', '4 cm on a stand'], ['REDEEMS FOR', 'Metal model']],
    line: 'The windiest world, found by mathematics before a telescope.',
    story: ['Its winds reach 2,000 km an hour.', 'It was predicted from Uranus’s wobble and found in 1846.'],
    glow: '#3f6fd8',
  }),
  model({
    designation: 'MODEL-PLUTO', name: 'Pluto Model', objectType: 'die-cast dwarf planet', rarity: 'rare',
    catalogRef: 'Planet line No. 9',
    stats: [['WORLD', 'Pluto'], ['SIZE', '3.5 cm on a stand'], ['REDEEMS FOR', 'Metal model']],
    line: 'The little world with a heart of nitrogen ice.',
    story: ['New Horizons flew past it in July 2015.', 'Its bright heart is a plain of frozen nitrogen.'],
    glow: '#d9b8a0',
  }),
  model({
    designation: 'MODEL-JUPITER', name: 'Jupiter Model', objectType: 'die-cast planet', rarity: 'epic',
    catalogRef: 'Planet line No. 6',
    stats: [['PLANET', 'Jupiter'], ['SIZE', '6 cm on a stand'], ['REDEEMS FOR', 'Metal model']],
    line: 'The giant, banded in enamel, with its Great Red Spot.',
    story: ['The Red Spot is a storm wider than the Earth.', 'More than a thousand Earths would fit inside it.'],
    glow: '#d8a870',
  }),
  model({
    designation: 'MODEL-SATURN', name: 'Saturn with Ring Model', objectType: 'die-cast planet', rarity: 'epic',
    catalogRef: 'Planet line, ringed',
    stats: [['PLANET', 'Saturn'], ['RING', 'Separate, tilted'], ['REDEEMS FOR', 'Metal model']],
    line: 'Saturn with a ring cast on its own and set at the real tilt.',
    story: ['Its rings are hundreds of thousands of km wide, and about ten metres thick.', 'It is the only planet light enough to float.'],
    glow: '#e0c48a',
  }),
  model({
    designation: 'MODEL-MOON-BASE', name: 'Moon with Apollo Base Model', objectType: 'die-cast moon', rarity: 'epic',
    catalogRef: 'Planet line, special',
    stats: [['WORLD', 'The Moon'], ['WITH', 'Lander + flag'], ['REDEEMS FOR', 'Metal model']],
    line: 'The Moon with a tiny lander on the Sea of Tranquillity.',
    story: ['Apollo 11 landed there on 20 July 1969.', 'The lander’s base is still standing where it touched down.'],
    glow: '#d8d3c8',
  }),
  model({
    designation: 'MODEL-ORRERY', name: 'Solar System Orrery', objectType: 'die-cast orrery', rarity: 'legendary',
    catalogRef: 'Planet line, numbered',
    stats: [['WORLDS', 'Sun + 8 planets'], ['ARMS', 'Turn by hand'], ['REDEEMS FOR', 'Metal model']],
    line: 'The whole Solar System on brass arms you turn by hand.',
    story: ['Orreries were the planetariums of the 18th century.', 'Each arm carries a planet in its order from the Sun.'],
    glow: '#e3b45a',
  }),
];

export const VINTAGE_CARDS: AuthoredCard[] = [
  vintage({
    designation: 'VINTAGE-GAGARIN-BADGE', name: 'Gagarin Badge', objectType: 'Soviet enamel pin', rarity: 'common',
    catalogRef: 'USSR, 1960s–80s',
    stats: [['MADE', 'USSR'], ['FOR', '12 Apr 1961'], ['FINISH', 'Enamel']],
    line: 'A Soviet pin for the first person in space.',
    story: ['Yuri Gagarin orbited the Earth once, in 108 minutes.', 'Millions of these pins were made for his anniversaries.'],
    glow: '#c43b30',
  }),
  vintage({
    designation: 'VINTAGE-TOURIST-COMPASS', name: 'Tourist Wrist Compass', objectType: 'Soviet wrist compass', rarity: 'common',
    catalogRef: 'USSR',
    stats: [['MADE', 'USSR'], ['WEAR', 'On the wrist'], ['NEEDLE', 'Luminous']],
    line: 'A Soviet hiker’s compass, worn like a watch.',
    story: ['Its needle points to magnetic north, a little off true north.', 'Hikers set the bezel to hold a bearing through the woods.'],
    glow: '#b9a06a',
  }),
  vintage({
    designation: 'VINTAGE-TOURIST-2', name: 'Tourist-2 Folding Compass', objectType: 'Soviet folding compass', rarity: 'rare',
    catalogRef: 'USSR',
    stats: [['MADE', 'USSR'], ['SIGHT', 'Folding lid'], ['NEEDLE', 'Damped']],
    line: 'A folding compass with a sight in the lid, for taking bearings.',
    story: ['You sight a landmark through the lid and read its bearing.', 'Soviet orienteering clubs used them by the thousand.'],
    glow: '#8f9a6a',
  }),
  vintage({
    designation: 'VINTAGE-BRASS-MONOCULAR', name: 'Brass Pocket Monocular', objectType: 'brass monocular', rarity: 'rare',
    catalogRef: 'Pocket spyglass',
    stats: [['BODY', 'Brass'], ['DRAWS', 'Sliding tube'], ['SIZE', 'Pocket']],
    line: 'A little brass spyglass that slides open in your hand.',
    story: ['Sailors carried spyglasses like it for centuries.', 'Point it at the Moon and the big craters come out.'],
    glow: '#d4a54a',
  }),
  vintage({
    designation: 'VINTAGE-ADRIANOV', name: 'Adrianov Compass', objectType: 'Soviet military compass', rarity: 'rare',
    catalogRef: 'USSR, after 1907 design',
    stats: [['DESIGN', '1907'], ['BODY', 'Metal'], ['DIAL', 'Luminous']],
    line: 'The Russian army compass, made for a century to the same design.',
    story: ['Vladimir Adrianov designed it in 1907.', 'Its glowing dial let soldiers march by night.'],
    glow: '#7f8a66',
  }),
  vintage({
    designation: 'VINTAGE-SOKOL', name: 'Sokol Liquid Compass', objectType: 'Soviet liquid compass', rarity: 'epic',
    catalogRef: 'USSR',
    stats: [['MADE', 'USSR'], ['CAPSULE', 'Liquid-filled'], ['CARD', 'Floating dial']],
    line: 'A liquid-filled compass whose dial floats steady.',
    story: ['The liquid damps the dial so it settles fast.', 'Liquid compasses guided ships and aircraft before radio.'],
    glow: '#b88b46',
  }),
  vintage({
    designation: 'VINTAGE-KOMZ-MONOCULAR', name: 'KOMZ 8x30 Monocular', objectType: 'Soviet monocular', rarity: 'epic',
    catalogRef: 'Kazan Optical-Mechanical Plant',
    stats: [['MADE', 'Kazan, USSR'], ['POWER', '8x30'], ['GLASS', 'Coated optics']],
    line: 'Soviet optics from the Kazan works, eight times closer.',
    story: ['The Kazan plant made optics for the Soviet army and navy.', 'Eight times is enough to see Jupiter’s moons as dots.'],
    glow: '#6f7a74',
  }),
  vintage({
    designation: 'VINTAGE-KI-13', name: 'KI-13 Aircraft Compass', objectType: 'Soviet cockpit compass', rarity: 'legendary',
    catalogRef: 'USSR aviation',
    stats: [['FROM', 'Soviet aircraft'], ['TYPE', 'Liquid'], ['MOUNT', 'Cockpit panel']],
    line: 'A compass from a Soviet cockpit, the dial afloat in liquid.',
    story: ['The KI-13 flew in MiGs, helicopters and airliners.', 'Pilots kept it as a backup when everything electric failed.'],
    glow: '#c9b27a',
  }),
];
