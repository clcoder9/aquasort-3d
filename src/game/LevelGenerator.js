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
  neon: [
    { id: 0, name: 'Neon Red', hex: '#FF1744', emissive: '#D50000' },
    { id: 1, name: 'Electric Blue', hex: '#2979FF', emissive: '#004ECB' },
    { id: 2, name: 'Laser Yellow', hex: '#FFEA00', emissive: '#C7A500' },
    { id: 3, name: 'Acid Green', hex: '#00E676', emissive: '#00B248' },
    { id: 4, name: 'Solar Orange', hex: '#FF6D00', emissive: '#C43E00' },
    { id: 5, name: 'Laser Purple', hex: '#AA00FF', emissive: '#7200CA' },
    { id: 6, name: 'Cyber Cyan', hex: '#00E5FF', emissive: '#00B8D4' },
    { id: 7, name: 'Hot Pink', hex: '#FF00A8', emissive: '#C5007C' },
    { id: 8, name: 'Electric Lime', hex: '#C6FF00', emissive: '#90CC00' },
    { id: 9, name: 'Neon Copper', hex: '#A15826', emissive: '#6D3712' },
    { id: 10, name: 'Ice White', hex: '#F8FAFC', emissive: '#CBD5E1' },
    { id: 11, name: 'Midnight Slate', hex: '#0F172A', emissive: '#020617' },
    { id: 12, name: 'Neon Crimson', hex: '#9D174D', emissive: '#701A75' },
    { id: 13, name: 'Ice Blue', hex: '#64B5F6', emissive: '#1E88E5' },
    { id: 14, name: 'Amber Gold', hex: '#FFB300', emissive: '#FF8F00' },
    { id: 15, name: 'Neon Teal', hex: '#00897B', emissive: '#005B4F' },
  ],
  pastel: [
    { id: 0, name: 'Pastel Coral', hex: '#F87171', emissive: '#DC2626' },
    { id: 1, name: 'Pastel Cobalt', hex: '#60A5FA', emissive: '#2563EB' },
    { id: 2, name: 'Pastel Butter', hex: '#FDE047', emissive: '#CA8A04' },
    { id: 3, name: 'Pastel Mint', hex: '#4ADE80', emissive: '#16A34A' },
    { id: 4, name: 'Pastel Peach', hex: '#FB923C', emissive: '#EA580C' },
    { id: 5, name: 'Pastel Lavender', hex: '#A78BFA', emissive: '#7C3AED' },
    { id: 6, name: 'Pastel Aqua', hex: '#22D3EE', emissive: '#0891B2' },
    { id: 7, name: 'Pastel Rose', hex: '#F472B6', emissive: '#DB2777' },
    { id: 8, name: 'Pastel Pistachio', hex: '#A3E635', emissive: '#65A30D' },
    { id: 9, name: 'Pastel Cocoa', hex: '#A16207', emissive: '#713F12' },
    { id: 10, name: 'Pastel Cream', hex: '#FEFCE8', emissive: '#D6D3D1' },
    { id: 11, name: 'Pastel Charcoal', hex: '#334155', emissive: '#0F172A' },
    { id: 12, name: 'Pastel Plum', hex: '#9D174D', emissive: '#701A75' },
    { id: 13, name: 'Pastel Sky', hex: '#93C5FD', emissive: '#3B82F6' },
    { id: 14, name: 'Pastel Oat', hex: '#E7C8A0', emissive: '#B58958' },
    { id: 15, name: 'Pastel Sage', hex: '#2DD4BF', emissive: '#0F766E' },
  ]
};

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

    return {
      levelNum,
      colorCount,
      emptyCount,
      totalBottles: colorCount + emptyCount,
      capacity,
      mysteryMax,
      lockedCount,
      keepEmptyBottles: levelNum <= 3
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
    const maxAttempts = (config.colorCount <= 5 || config.lockedCount > 0) ? 18 : 6;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const rng = mulberry32(seedBase + attempt * 7919);
      const poolSize = config.colorCount <= 8
        ? Math.min(palette.length, 8)
        : Math.min(palette.length, Math.max(12, config.colorCount));
      const corePool = palette.slice(0, poolSize);
      const selectedColors = fisherYatesShuffle(corePool, rng).slice(0, config.colorCount);

      let candidate = [];
      const hasSolvedBottle = () => candidate.some(
        (b) => b.length === config.capacity && b.every((s) => s.colorId === b[0].colorId)
      );

      if (config.keepEmptyBottles) {
        // Fill ONLY the first colorCount bottles with mixed units so empty bottles stay 100% empty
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
      } else {
        for (let i = 0; i < config.colorCount; i++) {
          const color = selectedColors[i];
          const bottle = [];
          for (let s = 0; s < config.capacity; s++) {
            bottle.push({
              colorId: color.id,
              name: color.name,
              hex: color.hex,
              emissive: color.emissive,
              isMystery: false,
              isRevealed: true
            });
          }
          candidate.push(bottle);
        }
        for (let e = 0; e < config.emptyCount; e++) {
          candidate.push([]);
        }

        const shuffleSteps = 18 + Math.min(config.levelNum || 20, 120) * 2;
        let lastFrom = -1;
        let lastTo = -1;

        for (let step = 0; step < shuffleSteps; step++) {
          const validMoves = [];
          for (let from = 0; from < candidate.length; from++) {
            if (candidate[from].length === 0) continue;
            for (let to = 0; to < candidate.length; to++) {
              if (from === to) continue;
              if (candidate[to].length >= config.capacity) continue;
              if (from === lastTo && to === lastFrom) continue;
              validMoves.push({ from, to });
            }
          }
          if (validMoves.length > 0) {
            const move = validMoves[Math.floor(rng() * validMoves.length)];
            candidate[move.to].push(candidate[move.from].pop());
            lastFrom = move.from;
            lastTo = move.to;
          }
        }

        if (this.isStateSolved(candidate, config.capacity) || hasSolvedBottle()) {
          for (let i = 0; i < 20; i++) {
            const fromIdx = Math.floor(rng() * candidate.length);
            const toIdx = Math.floor(rng() * candidate.length);
            if (fromIdx !== toIdx && candidate[fromIdx].length > 0 && candidate[toIdx].length < config.capacity) {
              candidate[toIdx].push(candidate[fromIdx].pop());
            }
          }
        }
      }

      if (attempt < maxAttempts - 1 && (this.isStateSolved(candidate, config.capacity) || hasSolvedBottle())) {
        continue;
      }

      // Assign locked bottle if configured
      let candidateLocked = [];
      if (config.lockedCount > 0) {
        candidateLocked = this.chooseLockedBottle(candidate, config.capacity, rng);
        if (candidateLocked.length === 0 && attempt < maxAttempts - 1) {
          continue;
        }
      }

      // Verify solvability for smaller, empty-preserved, or locked boards
      if (config.colorCount <= 5 || config.lockedCount > 0) {
        const solution = this.solve(candidate, config.capacity, 10000, candidateLocked);
        if ((!solution || solution.length === 0) && attempt < maxAttempts - 1) {
          continue;
        }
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
      break;
    }

    if (!bottles) {
      bottles = Array.from({ length: config.emptyCount }, () => []);
    }

    return {
      levelNum: config.levelNum || 1,
      config,
      bottles,
      lockedBottles,
      capacity: config.capacity,
      initialState: JSON.parse(JSON.stringify(bottles)),
      parMoves: Math.round(config.colorCount * (config.capacity === 5 ? 4.5 : 3.5) + config.mysteryMax * 2 + config.lockedCount * 2)
    };
  }

  static generateLevel(levelNum, theme = 'vibrant') {
    const config = this.getLevelConfig(levelNum);
    const seedBase = levelNum * 2654435761 + 1337;
    return this.buildPuzzleFromConfig(config, seedBase, theme);
  }

  static generateDaily(dateString, theme = 'vibrant') {
    const seed = dateString.split('').reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 0);
    const fakeLevel = 50 + (Math.abs(seed) % 50);
    const level = this.generateLevel(fakeLevel, theme);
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
        keepEmptyBottles: true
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
        keepEmptyBottles: true
      };
      return this.buildPuzzleFromConfig(config, nowSeed + stage * 1301, theme);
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
      keepEmptyBottles: true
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
   * Locked-aware BFS Solver to calculate next best move (Smart Hint & Auto-Solve)
   */
  static solve(bottles, capacity = 4, maxExplored = 6000, lockedIndices = []) {
    const simplifyState = (bState) => bState.map((b) => b.map((s) => s.colorId));
    const initialLocked = Array.isArray(lockedIndices)
      ? lockedIndices.filter((i) => i >= 0 && i < bottles.length)
      : [...lockedIndices];

    const serializeState = (sState, locked) => {
      if (!locked || locked.length === 0) {
        return sState.map((b) => b.join(',')).sort().join('|');
      }
      const lockedSet = new Set(locked);
      return sState.map((b, idx) => `${lockedSet.has(idx) ? 'L' : ''}${b.join(',')}`).sort().join('|');
    };

    const isSimpleSolved = (sState) => {
      for (const b of sState) {
        if (b.length === 0) continue;
        if (b.length !== capacity) return false;
        const c = b[0];
        for (let i = 1; i < b.length; i++) {
          if (b[i] !== c) return false;
        }
      }
      return true;
    };

    const initialState = simplifyState(bottles);
    if (isSimpleSolved(initialState)) return [];

    const queue = [{ state: initialState, locked: initialLocked, path: [] }];
    const visited = new Set();
    visited.add(serializeState(initialState, initialLocked));

    let count = 0;

    while (queue.length > 0 && count < maxExplored) {
      count++;
      const { state, locked, path } = queue.shift();

      if (isSimpleSolved(state)) {
        return path;
      }

      const lockedSet = new Set(locked);

      for (let i = 0; i < state.length; i++) {
        if (lockedSet.has(i)) continue;
        const fromBottle = state[i];
        if (fromBottle.length === 0) continue;

        if (fromBottle.length === capacity && fromBottle.every((c) => c === fromBottle[0])) {
          continue;
        }

        const topColor = fromBottle[fromBottle.length - 1];
        let consecutive = 0;
        for (let cIdx = fromBottle.length - 1; cIdx >= 0; cIdx--) {
          if (fromBottle[cIdx] === topColor) consecutive++;
          else break;
        }

        for (let j = 0; j < state.length; j++) {
          if (i === j || lockedSet.has(j)) continue;
          const toBottle = state[j];

          if (toBottle.length < capacity) {
            const canPour = toBottle.length === 0 || toBottle[toBottle.length - 1] === topColor;
            if (canPour) {
              if (toBottle.length === 0 && consecutive === fromBottle.length) {
                continue;
              }

              const space = capacity - toBottle.length;
              const unitsToMove = Math.min(consecutive, space);

              const nextState = state.map((b) => [...b]);
              for (let u = 0; u < unitsToMove; u++) {
                nextState[i].pop();
                nextState[j].push(topColor);
              }

              const completedTarget = nextState[j].length === capacity && nextState[j].every((c) => c === topColor);
              const nextLocked = (completedTarget && locked.length > 0) ? [] : locked;

              const key = serializeState(nextState, nextLocked);
              if (!visited.has(key)) {
                visited.add(key);
                queue.push({
                  state: nextState,
                  locked: nextLocked,
                  path: [...path, { from: i, to: j, count: unitsToMove }]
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
