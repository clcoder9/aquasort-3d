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

const ROOM_ROTATION_TH = [
  {
    backgroundId: 'kitchen',
    prefixes: ['ต้องแสงอรุณ', 'ทองแดง', 'เคลือบน้ำผึ้ง', 'ยามเช้า', 'ปิดทอง', 'หินอ่อนอุ่น'],
    places: ['ห้องอบขนม', 'ห้องเก็บชา', 'ห้องเครื่องเทศ', 'เคาน์เตอร์อะลาบาสเตอร์', 'มุมอาหารเช้า', 'ครัวใต้ดิน']
  },
  {
    backgroundId: 'greenhouse',
    prefixes: ['เปี่ยมหมอก', 'แสงเฟิร์น', 'มรกต', 'แสงดาว', 'เปียกน้ำค้าง', 'โดมกระจก'],
    places: ['เรือนอนุรักษ์', 'ห้องใต้หลังคากล้วยไม้', 'หอพรรณไม้', 'แกลเลอรีมอส', 'ศาลาเฟิร์น', 'คลังเมล็ดพันธุ์']
  },
  {
    backgroundId: 'zen',
    prefixes: ['เงียบสงบ', 'ป่าไผ่', 'ชุ่มฝน', 'ไม้ซีดาร์', 'โคมไฟ', 'แสงจันทร์'],
    places: ['ลานบ้าน', 'สะพานชงชา', 'อ่างน้ำพุ', 'ระเบียงหิน', 'สวนสน', 'สระเงาสะท้อน']
  }
];

const LOCATION_TAILS_TH = [
  'ระเบียงชั้นบน',
  'ปีกทิศเหนือ',
  'แกลเลอรีเร้นลับ',
  'ทางเดินโคมไฟ',
  'เรือนต่อทิศตะวันออก',
  'ห้องใต้หลังคาลับ'
];

const ELIXIR_ADJECTIVES_TH = [
  'อำพัน', 'สีเงิน', 'พฤกษา', 'กำมะหยี่', 'หยาดน้ำค้าง', 'หญ้าฝรั่น',
  'โคมไฟ', 'แบรมเบิล', 'ไม้ซีดาร์', 'กระเบื้องเคลือบ', 'สีคราม', 'โคลเวอร์',
  'ปุยเมฆ', 'ทองแดง', 'มะลิ', 'แสงมอส', 'ลำแสงตะวัน', 'ไข่มุก',
  'จูนิเปอร์', 'น้ำฝน', 'แอปริคอต', 'ฮิโนกิ', 'เครื่องเทศ', 'เรืองแสง'
];

const ELIXIR_NOUNS_TH = [
  'น้ำชง', 'น้ำกลั่น', 'ทิงเจอร์', 'คอร์เดียล', 'น้ำทิพย์', 'โอสถ',
  'ละอองหมอก', 'แก่นแท้', 'น้ำล้าง', 'เซรั่ม', 'ชาหมัก', 'น้ำอมฤต',
  'สารชำระใส', 'ยางไม้', 'น้ำค้าง', 'โทนิค'
];

const DISCOVERY_OBJECTS_TH = [
  'ป้ายทองเหลืองพับไว้',
  'การ์ดพรรณไม้ทับแห้ง',
  'โปสการ์ดผนึกขี้ผึ้งใบจิ๋ว',
  'โน้ตหมึกที่ขอบกระดาษ',
  'ที่คั่นหนังสือทองแดง',
  'เหรียญแก้วฝ้า',
  'ป้ายพัสดุผูกไหม',
  'ภาพร่างเข็มทิศสีเงิน',
  'กระเบื้องเคลือบลายวาด',
  'ตั๋วเดินทางประทับตรา'
];

