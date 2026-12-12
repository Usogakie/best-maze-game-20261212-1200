// Lanterndeep: carry one lantern through eight depths of living stone.
// This module owns the run — screens, the clock, score, pickups, traps,
// gates, guardians, and the flare — while rendering, sound, input, maze
// carving, and pathfinding each live in their own file.

import {
  PALETTE,
  TRAP_TIME_PENALTY,
  CATCH_TIME_PENALTY,
  ORB_TIME_BONUS,
  FLARE_COOLDOWN_SECONDS,
  FLARE_DURATION_SECONDS,
  SCORE_PER_LEVEL,
  SCORE_PER_SECOND_LEFT,
  SCORE_PER_GEM,
  SCORE_PER_STEP,
  SCORE_PER_TRAP,
  SCORE_PER_CATCH,
} from "./game-config.js";
import { buildLevel } from "./level-campaign.js";
import { cellCoords } from "./maze-generator.js";
import { findShortestPath } from "./pathfinding.js";
import {
  createKeeper,
  resetKeeperToCell,
  queueKeeperDirection,
  routeKeeperToCell,
  updateKeeper,
} from "./player-controller.js";
import { createGuardian, resetGuardianToDen, updateGuardian, guardianCaughtKeeper } from "./guardian-ai.js";
import { drawWholeGame, pixelToCell, cellCenterPixels } from "./canvas-renderer.js";
import { attachInput } from "./input-handler.js";
import {
  createSoundEngine,
  wakeSoundEngine,
  setSoundMuted,
  playFootstep,
  playKeyPickup,
  playGateOpen,
  playGateLocked,
  playTrapSprung,
  playOrbPickup,
  playGemPickup,
  playGuardianCatch,
  playFlare,
  playLevelComplete,
  playGameOver,
  playUiClick,
} from "./sound-engine.js";

const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");
const sound = createSoundEngine();

const game = {
  screen: "menu",
  level: null,
  keeper: null,
  guardians: [],
  explored: null,
  trailCells: new Set(),
  elapsed: 0,
  timeLeft: 0,
  score: 0,
  gemsCollected: 0,
  keysHeld: 0,
  flareCooldown: 0,
  flareTime: 0,
  hintPath: null,
  hoverCell: null,
  mouse: { x: -100, y: -100 },
  buttons: [],
  particles: [],
  floaters: [],
  catchFlash: 0,
  invulnerableTime: 0,
  bestScore: loadStoredNumber("lanterndeep-best-score"),
  highestDepth: loadStoredNumber("lanterndeep-highest-depth"),
  selectedDepth: 0,
  lastStars: 0,
  lastDepthScore: 0,
  totalSteps: 0,
  totalGems: 0,
  runSeed: (Date.now() % 2147483647) >>> 0,
  lastGateWarnAt: -99,
};

function loadStoredNumber(key) {
  try {
    const value = Number(window.localStorage.getItem(key));
    return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
  } catch (error) {
    return 0;
  }
}

function storeNumber(key, value) {
  try {
    window.localStorage.setItem(key, String(Math.floor(value)));
  } catch (error) {
    // A hosted page may refuse storage; the run itself never depends on it.
  }
}

function startRun(depthIndex) {
  game.score = 0;
  game.totalSteps = 0;
  game.totalGems = 0;
  game.selectedDepth = depthIndex;
  startLevel(depthIndex);
}

function startLevel(levelIndex) {
  game.level = buildLevel(levelIndex, game.runSeed);
  game.keeper = createKeeper(game.level.start, game.level.maze.cols);
  game.guardians = game.level.guardianDens.map((den, i) => createGuardian(den, game.level.maze.cols, i + 1));
  game.explored = new Uint8Array(game.level.maze.cols * game.level.maze.rows);
  game.trailCells = new Set([game.level.start]);
  game.timeLeft = game.level.spec.seconds;
  game.gemsCollected = 0;
  game.keysHeld = 0;
  game.flareCooldown = 0;
  game.flareTime = 0;
  game.hintPath = null;
  game.particles = [];
  game.floaters = [];
  game.catchFlash = 0;
  game.invulnerableTime = 1.2;
  game.screen = "playing";
  revealAroundKeeper();
}

