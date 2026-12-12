// Building one depth of the cavern: carve the maze, then place the exit,
// bronze gates and their keys, spike traps, time orbs, gems, and guardian
// dens at honest walking distances from the keeper's start.

import { CAMPAIGN_LEVELS } from "./game-config.js";
import {
  generateMazeWithLoops,
  createSeededRandom,
  cellIndex,
  findDeadEnds,
  shuffleWithRandom,
} from "./maze-generator.js";
import {
  findShortestPath,
  computeDistanceField,
  farthestReachableCell,
} from "./pathfinding.js";

export function describeDepth(levelIndex) {
  if (levelIndex < CAMPAIGN_LEVELS.length) {
    return { ...CAMPAIGN_LEVELS[levelIndex], endless: false };
  }
  // Past the Lantern Heart the cavern keeps deepening forever.
  const beyond = levelIndex - CAMPAIGN_LEVELS.length + 1;
  const last = CAMPAIGN_LEVELS[CAMPAIGN_LEVELS.length - 1];
  return {
    ...last,
    name: "The Endless Deep " + beyond,
    cols: Math.min(39, last.cols + beyond * 2),
    rows: Math.min(27, last.rows + beyond),
    seconds: last.seconds + beyond * 10,
    guardians: Math.min(5, last.guardians + Math.floor(beyond / 2)),
    traps: last.traps + beyond * 2,
    endless: true,
  };
}

export function buildLevel(levelIndex, runSeed) {
  const spec = describeDepth(levelIndex);
  const seed = (runSeed ^ (0x9e3779b9 * (levelIndex + 1))) >>> 0;
  const maze = generateMazeWithLoops(spec.cols, spec.rows, seed, spec.loops);
  const random = createSeededRandom(seed ^ 0x51ab3);
  const start = cellIndex(spec.cols, 0, spec.rows - 1);
  const fromStart = computeDistanceField(maze, start, null);
  const exit = farthestReachableCell(fromStart);
  const solution = findShortestPath(maze, start, exit, null) || [start, exit];
  const onSolution = new Set(solution);
  const deadEnds = findDeadEnds(maze).filter((cell) => cell !== start && cell !== exit);
  const used = new Set([start, exit]);

  const gates = placeGatesOnSolution(solution, spec.keys);
  for (const gate of gates) used.add(gate.cell);
  const keys = placeKeysBeforeTheirGates(maze, start, gates, deadEnds, onSolution, used, random);
  const traps = placeTraps(maze, solution, deadEnds, spec.traps, used, random);
  const orbs = placeTreasure(deadEnds, spec.orbs, used, random);
  const gems = placeTreasure(deadEnds, spec.gems, used, random);
  const guardianDens = placeGuardianDens(maze, fromStart, spec.guardians, used, random);

  return {
    index: levelIndex,
    spec,
    maze,
    start,
    exit,
    solution,
    gates,
    keys,
    traps,
    orbs,
    gems,
    guardianDens,
  };
}

// Gates sit ON the true route, spread along it, so a locked gate is never
// decoration: the keeper must detour for its key or not pass at all.
function placeGatesOnSolution(solution, gateCount) {
  const gates = [];
  for (let i = 0; i < gateCount; i += 1) {
    const fraction = (i + 1) / (gateCount + 1);
    const at = Math.min(solution.length - 2, Math.max(2, Math.floor(solution.length * fraction)));
    const cell = solution[at];
    if (gates.some((gate) => gate.cell === cell)) continue;
    gates.push({ cell, open: false, order: i });
  }
  return gates;
}

// Key i hides in the region reachable once gates before it are open but
// gate i is still shut, preferring a dead end far from the start: a real
// detour, always solvable, never behind its own lock.
function placeKeysBeforeTheirGates(maze, start, gates, deadEnds, onSolution, used, random) {
  const keys = [];
  for (let i = 0; i < gates.length; i += 1) {
    const stillShut = new Set(gates.slice(i).map((gate) => gate.cell));
    const reachable = computeDistanceField(maze, start, stillShut);
    const candidates = deadEnds
      .filter((cell) => reachable[cell] > 4 && !used.has(cell) && !onSolution.has(cell))
      .sort((a, b) => reachable[b] - reachable[a]);
    let chosen = candidates[Math.floor(random() * Math.min(4, candidates.length))];
    if (chosen === undefined) {
      const fallback = [];
      for (let cell = 0; cell < reachable.length; cell += 1) {
        if (reachable[cell] > 4 && !used.has(cell)) fallback.push(cell);
      }
      fallback.sort((a, b) => reachable[b] - reachable[a]);
      chosen = fallback[0];
    }
    if (chosen === undefined) continue;
    used.add(chosen);
    keys.push({ cell: chosen, taken: false, order: i });
  }
  return keys;
}

// Half the traps guard the true route, half wait in tempting dead ends:
// a wrong turn costs seconds either way.
function placeTraps(maze, solution, deadEnds, trapCount, used, random) {
  const traps = [];
  const routeCells = shuffleWithRandom(
    solution.slice(3, -2).filter((cell) => !used.has(cell)),
    random,
  );
  const deadCells = shuffleWithRandom(deadEnds.filter((cell) => !used.has(cell)), random);
  const pool = [];
  const longest = Math.max(routeCells.length, deadCells.length);
  for (let i = 0; i < longest; i += 1) {
    if (routeCells[i] !== undefined) pool.push(routeCells[i]);
    if (deadCells[i] !== undefined) pool.push(deadCells[i]);
  }
  for (const cell of pool) {
    if (traps.length >= trapCount) break;
    if (used.has(cell)) continue;
    used.add(cell);
    traps.push({ cell, sprungAt: -99 });
  }
  return traps;
}

function placeTreasure(deadEnds, count, used, random) {
  const placed = [];
  const pool = shuffleWithRandom(deadEnds.filter((cell) => !used.has(cell)), random);
  for (const cell of pool) {
    if (placed.length >= count) break;
    used.add(cell);
    placed.push({ cell, taken: false });
  }
  return placed;
}

// Guardians den far from the start and far from each other, so the first
// seconds of a depth are safe and the danger arrives from every side.
function placeGuardianDens(maze, fromStart, guardianCount, used, random) {
  const dens = [];
  const farCells = [];
  for (let cell = 0; cell < fromStart.length; cell += 1) {
    if (fromStart[cell] >= 14 && !used.has(cell)) farCells.push(cell);
  }
  const pool = shuffleWithRandom(farCells, random)
    .sort((a, b) => fromStart[b] - fromStart[a])
    .slice(0, 60);
  for (const cell of pool) {
    if (dens.length >= guardianCount) break;
    const tooClose = dens.some((den) => {
      const field = computeDistanceField(maze, den, null);
      return field[cell] >= 0 && field[cell] < 10;
    });
    if (tooClose) continue;
    dens.push(cell);
    used.add(cell);
  }
  return dens;
}
