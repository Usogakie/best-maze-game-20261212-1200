// Breadth-first search over the carved cavern. One honest BFS powers the
// solution path, click-to-walk, guardian hunting, and the flare's hint
// thread, so every route the game shows is a route that truly exists.

import { openNeighbours } from "./maze-generator.js";

// blockedCells: a Set of cell indexes that may not be entered (locked
// gates). The start cell itself is always allowed so an actor standing on
// a gate can still walk off it.
export function findShortestPath(maze, startIndex, goalIndex, blockedCells) {
  if (startIndex === goalIndex) return [startIndex];
  const cameFrom = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [startIndex];
  cameFrom[startIndex] = startIndex;
  let head = 0;
  while (head < queue.length) {
    const current = queue[head];
    head += 1;
    for (const step of openNeighbours(maze, current)) {
      if (cameFrom[step.index] !== -1) continue;
      if (blockedCells && blockedCells.has(step.index)) continue;
      cameFrom[step.index] = current;
      if (step.index === goalIndex) {
        return rebuildPath(cameFrom, startIndex, goalIndex);
      }
      queue.push(step.index);
    }
  }
  return null;
}

function rebuildPath(cameFrom, startIndex, goalIndex) {
  const path = [goalIndex];
  let cursor = goalIndex;
  while (cursor !== startIndex) {
    cursor = cameFrom[cursor];
    path.push(cursor);
  }
  path.reverse();
  return path;
}

// Distance from one cell to everywhere reachable; -1 where stone (or a
// locked gate) says no. Used to place keys, guardians, and treasure at
// honest walking distances rather than straight-line guesses.
export function computeDistanceField(maze, startIndex, blockedCells) {
  const distance = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [startIndex];
  distance[startIndex] = 0;
  let head = 0;
  while (head < queue.length) {
    const current = queue[head];
    head += 1;
    for (const step of openNeighbours(maze, current)) {
      if (distance[step.index] !== -1) continue;
      if (blockedCells && blockedCells.has(step.index)) continue;
      distance[step.index] = distance[current] + 1;
      queue.push(step.index);
    }
  }
  return distance;
}

export function farthestReachableCell(distanceField) {
  let best = 0;
  for (let i = 1; i < distanceField.length; i += 1) {
    if (distanceField[i] > distanceField[best]) best = i;
  }
  return best;
}