function closedGateCells() {
  const blocked = new Set();
  for (const gate of game.level.gates) {
    if (!gate.open) blocked.add(gate.cell);
  }
  return blocked;
}

// A closed gate admits only a keeper carrying its key; everyone else,
// guardians included, must find another way around.
function keeperCanEnter(cell) {
  const gate = game.level.gates.find((entry) => entry.cell === cell && !entry.open);
  return !gate || game.keysHeld > 0;
}

function revealAroundKeeper() {
  const radius = game.level.spec.lanternRadius * 0.92 + (game.flareTime > 0 ? 4.5 : 0);
  const { cols, rows } = game.level.maze;
  const minX = Math.max(0, Math.floor(game.keeper.x - radius));
  const maxX = Math.min(cols - 1, Math.ceil(game.keeper.x + radius));
  const minY = Math.max(0, Math.floor(game.keeper.y - radius));
  const maxY = Math.min(rows - 1, Math.ceil(game.keeper.y + radius));
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      if (Math.hypot(x - game.keeper.x, y - game.keeper.y) <= radius) {
        game.explored[y * cols + x] = 1;
      }
    }
  }
}

function burstParticles(cellIndex, color, count, speed) {
  const center = cellCenterPixels(game.level, cellIndex);
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.6;
    const velocity = speed * (0.4 + Math.random() * 0.9);
    game.particles.push({
      x: center.x,
      y: center.y,
      vx: Math.cos(angle) * velocity,
      vy: Math.sin(angle) * velocity - 26,
      size: 2.2 + Math.random() * 2.6,
      color,
      life: 0.65 + Math.random() * 0.4,
      maxLife: 1,
    });
  }
}

function addFloater(cellIndex, text, color, size) {
  const center = cellCenterPixels(game.level, cellIndex);
  game.floaters.push({
    x: center.x,
    y: center.y - center.cell * 0.55,
    text,
    color,
    size: size || 19,
    life: 1.25,
    maxLife: 1.25,
  });
}

function onKeeperEnterCell(cell) {
  game.trailCells.add(cell);
  playFootstep(sound);
  const level = game.level;

  const gate = level.gates.find((entry) => entry.cell === cell && !entry.open);
  if (gate && game.keysHeld > 0) {
    gate.open = true;
    game.keysHeld -= 1;
    playGateOpen(sound);
    burstParticles(cell, PALETTE.doorBronze, 22, 90);
    addFloater(cell, "GATE OPEN!", PALETTE.keyGold, 21);
  }

  for (const key of level.keys) {
    if (!key.taken && key.cell === cell) {
      key.taken = true;
      game.keysHeld += 1;
      playKeyPickup(sound);
      burstParticles(cell, PALETTE.keyGold, 18, 80);
      addFloater(cell, "KEY!", PALETTE.keyGold, 21);
    }
  }
  for (const orb of level.orbs) {
    if (!orb.taken && orb.cell === cell) {
      orb.taken = true;
      game.timeLeft += ORB_TIME_BONUS;
      playOrbPickup(sound);
      burstParticles(cell, PALETTE.orb, 18, 80);
      addFloater(cell, "+" + ORB_TIME_BONUS + "s", PALETTE.orb, 21);
    }
  }
  for (const gem of level.gems) {
    if (!gem.taken && gem.cell === cell) {
      gem.taken = true;
      game.gemsCollected += 1;
      game.totalGems += 1;
      game.score += SCORE_PER_GEM;
      playGemPickup(sound);
      burstParticles(cell, PALETTE.gem, 14, 70);
      addFloater(cell, "+" + SCORE_PER_GEM, PALETTE.gem, 18);
    }
  }
  for (const trap of level.traps) {
    if (trap.cell === cell && game.elapsed - trap.sprungAt > 2.5) {
      trap.sprungAt = game.elapsed;
      game.timeLeft -= TRAP_TIME_PENALTY;
      game.score = Math.max(0, game.score - SCORE_PER_TRAP);
      playTrapSprung(sound);
      burstParticles(cell, PALETTE.trap, 16, 95);
      addFloater(cell, "SPIKES −" + TRAP_TIME_PENALTY + "s", PALETTE.trap, 20);
    }
  }

  if (cell === level.exit) completeLevel();
}