const CLUES_TH = [
  'ชี้ไปยังตู้ไร้หมายเลขริมผนังฝั่งไกล',
  'เอ่ยชื่อเม็ดสีหายากที่อาจารย์แลกเปลี่ยนข้ามชายฝั่ง',
  'เผยเสียงระฆังเบาๆ สามครั้งที่สลักบนขอบหน้าต่าง',
  'ส่งกลิ่นจางๆ ของสายฝน เบอร์กามอต และหมึกไม้ซีดาร์',
  'ตรงกับลายน้ำใบเฟิร์นโค้งในหน้าสมุดเก่าที่สุดของคุณ',
  'ร่างภาพประตูลับที่ซ่อนอยู่หลังชั้นกระจกเงาทรงสูง',
  'เตือนว่าความใจเย็นจะเผยชั้นสีที่สดใสที่สุดเบื้องล่าง',
  'ขีดเส้นทางโคมไฟไปยังอะเตอลิเยร์ถัดไปกลางหุบเขา',
  'บันทึกช่วงเวลาที่แสงแดดเปลี่ยนกระจกให้กลายเป็นสีทอง',
  'กระซิบประโยคเปิดของสูตรที่คิดว่าสูญหายไปนานแล้ว'
];

const SENSORY_OPENERS_TH = [
  'ทันทีที่สีสุดท้ายเรียงตัวสมบูรณ์',
  'เสียงกังวานอ่อนๆ สั่นผ่านเนื้อแก้ว แล้ว',
  'เมื่อประกายระยิบระยับนิ่งลง',
  'ไออุ่นลอยขึ้นจากขวด เผยให้เห็นว่า',
  'ท่ามกลางความเงียบทันทีหลังการเท',
  'แสงแดดจับผิวน้ำโค้งใหม่ ทำให้เห็นว่า',
  'จุกไม้ก๊อกปิดสนิทอย่างหมดจด และ',
  'เงาสะท้อนใสกระจ่างทาทับชั้นวางขณะที่'
];

const TEASER_HOOKS_TH = [
  'แสงเรืองจางๆ กะพริบอยู่ใต้ขวดเปื้อนฝุ่นใบถัดไป',
  'อากาศเย็นลงเล็กน้อย—ยังมีโน้ตลับรอปรากฏขึ้นอีกหนึ่งใบ',
  'เสียงโลหะก้องตอบเบาๆ จากมุมไกลของห้อง',
  'บางสิ่งที่ปิดผนึกในชั้นขยับไหวเมื่อชั้นถัดไปกำลังรออยู่',
  'น้ำหมึกดูเหมือนจะเคลื่อนไหวบนขอบว่างของสมุดบันทึก',
  'สายลมอ่อนๆ พัดกลิ่นใหม่มาจากซุ้มห้องข้างเคียง',
  'เงาสะท้อนสองเงาเรียงตรงกันชั่วลมหายใจก่อนเลือนหาย',
  'การจัดเรียงอย่างสะอาดอีกครั้งน่าจะคลายตัวล็อกลับถัดไป'
];

const KEEPSAKE_POOL_TH = [
  { icon: '🪶', name: 'เข็มกลัดขนนกปิดทอง', description: 'ตัวล็อกเบาดังขนนก แต้มหมึกสีอำพันแห้งจากสมุดบันทึกที่ถูกลืม' },
  { icon: '🐚', name: 'เปลือกหอยเสียงไข่มุก', description: 'เปลือกหอยเกลียวจิ๋วที่ก้องเสียงขวดแก้วกระทบกันจากแดนไกล' },
  { icon: '🌿', name: 'เฟิร์นสีเงินทับแห้ง', description: 'กิ่งใบเฟิร์นบอบบางที่เก็บรักษาระหว่างแผ่นแก้วเจียระไนใสสองแผ่น' },
  { icon: '🕯️', name: 'ตราประทับขี้ผึ้งน้ำผึ้ง', description: 'ตราประทับทองเหลืองพกพา สลักรูปจันทร์เสี้ยวกำลังรินลงในถ้วย' },
  { icon: '🔖', name: 'ริบบิ้นไหมสีคราม', description: 'ที่คั่นหนังสือทอมือชุบสีย้อมฟ้าสายฝนที่ไม่มีวันซีดจาง' },
  { icon: '🧿', name: 'ลูกปัดแก้วสีเขียวสนิม', description: 'ลูกปัดสีเขียวน้ำทะเลเย็นมือที่อบอุ่นขึ้นตามทุกห้องที่เดินทางผ่าน' },
  { icon: '🍁', name: 'เครื่องรางเมเปิลลงรัก', description: 'เครื่องรางไม้ขัดเงาที่กรุ่นกลิ่นชั้นวางไม้ซีดาร์ต้องแสงแดด' },
  { icon: '🔔', name: 'กระดิ่งน้ำชาพกพา', description: 'กระดิ่งทองเหลืองใบจิ๋วที่ดังกังวานทุกครั้งเมื่อบทใหม่เปิดออก' }
];

