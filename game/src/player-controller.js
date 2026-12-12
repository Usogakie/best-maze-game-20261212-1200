// The lantern keeper's feet: smooth gliding between cells, instant turns
// when a new direction is pressed, and click-to-walk auto-routing along a
// true shortest path. Movement answers at once; it never teleports.

import { PLAYER_SPEED_CELLS, DIRECTIONS } from "./game-config.js";
import { cellCoords, cellIndex } from "./maze-generator.js";
import { findShortestPath } from "./pathfinding.js";

export function createKeeper(startCell, cols) {
  const { x, y } = cellCoords(cols, startCell);
  return {
    cell: startCell,
    x,
    y,
    heading: "east",
    moving: false,
    targetCell: startCell,
    queuedDirection: null,
    autoPath: [],
    walkPhase: 0,
    steps: 0,
  };
}

export function resetKeeperToCell(keeper, cell, cols) {
  const { x, y } = cellCoords(cols, cell);
  keeper.cell = cell;
  keeper.x = x;
  keeper.y = y;
  keeper.targetCell = cell;
  keeper.moving = false;
  keeper.autoPath = [];
  keeper.queuedDirection = null;
}

export function queueKeeperDirection(keeper, directionName) {
  keeper.queuedDirection = directionName;
  keeper.autoPath = [];
}

// Click a corridor and the keeper walks the shortest true route there,
// stopping politely at a locked gate the route cannot pass.
export function routeKeeperToCell(keeper, level, goalCell, blockedCells) {
  const path = findShortestPath(level.maze, keeper.cell, goalCell, blockedCells);
  if (!path || path.length < 2) return false;
  keeper.autoPath = path.slice(1);
  keeper.queuedDirection = null;
  return true;
}

function neighbourInDirection(level, cell, directionName) {
  const dir = DIRECTIONS.find((entry) => entry.name === directionName);
  if (!dir) return null;
  if (level.maze.walls[cell] & dir.wall) return null;
  const { x, y } = cellCoords(level.maze.cols, cell);
  const nx = x + dir.dx;
  const ny = y + dir.dy;
  if (nx < 0 || ny < 0 || nx >= level.maze.cols || ny >= level.maze.rows) return null;
  return cellIndex(level.maze.cols, nx, ny);
}

function chooseNextCell(keeper, level, canEnter) {
  if (keeper.queuedDirection) {
    const next = neighbourInDirection(level, keeper.cell, keeper.queuedDirection);
    if (next !== null && canEnter(next)) {
      keeper.heading = keeper.queuedDirection;
      return next;
    }
  }
  while (keeper.autoPath.length > 0) {
    const next = keeper.autoPath[0];
    if (!canEnter(next)) {
      keeper.autoPath = [];
      return null;
    }
    keeper.autoPath.shift();
    const from = cellCoords(level.maze.cols, keeper.cell);
    const to = cellCoords(level.maze.cols, next);
    keeper.heading = to.x > from.x ? "east" : to.x < from.x ? "west" : to.y > from.y ? "south" : "north";
    return next;
  }
  return null;
}

// hooks.onEnterCell(cell) fires the moment the keeper's feet land in a new
// cell: pickups, traps, gates, and the exit all hang off that one event.
export function updateKeeper(keeper, level, dt, canEnter, hooks) {
  let remaining = PLAYER_SPEED_CELLS * dt;
  let guard = 0;
  while (remaining > 0 && guard < 8) {
    guard += 1;
    if (!keeper.moving) {
      const next = chooseNextCell(keeper, level, canEnter);
      if (next === null) break;
      keeper.targetCell = next;
      keeper.moving = true;
    }
    const target = cellCoords(level.maze.cols, keeper.targetCell);
    const dx = target.x - keeper.x;
    const dy = target.y - keeper.y;
    const distance = Math.hypot(dx, dy);
    if (distance <= remaining) {
      keeper.x = target.x;
      keeper.y = target.y;
      keeper.cell = keeper.targetCell;
      keeper.moving = false;
      keeper.steps += 1;
      remaining -= distance;
      hooks.onEnterCell(keeper.cell);
      if (hooks.shouldStop && hooks.shouldStop()) break;
    } else {
      keeper.x += (dx / distance) * remaining;
      keeper.y += (dy / distance) * remaining;
      remaining = 0;
    }
  }
  if (keeper.moving) keeper.walkPhase += dt * 11;
}

export function keeperIsIdle(keeper) {
  return !keeper.moving && keeper.autoPath.length === 0;
}