function completeLevel() {
  const timeBonus = Math.round(game.timeLeft) * SCORE_PER_SECOND_LEFT;
  const stepCost = game.keeper.steps * SCORE_PER_STEP;
  game.lastDepthScore = Math.max(100, SCORE_PER_LEVEL + timeBonus - stepCost);
  game.score += game.lastDepthScore;
  game.totalSteps += game.keeper.steps;
  const timeFraction = game.timeLeft / game.level.spec.seconds;
  const gemFraction = game.level.gems.length > 0 ? game.gemsCollected / game.level.gems.length : 1;
  game.lastStars = 1 + (timeFraction >= 0.28 ? 1 : 0) + (timeFraction >= 0.45 && gemFraction >= 0.4 ? 1 : 0);
  game.highestDepth = Math.max(game.highestDepth, Math.min(7, game.level.index + 1));
  storeNumber("lanterndeep-highest-depth", game.highestDepth);
  if (game.score > game.bestScore) {
    game.bestScore = Math.round(game.score);
    storeNumber("lanterndeep-best-score", game.bestScore);
  }
  playLevelComplete(sound);
  burstParticles(game.level.exit, PALETTE.exitGlow, 42, 130);
  burstParticles(game.level.exit, PALETTE.lantern, 26, 90);
  game.screen = "levelComplete";
}

function endRunInDarkness() {
  game.timeLeft = 0;
  game.totalSteps += game.keeper.steps;
  if (game.score > game.bestScore) {
    game.bestScore = Math.round(game.score);
    storeNumber("lanterndeep-best-score", game.bestScore);
  }
  playGameOver(sound);
  game.screen = "gameOver";
}

function guardianCatchesKeeper() {
  game.timeLeft -= CATCH_TIME_PENALTY;
  game.score = Math.max(0, game.score - SCORE_PER_CATCH);
  game.catchFlash = 1;
  game.invulnerableTime = 2.2;
  playGuardianCatch(sound);
  addFloater(game.keeper.cell, "CAUGHT −" + CATCH_TIME_PENALTY + "s", PALETTE.danger, 22);
  burstParticles(game.keeper.cell, PALETTE.danger, 24, 105);
  resetKeeperToCell(game.keeper, game.level.start, game.level.maze.cols);
  for (const guardian of game.guardians) resetGuardianToDen(guardian, game.level.maze.cols);
  revealAroundKeeper();
}

function fireLanternFlare() {
  if (game.screen !== "playing" || game.flareCooldown > 0) return;
  game.flareTime = FLARE_DURATION_SECONDS;
  game.flareCooldown = FLARE_COOLDOWN_SECONDS;
  const blocked = game.keysHeld > 0 ? new Set() : closedGateCells();
  game.hintPath = findShortestPath(game.level.maze, game.keeper.cell, game.level.exit, blocked);
  playFlare(sound);
  burstParticles(game.keeper.cell, PALETTE.lantern, 30, 120);
  revealAroundKeeper();
}

function updatePlaying(dt) {
  game.timeLeft -= dt;
  if (game.timeLeft <= 0) {
    endRunInDarkness();
    return;
  }
  game.flareCooldown = Math.max(0, game.flareCooldown - dt);
  game.flareTime = Math.max(0, game.flareTime - dt);
  game.invulnerableTime = Math.max(0, game.invulnerableTime - dt);
  game.catchFlash = Math.max(0, game.catchFlash - dt * 1.8);

  // Bumping a locked gate without its key clanks, at most once a second.
  if (game.keeper.queuedDirection && !game.keeper.moving && game.elapsed - game.lastGateWarnAt > 1) {
    const ahead = cellAheadOfKeeper();
    if (ahead !== null && !keeperCanEnter(ahead)) {
      game.lastGateWarnAt = game.elapsed;
      playGateLocked(sound);
      addFloater(ahead, "LOCKED — FIND A KEY", PALETTE.keyGold, 17);
    }
  }

  updateKeeper(game.keeper, game.level, dt, keeperCanEnter, {
    onEnterCell: onKeeperEnterCell,
    shouldStop: () => game.screen !== "playing",
  });
  if (game.screen !== "playing") return;
  revealAroundKeeper();

  const guardianBlocked = closedGateCells();
  for (const guardian of game.guardians) {
    updateGuardian(guardian, game.level, game.keeper.cell, dt, guardianBlocked, game.flareTime > 0);
    if (game.invulnerableTime <= 0 && guardianCaughtKeeper(guardian, game.keeper)) {
      guardianCatchesKeeper();
      break;
    }
  }
}

