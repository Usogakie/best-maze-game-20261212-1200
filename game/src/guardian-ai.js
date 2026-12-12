// The guardians: stone wardens that patrol the deep corridors and, once
// the lantern's light betrays the keeper, hunt along true shortest paths.
// They are slower than the keeper and never cheat through walls or gates.

import { GUARDIAN_SPEED_CELLS, GUARDIAN_SIGHT_CELLS } from "./game-config.js";
import { cellCoords } from "./maze-generator.js";
import { findShortestPath, computeDistanceField } from "./pathfinding.js";

export function createGuardian(denCell, cols, seedOffset) {
  const { x, y } = cellCoords(cols, denCell);
  return {
    cell: denCell,
    denCell,
    x,
    y,
    heading: "west",
    moving: false,
    targetCell: denCell,
    path: [],
    mode: "patrol",
    repathTimer: seedOffset * 0.37,
    patrolSeed: 1234567 + seedOffset * 98765,
    pulsePhase: seedOffset * 1.7,
  };
}

export function resetGuardianToDen(guardian, cols) {
  const { x, y } = cellCoords(cols, guardian.denCell);
  guardian.cell = guardian.denCell;
  guardian.x = x;
  guardian.y = y;
  guardian.targetCell = guardian.denCell;
  guardian.moving = false;
  guardian.path = [];
  guardian.mode = "patrol";
}

function nextPatrolRandom(guardian) {
  guardian.patrolSeed ^= guardian.patrolSeed << 13;
  guardian.patrolSeed ^= guardian.patrolSeed >>> 17;
  guardian.patrolSeed ^= guardian.patrolSeed << 5;
  guardian.patrolSeed >>>= 0;
  return guardian.patrolSeed / 4294967296;
}

// A patrol target a honest walk away, so wardens drift through the maze
// instead of jittering around their dens.
function choosePatrolTarget(guardian, level, blockedCells) {
  const field = computeDistanceField(level.maze, guardian.cell, blockedCells);
  const candidates = [];
  for (let cell = 0; cell < field.length; cell += 1) {
    if (field[cell] >= 6 && field[cell] <= 14) candidates.push(cell);
  }
  if (candidates.length === 0) return null;
  return candidates[Math.floor(nextPatrolRandom(guardian) * candidates.length)];
}

export function updateGuardian(guardian, level, keeperCell, dt, blockedCells, flareBurning) {
  guardian.pulsePhase += dt * 3.2;
  guardian.repathTimer -= dt;

  if (guardian.repathTimer <= 0) {
    guardian.repathTimer = 0.45;
    const field = computeDistanceField(level.maze, guardian.cell, blockedCells);
    const keeperDistance = field[keeperCell];
    const sightRange = flareBurning ? GUARDIAN_SIGHT_CELLS + 4 : GUARDIAN_SIGHT_CELLS;
    if (keeperDistance >= 0 && keeperDistance <= sightRange) {
      guardian.mode = "chase";
      const hunt = findShortestPath(level.maze, guardian.cell, keeperCell, blockedCells);
      guardian.path = hunt ? hunt.slice(1) : [];
    } else {
      if (guardian.mode === "chase") guardian.path = [];
      guardian.mode = "patrol";
      if (guardian.path.length === 0) {
        const target = choosePatrolTarget(guardian, level, blockedCells);
        if (target !== null) {
          const stroll = findShortestPath(level.maze, guardian.cell, target, blockedCells);
          guardian.path = stroll ? stroll.slice(1) : [];
        }
      }
    }
  }

  let remaining = GUARDIAN_SPEED_CELLS * dt;
  let guard = 0;
  while (remaining > 0 && guard < 6) {
    guard += 1;
    if (!guardian.moving) {
      if (guardian.path.length === 0) break;
      const next = guardian.path.shift();
      if (blockedCells.has(next)) {
        guardian.path = [];
        break;
      }
      guardian.targetCell = next;
      guardian.moving = true;
      const from = cellCoords(level.maze.cols, guardian.cell);
      const to = cellCoords(level.maze.cols, next);
      guardian.heading = to.x > from.x ? "east" : to.x < from.x ? "west" : to.y > from.y ? "south" : "north";
    }
    const target = cellCoords(level.maze.cols, guardian.targetCell);
    const dx = target.x - guardian.x;
    const dy = target.y - guardian.y;
    const distance = Math.hypot(dx, dy);
    if (distance <= remaining) {
      guardian.x = target.x;
      guardian.y = target.y;
      guardian.cell = guardian.targetCell;
      guardian.moving = false;
      remaining -= distance;
    } else {
      guardian.x += (dx / distance) * remaining;
      guardian.y += (dy / distance) * remaining;
      remaining = 0;
    }
  }
}

export function guardianCaughtKeeper(guardian, keeper) {
  return Math.hypot(guardian.x - keeper.x, guardian.y - keeper.y) < 0.42;
}
