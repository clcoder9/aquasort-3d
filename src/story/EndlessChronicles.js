// Deterministic Seeded Procedural Chapter Generator for Endless Story Play
// Activates seamlessly for any chapter number without an authored chapter file.

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick(list, rng) {
  return list[Math.floor(rng() * list.length)];
}

const ROOM_ROTATION = [
  {
    backgroundId: 'kitchen',
    prefixes: ['Sunlit', 'Copper', 'Honeyed', 'Morning', 'Gilded', 'Warm-Marble'],
    places: ['Bakehouse', 'Tea Pantry', 'Spicery', 'Alabaster Counter', 'Breakfast Alcove', 'Cellar Kitchen']
  },
  {
    backgroundId: 'greenhouse',
    prefixes: ['Misty', 'Fern-Lit', 'Emerald', 'Starlit', 'Dewy', 'Glass-Domed'],
    places: ['Conservatory', 'Orchid Loft', 'Herbarium', 'Moss Gallery', 'Fern Pavilion', 'Seed Vault']
  },
  {
    backgroundId: 'zen',
    prefixes: ['Quiet', 'Bamboo', 'Rain-Washed', 'Cedar', 'Lantern', 'Moonlit'],
    places: ['Courtyard', 'Tea Bridge', 'Spring Basin', 'Stone Veranda', 'Pine Garden', 'Reflection Pool']
  }
];

const LOCATION_TAILS = [
  'Upper Terrace',
  'North Wing',
  'Hidden Gallery',
  'Lantern Passage',
  'East Annex',
  'Secret Loft'
];

const ELIXIR_ADJECTIVES = [
  'Amber', 'Silver', 'Botanical', 'Velvet', 'Dewdrop', 'Saffron',
  'Lantern', 'Bramble', 'Cedar', 'Porcelain', 'Indigo', 'Clover',
  'Cloud', 'Copper', 'Jasmine', 'Mosslight', 'Sunbeam', 'Pearl',
  'Juniper', 'Rainwater', 'Apricot', 'Hinoki', 'Spiced', 'Luminous'
];

const ELIXIR_NOUNS = [
  'Infusion', 'Distillate', 'Tincture', 'Cordial', 'Nectar', 'Draught',
  'Mist', 'Essence', 'Wash', 'Serum', 'Steep', 'Elixir',
  'Clarifier', 'Resin', 'Dew', 'Tonic'
];

const DISCOVERY_OBJECTS = [
  'a folded brass label',
  'a pressed botanical card',
  'a tiny wax-sealed postcard',
  'an inked margin note',
  'a copper bookmark',
  'a frosted glass token',
  'a silk-tied parcel tag',
  'a silver compass sketch',
  'a painted porcelain tile',
  'a stamped travel ticket'
];

const CLUES = [
  'points toward an unnumbered cabinet along the far wall.',
  'names a rare pigment your mentor traded across the coast.',
  'reveals three quiet chimes scored along the window sill.',
  'carries the faint scent of rain, bergamot, and cedar ink.',
  'matches the curved fern watermark on your earliest ledger page.',
  'sketches a doorway hidden just behind the tall reflection shelf.',
  'warns that patience reveals the brightest layer beneath.',
  'traces a lantern route to the next atelier in the valley.',
  'marks the exact hour when sunlight turns the glass gold.',
  'whispers the opening line of a recipe thought long lost.'
];

const SENSORY_OPENERS = [
  'As the final color aligns,',
  'A gentle ring hums through the glass, and',
  'When the shimmer settles,',
  'Warm vapor lifts from the vial, revealing how',
  'In the sudden quiet after the pour,',
  'Sunlight catches the fresh meniscus, showing that',
  'The cork clicks home cleanly, and',
  'Clear reflections pool across the shelf as'
];

const TEASER_HOOKS = [
  'A faint glow flickers beneath the next dusty bottle.',
  'The air cools slightly—another hidden note is waiting to surface.',
  'A soft metallic chime answers from the far corner of the room.',
  'Something sealed inside the shelf shifts as the next layer awaits.',
  'Ink seems to stir across the blank margin of the ledger.',
  'A gentle draft carries a new scent from the adjoining alcove.',
  'Two reflections line up for just a breath before fading.',
  'One more clean sort should loosen the next hidden clasp.'
];

