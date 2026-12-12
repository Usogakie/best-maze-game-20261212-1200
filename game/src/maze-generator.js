// Procedural maze carving: a seeded recursive backtracker for the bones,
// then a measured sprinkle of knocked-out walls so loops give the keeper
// escape routes (and guardians shortcuts) instead of one forced corridor.

import { DIRECTIONS } from "./game-config.js";

// Deterministic per-level randomness: the same seed always carves the same
// cavern, so a depth can be retried and learned.
export function createSeededRandom(seed) {
  let state = (seed >>> 0) || 1;
  return function nextRandom() {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 4294967296;
  };
}

export function cellIndex(cols, x, y) {
  return y * cols + x;
}

export function cellCoords(cols, index) {
  return { x: index % cols, y: Math.floor(index / cols) };
}

export function generateMazeWithLoops(cols, rows, seed, loopFraction) {
  const random = createSeededRandom(seed);
  const walls = new Uint8Array(cols * rows).fill(15);
  const visited = new Uint8Array(cols * rows);
  const stack = [0];
  visited[0] = 1;

  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const { x, y } = cellCoords(cols, current);
    const neighbours = [];
    for (const dir of DIRECTIONS) {
      const nx = x + dir.dx;
      const ny = y + dir.dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const next = cellIndex(cols, nx, ny);
      if (!visited[next]) neighbours.push({ dir, next });
    }
    if (neighbours.length === 0) {
      stack.pop();
      continue;
    }
    const pick = neighbours[Math.floor(random() * neighbours.length)];
    walls[current] &= ~pick.dir.wall;
    walls[pick.next] &= ~pick.dir.opposite;
    visited[pick.next] = 1;
    stack.push(pick.next);
  }

  // Knock out a few interior walls: loops turn dead certainty into choices.
  const extraOpenings = Math.floor(cols * rows * loopFraction);
  let opened = 0;
  let guard = 0;
  while (opened < extraOpenings && guard < extraOpenings * 40 + 40) {
    guard += 1;
    const x = Math.floor(random() * cols);
    const y = Math.floor(random() * rows);
    const dir = DIRECTIONS[Math.floor(random() * DIRECTIONS.length)];
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
    const here = cellIndex(cols, x, y);
    const there = cellIndex(cols, nx, ny);
    if ((walls[here] & dir.wall) === 0) continue;
    walls[here] &= ~dir.wall;
    walls[there] &= ~dir.opposite;
    opened += 1;
  }

  return { cols, rows, walls, seed };
}

export function openNeighbours(maze, index) {
  const { x, y } = cellCoords(maze.cols, index);
  const result = [];
  for (const dir of DIRECTIONS) {
    if (maze.walls[index] & dir.wall) continue;
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    if (nx < 0 || ny < 0 || nx >= maze.cols || ny >= maze.rows) continue;
    result.push({ index: cellIndex(maze.cols, nx, ny), dir });
  }
  return result;
}

export function countOpenSides(maze, index) {
  return openNeighbours(maze, index).length;
}

export function findDeadEnds(maze) {
  const deadEnds = [];
  for (let i = 0; i < maze.cols * maze.rows; i += 1) {
    if (countOpenSides(maze, i) === 1) deadEnds.push(i);
  }
  return deadEnds;
}

export function shuffleWithRandom(items, random) {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const swap = copy[i];
    copy[i] = copy[j];
    copy[j] = swap;
  }
  return copy;
}
