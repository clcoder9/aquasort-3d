// Procedural Solvable Level Generator with Guaranteed Empty Early Levels, Tall 5-Layer, Locked & Blitz Modes

// Seeded PRNG: Mulberry32
function mulberry32(seed) {
  return function() {
    let t = seed += 0x6D2B79F5;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fisherYatesShuffle(arr, rng) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// 16 Master Colors: indices 0..11 are 12 maximally distinct hues + lightness levels
export const PALETTES = {
  vibrant: [
    { id: 0, name: 'Crimson Red', hex: '#DC2626', emissive: '#991B1B' },
    { id: 1, name: 'Royal Blue', hex: '#1D4ED8', emissive: '#1E3A8A' },
    { id: 2, name: 'Sun Yellow', hex: '#FACC15', emissive: '#CA8A04' },
    { id: 3, name: 'Forest Green', hex: '#16A34A', emissive: '#14532D' },
    { id: 4, name: 'Vivid Orange', hex: '#F97316', emissive: '#C2410C' },
    { id: 5, name: 'Royal Purple', hex: '#7C3AED', emissive: '#5B21B6' },
    { id: 6, name: 'Electric Cyan', hex: '#06B6D4', emissive: '#0E7490' },
    { id: 7, name: 'Hot Magenta', hex: '#EC4899', emissive: '#9D174D' },
    { id: 8, name: 'Lime Green', hex: '#84CC16', emissive: '#4D7C0F' },
    { id: 9, name: 'Espresso Brown', hex: '#78350F', emissive: '#451A03' },
    { id: 10, name: 'Pearl White', hex: '#F1F5F9', emissive: '#94A3B8' },
    { id: 11, name: 'Charcoal Onyx', hex: '#1E293B', emissive: '#0F172A' },
    { id: 12, name: 'Wine Maroon', hex: '#881337', emissive: '#4C0519' },
    { id: 13, name: 'Sky Blue', hex: '#60A5FA', emissive: '#2563EB' },
    { id: 14, name: 'Warm Sand', hex: '#D4A373', emissive: '#A47148' },
    { id: 15, name: 'Deep Teal', hex: '#0F766E', emissive: '#115E59' },
  ],
  apothecary: [
    { id: 0, name: 'Terracotta Clay', hex: '#A82E24', emissive: '#611812' },
    { id: 1, name: 'Prussian Navy', hex: '#1C3863', emissive: '#0E1E38' },
    { id: 2, name: 'Antique Ochre', hex: '#DEC03C', emissive: '#8C7418' },
    { id: 3, name: 'Verdigris Teal', hex: '#167A72', emissive: '#0B4742' },
    { id: 4, name: 'Warm Parchment', hex: '#EFE5CE', emissive: '#B8A98A' },
    { id: 5, name: 'Mulberry Plum', hex: '#6C256F', emissive: '#3D1240' },
    { id: 6, name: 'Botanical Sage', hex: '#84AC6A', emissive: '#4A6638' },
    { id: 7, name: 'Dusty Rose', hex: '#DC8299', emissive: '#8F4659' },
    { id: 8, name: 'Nordic Denim', hex: '#6399C7', emissive: '#355B7D' },
    { id: 9, name: 'Walnut Umber', hex: '#54321E', emissive: '#2E190D' },
    { id: 10, name: 'Obsidian Ink', hex: '#161B24', emissive: '#080B10' },
    { id: 11, name: 'Copper Amber', hex: '#E07830', emissive: '#8F4616' },
    { id: 12, name: 'Bordeaux Wine', hex: '#73182B', emissive: '#420B17' },
    { id: 13, name: 'Moss Olive', hex: '#556B2F', emissive: '#2F3D18' },
    { id: 14, name: 'Mauve Mist', hex: '#9E89B4', emissive: '#625075' },
    { id: 15, name: 'Sandstone Clay', hex: '#C49A78', emissive: '#805E43' },
  ],
  pastel: [
    { id: 0, name: 'Strawberry Sorbet', hex: '#F06A7E', emissive: '#B03D50' },
    { id: 1, name: 'Baby Sky', hex: '#7CC6FE', emissive: '#3B82C4' },
    { id: 2, name: 'Buttercream', hex: '#FCE883', emissive: '#C4A835' },
    { id: 3, name: 'Mint Frost', hex: '#72E6C2', emissive: '#35A382' },
    { id: 4, name: 'Apricot Cream', hex: '#F9B872', emissive: '#BD793A' },
    { id: 5, name: 'Lilac Cloud', hex: '#B89BFC', emissive: '#7657BD' },
    { id: 6, name: 'Matcha Lime', hex: '#B0DE68', emissive: '#6E9932' },
    { id: 7, name: 'Orchid Pink', hex: '#E892DF', emissive: '#A64D9C' },
    { id: 8, name: 'Periwinkle Dusk', hex: '#6B7FD7', emissive: '#3E4F9E' },
    { id: 9, name: 'Caramel Latte', hex: '#B88968', emissive: '#7A5236' },
    { id: 10, name: 'Snow Cream', hex: '#FAF8F0', emissive: '#C8C4B6' },
    { id: 11, name: 'Dove Slate', hex: '#5C6B7E', emissive: '#35404F' },
    { id: 12, name: 'Berry Mousse', hex: '#B55D82', emissive: '#75314E' },
    { id: 13, name: 'Glacier Aqua', hex: '#67D5E8', emissive: '#2E8EA1' },
    { id: 14, name: 'Oat Milk', hex: '#E6D5B8', emissive: '#A89474' },
    { id: 15, name: 'Eucalyptus', hex: '#5FA896', emissive: '#326B5D' },
  ],
  oceanic: [
    { id: 0, name: 'Abyssal Coral', hex: '#E14B62', emissive: '#8C2335' },
    { id: 1, name: 'Mariana Indigo', hex: '#1D4E89', emissive: '#0E2A4D' },
    { id: 2, name: 'Sunlit Kelp', hex: '#C9C926', emissive: '#7E7E12' },
    { id: 3, name: 'Reef Emerald', hex: '#109E7A', emissive: '#085E48' },
    { id: 4, name: 'Mandarin Reef', hex: '#F08A24', emissive: '#9E530E' },
    { id: 5, name: 'Sea Urchin', hex: '#7E4BB8', emissive: '#4A2575' },
    { id: 6, name: 'Biolume Cyan', hex: '#12C4D9', emissive: '#097582' },
    { id: 7, name: 'Anemone Pink', hex: '#E86CA8', emissive: '#963867' },
    { id: 8, name: 'Seafoam Mint', hex: '#66D49E', emissive: '#33855C' },
    { id: 9, name: 'Driftwood', hex: '#755139', emissive: '#452E1E' },
    { id: 10, name: 'Sea Salt', hex: '#EDF4F7', emissive: '#A8BEC7' },
    { id: 11, name: 'Trench Slate', hex: '#111C28', emissive: '#060B12' },
    { id: 12, name: 'Crimson Starfish', hex: '#9E223A', emissive: '#591020' },
    { id: 13, name: 'Lagoon Sky', hex: '#5FA8E8', emissive: '#2E689E' },
    { id: 14, name: 'Warm Shell', hex: '#DEC4A2', emissive: '#998160' },
    { id: 15, name: 'Deep Seaweed', hex: '#1B5E4A', emissive: '#0D362A' },
  ]
};

// FNV-1a 32-bit string hash for unique daily challenge seeds
function hashStringFNV1a(str) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

class MinHeap {
  constructor() {
    this.items = [];
  }
  get size() {
    return this.items.length;
  }
  push(item) {
    this.items.push(item);
    let idx = this.items.length - 1;
    while (idx > 0) {
      const parent = (idx - 1) >> 1;
      if (this.items[parent].priority <= this.items[idx].priority) break;
      const tmp = this.items[parent];
      this.items[parent] = this.items[idx];
      this.items[idx] = tmp;
      idx = parent;
    }
  }
  pop() {
    const top = this.items[0];
    const last = this.items.pop();
    if (this.items.length > 0) {
      this.items[0] = last;
      let idx = 0;
      const len = this.items.length;
      while (true) {
        const left = (idx << 1) + 1;
        const right = left + 1;
        let smallest = idx;
        if (left < len && this.items[left].priority < this.items[smallest].priority) smallest = left;
        if (right < len && this.items[right].priority < this.items[smallest].priority) smallest = right;
        if (smallest === idx) break;
        const tmp = this.items[idx];
        this.items[idx] = this.items[smallest];
        this.items[smallest] = tmp;
        idx = smallest;
      }
    }
    return top;
  }
}

export class LevelGenerator {
  static getLevelConfig(levelNum) {
    let colorCount;
    let emptyCount = 2;
    let mysteryMax = 0;

    if (levelNum === 1) {
      colorCount = 2;
      emptyCount = 1;
      mysteryMax = 0;
    } else if (levelNum === 2) {
      colorCount = 3;
      emptyCount = 1;
      mysteryMax = 0;
    } else if (levelNum <= 5) {
      colorCount = 3;
      emptyCount = 2;
      mysteryMax = 0;
    } else if (levelNum <= 10) {
      colorCount = 4;
      emptyCount = 2;
      mysteryMax = 0;
    } else if (levelNum <= 20) {
      colorCount = 5;
      emptyCount = 2;
      mysteryMax = (levelNum >= 15) ? 1 : 0;
    } else if (levelNum <= 40) {
      colorCount = 6;
      emptyCount = 2;
      mysteryMax = 1;
    } else if (levelNum <= 80) {
      colorCount = 7;
      emptyCount = 2;
      mysteryMax = 2;
    } else if (levelNum <= 150) {
      colorCount = 8;
      emptyCount = 2;
      mysteryMax = 2;
    } else if (levelNum <= 300) {
      colorCount = 9;
      emptyCount = 2;
      mysteryMax = 2;
    } else if (levelNum <= 600) {
      colorCount = 10;
      emptyCount = 2;
      mysteryMax = 3;
    } else {
      colorCount = Math.min(12, 10 + Math.floor((levelNum - 600) / 200));
      emptyCount = 2;
      mysteryMax = 3;
    }

    // Special milestone mechanics in campaign
    const capacity = (levelNum >= 10 && levelNum % 10 === 0) ? 5 : 4;
    const lockedCount = (levelNum >= 25 && levelNum % 5 === 0) ? 1 : 0;
    const colorTargetCount = (levelNum >= 32 && levelNum % 15 === 2) ? 1 : 0;

    return {
      levelNum,
      colorCount,
      emptyCount,
      totalBottles: colorCount + emptyCount,
      capacity,
      mysteryMax,
      lockedCount,
      colorTargetCount
    };
  }

  /**
   * Picks a non-empty bottle to lock such that at least one other color has 0 units inside it,
   * ensuring the player can complete a color first to unlock it.
   */
  static chooseLockedBottle(bottles, capacity, rng) {
    const colorIds = new Set();
    bottles.forEach((b) => b.forEach((s) => colorIds.add(s.colorId)));

    const candidates = [];
    for (let i = 0; i < bottles.length; i++) {
      const b = bottles[i];
      if (b.length === 0) continue;
      if (b.length === capacity && b.every((s) => s.colorId === b[0].colorId)) continue;
      const present = new Set(b.map((s) => s.colorId));
      const hasAbsentColor = [...colorIds].some((cid) => !present.has(cid));
      if (hasAbsentColor) {
        candidates.push(i);
      }
    }

    if (candidates.length === 0) return [];
    return [candidates[Math.floor(rng() * candidates.length)]];
  }

  static buildPuzzleFromConfig(config, seedBase, theme = 'vibrant') {
    const palette = PALETTES[theme] || PALETTES.vibrant;
    let bottles = null;
    let lockedBottles = [];
    let colorTargets = {};
    let verifiedSolution = null;
    const maxAttempts = (config.colorCount <= 5 || config.lockedCount > 0 || config.colorTargetCount > 0) ? 28 : 12;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const rng = mulberry32((seedBase + attempt * 7919) >>> 0);
      const poolSize = config.colorCount <= 8
        ? Math.min(palette.length, 8)
        : Math.min(palette.length, Math.max(12, config.colorCount));
      const corePool = palette.slice(0, poolSize);
      const selectedColors = fisherYatesShuffle(corePool, rng).slice(0, config.colorCount);

      const candidate = [];
      const hasSolvedBottle = () => candidate.some(
        (b) => b.length === config.capacity && b.every((s) => s.colorId === b[0].colorId)
      );

      // Always keep the trailing emptyCount bottles completely empty & fill the first colorCount bottles
      const pool = [];
      selectedColors.forEach((color) => {
        for (let s = 0; s < config.capacity; s++) {
          pool.push({
            colorId: color.id,
            name: color.name,
            hex: color.hex,
            emissive: color.emissive,
            isMystery: false,
            isRevealed: true
          });
        }
      });
      const shuffled = fisherYatesShuffle(pool, rng);
      for (let i = 0; i < config.colorCount; i++) {
        candidate.push(shuffled.slice(i * config.capacity, (i + 1) * config.capacity));
      }
      for (let e = 0; e < config.emptyCount; e++) {
        candidate.push([]);
      }

      if (this.isStateSolved(candidate, config.capacity) || hasSolvedBottle()) {
        continue;
      }

      // Assign locked bottle if configured
      let candidateLocked = [];
      if (config.lockedCount > 0) {
        candidateLocked = this.chooseLockedBottle(candidate, config.capacity, rng);
        if (candidateLocked.length === 0) {
          continue;
        }
      }

      // Assign color-target empty bottle if configured
      const candidateColorTargets = {};
      if (config.colorTargetCount > 0 && config.emptyCount > 0) {
        const targetColor = selectedColors[0];
        candidateColorTargets[config.colorCount] = {
          colorId: targetColor.id,
          name: targetColor.name,
          hex: targetColor.hex
        };
      }

      // Verify solvability for ALL generated boards using heuristic best-first search
      const solution = this.solve(candidate, config.capacity, 10000, candidateLocked, candidateColorTargets);
      if (!solution || solution.length === 0) {
        continue;
      }

      // Apply mystery layers (top layer is ALWAYS visible)
      if (config.mysteryMax > 0) {
        for (let b = 0; b < candidate.length; b++) {
          const bottle = candidate[b];
          if (bottle.length >= 3) {
            const layersToHide = Math.min(config.mysteryMax, bottle.length - 1);
            for (let m = 0; m < layersToHide; m++) {
              if (rng() < 0.8) {
                bottle[m].isMystery = true;
                bottle[m].isRevealed = false;
              }
            }
          }
        }
      }

      bottles = candidate;
      lockedBottles = candidateLocked;
      colorTargets = candidateColorTargets;
      verifiedSolution = solution;
      break;
    }

    // Deterministic reverse-shuffle fallback guaranteeing 100% solvable generation
    if (!bottles) {
      const maxFallbackAttempts = 8;
      let lastFallback = null;

      for (let fb = 0; fb < maxFallbackAttempts; fb++) {
        const rng = mulberry32((seedBase + 0x9e3779b9 + fb * 104729) >>> 0);
        const poolSize = config.colorCount <= 8
          ? Math.min(palette.length, 8)
          : Math.min(palette.length, Math.max(12, config.colorCount));
        const corePool = palette.slice(0, poolSize);
        const selectedColors = fisherYatesShuffle(corePool, rng).slice(0, config.colorCount);

        const candidate = [];
        for (let i = 0; i < config.colorCount; i++) {
          const color = selectedColors[i];
          const fullBottle = [];
          for (let s = 0; s < config.capacity; s++) {
            fullBottle.push({
              colorId: color.id,
              name: color.name,
              hex: color.hex,
              emissive: color.emissive,
              isMystery: false,
              isRevealed: true
            });
          }
          candidate.push(fullBottle);
        }
        for (let e = 0; e < config.emptyCount; e++) {
          candidate.push([]);
        }

        const candidateColorTargets = {};
        let targetBottleIdx = -1;
        let targetColorId = -1;
        if (config.colorTargetCount > 0 && config.emptyCount > 0) {
          targetBottleIdx = config.colorCount;
          const targetColor = selectedColors[0];
          targetColorId = targetColor.id;
          candidateColorTargets[targetBottleIdx] = {
            colorId: targetColor.id,
            name: targetColor.name,
            hex: targetColor.hex
          };
        }

        // Perform valid reverse-moves whose inverse moves are strictly legal forward pours
        const minSteps = Math.max(config.colorCount * 2, 6);
        const targetSteps = Math.max(minSteps, config.colorCount * 5 - fb * Math.ceil(config.colorCount * 0.5));
        const reverseMoves = [];
        let lastMove = null;

        const collectReverseMoves = (onlyFromSolved = false) => {
          const moves = [];
          for (let from = 0; from < candidate.length; from++) {
            const fromBottle = candidate[from];
            if (fromBottle.length === 0) continue;
            if (onlyFromSolved) {
              const isSolvedBottle = fromBottle.length === config.capacity &&
                fromBottle.every((s) => s.colorId === fromBottle[0].colorId);
              if (!isSolvedBottle) continue;
            }
            const topColor = fromBottle[fromBottle.length - 1].colorId;
            let run = 1;
            for (let k = fromBottle.length - 2; k >= 0; k--) {
              if (fromBottle[k].colorId === topColor) run++;
              else break;
            }
            // Only pour u < run when mixing on top of another color so undoing in forward play is legal
            const maxFromRun = (run === fromBottle.length)
              ? Math.min(run, Math.max(1, config.capacity - 1))
              : run - 1;
            if (maxFromRun <= 0) continue;

            for (let to = 0; to < candidate.length; to++) {
              if (from === to) continue;
              const toBottle = candidate[to];
              if (toBottle.length >= config.capacity) continue;
              if (to === targetBottleIdx && topColor !== targetColorId) continue;
              const space = config.capacity - toBottle.length;
              const maxUnits = Math.min(maxFromRun, space);
              if (maxUnits <= 0) continue;
              const isUndo = lastMove !== null && from === lastMove.to && to === lastMove.from;
              moves.push({ from, to, maxUnits, isUndo });
            }
          }
          const nonUndo = moves.filter((m) => !m.isUndo);
          return nonUndo.length > 0 ? nonUndo : moves;
        };

        const applyReverseMove = (choice) => {
          const count = 1 + Math.floor(rng() * choice.maxUnits);
          for (let u = 0; u < count; u++) {
            candidate[choice.to].push(candidate[choice.from].pop());
          }
          const move = { from: choice.from, to: choice.to, count };
          reverseMoves.push(move);
          lastMove = move;
        };

        for (let step = 0; step < targetSteps; step++) {
          const options = collectReverseMoves(false);
          if (options.length === 0) break;
          applyReverseMove(options[Math.floor(rng() * options.length)]);
        }

        // Ensure no bottle stays completely solved if a valid reverse move can break it up
        for (let extra = 0; extra < config.colorCount * 2; extra++) {
          const solvedOptions = collectReverseMoves(true);
          if (solvedOptions.length === 0) break;
          applyReverseMove(solvedOptions[Math.floor(rng() * solvedOptions.length)]);
        }

        if (this.isStateSolved(candidate, config.capacity)) {
          continue;
        }

        let candidateLocked = [];
        if (config.lockedCount > 0) {
          candidateLocked = this.chooseLockedBottle(candidate, config.capacity, rng);
          if (candidateLocked.length === 0) {
            continue;
          }
        }

        const solution = this.solve(candidate, config.capacity, 25000, candidateLocked, candidateColorTargets);
        const forwardFallback = reverseMoves
          .slice()
          .reverse()
          .map((m) => ({ from: m.to, to: m.from, count: m.count }));

        if (config.lockedCount === 0) {
          lastFallback = {
            candidate,
            candidateLocked,
            candidateColorTargets,
            solution: (solution && solution.length > 0) ? solution : forwardFallback,
            rng
          };
        }

        if (!solution || solution.length === 0) {
          continue;
        }

        lastFallback = {
          candidate,
          candidateLocked,
          candidateColorTargets,
          solution,
          rng
        };
        break;
      }

      if (lastFallback) {
        const { candidate, candidateLocked, candidateColorTargets, solution, rng } = lastFallback;
        // Apply mystery layers AFTER verifying solvability (top layer always revealed)
        if (config.mysteryMax > 0) {
          for (let b = 0; b < candidate.length; b++) {
            const bottle = candidate[b];
            if (bottle.length >= 3) {
              const layersToHide = Math.min(config.mysteryMax, bottle.length - 1);
              for (let m = 0; m < layersToHide; m++) {
                if (rng() < 0.8) {
                  bottle[m].isMystery = true;
                  bottle[m].isRevealed = false;
                }
              }
            }
          }
        }
        bottles = candidate;
        lockedBottles = candidateLocked;
        colorTargets = candidateColorTargets;
        verifiedSolution = solution;
      } else {
        bottles = Array.from({ length: config.emptyCount }, () => []);
      }
    }

    const parMoves = (verifiedSolution && verifiedSolution.length > 0)
      ? Math.max(verifiedSolution.length, Math.round(verifiedSolution.length * 1.15) + config.mysteryMax * 2)
      : Math.round(
          config.colorCount * (config.capacity === 5 ? 4.5 : 3.5) +
          config.mysteryMax * 2 +
          config.lockedCount * 2 +
          (config.colorTargetCount || 0) * 2
        );

    return {
      levelNum: config.levelNum || 1,
      config,
      bottles,
      lockedBottles,
      colorTargets,
      capacity: config.capacity,
      initialState: JSON.parse(JSON.stringify(bottles)),
      parMoves
    };
  }

  static generateLevel(levelNum, theme = 'vibrant') {
    const config = this.getLevelConfig(levelNum);
    const seedBase = (levelNum * 2654435761 + 1337) >>> 0;
    return this.buildPuzzleFromConfig(config, seedBase, theme);
  }

  static generateDaily(dateString, theme = 'vibrant') {
    const dailySeed = hashStringFNV1a(`aquasort-daily-${dateString}`);
    let dow = 1;
    if (dateString && dateString.length === 8) {
      const y = parseInt(dateString.slice(0, 4), 10);
      const m = parseInt(dateString.slice(4, 6), 10) - 1;
      const d = parseInt(dateString.slice(6, 8), 10);
      dow = new Date(y, m, d).getDay();
    }

    const colorCount = 6 + (dailySeed % 2);
    const capacity = dow === 0 ? 5 : 4;
    const lockedCount = (dow === 3 || dow === 6) ? 1 : 0;
    const colorTargetCount = dow === 5 ? 1 : 0;
    const mysteryMax = (dow === 0 || dow === 3 || dow === 5 || dow === 6) ? 1 : 2;

    const dailyConfig = {
      levelNum: dailySeed % 100000,
      colorCount,
      emptyCount: 2,
      totalBottles: colorCount + 2,
      capacity,
      mysteryMax,
      lockedCount,
      colorTargetCount
    };

    const level = this.buildPuzzleFromConfig(dailyConfig, dailySeed, theme);
    level.isDaily = true;
    level.dateString = dateString;
    return level;
  }

  static generateChallenge(mode, stage = 0, theme = 'vibrant') {
    const nowSeed = Date.now() & 0x7fffffff;
    if (mode === 'tall') {
      const config = {
        levelNum: stage + 1,
        colorCount: 4,
        emptyCount: 2,
        totalBottles: 6,
        capacity: 5,
        mysteryMax: 0,
        lockedCount: 0,
        colorTargetCount: 0
      };
      return this.buildPuzzleFromConfig(config, nowSeed + stage * 997, theme);
    }

    if (mode === 'locked') {
      const config = {
        levelNum: stage + 1,
        colorCount: 5,
        emptyCount: 2,
        totalBottles: 7,
        capacity: 4,
        mysteryMax: 0,
        lockedCount: 1,
        colorTargetCount: 0
      };
      return this.buildPuzzleFromConfig(config, nowSeed + stage * 1301, theme);
    }

    if (mode === 'colortarget') {
      const config = {
        levelNum: stage + 1,
        colorCount: 5,
        emptyCount: 2,
        totalBottles: 7,
        capacity: 4,
        mysteryMax: 0,
        lockedCount: 0,
        colorTargetCount: 1
      };
      return this.buildPuzzleFromConfig(config, nowSeed + stage * 1613, theme);
    }

    // Timed Blitz: fast, escalating, always solvable with clean empty bottles
    const colorCount = stage === 0 ? 3 : stage === 1 ? 4 : 5;
    const config = {
      levelNum: stage + 1,
      colorCount,
      emptyCount: 2,
      totalBottles: colorCount + 2,
      capacity: 4,
      mysteryMax: 0,
      lockedCount: 0,
      colorTargetCount: 0
    };
    return this.buildPuzzleFromConfig(config, nowSeed + stage * 2027, theme);
  }

  static isStateSolved(bottles, capacity = 4) {
    for (const bottle of bottles) {
      if (bottle.length === 0) continue;
      if (bottle.length !== capacity) return false;
      const firstColor = bottle[0].colorId;
      for (let i = 1; i < bottle.length; i++) {
        if (bottle[i].colorId !== firstColor) return false;
      }
    }
    return true;
  }

  /**
   * Heuristic Best-First Solver supporting locked bottles, unrevealed mystery layers, and color-target bottles
   */
  static solve(bottles, capacity = 4, maxExplored = 10000, lockedIndices = [], colorTargets = null) {
    const simplifyState = (bState) => bState.map((b) => b.map((s) => s.colorId));
    const getHiddenMasks = (bState) => bState.map((b) => {
      let mask = 0;
      for (let k = 0; k < b.length; k++) {
        if (b[k].isMystery && !b[k].isRevealed) mask |= (1 << k);
      }
      return mask;
    });

    const targetColors = Array(bottles.length).fill(-1);
    if (colorTargets instanceof Map) {
      colorTargets.forEach((entry, idx) => {
        if (idx >= 0 && idx < bottles.length && entry) {
          targetColors[idx] = entry.colorId;
        }
      });
    } else if (colorTargets && typeof colorTargets === 'object') {
      for (const [k, entry] of Object.entries(colorTargets)) {
        const idx = parseInt(k, 10);
        if (Number.isFinite(idx) && idx >= 0 && idx < bottles.length && entry) {
          targetColors[idx] = entry.colorId;
        }
      }
    }

    let initialLockedMask = 0;
    if (lockedIndices) {
      for (const idx of lockedIndices) {
        if (idx >= 0 && idx < bottles.length && idx < 30) {
          initialLockedMask |= (1 << idx);
        }
      }
    }

    const serializeState = (sState, hiddenMasks, lockedMask) => {
      const parts = new Array(sState.length);
      for (let idx = 0; idx < sState.length; idx++) {
        const lockPrefix = (lockedMask & (1 << idx)) !== 0 ? 'L' : '';
        const mysteryPrefix = hiddenMasks[idx] !== 0 ? `M${hiddenMasks[idx]}:` : '';
        const targetPrefix = targetColors[idx] !== -1 ? `T${targetColors[idx]}:` : '';
        parts[idx] = `${lockPrefix}${mysteryPrefix}${targetPrefix}${sState[idx].join(',')}`;
      }
      return parts.sort().join('|');
    };

    const isSimpleSolved = (sState, hiddenMasks) => {
      for (let idx = 0; idx < sState.length; idx++) {
        const b = sState[idx];
        if (b.length === 0) continue;
        if (hiddenMasks[idx] !== 0) return false;
        if (b.length !== capacity) return false;
        const c = b[0];
        if (targetColors[idx] !== -1 && c !== targetColors[idx]) return false;
        for (let i = 1; i < b.length; i++) {
          if (b[i] !== c) return false;
        }
      }
      return true;
    };

    const scoreState = (sState, hiddenMasks, lockedMask, depth) => {
      let score = depth * 0.25;
      let lm = lockedMask;
      while (lm !== 0) {
        score += 10;
        lm &= lm - 1;
      }
      for (let idx = 0; idx < sState.length; idx++) {
        const b = sState[idx];
        let mask = hiddenMasks[idx];
        while (mask !== 0) {
          score += 3;
          mask &= mask - 1;
        }
        if (b.length === 0) continue;

        let allSame = true;
        for (let k = 1; k < b.length; k++) {
          if (b[k] !== b[k - 1]) {
            score += 4;
            allSame = false;
          }
        }
        if (!allSame || b.length < capacity || hiddenMasks[idx] !== 0) {
          score += 2;
        }
        if ((hiddenMasks[idx] & 1) === 0) {
          const baseColor = b[0];
          let run = 1;
          for (let k = 1; k < b.length; k++) {
            if ((hiddenMasks[idx] & (1 << k)) !== 0 || b[k] !== baseColor) break;
            run++;
          }
          score -= run;
        }
      }
      return score;
    };

    const initialState = simplifyState(bottles);
    const initialHiddenMasks = getHiddenMasks(bottles);
    if (isSimpleSolved(initialState, initialHiddenMasks)) return [];

    const heap = new MinHeap();
    heap.push({
      priority: scoreState(initialState, initialHiddenMasks, initialLockedMask, 0),
      state: initialState,
      hiddenMasks: initialHiddenMasks,
      lockedMask: initialLockedMask,
      node: null,
      depth: 0
    });
    const visited = new Set();
    visited.add(serializeState(initialState, initialHiddenMasks, initialLockedMask));

    let count = 0;

    while (heap.size > 0 && count < maxExplored) {
      count++;
      const { state, hiddenMasks, lockedMask, node, depth } = heap.pop();

      if (isSimpleSolved(state, hiddenMasks)) {
        const path = [];
        let cur = node;
        while (cur !== null) {
          path.push({ from: cur.from, to: cur.to, count: cur.count });
          cur = cur.prev;
        }
        path.reverse();
        return path;
      }

      for (let i = 0; i < state.length; i++) {
        if ((lockedMask & (1 << i)) !== 0) continue;
        const fromBottle = state[i];
        if (fromBottle.length === 0) continue;

        if (
          hiddenMasks[i] === 0 &&
          fromBottle.length === capacity &&
          fromBottle.every((c) => c === fromBottle[0])
        ) {
          continue;
        }

        const topColor = fromBottle[fromBottle.length - 1];
        let consecutive = 0;
        for (let cIdx = fromBottle.length - 1; cIdx >= 0; cIdx--) {
          if ((hiddenMasks[i] & (1 << cIdx)) !== 0) break;
          if (fromBottle[cIdx] === topColor) consecutive++;
          else break;
        }

        let pouredIntoPlainEmpty = false;

        for (let j = 0; j < state.length; j++) {
          if (i === j || (lockedMask & (1 << j)) !== 0) continue;
          const toBottle = state[j];

          if (targetColors[j] !== -1 && targetColors[j] !== topColor) {
            continue;
          }

          if (toBottle.length < capacity) {
            const canPour = toBottle.length === 0 || toBottle[toBottle.length - 1] === topColor;
            if (canPour) {
              const movesIntoOwnTarget = targetColors[j] === topColor && targetColors[i] !== topColor;
              if (toBottle.length === 0 && consecutive === fromBottle.length && !movesIntoOwnTarget) {
                continue;
              }
              if (toBottle.length === 0 && targetColors[j] === -1) {
                if (pouredIntoPlainEmpty) continue;
                pouredIntoPlainEmpty = true;
              }

              const space = capacity - toBottle.length;
              const unitsToMove = Math.min(consecutive, space);

              const nextState = state.slice();
              nextState[i] = fromBottle.slice(0, fromBottle.length - unitsToMove);
              const nextTo = toBottle.slice();
              for (let u = 0; u < unitsToMove; u++) {
                nextTo.push(topColor);
              }
              nextState[j] = nextTo;

              const nextHiddenMasks = hiddenMasks.slice();
              if (nextState[i].length > 0) {
                nextHiddenMasks[i] &= ~(1 << (nextState[i].length - 1));
              }

              const completedTarget =
                nextHiddenMasks[j] === 0 &&
                nextState[j].length === capacity &&
                nextState[j].every((c) => c === topColor);
              const nextLockedMask = (completedTarget && lockedMask !== 0) ? 0 : lockedMask;

              const key = serializeState(nextState, nextHiddenMasks, nextLockedMask);
              if (!visited.has(key)) {
                visited.add(key);
                const nextDepth = depth + 1;
                heap.push({
                  priority: scoreState(nextState, nextHiddenMasks, nextLockedMask, nextDepth),
                  state: nextState,
                  hiddenMasks: nextHiddenMasks,
                  lockedMask: nextLockedMask,
                  node: { prev: node, from: i, to: j, count: unitsToMove, depth: nextDepth },
                  depth: nextDepth
                });
              }
            }
          }
        }
      }
    }

    return null;
  }
}