const KEEPSAKE_POOL = [
  { icon: '🪶', name: 'Gilded Quill Pin', description: 'A feather-light clasp tipped in dried amber ink from a forgotten ledger.' },
  { icon: '🐚', name: 'Pearl Sound Shell', description: 'A miniature spiral shell that echoes the gentle clink of distant flasks.' },
  { icon: '🌿', name: 'Pressed Silver Fern', description: 'A delicate frond preserved between two beveled panes of clear glass.' },
  { icon: '🕯️', name: 'Honeywax Seal Stamp', description: 'A pocket brass stamp etched with a tiny crescent pouring into a cup.' },
  { icon: '🔖', name: 'Indigo Silk Ribbon', description: 'A woven page-marker dipped in deep rain-blue dye that never fades.' },
  { icon: '🧿', name: 'Verdigris Glass Bead', description: 'A cool sea-green bead warmed by every room it travels through.' },
  { icon: '🍁', name: 'Lacquer Maple Charm', description: 'A polished wooden charm carrying the scent of sunlit cedar shelves.' },
  { icon: '🔔', name: 'Pocket Tea Bell', description: 'A thimble-sized brass bell that chimes whenever a new chapter opens.' }
];

export const EndlessChronicles = {
  generateChapter(chapterNumber) {
    const chNum = Math.max(1, Math.floor(chapterNumber));
    const rng = mulberry32(chNum * 2654435761 + 4099);

    const room = ROOM_ROTATION[(chNum - 1) % ROOM_ROTATION.length];
    const title = `The ${pick(room.prefixes, rng)} ${pick(room.places, rng)}`;
    const location = `Chronicle ${chNum} • ${pick(LOCATION_TAILS, rng)}`;
    const keepsakeTemplate = KEEPSAKE_POOL[Math.floor(rng() * KEEPSAKE_POOL.length)];
    const keepsake = {
      icon: keepsakeTemplate.icon,
      name: `${keepsakeTemplate.name}`,
      description: `Found in ${title} (Chapter ${chNum}). ${keepsakeTemplate.description}`
    };

    const summary =
      `Following the Jade Compass Seal, your journal opens to ${title}. Ten more harmonious brews uncover a fresh trail of mentor notes and quiet curiosities.`;

    const usedElixirs = new Set();
    const entries = [];

    for (let step = 1; step <= 10; step++) {
      let elixir = '';
      for (let attempt = 0; attempt < 20; attempt++) {
        const candidate = `${pick(ELIXIR_ADJECTIVES, rng)} ${pick(ELIXIR_NOUNS, rng)}`;
        if (!usedElixirs.has(candidate)) {
          elixir = candidate;
          usedElixirs.add(candidate);
          break;
        }
      }
      if (!elixir) elixir = `${pick(ELIXIR_ADJECTIVES, rng)} Blend #${step}`;

      const opener = pick(SENSORY_OPENERS, rng);
      const artifact = pick(DISCOVERY_OBJECTS, rng);
      const clue = pick(CLUES, rng);

      let entry;
      let nextTeaser;
      if (step === 1) {
        entry = `${opener} the doors of ${title} seem to recognize your touch. Resting beside the shelf is ${artifact} that ${clue}`;
        nextTeaser = pick(TEASER_HOOKS, rng);
      } else if (step === 10) {
        entry = `${opener} the final seal yields ${keepsake.name}. Tucked beneath ${artifact} lies a crisp new coordinate—the Wandering Ledger already hums with the promise of Chapter ${chNum + 1}.`;
        nextTeaser = `Chapter ${chNum + 1} awaits: follow the compass trail into the next hidden atelier.`;
      } else {
        entry = `${opener} ${artifact} surfaces beneath the glass. Its quiet message ${clue}`;
        nextTeaser = step === 9
          ? `One last brew in ${title} will reveal the chapter keepsake!`
          : pick(TEASER_HOOKS, rng);
      }

      entries.push({
        step,
        elixir,
        entry,
        nextTeaser
      });
    }

    return {
      chapterNumber: chNum,
      isAuthored: false,
      title,
      location,
      summary,
      backgroundId: room.backgroundId,
      keepsake,
      entries
    };
  }
};