function generateThaiChapter(chNum, rng) {
  const room = ROOM_ROTATION_TH[(chNum - 1) % ROOM_ROTATION_TH.length];
  const title = `${pick(room.places, rng)}${pick(room.prefixes, rng)}`;
  const location = `บันทึกบทที่ ${chNum} • ${pick(LOCATION_TAILS_TH, rng)}`;
  const keepsakeTemplate = KEEPSAKE_POOL_TH[Math.floor(rng() * KEEPSAKE_POOL_TH.length)];
  const keepsake = {
    icon: keepsakeTemplate.icon,
    name: keepsakeTemplate.name,
    description: `พบที่ ${title} (บทที่ ${chNum}) ${keepsakeTemplate.description}`
  };

  const summary =
    `ตามรอยตราเข็มทิศหยก บันทึกของคุณเปิดสู่${title} การปรุงอันกลมกลืนอีกสิบครั้งจะเผยร่องรอยโน้ตของอาจารย์และความลับอันเงียบสงบ`;

  const usedElixirs = new Set();
  const entries = [];

  for (let step = 1; step <= 10; step++) {
    let elixir = '';
    for (let attempt = 0; attempt < 20; attempt++) {
      const candidate = `${pick(ELIXIR_NOUNS_TH, rng)}${pick(ELIXIR_ADJECTIVES_TH, rng)}`;
      if (!usedElixirs.has(candidate)) {
        elixir = candidate;
        usedElixirs.add(candidate);
        break;
      }
    }
    if (!elixir) elixir = `${pick(ELIXIR_NOUNS_TH, rng)}${pick(ELIXIR_ADJECTIVES_TH, rng)} #${step}`;

    const opener = pick(SENSORY_OPENERS_TH, rng);
    const artifact = pick(DISCOVERY_OBJECTS_TH, rng);
    const clue = pick(CLUES_TH, rng);

    let entry;
    let nextTeaser;
    if (step === 1) {
      entry = `${opener} ประตูของ${title}ดูเหมือนจะจดจำสัมผัสของคุณได้ ข้างชั้นวางมี${artifact}ซึ่ง${clue}`;
      nextTeaser = pick(TEASER_HOOKS_TH, rng);
    } else if (step === 10) {
      entry = `${opener} ผนึกสุดท้ายเผยให้เห็น${keepsake.name} ซ่อนไว้ใต้${artifact}คือพิกัดใหม่คมชัด—สมุดพเนจรกำลังสั่นเบาๆ พร้อมคำสัญญาของบทที่ ${chNum + 1}`;
      nextTeaser = `บทที่ ${chNum + 1} รออยู่: ตามรอยเข็มทิศเข้าสู่อะเตอลิเยร์เร้นลับแห่งถัดไป`;
    } else {
      entry = `${opener} ${artifact}ปรากฏขึ้นใต้แผ่นแก้ว ข้อความเงียบงันของมัน${clue}`;
      nextTeaser = step === 9
        ? `การปรุงครั้งสุดท้ายใน${title}จะเผยของที่ระลึกประจำบท!`
        : pick(TEASER_HOOKS_TH, rng);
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

export const EndlessChronicles = {
  generateChapter(chapterNumber, lang = 'en') {
    const chNum = Math.max(1, Math.floor(chapterNumber));
    const rng = mulberry32(chNum * 2654435761 + 4099);

    if (lang === 'th') {
      return generateThaiChapter(chNum, rng);
    }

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