function cellAheadOfKeeper() {
  const dirs = { north: [0, -1, 1], east: [1, 0, 2], south: [0, 1, 4], west: [-1, 0, 8] };
  const dir = dirs[game.keeper.queuedDirection];
  if (!dir) return null;
  if (game.level.maze.walls[game.keeper.cell] & dir[2]) return null;
  const { x, y } = cellCoords(game.level.maze.cols, game.keeper.cell);
  const nx = x + dir[0];
  const ny = y + dir[1];
  if (nx < 0 || ny < 0 || nx >= game.level.maze.cols || ny >= game.level.maze.rows) return null;
  return ny * game.level.maze.cols + nx;
}

function updateParticlesAndFloaters(dt) {
  for (const particle of game.particles) {
    particle.life -= dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy += 130 * dt;
    particle.vx *= 0.96;
  }
  game.particles = game.particles.filter((particle) => particle.life > 0);
  for (const floater of game.floaters) {
    floater.life -= dt;
    floater.y -= 34 * dt;
  }
  game.floaters = game.floaters.filter((floater) => floater.life > 0);
}

function handleButton(id) {
  playUiClick(sound);
  if (id === "play") startRun(game.selectedDepth);
  else if (id.startsWith("depth-")) {
    const depth = Number(id.slice(6));
    if (depth <= game.highestDepth) {
      game.selectedDepth = depth;
      startLevel(depth);
      game.screen = "menu";
    }
  } else if (id === "resume") game.screen = "playing";
  else if (id === "restart" || id === "retry") startLevel(game.level.index);
  else if (id === "menu") {
    startLevel(game.selectedDepth);
    game.screen = "menu";
  } else if (id === "next") {
    if (game.level.index >= 7 && !game.level.spec.endless) game.screen = "victory";
    else startLevel(game.level.index + 1);
  } else if (id === "endless") startLevel(8);
}

const actions = {
  walk(direction) {
    wakeSoundEngine(sound);
    if (game.screen !== "playing") return;
    if (direction) queueKeeperDirection(game.keeper, direction);
    else game.keeper.queuedDirection = null;
  },
  flare() {
    wakeSoundEngine(sound);
    fireLanternFlare();
  },
  pauseToggle() {
    if (game.screen === "playing") game.screen = "paused";
    else if (game.screen === "paused") game.screen = "playing";
  },
  restart() {
    if (game.screen === "playing" || game.screen === "paused" || game.screen === "gameOver") {
      startLevel(game.level.index);
    }
  },
  muteToggle() {
    setSoundMuted(sound, !sound.muted);
    addFloater(game.keeper.cell, sound.muted ? "MUTED" : "SOUND ON", PALETTE.ink, 16);
  },
  confirm() {
    if (game.screen === "menu") startRun(game.selectedDepth);
    else if (game.screen === "levelComplete") handleButton("next");
    else if (game.screen === "gameOver") startLevel(game.level.index);
    else if (game.screen === "victory") startLevel(8);
  },
  hover(pixelX, pixelY) {
    game.hoverCell = game.screen === "playing" ? pixelToCell(game.level, pixelX, pixelY) : null;
  },
  click(pixelX, pixelY) {
    wakeSoundEngine(sound);
    for (const button of game.buttons) {
      if (pixelX >= button.x && pixelX <= button.x + button.width &&
          pixelY >= button.y && pixelY <= button.y + button.height) {
        handleButton(button.id);
        return;
      }
    }
    if (game.screen !== "playing") return;
    const cell = pixelToCell(game.level, pixelX, pixelY);
    if (cell === null) return;
    const blocked = game.keysHeld > 0 ? new Set() : closedGateCells();
    if (!routeKeeperToCell(game.keeper, game.level, cell, blocked)) {
      addFloater(cell, "NO ROUTE THERE", PALETTE.inkDim, 15);
    }
  },
};

attachInput(canvas, game, actions);

// Screenshot staging: ?shot=cover|dark|guardian|complete parks the keeper
// mid-run on a fixed seed so the game's own renderer can be photographed.
// Normal play never passes these parameters.
function stageScreenshotScene() {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get("shot");
  if (!shot) return false;
  game.runSeed = 20261212;
  if (shot === "cover") {
    startRun(1);
    walkSolutionFraction(0.45);
    game.timeLeft = 74;
    game.score = 1250;
    game.keysHeld = 1;
    collectSomeGems(3);
  } else if (shot === "dark") {
    startRun(5);
    walkSolutionFraction(0.52);
    game.timeLeft = 96;
    game.score = 3480;
    game.keysHeld = 1;
    collectSomeGems(4);
    fireLanternFlare();
    game.flareCooldown = 5;
  } else if (shot === "guardian") {
    startRun(4);
    walkSolutionFraction(0.55);
    game.timeLeft = 58;
    game.score = 2690;
    collectSomeGems(5);
    placeGuardianNearKeeper();
  } else if (shot === "complete") {
    startRun(2);
    walkSolutionFraction(0.97);
    game.timeLeft = 41;
    game.score = 1980;
    collectSomeGems(4);
    completeLevel();
  } else if (shot === "menu") {
    startLevel(0);
    game.screen = "menu";
    game.highestDepth = 3;
  } else {
    return false;
  }
  return true;
}

function walkSolutionFraction(fraction) {
  const solution = game.level.solution;
  const stopAt = Math.max(1, Math.floor(solution.length * fraction));
  for (let i = 0; i <= stopAt; i += 1) {
    const cell = solution[i];
    game.trailCells.add(cell);
    const coords = cellCoords(game.level.maze.cols, cell);
    const radius = game.level.spec.lanternRadius * 0.92;
    for (let y = 0; y < game.level.maze.rows; y += 1) {
      for (let x = 0; x < game.level.maze.cols; x += 1) {
        if (Math.hypot(x - coords.x, y - coords.y) <= radius) {
          game.explored[y * game.level.maze.cols + x] = 1;
        }
      }
    }
    for (const key of game.level.keys) {
      if (key.cell === cell) key.taken = true;
    }
    for (const gate of game.level.gates) {
      if (gate.cell === cell) gate.open = true;
    }
  }
  const keeperCell = solution[stopAt];
  resetKeeperToCell(game.keeper, keeperCell, game.level.maze.cols);
  game.keeper.steps = stopAt + 14;
  game.keeper.heading = "east";
  game.invulnerableTime = 0;
}

function collectSomeGems(count) {
  let collected = 0;
  for (const gem of game.level.gems) {
    if (collected >= count) break;
    gem.taken = true;
    collected += 1;
  }
  game.gemsCollected = collected;
}

function placeGuardianNearKeeper() {
  if (game.guardians.length === 0) return;
  const solution = game.level.solution;
  const keeperAt = solution.indexOf(game.keeper.cell);
  const guardianCell = solution[Math.min(solution.length - 2, keeperAt + 4)];
  const guardian = game.guardians[0];
  const coords = cellCoords(game.level.maze.cols, guardianCell);
  guardian.cell = guardianCell;
  guardian.x = coords.x;
  guardian.y = coords.y;
  guardian.targetCell = guardianCell;
  guardian.mode = "chase";
  game.explored[guardianCell] = 1;
}

if (!stageScreenshotScene()) {
  startLevel(0);
  game.screen = "menu";
}

let lastTimestamp = performance.now();
function frameLoop(timestamp) {
  const dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000);
  lastTimestamp = timestamp;
  game.elapsed += dt;
  if (game.screen === "playing") updatePlaying(dt);
  updateParticlesAndFloaters(dt);
  drawWholeGame(ctx, game);
  requestAnimationFrame(frameLoop);
}
requestAnimationFrame(frameLoop);
